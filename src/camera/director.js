// The cinematic tour: six shots, each of which sets the town up and lets part of it assemble on camera.
import { Vector3 } from 'three/webgpu';
import { ROAD_LOOP } from '../world/layout.js';
import { STATION_S } from '../actors/train.js';
import { easeInOut, lerp, sat, smooth } from '../core/math.js';

const v = (x, y, z) => new Vector3(x, y, z);

// smooth path through key points (Catmull-Rom), u in 0..1
function spline(points) {
  return (u, out) => {
    const n = points.length - 1;
    const s = sat(u) * n;
    const i = Math.min(n - 1, Math.floor(s));
    const t = s - i;
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(n, i + 2)];
    const t2 = t * t, t3 = t2 * t;
    for (const k of ['x', 'y', 'z']) {
      out[k] = 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
    }
    return out;
  };
}

// everything near a point except the named builds
const around = (x, z, r, except = []) => (s) => !except.includes(s.name) && Math.hypot(s.bounds.x - x, s.bounds.z - z) < r;

export const SHOTS = [
  {
    name: 'first-bricks',
    title: 'A house builds itself',
    duration: 10,
    lens: { deep: 0.75, near: 1, far: 1, tilt: 1 },
    shadow: 34,
    exposure: 0.78,
    setup(w) {
      w.prebuild((s) => s.kind === 'ground' && Math.hypot(s.bounds.x + 14, s.bounds.z - 18) < 70);
      w.prebuild(around(-14, 18, 52, ['I', 'J', 'bush1', 'hydrant0', 'lamp1', 'flowers8']));
      w.car.park(-19.4, 44, Math.PI);
    },
    // the first bricks are already in the air on frame one
    script: [[0, (w) => w.start('I', 0.75)], [3.4, (w) => w.start('J')], [4.9, (w) => w.start('hydrant0')], [5.4, (w) => w.start('flowers8')], [5.9, (w) => w.start('lamp1')], [6.3, (w) => w.start('bush1')]],
    position: spline([v(-23.5, 4.6, 26.5), v(-24.5, 6.2, 22), v(-27.5, 8.8, 15), v(-31, 12.5, 9)]),
    target: spline([v(-11, 2.0, 20.5), v(-10.5, 4.2, 20.5), v(-10, 5, 22), v(-9, 4.5, 24)]),
    fov: [32, 36],
    focus: (w) => w.camera.position.distanceTo(w.point.set(-12.5, 4, 20.5)),
  },
  {
    name: 'main-street',
    title: 'Down the lake road',
    duration: 10,
    lens: { deep: 1.5, near: 0.9, far: 1, tilt: 0.85 },
    shadow: 52,
    setup(w) {
      w.prebuild((s) => s.kind === 'ground' && Math.hypot(s.bounds.x + 20, s.bounds.z - 30) < 46);
      w.prebuild(around(-22, 36, 16));
      w.car.drivePath(ROAD_LOOP, 10, 0, 2.65);
      w.traffic.reset({ oncomingOnly: true });
    },
    focuses: (w) => [{ x: w.car.state.x, z: w.car.state.z - 8, scale: 0.95 }],
    chase: true,
    fov: [38, 38],
    position(u, out, w) {
      const c = w.car.state;
      const e = easeInOut(u);
      const side = lerp(-5.2, 2.8, e), back = lerp(13, 19, e), up = lerp(3.6, 8.4, e);
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      return out.set(c.x - fx * back - fz * side, c.y + up, c.z - fz * back + fx * side);
    },
    target(u, out, w) {
      const c = w.car.state;
      return out.set(c.x + Math.sin(c.heading) * 7, c.y + 3, c.z + Math.cos(c.heading) * 7);
    },
    focus: (w) => w.camera.position.distanceTo(w.car.root.position) + 1,
  },
  {
    name: 'park',
    title: 'The park fills with trees',
    duration: 10,
    lens: { deep: 1.0, near: 1, far: 1, tilt: 1 },
    shadow: 44,
    setup(w) {
      const later = ['tree0', 'tree1', 'tree2', 'tree3', 'tree4', 'fountain', 'bench2', 'bench3', 'flowers4', 'flowers5', 'flowers6', 'flowers7', 'M', 'N'];
      w.prebuild((s) => s.kind === 'ground' && Math.hypot(s.bounds.x - 14, s.bounds.z - 26) < 58);
      w.prebuild(around(14, 20, 50, later));
      w.car.park(-19.4, 60, Math.PI);
    },
    script: [
      [0.3, (w) => w.start('fountain')], [1.1, (w) => w.start('tree0')], [1.7, (w) => w.start('tree1')], [2.4, (w) => w.start('M')],
      [3.0, (w) => w.start('tree3')], [3.4, (w) => w.start('flowers4')], [3.9, (w) => w.start('tree2')], [4.3, (w) => w.start('bench2')],
      [4.7, (w) => w.start('tree4')], [5.0, (w) => w.start('N')], [5.4, (w) => w.start('flowers5')], [5.8, (w) => w.start('bench3')],
      [6.2, (w) => w.start('flowers6')], [6.6, (w) => w.start('flowers7')],
    ],
    position: spline([v(23, 11.5, 49), v(20, 14, 49), v(17, 16.5, 48.5), v(14.5, 19, 47.5)]),
    target: spline([v(13, 3, 25), v(14, 3, 24), v(14.5, 3, 23), v(15, 3, 22)]),
    fov: [34, 34],
    focus: (w) => w.camera.position.distanceTo(w.point.set(14.5, 3, 25)),
  },
  {
    name: 'station',
    title: 'The train pulls in',
    duration: 10,
    lens: { deep: 1.2, near: 0.9, far: 1, tilt: 0.9 },
    shadow: 60,
    setup(w) {
      w.prebuild((s) => s.kind === 'ground' && Math.hypot(s.bounds.x - 8, s.bounds.z + 54) < 66);
      w.prebuild((s) => s.kind === 'track' && s.bounds.x < 2 && s.bounds.z < -40);
      const skip = ['station', 'platform', 'bench4', 'bench5', 'lamp4', 'lamp6', 'lamp8'].concat(w.names((s) => s.kind === 'track' || (s.kind === 'tree' && s.bounds.z < -65)));
      w.prebuild(around(8, -52, 58, skip));
      w.train.reset(STATION_S - 58, 0);
      w.car.park(-19.4, -2, Math.PI);
    },
    script: [
      [0.2, (w) => w.start('platform')], [0.8, (w) => w.start('station')], [5.6, (w) => w.start('lamp4')], [5.9, (w) => w.start('lamp6')],
      [6.2, (w) => w.start('bench4')], [6.5, (w) => w.start('bench5')], [6.8, (w) => w.start('lamp8')],
    ],
    position: spline([v(-19, 4.2, -75), v(-19, 7, -78), v(-17, 14, -82), v(-13, 23, -87)]),
    target: spline([v(6, 4, -57), v(8, 4, -55), v(10, 3, -53), v(12, 2, -50)]),
    fov: [36, 40],
    focus: (w) => w.camera.position.distanceTo(w.point.set(9, 4, -57)),
  },
  {
    name: 'harbour',
    title: 'Pier, lighthouse and boats',
    duration: 10,
    lens: { deep: 1.15, near: 1, far: 0.95, tilt: 0.9 },
    shadow: 52,
    setup(w) {
      w.prebuild((s) => s.kind === 'ground' && Math.hypot(s.bounds.x + 52, s.bounds.z - 6) < 72);
      w.prebuild((s) => s.kind === 'track' && s.bounds.x < -40);
      w.prebuild(around(-46, 6, 60, ['pier', 'lighthouse'].concat(w.names((s) => s.kind === 'track'))));
      w.car.park(-19.4, 20, Math.PI);
    },
    script: [[0.3, (w) => w.start('pier')], [2.4, (w) => w.start('lighthouse')]],
    position: spline([v(-31, 8.5, 33), v(-36, 6.8, 24), v(-41, 5.6, 15), v(-44, 6.5, 9)]),
    target: spline([v(-56, 1.5, 4), v(-57, 2.5, -4), v(-58, 4, -12), v(-59, 7, -22)]),
    fov: [38, 34],
    focus: (w, u) => w.camera.position.distanceTo(w.point.set(lerp(-52, -58, smooth(0, 1, u)), 2, lerp(2, -14, smooth(0.2, 1, u)))),
  },
  {
    name: 'reveal',
    title: 'The whole table',
    duration: 10,
    lens: { deep: 1.6, near: 0.8, far: 0.9, tilt: 1 },
    shadow: 115,
    setup(w) {
      w.prebuild(around(-14, 14, 26));
      w.prebuild((s) => s.kind === 'ground' && Math.hypot(s.bounds.x + 10, s.bounds.z - 8) < 42);
      w.car.drivePath(ROAD_LOOP, 18, 8, 2.4);
      w.train.reset(STATION_S, 4);
    },
    // a ring of building that sweeps outwards from the middle of town
    wave: { x: 0, z: 0, from: 20, to: 128, start: 0.2, end: 7.2 },
    position: spline([v(-34, 9, 40), v(-52, 30, 66), v(-66, 58, 94), v(-70, 80, 118)]),
    target: spline([v(-8, 3, 8), v(-5, 2, 4), v(-2, 0, 0), v(0, -4, 0)]),
    fov: [36, 40],
    focus: (w) => w.camera.position.distanceTo(w.point.set(-4, 2, 4)),
  },
];

