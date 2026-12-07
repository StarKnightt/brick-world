// The lens: tilt-shift depth of field, a touch of bloom, a light grade and a soft vignette.
//
// The depth of field is one gather at reduced resolution. A sample only counts if its own blur is
// wide enough to reach the pixel, and something behind a sharp edge may not smear over it, so
// in-focus bricks keep clean outlines against a soft background.
import { RenderPipeline, Vector2, Vector3 } from 'three/webgpu';
import {
  pass, rtt, uniform, uniformArray, screenUV, uv, smoothstep, float, int, max, min, mix, select, length, vec2, vec3, vec4,
  luminance, abs, step, Fn, Loop,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

// points spread evenly over a disc (x, y, distance from the middle)
function disc(count) {
  return Array.from({ length: count }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / count);
    const a = i * 2.399963;
    return new Vector3(Math.cos(a) * r, Math.sin(a) * r, r);
  });
}

export function createPost(renderer, scene, camera, quality) {
  const lens = {
    focus: uniform(24),   // distance to the subject
    near: uniform(1),     // how strongly things closer than the subject blur
    far: uniform(1),      // how strongly things beyond it blur
    tilt: uniform(1),     // screen-band tilt-shift at the top and bottom of the frame
    deep: uniform(1),     // >1 widens the sharp zone
    bokeh: uniform(18),   // blur radius in pixels
    exposure: uniform(1), // per-shot trim
  };
  const texel = uniform(new Vector2(1 / 1920, 1 / 1080));

  const pipeline = new RenderPipeline(renderer);
  const scenePass = pass(scene, camera, { samples: quality.samples });
  const colour = scenePass.getTextureNode('output');
  const dist = scenePass.getViewZNode().negate();

  // signed circle of confusion, -1..1: negative is nearer than the subject, positive beyond it
  const f = lens.focus;
  let far = smoothstep(f.mul(lens.deep.mul(0.22).add(1.0)), f.mul(lens.deep.mul(1.9).add(1.0)), dist).mul(lens.far);
  let near = float(1).sub(smoothstep(f.mul(0.18), f.mul(float(1).sub(lens.deep.mul(0.28))), dist)).mul(lens.near);
  const top = float(1).sub(smoothstep(0.02, 0.36, screenUV.y)).mul(lens.tilt);
  const bottom = smoothstep(0.76, 1.02, screenUV.y).mul(lens.tilt);
  far = max(far, top.mul(0.85));
  near = max(near, bottom.mul(0.8));
  const coc = select(near.greaterThan(far), near.negate(), far);

  // colour with its circle of confusion alongside, at the size the blur works in
  const small = rtt(vec4(colour.rgb, coc), null, null, { resolutionScale: 0.5 });

  const points = uniformArray(disc(quality.dof), 'vec3');
  const gather = Fn(() => {
    const here = uv();
    const centre = small.sample(here).toVar();
    const own = abs(centre.a).toVar();
    const sum = centre.rgb.toVar();
    const weight = float(1).toVar();
    const nearer = float(0).toVar();
    Loop({ start: int(0), end: int(quality.dof) }, ({ i }) => {
      const p = points.element(i);
      const s = small.sample(here.add(p.xy.mul(texel).mul(lens.bokeh))).toVar();
      const behind = s.a.greaterThan(centre.a);
      const reach = select(behind, min(abs(s.a), own.mul(2)), abs(s.a));
      const w = smoothstep(p.z.sub(0.1), p.z.add(0.1), reach);
      // small bright lights keep their punch as they spread into discs
      const punch = max(luminance(s.rgb).sub(0.9), 0).mul(0.6).add(1);
      const k = w.mul(punch);
      sum.addAssign(s.rgb.mul(k));
      weight.addAssign(k);
      nearer.addAssign(w.mul(step(s.a, -0.001)));
    });
    return vec4(sum.div(weight), nearer.div(quality.dof));
  });
  const blurred = rtt(gather(), null, null, { resolutionScale: 0.5 });

  // four taps hide the sample pattern; sharp pixels keep the full-resolution picture
  const tap = (x, y) => blurred.sample(screenUV.add(vec2(x, y).mul(texel).mul(1.5)));
  const spread = tap(-1, -1).add(tap(1, -1)).add(tap(-1, 1)).add(tap(1, 1)).mul(0.25);
  const amount = max(smoothstep(0.6, 3.0, abs(coc).mul(lens.bokeh)), min(spread.a.mul(2.5), 1));
  let image = vec4(mix(colour.rgb, spread.rgb, amount), 1);
  if (quality.bloom) image = image.add(bloom(image, 0.16, 0.4, 1.2));

  // grade: a touch more bite around mid grey, cool shadows against warm light, plastic kept bright
  const lum = luminance(image.rgb).max(0.0001);
  let graded = image.rgb.mul(lum.max(0.022).div(0.2).pow(0.14)); // the floor keeps the darkest bricks readable
  graded = graded.mul(mix(vec3(0.94, 0.99, 1.1), vec3(1.0, 1.0, 0.98), smoothstep(0.02, 0.4, lum)));
  graded = mix(vec3(luminance(graded)), graded, 0.94);

  const d = length(screenUV.sub(vec2(0.5, 0.48)).mul(vec2(1.0, 0.86)));
  pipeline.outputNode = vec4(graded.mul(mix(float(1), float(0.68), smoothstep(0.3, 0.74, d))).mul(lens.exposure), 1);

  function resize(width, height) {
    // a tall phone screen sizes the blur by its width, or the discs come out huge and ragged
    lens.bokeh.value = Math.max(6, (19 * Math.min(height, width * 1.2)) / 1080);
    texel.value.set(1 / width, 1 / height);
    // very large targets blur on a smaller copy, so the samples stay close enough together
    const scale = height > 1500 ? 0.34 : 0.5;
    small.setResolutionScale(scale);
    blurred.setResolutionScale(scale);
  }

  // builds the scene's GPU pipelines off to the side, reporting 0..1, so nothing freezes while they compile
  async function compile(onProgress) {
    const target = renderer.getRenderTarget();
    const size = renderer.getDrawingBufferSize(new Vector2());
    scenePass.renderTarget.samples = quality.samples;
    scenePass.setSize(size.width, size.height);
    renderer.setRenderTarget(scenePass.renderTarget);
    await renderer.compileAsync(scene, camera, null, (e) => onProgress?.(e.loaded / Math.max(1, e.total)));
    renderer.setRenderTarget(target);
  }

  return { lens, resize, compile, render: () => pipeline.render(), pipeline };
}
