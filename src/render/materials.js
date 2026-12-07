// Glossy toy plastic. One vertex shader animates every pooled part (see bricks/pool.js).
import { Color, DoubleSide, MeshStandardNodeMaterial } from 'three/webgpu';
import {
  attribute, Fn, vec3, vec4, float, uniform, positionGeometry, normalGeometry, normalLocal,
  varyingProperty, clamp, smoothstep, step, sin, cos, exp, cross, normalize, mix, select, max,
  positionWorld, mx_noise_float, cameraPosition, normalWorld, reflector,
} from 'three/tsl';
import { SUN_DIR } from './lights.js';
import { WATER_TOP } from '../world/layout.js';

export const simTime = uniform(0);
export const flashColor = uniform(new Color(1.0, 0.72, 0.36));

const vFlash = varyingProperty('float', 'vFlash');

const qrot = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));

// `stud` parts keep their offset from the parent brick's centre in the size slots, so a stud swings
// round with its brick while it tumbles.
export function partPosition({ wave = false, stud = false } = {}) {
  return Fn(() => {
    const a0 = attribute('a0', 'vec4');
    const a1 = attribute('a1', 'vec4');
    const a2 = attribute('a2', 'vec4');
    const a4 = attribute('a4', 'vec4');
    const slice = attribute('aSlice', 'vec3');

    const t = simTime.sub(a4.x).toVar();
    const dur = max(a4.z, 0.001);
    const k = clamp(t.div(dur), 0, 1).toVar();
    const alive = step(0, t).mul(step(simTime, a4.y));
    const moving = step(0.001, a0.w);

    const local = stud ? positionGeometry : positionGeometry.add(slice.mul(a2.xyz.sub(1).mul(0.5)));

    // a lazy tumble while falling, squared up well before touching down
    const wob = float(1).sub(smoothstep(0, 0.78, k)).mul(moving);
    const seed = a4.w;
    const half = wob.mul(sin(seed.mul(91.7))).mul(0.32);
    const axis = normalize(vec3(sin(seed.mul(53.1)), 0.35, cos(seed.mul(53.1))));
    const spin = vec4(axis.mul(sin(half)), cos(half));
    const body = stud
      ? qrot(spin, a2.xyz.add(qrot(a1, local))).sub(a2.xyz)
      : qrot(spin, qrot(a1, local));

    // approach, hang for a beat just above, snap home, tiny recoil
    const ap = clamp(k.div(0.8), 0, 1);
    const eased = ap.mul(ap).mul(float(3).sub(ap.mul(2)));
    const high = mix(a0.w, float(0.36), eased);
    const s = clamp(k.sub(0.84).div(0.16), 0, 1);
    const low = float(0.36).mul(float(1).sub(s.mul(s).mul(s)));
    const r = max(t.sub(dur), 0);
    const recoil = sin(r.mul(36)).mul(exp(r.mul(-22))).mul(-0.07);
    const drop = select(k.lessThan(0.84), high, low).add(recoil).mul(moving);

    vFlash.assign(exp(r.mul(-9)).mul(step(dur, t)).mul(moving));
    normalLocal.assign(qrot(spin, qrot(a1, normalGeometry)));

    let centre = a0.xyz.add(vec3(0, drop, 0));
    if (wave) {
      // water tiles ride a slow swell
      const swell = sin(simTime.mul(1.25).add(a0.x.mul(0.27)).add(a0.z.mul(0.19))).mul(0.05)
        .add(sin(simTime.mul(2.1).sub(a0.x.mul(0.13)).add(a0.z.mul(0.41))).mul(0.03));
      centre = centre.add(vec3(0, swell.mul(k), 0));
    }
    return centre.add(body.mul(alive));
  })();
}

// shared colour / gloss nodes
function plasticNodes(material, { grain = true } = {}) {
  const a2 = attribute('a2', 'vec4');
  const a3 = attribute('a3', 'vec4');
  const a4 = attribute('a4', 'vec4');
  const ao = attribute('aAO', 'float');
  // no two real bricks are exactly the same shade
  const shade = a4.w.mul(37.7).fract().sub(0.5).mul(0.075).add(1);
  const base = a3.xyz.mul(shade);
  material.colorNode = base.mul(ao.mul(0.35).add(0.65));
  material.aoNode = ao;
  let rough = a3.w;
  if (grain) {
    // faint scuffs and fingerprints so highlights break up instead of reading as CG
    const n = mx_noise_float(positionWorld.mul(1.35)).mul(0.055).add(mx_noise_float(positionWorld.mul(9.0)).mul(0.02));
    rough = clamp(rough.add(n), 0.08, 1);
  }
  material.roughnessNode = rough;
  material.metalnessNode = float(0);
  material.emissiveNode = base.mul(a2.w).add(flashColor.mul(vFlash).mul(0.16));
}

export function plasticMaterial(opts = {}) {
  const m = new MeshStandardNodeMaterial();
  m.positionNode = partPosition({ stud: opts.stud });
  plasticNodes(m, opts);
  return m;
}

// Transparent blue tiles that catch the low sun in flecks and, on strong machines, mirror the shore.
export function waterMaterial({ mirror = false, ...opts } = {}) {
  const m = new MeshStandardNodeMaterial();
  m.positionNode = partPosition({ wave: true, stud: opts.stud });
  plasticNodes(m, { grain: false, ...opts });
  m.transparent = true;

  const view = normalize(cameraPosition.sub(positionWorld));
  const top = smoothstep(0.85, 0.97, normalWorld.y);
  // small moving facets: where one happens to bounce the sun into the lens, it sparkles
  const p = positionWorld.xz;
  const t = simTime;
  const ripple = vec3(
    mx_noise_float(vec3(p.x.mul(1.1), p.y.mul(1.1), t.mul(0.55))),
    float(0),
    mx_noise_float(vec3(p.x.mul(1.1).add(31), p.y.mul(1.1), t.mul(0.55))),
  );
  const facet = normalize(vec3(ripple.x.mul(0.34), float(1), ripple.z.mul(0.34)));
  const half = normalize(view.add(vec3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z)));
  const glint = facet.dot(half).max(0).pow(420).mul(top);
  const fresnel = float(1).sub(view.y.max(0)).pow(3).mul(0.75).add(0.08);

  let shine = vec3(1.0, 0.74, 0.46).mul(glint.mul(5.5));
  if (mirror) {
    const mirrored = reflector({ resolutionScale: 0.35, bounces: false });
    mirrored.target.rotateX(-Math.PI / 2);
    mirrored.target.position.y = WATER_TOP;
    mirrored.uvNode = mirrored.uvNode.add(ripple.xz.mul(0.012));
    shine = shine.add(mirrored.rgb.mul(fresnel).mul(top).mul(0.8));
    m.userData.mirrorTarget = mirrored.target;
    m.userData.mirror = mirrored.reflector;
  }
  m.emissiveNode = m.emissiveNode.add(shine);
  m.opacityNode = mix(float(0.78), float(0.95), fresnel);
  return m;
}

// Plain (non-pooled) plastic for actors that move as rigid meshes.
export function solidPlastic(color, { rough = 0.24, emissive = null, side } = {}) {
  const m = new MeshStandardNodeMaterial({ color, roughness: rough, metalness: 0 });
  if (emissive) m.emissive = emissive;
  if (side === 'double') m.side = DoubleSide;
  return m;
}
