// Ties the town, the actors, the cameras and the sound together and advances them one step at a time.
import { Scene, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { fitRenderer } from './render/renderer.js';
import { createLights } from './render/lights.js';
import { createEnvironment } from './render/room.js';
import { createTable } from './render/table.js';
import { createPost } from './render/post.js';
import { simTime } from './render/materials.js';
import { GroundMap, BOUNDS, T, TRACK, lakeField } from './world/layout.js';
import { GROUND_TILE } from './world/ground.js';
import { createTown, looseBricks, KINDS } from './world/town.js';
import { createPools, STUD_LAYER } from './build/pools.js';
import { Builder, IDLE, DONE } from './build/builder.js';
import { createWheels } from './actors/wheels.js';
import { createCar, SPAWN } from './actors/car.js';
import { createTraffic } from './actors/traffic.js';
import { createTrain, STATION_S } from './actors/train.js';
import { createBoats } from './actors/boats.js';
import { createPeople } from './actors/people.js';
import { createChase } from './camera/chase.js';
import { createDirector } from './camera/director.js';
import { clamp, damp, sat } from './core/math.js';

const TILES_X = (BOUNDS.x1 - BOUNDS.x0) / GROUND_TILE;
// what is already standing in the very first frame, and what is about to arrive in front of you
const OPENING_LATER = ['I', 'C', 'B', 'flowers8', 'lamp1', 'hydrant0', 'bush1', 'tree1'];
// [seconds after the first frame, build, seconds it already had]
const OPENING_SCRIPT = [[0, 'I', 1.7], [1.3, 'hydrant0', 0], [2.0, 'lamp1', 0], [2.4, 'B', 0]];
// where the train is when you arrive: on the north-west bend, in sight of the start, headed for the station
const TRAIN_ENTRY = 105;

export function createGame({ renderer, quality, params, audio }) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 16 / 9, 0.8, 1500);
  createEnvironment(renderer, scene);
  const lights = createLights(scene, quality);
  createTable(scene);

  const map = new GroundMap();
  const town = createTown(map);
  const loose = looseBricks();
  const pools = createPools(scene, town, loose, quality);
  const builder = new Builder(town, pools, loose);
  camera.layers.enable(STUD_LAYER);
  lights.sun.shadow.camera.layers.enable(STUD_LAYER);
  // one shadow map per frame, however many views get rendered
  lights.sun.shadow.autoUpdate = false;
  pools.mirror?.getVirtualCamera(camera).layers.disable(STUD_LAYER);
  const post = createPost(renderer, scene, camera, quality);

  const kit = { geometry: pools.geometry, material: pools.material };
  const wheels = createWheels(scene);
  const car = createCar(scene, kit, wheels, map);
  const traffic = createTraffic(scene, kit, wheels);
  const train = createTrain(scene, kit, wheels, builder);
  const boats = createBoats(scene, kit);
  const people = createPeople(scene);
  const chase = createChase(camera);

  const state = { time: 0, opening: 0, openingCursor: 0, mode: 'drive', horn: 0, rattle: 0, hello: 0, completeStep: 0, timeScale: 1, free: null };
  const point = new Vector3();
  const focus = new Vector3();

  // ---- helpers the director uses ----------------------------------------------
  const world = {
    camera, post, lights, builder, pools, car, train, traffic, boats, people, point,
    focuses: null,
    prebuild: (test) => builder.prebuildWhere(test),
    rollTrain: (s, speed) => train.roll(s, speed, state.time),
    names: (test) => town.structures.filter(test).map((s) => s.name),
    start(name, head = 0) {
      const s = town.byName.get(name);
      if (s) builder.start(s, state.time - head);
    },
    startRing(x, z, radius, perFrame) {
      let n = 0;
      for (const s of town.structures) {
        if (s.state !== IDLE) continue;
        if (Math.hypot(s.bounds.x - x, s.bounds.z - z) > radius) continue;
        builder.start(s, state.time);
        if (++n >= perFrame) break;
      }
    },
    clear() {
      builder.reset();
      traffic.reset();
      train.reset();
      boats.reset();
      people.reset();
      car.reset();
      car.build();
      state.openingCursor = OPENING_SCRIPT.length;
    },
  };
  const director = createDirector(world);

  // ---- is the ground (or the thing something stands on) there yet? ----------------
  const tileDone = (x, z) => {
    const i = Math.floor((x - BOUNDS.x0) / GROUND_TILE), j = Math.floor((z - BOUNDS.z0) / GROUND_TILE);
    if (i < 0 || j < 0 || i >= TILES_X) return true;
    const tile = town.structures[j * TILES_X + i];
    return !tile || tile.kind !== 'ground' || tile.state === DONE;
  };
  const done = (name) => town.byName.get(name)?.state === DONE;
  const personReady = (x, z, y) => tileDone(x, z) && (y > 1 ? done('platform') : true) && (x < -33 && y > 0.5 ? done('pier') : true);

  // ---- sound ----------------------------------------------------------------------
  const right = new Vector3(), forward = new Vector3();
  function hear(x, y, z, reach = 22) {
    point.set(x, y, z).sub(camera.position);
    const d = point.length();
    const gain = 1 / (1 + Math.pow(Math.max(0, d - 10) / reach, 2));
    const pan = clamp(point.dot(right) / (d || 1), -1, 1) * 0.75;
    return { gain, pan, d };
  }
  const recent = [];
  builder.on('land', ({ s, land, index }) => {
    const h = hear(land.x, land.y, land.z, s.kind === 'ground' ? 16 : 26);
    const quiet = s.kind === 'ground' ? 0.32 : s.kind === 'track' ? 0.4 : s.kind === 'prop' ? 0.6 : 1;
    const gain = h.gain * quiet * 0.75;
    if (gain < 0.035) return;
    while (recent.length && recent[0] < state.time - 1) recent.shift();
    const cap = s.kind === 'house' || s.kind === 'big' ? 30 : 17;
    if (recent.length >= cap || (recent.length && state.time - recent[recent.length - 1] < 0.028)) return;
    recent.push(state.time);
    audio.play('click', { size: Math.min(24, land.size), gain: +gain.toFixed(3), pan: +h.pan.toFixed(2), rise: +(index / s.lands.length).toFixed(2) });
  });
  builder.on('start', (s) => {
    if (s.kind !== 'house' && s.kind !== 'big') return;
    const h = hear(s.bounds.x, 6, s.bounds.z, 30);
    if (h.gain > 0.1) audio.play('whoosh', { gain: +(h.gain * 0.5).toFixed(2), pan: +h.pan.toFixed(2) });
  });
  builder.on('done', (s) => {
    if (s.start < -100 || (s.kind !== 'house' && s.kind !== 'big')) return;
    const h = hear(s.bounds.x, 6, s.bounds.z, 34);
    if (h.gain > 0.08) audio.play('complete', { gain: +(h.gain * 0.9).toFixed(2), pan: +h.pan.toFixed(2), step: state.completeStep++ });
  });

  const appearSound = (x, z) => {
    const h = hear(x, 3, z, 24);
    if (h.gain < 0.08) return;
    for (let i = 0; i < 9; i++) audio.play('click', { size: 3 + (i % 4), gain: +(h.gain * 0.5).toFixed(2), pan: +h.pan.toFixed(2), rise: i / 9 }, i * 0.11);
  };

  // ---- lifecycle ----------------------------------------------------------------------
  function restart({ everything = false } = {}) {
    world.clear();
    car.park(SPAWN.x, SPAWN.z, SPAWN.heading);
    chase.snap();
    state.openingCursor = 0;
    state.opening = 0;
    if (everything) builder.prebuildWhere(() => true);
    else {
      builder.prebuildWhere((s) => s.kind === 'ground' && Math.hypot(s.bounds.x + 24, s.bounds.z - 4) < 58);
      builder.prebuildWhere((s) => !OPENING_LATER.includes(s.name) && s.kind !== 'ground' && Math.hypot(s.bounds.x + 24, s.bounds.z - 14) < 31);
    }
    // the train dawdles until you first touch the throttle (or half a minute), then runs for good
    for (let d = TRAIN_ENTRY - 26; d <= TRAIN_ENTRY + 22; d += 6) builder.prebuildTrack(d);
    train.roll(TRAIN_ENTRY, 1.6, state.time, 30);
    pools.flush();
  }

  function setMode(mode) {
    if (state.mode === mode) return;
    state.mode = mode;
    if (mode === 'cinematic') director.start(0);
    else {
      director.stop();
      builder.rate = 1;
      restart();
    }
  }

  function resize(width, height, ratio = null) {
    const r = fitRenderer(renderer, quality, width, height, ratio);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    post.resize(width * r, height * r);
  }

  const circles = [];
  const idle = { throttle: 0, steer: 0, brake: false };
  const noLook = { consumeLook: () => [0, 0], look: { dragging: false } };

  function simulate(dt, input) {
    state.time += dt;
    simTime.value = state.time;
    const t = state.time;
    camera.updateMatrixWorld();
    right.setFromMatrixColumn(camera.matrixWorld, 0);

    circles.length = 0;
    traffic.circles(circles);
    train.circles(circles);

    const driving = state.mode === 'drive' && !state.free;
    let controls = idle;
    if (driving) {
      controls = input ? input.read() : idle;
      if (controls.throttle) train.setOff();
      // physics in small steps so walls hold at any frame rate
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      for (let i = 0; i < steps; i++) {
        car.drive(dt / steps, controls, builder.colliders, circles);
        for (const hit of car.hits) audio.play('bump', { gain: +sat(hit / 18).toFixed(2) });
      }
    } else if (director.active) car.autoStep(dt);
    else car.follow(dt, car.state.x, car.state.z, car.state.heading, 0);

    // the opening: the street assembles itself before you touch anything
    if (driving) {
      state.opening += dt;
      while (state.openingCursor < OPENING_SCRIPT.length && OPENING_SCRIPT[state.openingCursor][0] <= state.opening) {
        const [, name, head] = OPENING_SCRIPT[state.openingCursor++];
        world.start(name, head);
      }
    }

    const c = car.state;
    traffic.update(dt, t, c, tileDone, (v) => appearSound(v.x, v.z));
    train.update(dt, t, (x, z, s) => tileDone(x, z) && builder.trackReady(s), () => appearSound(train.loco.x, train.loco.z));
    boats.update(dt, t, tileDone, (b) => appearSound(b.x, b.z));
    people.update(dt, t, c, personReady, (p) => {
      const h = hear(p.px, p.y + 2, p.pz, 16);
      if (h.gain > 0.2) audio.play('click', { size: 3, gain: +(h.gain * 0.4).toFixed(2), pan: +h.pan.toFixed(2), rise: 0.8 }, 0.5);
    });

    // cameras
    if (state.free) {
      const f = state.free;
      camera.position.set(f.position[0], f.position[1], f.position[2]);
      focus.set(f.target[0], f.target[1], f.target[2]);
      camera.lookAt(focus);
      if (camera.fov !== f.fov) { camera.fov = f.fov; camera.updateProjectionMatrix(); }
      post.lens.focus.value = f.focus ?? camera.position.distanceTo(focus);
      post.lens.exposure.value = 1;
      for (const k of ['deep', 'near', 'far', 'tilt']) post.lens[k].value = f.lens?.[k] ?? 1;
      lights.follow(focus, f.shadow);
    } else if (director.active) {
      director.update(dt);
      focus.set(0, 0, 0);
    } else {
      const target = chase.update(dt, c, input ?? noLook, builder.colliders);
      focus.copy(target);
      post.lens.focus.value = damp(post.lens.focus.value, camera.position.distanceTo(car.root.position) + 1.5, 8, dt);
      post.lens.deep.value = 2.3;
      post.lens.exposure.value = 1;
      post.lens.near.value = 0.9;
      post.lens.far.value = 1;
      post.lens.tilt.value = 0.9;
      lights.follow(point.set(c.x + Math.sin(c.heading) * 14, 0, c.z + Math.cos(c.heading) * 14));
    }
    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);

    // build ahead of whatever we are looking at
    const flat = Math.hypot(forward.x, forward.z) || 1;
    const view = { x: camera.position.x, z: camera.position.z, dx: forward.x / flat, dz: forward.z / flat };
    if (director.active) {
      builder.enabled = !!world.focuses;
      builder.update(t, world.focuses ?? [], view, []);
    } else if (state.free) {
      builder.enabled = state.free.build !== false;
      builder.update(t, [{ x: focus.x, z: focus.z }], view, []);
    } else {
      builder.enabled = true;
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      const lead = clamp(c.speed, 0, 25);
      builder.update(t, [
        { x: c.x + fx * lead * 0.5, z: c.z + fz * lead * 0.5 },
        { x: c.x + fx * (18 + lead), z: c.z + fz * (18 + lead), scale: 0.7 },
      ], view, [c, { x: c.x + fx * 7, z: c.z + fz * 7 }]);
    }
    pools.updateLOD(camera);

    // sound beds
    for (const e of train.events) {
      const h = hear(train.loco.x, 5, train.loco.z, 40);
      if (h.gain > 0.05) audio.play(e, { gain: +(h.gain * (e === 'whistle' ? 0.9 : 0.5)).toFixed(2), pan: +h.pan.toFixed(2) });
    }
    state.hello -= dt;
    if (driving && state.hello <= 0) {
      const p = people.people.find((q) => q.born !== null && q.wave > 0.5 && Math.hypot(q.px - c.x, q.pz - c.z) < 11);
      if (p) { audio.play('hello', { gain: 0.5, note: 72 + (p.i % 8) }); state.hello = 3.5; }
    }
    if (driving && c.surface !== T.ROAD && c.surface !== T.PATH && c.surface !== -1 && Math.abs(c.speed) > 3) {
      state.rattle -= dt * Math.abs(c.speed);
      if (state.rattle <= 0) { state.rattle = 1.6; audio.play('click', { size: 1, gain: 0.09, rise: 0.2 }); }
    }
    audio.update(t);
    const lake = sat(1.9 - lakeField(camera.position.x, camera.position.z));
    state.soundTick = (state.soundTick ?? 0) - dt;
    if (state.soundTick <= 0) {
      state.soundTick = 0.1;
      const motor = driving || director.active;
      const near = director.active ? hear(c.x, 2, c.z, 18).gain : 1;
      audio.play('engine', { speed: +sat(Math.abs(c.speed) / 25).toFixed(2), load: +Math.abs(controls.throttle).toFixed(2), on: motor ? +near.toFixed(2) : 0 });
      audio.play('lake', { near: +lake.toFixed(2) });
    }
  }

  // put the train on the move, this far from its stop (used by the fixed motion shot)
  function rollTrain(offset) {
    train.roll(STATION_S + offset, 8, state.time);
  }

  function render() {
    lights.sun.shadow.needsUpdate = true;
    post.render();
  }

  return {
    scene, camera, builder, town, pools, post, lights, car, traffic, train, boats, people, director, map, state, world, rollTrain,
    restart, setMode, resize, simulate, render, TRACK, KINDS,
  };
}
