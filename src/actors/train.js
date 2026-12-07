// The little steam train: round the loop, a wait at the platform, a whistle, and puffs of steam.
import { Group, InstancedMesh, MeshStandardNodeMaterial, Matrix4, Quaternion, Vector3, Euler } from 'three/webgpu';
import { roundGeometry, studGeometry, mergeGeometries } from '../bricks/geometry.js';
import { createRig } from './rig.js';
import { locomotive, coach, LOCO_WHEELS, COACH_WHEELS, TRAIN_WHEEL_R } from './vehicles.js';
import { TRACK } from '../world/layout.js';
import { C } from '../bricks/colors.js';
import { mulberry32 } from '../core/rng.js';

const VMAX = 11;
const STROLL = 1.6;
// distance along the loop where the engine stops: just past the station on the north side
export const STATION_S = 76 + (24 * Math.PI) / 2 + (26 - (-52));

export function createTrain(scene, kit, wheels, builder) {
  const L = TRACK.length;
  const specs = [
    { offset: 0, model: locomotive(), layout: LOCO_WHEELS },
    { offset: -9.6, model: coach(C.red), layout: COACH_WHEELS },
    { offset: -18.8, model: coach(C.blue), layout: COACH_WHEELS },
  ];
  const cars = specs.map((spec, i) => {
    const group = new Group();
    scene.add(group);
    const rig = createRig(spec.model, kit, { duration: 1.2, seed: 31 + i });
    group.add(rig.group);
    return { ...spec, group, rig, wheels: wheels.attach(group, spec.layout, TRAIN_WHEEL_R), x: 0, z: 0, heading: 0 };
  });

  const PUFFS = 70;
  // toy steam: little white round plates tumbling out of the chimney
  const steamMaterial = new MeshStandardNodeMaterial({ color: 0xf4efe6, roughness: 0.24 });
  steamMaterial.emissive.setRGB(0.07, 0.06, 0.05);
  const disc = roundGeometry(16, 0.1);
  disc.scale(1.5, 0.62, 1.5);
  const knob = studGeometry(12, true);
  knob.scale(1.35, 1.35, 1.35);
  knob.translate(0, 0.31, 0);
  const steam = new InstancedMesh(mergeGeometries([{ geometry: disc }, { geometry: knob }]), steamMaterial, PUFFS);
  steam.castShadow = true;
  steam.frustumCulled = false;
  scene.add(steam);
  const zero = new Matrix4().makeScale(0, 0, 0);
  const puffs = Array.from({ length: PUFFS }, () => ({ life: 0, max: 1, p: new Vector3(), v: new Vector3(), size: 1, turn: new Euler() }));
  for (let i = 0; i < PUFFS; i++) steam.setMatrixAt(i, zero);
  const rng = mulberry32(808);

  // run: how far to the next stop. stroll: seconds left of dawdling before it sets off properly.
  const state = { s: STATION_S, run: 0, speed: 0, dwell: 6, born: null, stroll: 0, toot: false, spin: 0, puffAt: 0, puffTimer: 0, chuff: 0 };
  const events = []; // 'whistle' | 'chuff' this frame

  const a = [0, 0, 0, 0], b = [0, 0, 0, 0];
  function pose(c) {
    TRACK.at(state.s + c.offset + 2.6, a);
    TRACK.at(state.s + c.offset - 2.6, b);
    c.x = (a[0] + b[0]) / 2;
    c.z = (a[1] + b[1]) / 2;
    c.heading = Math.atan2(a[0] - b[0], a[1] - b[1]);
    c.group.position.set(c.x, 0, c.z);
    c.group.rotation.y = c.heading;
  }
  cars.forEach(pose);

  const m = new Matrix4(), q = new Quaternion(), s = new Vector3();
  function emit() {
    const loco = cars[0];
    const p = puffs[state.puffAt];
    state.puffAt = (state.puffAt + 1) % PUFFS;
    p.p.set(loco.x + Math.sin(loco.heading) * 2.7, 6.9, loco.z + Math.cos(loco.heading) * 2.7);
    p.p.x += rng.range(-0.35, 0.35);
    p.p.z += rng.range(-0.35, 0.35);
    p.v.set(rng.range(-1.1, 1.4), rng.range(1.7, 4.2), rng.range(-1.1, 1.2));
    p.max = p.life = rng.range(1.2, 2.9);
    p.size = rng.range(0.32, 0.66);
    p.turn.set(rng.range(-3, 3), rng.range(-3, 3), rng.range(-3, 3));
  }

  function update(dt, time, ready, onAppear) {
    events.length = 0;
    if (state.toot) { state.toot = false; events.push('whistle'); }
    if (state.born === null) {
      if (cars.every((c) => ready(c.x, c.z, state.s + c.offset))) {
        state.born = time;
        cars.forEach((c, i) => c.rig.build(time + i * 0.7));
        onAppear?.(cars);
      } else {
        for (const c of cars) c.wheels.set(0, 0, false);
      }
    } else if (time - state.born > 3.2) {
      if (state.dwell > 0) {
        state.dwell -= dt;
        state.speed = 0;
        if (state.dwell <= 0) { state.dwell = 0; state.run = L; events.push('whistle'); }
      } else {
        // brake to a stop at the platform
        state.stroll = Math.max(0, state.stroll - dt);
        const top = state.stroll > 0 ? STROLL : VMAX;
        state.speed = Math.min(top, Math.sqrt(2 * 2.6 * state.run) + 0.35, state.speed + 2.2 * dt);
        const step = Math.min(state.run, state.speed * dt);
        state.s += step;
        state.run -= step;
        if (state.run <= 0.001) Object.assign(state, { s: STATION_S, run: 0, speed: 0, dwell: 9 });
      }
      // keep rails appearing just ahead of the engine
      if (builder) {
        builder.requestTrack(state.s + 8, time);
        builder.requestTrack(state.s + 20, time);
      }
      cars.forEach(pose);
    }
    state.spin += (state.speed * dt) / TRAIN_WHEEL_R;
    if (state.born !== null) {
      for (const c of cars) c.wheels.set(state.spin, 0, time - state.born > 0.6);
      // chuffs and steam
      state.chuff += (state.speed * dt) / (TRAIN_WHEEL_R * Math.PI);
      if (state.chuff > 1) { state.chuff -= 1; events.push('chuff'); emit(); }
      state.puffTimer -= dt;
      if (state.puffTimer <= 0 && time - state.born > 2) {
        state.puffTimer = state.speed > 1 ? rng.range(0.11, 0.24) : rng.range(0.5, 1.2);
        emit();
      }
    }
    for (let i = 0; i < PUFFS; i++) {
      const p = puffs[i];
      if (p.life <= 0) { steam.setMatrixAt(i, zero); continue; }
      p.life -= dt;
      p.v.multiplyScalar(Math.exp(-0.7 * dt));
      p.p.addScaledVector(p.v, dt);
      const u = 1 - p.life / p.max;
      const size = p.size * Math.min(1, u * 5 + 0.35) * (1 - Math.pow(u, 3));
      p.turn.x += dt * 1.8;
      p.turn.z += dt * 1.2;
      steam.setMatrixAt(i, m.compose(p.p, q.setFromEuler(p.turn), s.setScalar(Math.max(0, size) * (1 + u * 0.35))));
    }
    steam.instanceMatrix.needsUpdate = true;
  }

  function circles(list) {
    if (state.born === null) return;
    for (const c of cars) {
      for (const a2 of [2.4, -2.4]) list.push({ x: c.x + Math.sin(c.heading) * a2, z: c.z + Math.cos(c.heading) * a2, r: 2.2 });
    }
  }

  function reset(s = STATION_S, dwell = 6) {
    const run = (((STATION_S - s) % L) + L) % L;
    Object.assign(state, { s, run, speed: 0, dwell, born: null, stroll: 0, toot: false });
    for (const c of cars) { c.rig.clear(); c.wheels.set(0, 0, false); }
    cars.forEach(pose);
    for (const p of puffs) p.life = 0;
  }

  // already built and under way at distance s along the loop
  function roll(s, speed, time, stroll = 0) {
    reset(s, 0);
    Object.assign(state, { born: time - 10, speed, stroll });
    for (const c of cars) c.rig.build();
  }

  function setOff() {
    if (state.stroll <= 0) return;
    state.stroll = 0;
    state.toot = true;
  }

  return { state, cars, update, circles, reset, roll, setOff, events, get loco() { return cars[0]; } };
}
