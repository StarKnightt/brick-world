// Third person, low over the table, easing round behind the car; lifts over walls in the way.
import { Vector3 } from 'three/webgpu';
import { clamp, damp, dampAngle } from '../core/math.js';

export function createChase(camera) {
  const target = new Vector3();
  const position = new Vector3();
  const state = { yaw: 0, orbit: 0, lift: 0, idle: 99, squeeze: 1, ready: false };

  function blocked(boxes, x, y, z) {
    if (y > 15) return false;
    for (const b of boxes) {
      if (x > b[0] - 1 && x < b[2] + 1 && z > b[1] - 1 && z < b[3] + 1 && (b[2] - b[0]) > 3) return true;
    }
    return false;
  }

  function update(dt, car, input, boxes) {
    const [dx, dy] = input.consumeLook();
    if (dx || dy || input.look.dragging) {
      state.orbit -= dx * 0.0065;
      state.lift = clamp(state.lift + dy * 0.0045, -0.5, 1.4);
      state.idle = 0;
    } else state.idle += dt;
    if (state.idle > 2.2 && Math.abs(car.speed) > 3) {
      state.orbit = dampAngle(state.orbit, 0, 1.6, dt);
      state.lift = damp(state.lift, 0, 1.2, dt);
    }

    const portrait = clamp((1.2 - camera.aspect) / 0.75, 0, 1);
    const fov = 34 + portrait * 20 + clamp(Math.abs(car.speed) / 25, 0, 1) * 4;
    const dist = 21 + portrait * 4;
    const height = 8.4 + portrait * 4 + state.lift * 12;

    if (!state.ready) { state.yaw = car.heading; state.ready = true; position.set(0, 0, 0); }
    state.yaw = dampAngle(state.yaw, car.heading, car.speed < -1 ? 0.6 : 3.2, dt);
    const yaw = state.yaw + state.orbit;
    const fx = Math.sin(yaw), fz = Math.cos(yaw);

    // walk out from the car until something solid is in the way
    let free = 1;
    for (let u = 0.3; u <= 1.001; u += 0.14) {
      const x = car.x - fx * dist * u, z = car.z - fz * dist * u;
      if (blocked(boxes, x, car.y + 3 + (height - 3) * u, z)) { free = Math.max(0.34, u - 0.2); break; }
    }
    state.squeeze = damp(state.squeeze, free, free < state.squeeze ? 7 : 2, dt);
    const d = dist * state.squeeze;
    const h = height + (1 - state.squeeze) * 11;

    const goalX = car.x - fx * d, goalY = car.y + h, goalZ = car.z - fz * d;
    if (position.lengthSq() === 0) position.set(goalX, goalY, goalZ);
    position.x = damp(position.x, goalX, 9, dt);
    position.y = damp(position.y, goalY, 5, dt);
    position.z = damp(position.z, goalZ, 9, dt);
    camera.position.copy(position);
    // look a little past the car so the road ahead (and what is building on it) fills the frame
    target.set(car.x + fx * 6.5, car.y + 3.2 - state.lift * 1.5, car.z + fz * 6.5);
    camera.lookAt(target);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = damp(camera.fov, fov, 4, dt);
      camera.updateProjectionMatrix();
    }
    return target;
  }

  return {
    update, target,
    snap() { state.ready = false; state.orbit = 0; state.lift = 0; state.squeeze = 1; },
  };
}
