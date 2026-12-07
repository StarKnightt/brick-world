// The wooden table everything is built on: glossy honey planks drawn in the shader.
import { Mesh, BoxGeometry, MeshStandardNodeMaterial } from 'three/webgpu';
import { positionWorld, vec2, vec3, float, mix, smoothstep, floor, fract, sin, mx_noise_float, min } from 'three/tsl';
import { Color } from 'three/webgpu';
import { TABLE } from '../world/layout.js';

const v3 = (hex) => { const c = new Color(hex); return vec3(c.r, c.g, c.b); };

export function createTable(scene) {
  const material = new MeshStandardNodeMaterial();
  const p = vec2(positionWorld.x, positionWorld.z);
  const width = 23;
  const plank = floor(p.y.div(width));
  const h = fract(sin(plank.mul(91.37)).mul(4375.85));
  const along = p.x.add(h.mul(900));
  // long wavy grain: noise stretched along the plank, then folded into growth rings
  const warp = mx_noise_float(vec3(along.mul(0.018), p.y.mul(0.11), h.mul(9)));
  const rings = sin(p.y.mul(1.9).add(warp.mul(9)).add(sin(along.mul(0.05)).mul(1.4))).mul(0.5).add(0.5);
  const fine = mx_noise_float(vec3(along.mul(0.12), p.y.mul(4.2), float(0)));
  const broad = mx_noise_float(vec3(along.mul(0.011), p.y.mul(0.07), float(4)));

  let c = mix(v3(0xa66a38), v3(0xc48d57), h);
  c = mix(c, v3(0x7d4a27), smoothstep(0.55, 1.0, rings).mul(0.55));
  c = c.mul(fine.mul(0.11).add(1)).mul(broad.mul(0.2).add(1));
  const edge = min(fract(p.y.div(width)), float(1).sub(fract(p.y.div(width)))).mul(width);
  const seam = float(1).sub(smoothstep(0.03, 0.22, edge));
  c = mix(c, v3(0x3c2112), seam.mul(0.8));

  material.colorNode = c;
  material.roughnessNode = float(0.3).add(fine.mul(0.07)).add(broad.mul(0.08)).add(seam.mul(0.3));
  material.metalnessNode = float(0);

  const w = TABLE.x1 - TABLE.x0, d = TABLE.z1 - TABLE.z0, t = 6;
  const mesh = new Mesh(new BoxGeometry(w, t, d), material);
  mesh.position.set((TABLE.x0 + TABLE.x1) / 2, TABLE.y - t / 2 - 0.003, (TABLE.z0 + TABLE.z1) / 2);
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  scene.add(mesh);
  return mesh;
}
