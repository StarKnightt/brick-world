// A few town cars going round the loop. They stop for you, and get out of the way when you tail them.
import { Group } from 'three/webgpu';
import { createRig } from './rig.js';
import { townCar, CAR_WHEELS, WHEEL_R } from './vehicles.js';
import { ROAD_LOOP } from '../world/layout.js';
import { C } from '../bricks/colors.js';
import { damp } from '../core/math.js';

const LANE = 2.65; // half the gap between oncoming cars, which are 5.1 wide

export function createTraffic(scene, kit, wheels) {
  const L = ROAD_LOOP.length;
  const specs = [
    { s: 0.2 * L, dir: -1, color: C.blue },
    { s: 0.68 * L, dir: 1, color: C.yellow, van: true },
    { s: 0.43 * L, dir: -1, color: C.green },
    { s: 0.91 * L, dir: -1, color: C.white, van: true, roof: C.red },
  ];
  const out = [0, 0, 0, 0];
  const cars = specs.map((spec, i) => {
    const group = new Group();
    scene.add(group);
    const rig = createRig(townCar(spec.color, { van: spec.van, roof: spec.roof ?? C.white }), kit, { duration: 1.3, seed: 21 + i });
    group.add(rig.group);
    return { ...spec, start: spec.s, group, rig, wheels: wheels.attach(group, CAR_WHEELS, WHEEL_R), speed: 0, spin: 0, x: 0, z: 0, heading: 0, born: null };
  });

  function pose(c) {
    ROAD_LOOP.at(c.s, out);
    const hx = out[2] * c.dir, hz = out[3] * c.dir;
    c.x = out[0] - hz * LANE;
    c.z = out[1] + hx * LANE;
    c.heading = Math.atan2(hx, hz);
    c.group.position.set(c.x, 0, c.z);
    c.group.rotation.y = c.heading;
  }
  cars.forEach(pose);

  function update(dt, time, player, ready, onAppear) {
    for (const c of cars) {
      if (c.born === null) {
        if (c.hidden || !ready(c.x, c.z)) { c.wheels.set(0, 0, false); continue; }
        c.born = time;
        c.rig.build(time);
        onAppear?.(c);
      }
      const hx = Math.sin(c.heading), hz = Math.cos(c.heading);
      const blocked = (x, z, reach) => {
        const dx = x - c.x, dz = z - c.z;
        const ahead = dx * hx + dz * hz;
        const side = Math.abs(dx * hz - dz * hx);
        return ahead > 0 && ahead < reach && side < 3.9;
      };
      let target = time - c.born > c.rig.duration + 0.8 ? 8.5 : 0;
      // someone coming up behind: hurry on so they can see the town
      if (target && player && player.speed > 4) {
        const dx = player.x - c.x, dz = player.z - c.z;
        const behind = -(dx * hx + dz * hz);
        const same = Math.sin(player.heading) * hx + Math.cos(player.heading) * hz;
        if (behind > 0 && behind < 26 && same > 0.6 && Math.abs(dx * hz - dz * hx) < 6) target = Math.min(19, player.speed + 4);
      }
      // following you, hang well back so it never sits between you and the camera; otherwise stop for you
      if (player) {
        const same = Math.sin(player.heading) * hx + Math.cos(player.heading) * hz > 0.6;
        if (same && blocked(player.x, player.z, 31)) target = Math.min(target, Math.max(0, player.speed - 3));
        else if (!same && blocked(player.x, player.z, 12)) target = 0;
      }
      for (const o of cars) if (o !== c && o.born !== null && blocked(o.x, o.z, 11)) target = 0;
      c.speed = damp(c.speed, target, target ? 1.4 : 5, dt);
      c.s += c.dir * c.speed * dt;
      c.spin += (c.speed * dt) / WHEEL_R;
      pose(c);
      c.wheels.set(c.spin, 0, !c.away);
    }
  }

  function circles(list) {
    for (const c of cars) {
      if (c.born === null) continue;
      for (const a of [1.7, -1.7]) list.push({ x: c.x + Math.sin(c.heading) * a, z: c.z + Math.cos(c.heading) * a, r: 2 });
    }
  }

  // take the cars out of a still shot, or put them back, without rebuilding them
  function show(visible) {
    for (const c of cars) {
      c.away = !visible;
      c.group.visible = visible;
      c.wheels.set(c.spin, 0, visible && c.born !== null);
    }
  }

  function reset({ oncomingOnly = false } = {}) {
    for (const c of cars) {
      c.s = c.start; c.born = null; c.speed = 0;
      c.away = false;
      c.group.visible = true;
      c.hidden = oncomingOnly && c.dir > 0;
      c.rig.clear();
      pose(c);
      c.wheels.set(0, 0, false);
    }
  }

  return { cars, update, circles, reset, show };
}
