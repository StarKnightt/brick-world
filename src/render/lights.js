// One low warm sun through a window, a cool-over-warm fill, and a shadow box that follows the view.
import { DirectionalLight, HemisphereLight, Vector3 } from 'three/webgpu';

export const SUN_DIR = new Vector3(-0.78, 0.5, 0.34).normalize();

export function createLights(scene, quality) {
  const sun = new DirectionalLight(0xffca92, 5.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadow, quality.shadow);
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.045;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);

  // sky-blue from above, honey bounce from the table below
  const fill = new HemisphereLight(0xaec6ff, 0xb08a66, 0.68);
  scene.add(fill);

  const right = new Vector3().crossVectors(new Vector3(0, 1, 0), SUN_DIR).normalize();
  const up = new Vector3().crossVectors(SUN_DIR, right).normalize();
  const centre = new Vector3();
  let half = 0;

  function setExtent(h) {
    if (h === half) return;
    half = h;
    const c = sun.shadow.camera;
    c.left = -h; c.right = h; c.top = h; c.bottom = -h;
    c.near = 10; c.far = 360;
    c.updateProjectionMatrix();
  }
  setExtent(quality.shadowHalf);

  // snap the box to whole shadow texels so edges don't crawl while driving
  function follow(focus, extent = quality.shadowHalf) {
    setExtent(extent);
    const texel = (2 * half) / sun.shadow.mapSize.x;
    const x = Math.round(focus.dot(right) / texel) * texel;
    const y = Math.round(focus.dot(up) / texel) * texel;
    const z = focus.dot(SUN_DIR);
    centre.set(0, 0, 0).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(SUN_DIR, z);
    sun.position.copy(centre).addScaledVector(SUN_DIR, 180);
    sun.target.position.copy(centre);
  }
  follow(new Vector3());

  return { sun, fill, follow };
}
