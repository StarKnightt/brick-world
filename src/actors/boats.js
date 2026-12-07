// Two boats: one moored at the pier, one puttering round the south end of the lake with a wake.
import { Group, InstancedMesh, MeshStandardNodeMaterial, Matrix4, Quaternion, Vector3, CylinderGeometry } from 'three/webgpu';
import { createRig } from './rig.js';
import { boat } from './vehicles.js';
import { WATER_TOP } from '../world/layout.js';
import { C } from '../bricks/colors.js';
import { clamp } from '../core/math.js';

export const BOAT_LOOP = { x: -58, z: 24, rx: 7.5, rz: 13 };

export function createBoats(scene, kit) {
  const specs = [
    { hull: C.blue, cabin: C.white, x: -55, z: 7.6, heading: Math.PI / 2, moored: true },
    { hull: C.red, cabin: C.tan, angle: 0.6, moored: false },
  ];
  const boats = specs.map((spec, i) => {
    const group = new Group();
    group.rotation.order = 'YXZ';
    scene.add(group);
    const rig = createRig(boat(spec.hull, spec.cabin), kit, { duration: 1.8, seed: 41 + i });
    group.add(rig.group);
    return { ...spec, start: spec.angle ?? 0, group, rig, born: null };
  });

  const N = 90;
  const foamMaterial = new MeshStandardNodeMaterial({ color: 0xeef6fb, roughness: 0.2 });
  foamMaterial.emissive.setRGB(0.05, 0.06, 0.07);
  const foam = new InstancedMesh(new CylinderGeometry(0.3, 0.3, 0.14, 12), foamMaterial, N);
  foam.frustumCulled = false;
  foam.receiveShadow = true;
  scene.add(foam);
  const zero = new Matrix4().makeScale(0, 0, 0);
  const wake = Array.from({ length: N }, () => ({ life: 0, p: new Vector3(), v: new Vector3() }));
  for (let i = 0; i < N; i++) foam.setMatrixAt(i, zero);
  let head = 0, timer = 0, flip = 1;

  const m = new Matrix4(), q = new Quaternion(), s = new Vector3();

  function pose(b, time) {
    if (!b.moored) {
      b.x = BOAT_LOOP.x + Math.cos(b.angle) * BOAT_LOOP.rx;
      b.z = BOAT_LOOP.z + Math.sin(b.angle) * BOAT_LOOP.rz;
      b.heading = Math.atan2(-Math.sin(b.angle) * BOAT_LOOP.rx, Math.cos(b.angle) * BOAT_LOOP.rz);
    }
    const phase = b.moored ? 0 : 2.1;
    b.group.position.set(b.x, WATER_TOP + 0.05 + Math.sin(time * 1.7 + phase) * 0.09, b.z);
    b.group.rotation.set(Math.sin(time * 1.15 + phase) * 0.028, b.heading, Math.sin(time * 1.4 + phase) * 0.045 + (b.moored ? 0 : 0.03));
  }

  function update(dt, time, ready, onAppear) {
    for (const b of boats) {
      pose(b, time);
      if (b.born === null) {
        if (!ready(b.x, b.z)) continue;
        b.born = time;
        b.rig.build(time + 0.4);
        onAppear?.(b);
      }
      if (!b.moored && time - b.born > 3) {
        const speed = 3.6;
        const radius = Math.hypot(Math.sin(b.angle) * BOAT_LOOP.rx, Math.cos(b.angle) * BOAT_LOOP.rz);
        b.angle += (speed * dt) / radius;
        timer -= dt;
        if (timer <= 0) {
          timer = 0.11;
          flip = -flip;
          const w = wake[head];
          head = (head + 1) % N;
          const fx = Math.sin(b.heading), fz = Math.cos(b.heading);
          w.p.set(b.x - fx * 4.4 + fz * flip * 1.2, WATER_TOP + 0.1, b.z - fz * 4.4 - fx * flip * 1.2);
          w.v.set(fz * flip * 0.9 - fx * 0.2, 0, -fx * flip * 0.9 - fz * 0.2);
          w.life = 3;
        }
      }
    }
    for (let i = 0; i < N; i++) {
      const w = wake[i];
      if (w.life <= 0) { foam.setMatrixAt(i, zero); continue; }
      w.life -= dt;
      w.p.addScaledVector(w.v, dt);
      foam.setMatrixAt(i, m.compose(w.p, q, s.setScalar(clamp(w.life / 1.8, 0, 1))));
    }
    foam.instanceMatrix.needsUpdate = true;
  }

  function reset() {
    for (const b of boats) { b.born = null; b.angle = b.start; b.rig.clear(); }
    for (const w of wake) w.life = 0;
  }

  return { boats, update, reset };
}