export function createDirector(world) {
  const { camera, post, lights } = world;
  const position = v(0, 0, 0), target = v(0, 0, 0);
  const state = { active: false, index: 0, t: 0, cursor: 0, loop: true };

  function enter(index) {
    state.index = ((index % SHOTS.length) + SHOTS.length) % SHOTS.length;
    state.t = 0;
    state.cursor = 0;
    const shot = SHOTS[state.index];
    world.clear();
    shot.setup(world);
    world.pools.flush();
    update(0);
  }

  function start(index = 0) {
    state.active = true;
    enter(index);
  }

  function stop() {
    state.active = false;
  }

  function update(dt) {
    const shot = SHOTS[state.index];
    state.t += dt;
    const u = sat(state.t / shot.duration);
    const script = shot.script ?? [];
    while (state.cursor < script.length && script[state.cursor][0] <= state.t) script[state.cursor++][1](world);

    // staged building
    let focuses = shot.focuses ? shot.focuses(world) : null;
    if (shot.wave) {
      const w = shot.wave;
      const radius = lerp(w.from, w.to, sat((state.t - w.start) / (w.end - w.start)));
      world.builder.rate = 4;
      world.startRing(w.x, w.z, radius, 5);
    } else world.builder.rate = 1;
    world.focuses = focuses;

    const e = shot.chase ? u : easeInOut(u) * 0.7 + u * 0.3;
    shot.position(e, position, world);
    shot.target(e, target, world);
    camera.position.copy(position);
    camera.lookAt(target);
    // narrow screens get a wider lens so the subject still fits
    const portrait = sat((1.3 - camera.aspect) / 0.85);
    const fov = lerp(shot.fov[0], shot.fov[1], u) + portrait * 24;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();

    post.lens.focus.value = shot.focus(world, u);
    post.lens.exposure.value = shot.exposure ?? 1;
    for (const [k, val] of Object.entries(shot.lens)) post.lens[k].value = val;
    lights.follow(world.point.copy(target), shot.shadow);

    if (state.loop && state.t >= shot.duration) enter(state.index + 1);
  }

  return {
    start, stop, update, enter, state,
    next() { enter(state.index + 1); },
    get active() { return state.active; },
    get shot() { return SHOTS[state.index]; },
  };
}
