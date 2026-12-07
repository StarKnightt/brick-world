// The player's car: friendly arcade handling, soft suspension, bumps off buildings, stays dry.
import { Group } from 'three/webgpu';
import { createRig } from './rig.js';
import { playerCar, CAR_WHEELS, WHEEL_R } from './vehicles.js';
import { createDriver } from './people.js';
import { T, TABLE } from '../world/layout.js';
import { clamp, damp } from '../core/math.js';

export const SPAWN = { x: -19.6, z: 27, heading: Math.PI };

const HARD = new Set([T.ROAD, T.WALK, T.PATH, T.PLAZA]);

export function createCar(scene, kit, wheels, map) {
  const root = new Group();
  const body = new Group();
  root.add(body);
  scene.add(root);
  const rig = createRig(playerCar(), kit, { duration: 1.7, seed: 11 });
  body.add(rig.group);
  const driver = createDriver(body);
  const wheelSet = wheels.attach(root, CAR_WHEELS, WHEEL_R);

  const state = {
    x: SPAWN.x, z: SPAWN.z, y: 0, heading: SPAWN.heading, speed: 0,
    vx: 0, vz: 0, steer: 0, spin: 0, pitch: 0, roll: 0, bounce: 0, bounceV: 0,
    surface: T.ROAD, slip: 0, throttle: 0,
  };
  const hits = []; // impacts this frame, for sound

  function reset() {
    Object.assign(state, { x: SPAWN.x, z: SPAWN.z, y: 0, heading: SPAWN.heading, speed: 0, vx: 0, vz: 0, steer: 0, pitch: 0, roll: 0 });
    place(0);
  }

  const wet = (x, z) => map.at(x, z) === T.WATER;
  function inWater(x, z, heading) {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    for (const [a, s] of [[3.4, 1.8], [3.4, -1.8], [-3.4, 1.8], [-3.4, -1.8], [0, 0]]) {
      if (wet(x + fx * a - fz * s, z + fz * a + fx * s)) return true;
    }
    return false;
  }

  function pushOut(px, pz, nx, nz, depth) {
    state.x += nx * depth;
    state.z += nz * depth;
    const vn = state.vx * nx + state.vz * nz;
    if (vn < 0) {
      state.vx -= nx * vn * 1.35;
      state.vz -= nz * vn * 1.35;
      state.speed = state.vx * Math.sin(state.heading) + state.vz * Math.cos(state.heading);
      if (-vn > 3.5) hits.push(-vn);
    }
  }

  function collide(boxes, circles) {
    const R = 2.15;
    for (const along of [1.9, -1.9]) {
      let cx = state.x + Math.sin(state.heading) * along;
      let cz = state.z + Math.cos(state.heading) * along;
      for (const b of boxes) {
        if (cx < b[0] - R || cx > b[2] + R || cz < b[1] - R || cz > b[3] + R) continue;
        const qx = clamp(cx, b[0], b[2]), qz = clamp(cz, b[1], b[3]);
        const dx = cx - qx, dz = cz - qz;
        const d = Math.hypot(dx, dz);
        if (d > 1e-4) {
          if (d < R) { pushOut(cx, cz, dx / d, dz / d, R - d); cx += (dx / d) * (R - d); cz += (dz / d) * (R - d); }
        } else {
          // centre is inside: leave through the nearest face
          const faces = [[cx - b[0], -1, 0], [b[2] - cx, 1, 0], [cz - b[1], 0, -1], [b[3] - cz, 0, 1]].sort((u, v) => u[0] - v[0]);
          const [dist, nx, nz] = faces[0];
          pushOut(cx, cz, nx, nz, Math.min(dist + R, 0.6));
        }
      }
      for (const c of circles) {
        const dx = cx - c.x, dz = cz - c.z;
        const d = Math.hypot(dx, dz);
        const min = R + c.r;
        if (d < min && d > 1e-4) pushOut(cx, cz, dx / d, dz / d, (min - d) * 0.8);
      }
    }
  }

  function drive(dt, input, boxes, circles) {
    hits.length = 0;
    const onHard = HARD.has(state.surface);
    const top = onHard ? 25 : state.surface === -1 ? 21 : 18;
    const { throttle, steer, brake } = input;
    state.throttle = throttle;
    if (brake) state.speed = damp(state.speed, 0, 5, dt);
    else if (throttle > 0.02) {
      if (state.speed < -0.5) state.speed += 36 * throttle * dt;
      else state.speed += 21 * throttle * Math.max(0, 1 - state.speed / top) * dt + (state.speed < 4 ? 4 * dt : 0);
    } else if (throttle < -0.02) {
      if (state.speed > 0.5) state.speed += 38 * throttle * dt;
      else state.speed = Math.max(-10, state.speed + 14 * throttle * dt);
    } else state.speed *= Math.exp(-0.75 * dt);
    if (throttle === 0 && Math.abs(state.speed) < 0.25) state.speed = 0;
    if (state.speed > top) state.speed = damp(state.speed, top, 2.5, dt);

    state.steer = damp(state.steer, steer, 11, dt);
    const pace = Math.abs(state.speed);
    const yaw = state.steer * Math.min(1, pace / 7) * (2.35 - 0.8 * Math.min(1, pace / 25)) * Math.sign(state.speed || 1);

    const before = { x: state.x, z: state.z, heading: state.heading };
    state.heading -= yaw * dt;
    const grip = onHard ? 9 : 6.5;
    state.vx = damp(state.vx, Math.sin(state.heading) * state.speed, grip, dt);
    state.vz = damp(state.vz, Math.cos(state.heading) * state.speed, grip, dt);
    state.slip = Math.abs(state.vx * Math.cos(state.heading) - state.vz * Math.sin(state.heading));
    state.x += state.vx * dt;
    state.z += state.vz * dt;
    collide(boxes, circles);
    state.x = clamp(state.x, TABLE.x0 + 5, TABLE.x1 - 5);
    state.z = clamp(state.z, TABLE.z0 + 5, TABLE.z1 - 5);
    if (inWater(state.x, state.z, state.heading) && !inWater(before.x, before.z, before.heading)) {
      state.x = before.x; state.z = before.z; state.heading = before.heading;
      state.speed *= -0.28;
      state.vx *= -0.28; state.vz *= -0.28;
      if (pace > 4) hits.push(pace * 0.5);
    }
    state.lastYaw = yaw;
    place(dt);
  }

  // kinematic placement, used by the cinematic director
  function follow(dt, x, z, heading, speed) {
    const yaw = dt > 0 ? -Math.atan2(Math.sin(heading - state.heading), Math.cos(heading - state.heading)) / dt : 0;
    state.steer = damp(state.steer, clamp(yaw * 0.8, -1, 1), 6, dt);
    state.lastYaw = yaw;
    Object.assign(state, { x, z, heading, speed, vx: Math.sin(heading) * speed, vz: Math.cos(heading) * speed });
    place(dt);
  }

  let previousSpeed = 0, clock = 0;
  function place(dt) {
    clock += dt;
    const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
    const h = (a, s) => map.height(state.x + fx * a - fz * s, state.z + fz * a + fx * s);
    const fl = h(2.15, -1.95), fr = h(2.15, 1.95), bl = h(-2.15, -1.95), br = h(-2.15, 1.95);
    const y = (fl + fr + bl + br) / 4;
    state.surface = map.at(state.x, state.z);
    const rate = dt > 0 ? 16 : 1e4;
    state.y = damp(state.y, y, rate, dt || 1);
    const slopePitch = Math.atan2((bl + br - fl - fr) / 2, 4.3);
    const slopeRoll = Math.atan2((fl + bl - fr - br) / 2, 3.9);
    const accel = dt > 0 ? (state.speed - previousSpeed) / dt : 0;
    previousSpeed = state.speed;
    state.pitch = damp(state.pitch, slopePitch - clamp(accel * 0.0032, -0.07, 0.07), 9, dt || 1);
    state.roll = damp(state.roll, -slopeRoll - clamp((state.lastYaw ?? 0) * state.speed * 0.0022, -0.1, 0.1), 7, dt || 1);
    // studs rattle underneath when off the road
    const rattle = !HARD.has(state.surface) && state.surface !== -1 ? Math.min(1, Math.abs(state.speed) / 14) : 0;
    const shake = rattle * Math.sin(clock * 61) * Math.sin(clock * 23) * 0.07;

    root.position.set(state.x, state.y, state.z);
    root.rotation.y = state.heading;
    body.position.y = shake + Math.sin(clock * 31) * 0.006 * (Math.abs(state.speed) < 0.5 ? 1 : 0);
    body.rotation.set(state.pitch, 0, state.roll);
    state.spin += (state.speed * dt) / WHEEL_R;
    wheelSet.set(state.spin, -state.steer * 0.5, rig.built);
  }

  function build(time) {
    rig.build(time);
    driver.show(true);
    place(0);
  }

  // scripted driving for the cinematic shots
  let auto = null;
  const out = [0, 0, 0, 0];
  function park(x, z, heading) {
    auto = null;
    Object.assign(state, { x, z, heading, speed: 0, vx: 0, vz: 0, steer: 0, pitch: 0, roll: 0, lastYaw: 0, y: map.height(x, z) });
    previousSpeed = 0;
    place(0);
  }
  function drivePath(path, speed, s = 0, lane = 2.4) {
    path.at(s, out);
    park(out[0] - out[3] * lane, out[1] + out[2] * lane, Math.atan2(out[2], out[3]));
    previousSpeed = state.speed = speed;
    auto = { path, speed, s, lane };
  }
  function autoStep(dt) {
    if (!auto) { follow(dt, state.x, state.z, state.heading, 0); return; }
    auto.s += auto.speed * dt;
    auto.path.at(auto.s, out);
    follow(dt, out[0] - out[3] * auto.lane, out[1] + out[2] * auto.lane, Math.atan2(out[2], out[3]), auto.speed);
  }

  return { state, root, rig, drive, follow, reset, build, hits, place, park, drivePath, autoStep };
}
