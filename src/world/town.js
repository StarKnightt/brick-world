// Places every build in the town and compiles it into records.
import { compile, Model, C, BRICK, PLATE } from '../bricks/model.js';
import { mulberry32 } from '../core/rng.js';
import { BOUNDS, TABLE, T, TRACK, ROAD_LOOP, CROSS_STREET } from './layout.js';
import { GROUND_TILE, groundTile, trackPiece } from './ground.js';
import { house, cafe, clockTower, station, platform } from './houses.js';
import { plateTree, pine, flowers, bush, rocks, reeds } from './nature.js';
import { lampPost, bench, mailbox, hydrant, fence, fountain, pier, lighthouse, windmill, sign } from './props.js';

export const CHUNK = 48;
export const CHUNKS_X = Math.ceil((TABLE.x1 - TABLE.x0) / CHUNK);
export const CHUNKS_Z = Math.ceil((TABLE.z1 - TABLE.z0) / CHUNK);
export function chunkOf(x, z) {
  const i = Math.max(0, Math.min(CHUNKS_X - 1, Math.floor((x - TABLE.x0) / CHUNK)));
  const j = Math.max(0, Math.min(CHUNKS_Z - 1, Math.floor((z - TABLE.z0) / CHUNK)));
  return j * CHUNKS_X + i;
}

// how each kind of build arrives: duration, drop height, drop time, trigger radius
export const KINDS = {
  ground: { duration: 0.55, fall: [2.5, 4.5], fallTime: [0.3, 0.4], radius: 66, slots: 0 },
  track: { duration: 0.7, fall: [3, 5], fallTime: [0.32, 0.42], radius: 58, slots: 0 },
  house: { duration: 4.2, fall: [6, 11], fallTime: [0.44, 0.58], radius: 50, slots: 1 },
  big: { duration: 6.0, fall: [7, 13], fallTime: [0.46, 0.6], radius: 56, slots: 1 },
  tree: { duration: 1.1, fall: [5, 9], fallTime: [0.4, 0.52], radius: 48, slots: 0 },
  prop: { duration: 0.6, fall: [4, 7], fallTime: [0.36, 0.48], radius: 44, slots: 0 },
};

const FACE = { south: 0, east: 1, north: 2, west: 3 };

export function createTown(map) {
  const rng = mulberry32(20261207);
  const specs = [];
  const add = (name, kind, model, x, z, o = {}) => {
    specs.push({ name, kind, model, at: { x, y: o.y ?? 0, z, turn: o.turn ?? 0 }, duration: o.duration, prio: o.prio });
  };

  // ---- houses and landmarks -------------------------------------------------
  const houseAt = (name, x, z, face, spec) => {
    const m = house(mulberry32(name.charCodeAt(0) * 313 + 7), spec);
    add(name, 'house', m, x, z, { turn: FACE[face] });
    const w = face === 'east' || face === 'west' ? spec.D ?? 8 : spec.W ?? 10;
    const d = face === 'east' || face === 'west' ? spec.W ?? 10 : spec.D ?? 8;
    map.clearStuds(x - w / 2 + 1, z - d / 2 + 1, x + w / 2 - 1, z + d / 2 - 1);
  };
  houseAt('A', -9, -16, 'west', { W: 10, courses: 6, wall: C.white, roof: C.red, doorColor: C.blue, shutters: C.blue });
  houseAt('B', -9, -5, 'west', { W: 10, courses: 8, wall: C.red, roof: C.darkGrey, doorColor: C.white, accent: { courses: [0, 4], color: C.white } });
  houseAt('C', 3, -5, 'south', { W: 10, courses: 6, wall: C.yellow, roof: C.blue, doorColor: C.red, shutters: C.white });
  houseAt('D', 17, -5, 'south', { W: 10, courses: 8, wall: C.mediumBlue, roof: C.darkRed, doorColor: C.white, accent: { courses: [4], color: C.white }, awning: C.red });
  houseAt('F', 3, -17, 'north', { W: 10, courses: 6, wall: C.tan, roof: C.darkGreen, doorColor: C.darkRed, shutters: C.darkGreen });
  houseAt('G', 16, -17, 'north', { W: 8, courses: 6, wall: C.nougat, roof: C.darkGrey, doorColor: C.darkBlue, doorAt: -3 });
  houseAt('I', -9, 20, 'west', { W: 8, courses: 6, wall: C.yellow, roof: C.darkRed, doorColor: C.darkGreen, shutters: C.green, doorAt: -3 });
  houseAt('J', -9, 30, 'west', { W: 8, courses: 6, wall: C.sandBlue, roof: C.darkGrey, doorColor: C.red, shutters: C.white, doorAt: -3 });
  houseAt('K', 1, 21, 'north', { W: 8, courses: 6, wall: C.white, roof: C.darkBlue, doorColor: C.yellow, doorAt: 1 });
  houseAt('L', 31, 21, 'north', { W: 10, courses: 6, wall: C.red, roof: C.darkGrey, doorColor: C.white, shutters: C.white });
  houseAt('M', 1, 30, 'south', { W: 8, courses: 5, wall: C.lightYellow, roof: C.red, doorColor: C.blue, doorAt: 1 });
  houseAt('N', 31, 30, 'south', { W: 10, courses: 8, wall: C.tan, roof: C.darkRed, doorColor: C.darkGreen, accent: { courses: [0, 4], color: C.darkRed } });
  houseAt('O', 60, -14, 'west', { W: 10, courses: 6, wall: C.white, roof: C.darkGreen, doorColor: C.red, shutters: C.red });
  houseAt('P', 60, 22, 'west', { W: 10, courses: 6, wall: C.mediumBlue, roof: C.darkGrey, doorColor: C.white });
  houseAt('Q', -4, 54, 'north', { W: 10, courses: 5, wall: C.nougat, roof: C.darkBlue, doorColor: C.white, shutters: C.white });
  houseAt('R', 30, 54, 'north', { W: 8, courses: 5, wall: C.red, roof: C.darkTan, doorColor: C.white, doorAt: -3 });

  add('cafe', 'house', cafe(mulberry32(51)), 32, -5, { turn: 0 });
  map.clearStuds(28, -8, 36, -2);
  add('tower', 'big', clockTower(mulberry32(52)), 31, -17, { turn: 2 });
  map.clearStuds(28, -20, 34, -14);
  add('station', 'big', station(mulberry32(53)), 13, -48);
  map.clearStuds(0, -51, 26, -45);
  add('platform', 'big', platform(mulberry32(54)), 13, -56.5, { duration: 3.5 });
  add('lighthouse', 'big', lighthouse(mulberry32(55)), -59, -33, { duration: 4.5 });
  add('windmill', 'big', windmill(mulberry32(56)), 83, -34, { turn: 3, duration: 4.5 });
  map.clearStuds(80, -37, 86, -31);
  add('pier', 'house', pier(mulberry32(57)), -31, -3, { duration: 2.6 });
  add('fountain', 'house', fountain(), 14.5, 24.5, { duration: 1.8, y: 0 });

  // ---- track ----------------------------------------------------------------
  const pieces = Math.round(TRACK.length / 10);
  const len = TRACK.length / pieces;
  for (let i = 0; i < pieces; i++) {
    const s0 = i * len;
    const m = trackPiece(map, s0, s0 + len);
    add(`track${i}`, 'track', m, 0, 0);
    specs[specs.length - 1].trackS = [s0, s0 + len];
  }

  // ---- trees ----------------------------------------------------------------
  let nt = 0;
  const tree = (x, z, kind = 'green', size = 1) => {
    const m = kind === 'pine' ? pine(mulberry32(900 + nt), { size }) : plateTree(mulberry32(900 + nt), { kind, size });
    add(`tree${nt++}`, 'tree', m, x, z);
  };
  // park
  tree(8.5, 18.5, 'green', 1.1); tree(20.5, 18.5, 'fresh'); tree(8.5, 31.5, 'blossom'); tree(21, 31.5, 'green', 1.2); tree(19, 28.5, 'autumn', 0.8);
  // between the lake and the west road
  tree(-32.5, 40.5, 'green', 1.15); tree(-33.5, 29, 'fresh', 0.75); tree(-32, -22, 'autumn', 0.9); tree(-33, -30, 'pine'); tree(-31.5, 53, 'green');
  tree(-39, 49, 'pine', 1.2); tree(-45, 55, 'green'); tree(-34, -45, 'pine'); tree(-42, -53, 'green', 1.2); tree(-52, 54, 'pine');
  // village corners
  tree(-9.5, 7 - 17.5, 'fresh', 0.7); tree(10, -17, 'green', 0.8); tree(24.5, -17, 'fresh', 0.75); tree(23.5, 20, 'green', 0.75);
  tree(-12, -44.5, 'green', 1.2); tree(-9, -55, 'pine'); tree(36, -46, 'fresh'); tree(42, -53, 'green', 1.15); tree(49, -45, 'autumn');
  tree(58, -30, 'green'); tree(63, -25, 'pine', 1.2); tree(61, -2, 'blossom', 0.9); tree(63, 7, 'green', 1.2); tree(58, 36, 'autumn');
  tree(63, 45, 'green'); tree(46, 55, 'fresh', 0.9); tree(-18, 55, 'green', 1.1); tree(10, 55, 'autumn', 0.9); tree(18, 54, 'pine'); tree(55, 54, 'pine', 1.1);
  // woods outside the railway
  const woods = mulberry32(777);
  const clump = (x0, z0, x1, z1, n, kinds) => {
    const placed = [];
    for (let tries = 0; placed.length < n && tries < n * 12; tries++) {
      const x = Math.round(woods.range(x0, x1)) + 0.5, z = Math.round(woods.range(z0, z1)) + 0.5;
      if (TRACK.distance(x, z) < 8 || map.at(x, z) === T.WATER) continue;
      if (placed.some(([a, b]) => Math.hypot(a - x, b - z) < 6.5)) continue;
      placed.push([x, z]);
      tree(x, z, woods.pick(kinds), woods.range(0.75, 1.3));
    }
  };
  clump(-92, -77, -30, -68, 9, ['pine', 'pine', 'green', 'deep']);
  clump(-22, -77, 56, -70, 11, ['pine', 'green', 'pine', 'fresh']);
  clump(66, -77, 92, -52, 7, ['pine', 'deep', 'pine']);
  clump(78, -20, 93, 66, 14, ['pine', 'pine', 'green', 'autumn']);
  clump(-20, 70, 70, 77, 10, ['green', 'fresh', 'pine', 'autumn']);
  clump(-93, 52, -48, 76, 8, ['pine', 'deep', 'green']);
  clump(-93, -62, -84, 40, 7, ['pine', 'deep']);

  // ---- flowers, bushes, rocks, reeds -----------------------------------------
  let nf = 0;
  const patch = (x, z, o) => add(`flowers${nf++}`, 'prop', flowers(mulberry32(1200 + nf), o), x, z);
  for (const [x, z] of [
    [-31, 33], [-31, 21], [-32, 9], [-31, -13], [10, 17], [19, 22], [10, 28], [18, 33], [-14.5, 15.5],
    [10, -12], [24, -3], [25, -11], [-3, -17], [-14, -22], [36, -39], [-6, -40], [56, -6], [57, 12], [66, 30],
    [4, 52], [22, 56], [40, 52], [-26, 58], [-26, -42], [57, -40], [12, 66], [44, -70],
  ]) patch(x, z, { spread: 1.8, count: 9 });
  let nb = 0;
  for (const [x, z] of [[-3, 26], [-3, 17], [8, -10], [-2.5, -11], [24, 33], [37, 14 + 3], [55, -22], [56, 2], [14, -54 + 18], [-31, 47], [-31, -36], [37, 33], [-13, 50], [20, 50], [66, -8]]) {
    add(`bush${nb}`, 'prop', bush(mulberry32(1500 + nb)), x, z);
    nb++;
  }
  // rocks and reeds around the lake shore
  const shore = mulberry32(4242);
  let nr = 0;
  for (let a = 0; a < Math.PI * 2; a += 0.17) {
    const dx = Math.cos(a), dz = Math.sin(a);
    // march out from the lake centre to the water's edge
    let r = 8;
    while (r < 70 && map.at(-63 + dx * r, -1 + dz * r * 1.7) === T.WATER) r += 1;
    const x = -63 + dx * r, z = -1 + dz * r * 1.7;
    if (TRACK.distance(x, z) < 5 || x > -31 || Math.abs(z + 3) < 7) continue;
    const roll = shore();
    if (roll < 0.35) add(`rocks${nr}`, 'prop', rocks(mulberry32(1700 + nr), { count: shore.int(2, 5) }), Math.round(x), Math.round(z));
    else if (roll < 0.62) add(`reeds${nr}`, 'prop', reeds(mulberry32(1900 + nr)), x - dx * 2, z - dz * 2);
    nr++;
  }

  // ---- street furniture -------------------------------------------------------
  let nl = 0;
  const lamp = (x, z) => add(`lamp${nl++}`, 'prop', lampPost(), x, z);
  for (const z of [36, 20, -3]) lamp(-28, z); // none north of the pier: the lake-road camera swings through there
  lamp(-16, -18);
  for (const x of [-10, 8, 26]) { lamp(x, -36); lamp(x, 36); }
  for (const z of [-14, 24]) lamp(40, z);
  for (const x of [-10, 22]) lamp(x, 2);
  add('bench0', 'prop', bench(), -31.5, 25, { turn: 3 });
  add('bench1', 'prop', bench(), -31.5, -14.5, { turn: 3 });
  add('bench2', 'prop', bench(), 11, 20.5, { turn: 1 });
  add('bench3', 'prop', bench(), 18.5, 24, { turn: 3 });
  add('bench4', 'prop', bench(), 1, -40, { turn: 0, y: 0.4 });
  add('bench5', 'prop', bench(), 25, -40, { turn: 0, y: 0.4 });
  add('mail0', 'prop', mailbox(), -16, 11 - 11);
  add('mail1', 'prop', mailbox(), 23, -36);
  add('hydrant0', 'prop', hydrant(), -16, 15.5);
  add('hydrant1', 'prop', hydrant(), 38, -5);
  add('sign0', 'prop', sign(rng, C.blue), -28, 3);
  add('sign1', 'prop', sign(rng, C.red), 40, 3);
  let nfc = 0;
  const rail = (x, z, length, turn, color = C.white) => add(`fence${nfc++}`, 'prop', fence(mulberry32(60 + nfc), length, color), x, z, { turn });
  rail(-3, -0.2, 3.2, 0); rail(9, -0.2, 3.2, 0); rail(-14, 34.4, 9.6, 0); rail(-4, 34.4, 3.2, 0);
  rail(54.5, -8, 6.4, 3, C.brown); rail(54.5, 33, 6.4, 3, C.brown); rail(-12, 49.8, 3.2, 0, C.brown); rail(4, 49.8, 12.8, 0, C.brown);

  // ---- ground tiles first in the list so everything can depend on them ----------
  const tilesX = (BOUNDS.x1 - BOUNDS.x0) / GROUND_TILE, tilesZ = (BOUNDS.z1 - BOUNDS.z0) / GROUND_TILE;
  const ground = [];
  for (let j = 0; j < tilesZ; j++) {
    for (let i = 0; i < tilesX; i++) {
      ground.push({ name: `ground${i}_${j}`, kind: 'ground', model: groundTile(map, i, j), at: { x: 0, y: 0, z: 0, turn: 0 } });
    }
  }

  const all = [...ground, ...specs];
  const structures = all.map((spec, id) => {
    const kind = KINDS[spec.kind];
    const data = compile(spec.model, spec.at, { duration: spec.duration ?? kind.duration, fall: kind.fall, fallTime: kind.fallTime }, id + 1, chunkOf);
    const lists = new Map();
    for (const [key, list] of data.lists) lists.set(key, new Float32Array(list));
    return {
      id, name: spec.name, kind: spec.kind, radius: kind.radius, slots: kind.slots,
      lists, temp: new Float32Array(data.temp), lands: data.lands, end: data.end,
      colliders: data.colliders, bounds: data.bounds, trackS: spec.trackS ?? null,
      tiles: [], state: 0, start: 0,
    };
  });

  // every build waits for the ground under it
  for (const s of structures) {
    if (s.kind === 'ground') continue;
    const { min, max } = s.bounds;
    const i0 = Math.max(0, Math.floor((min[0] + 0.5 - BOUNDS.x0) / GROUND_TILE));
    const i1 = Math.min(tilesX - 1, Math.floor((max[0] - 0.5 - BOUNDS.x0) / GROUND_TILE));
    const j0 = Math.max(0, Math.floor((min[2] + 0.5 - BOUNDS.z0) / GROUND_TILE));
    const j1 = Math.min(tilesZ - 1, Math.floor((max[2] - 0.5 - BOUNDS.z0) / GROUND_TILE));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) s.tiles.push(j * tilesX + i);
  }

  const byName = new Map(structures.map((s) => [s.name, s]));
  return { structures, byName, map };
}

// Loose bricks heaped on the table around the baseplates, and the box they came out of.
export function looseBricks() {
  const rng = mulberry32(99);
  const m = new Model();
  const colors = [C.red, C.red, C.yellow, C.yellow, C.blue, C.blue, C.green, C.white, C.tan, C.darkGrey, C.lightGrey, C.orange];
  const sizes = [[1, 1], [1, 2], [1, 2], [2, 2], [2, 3], [2, 4], [2, 4], [1, 4], [1, 6]];
  const yaw = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
  const mul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const half = Math.SQRT1_2;
  const studs = [];

  const loose = (x, z, y = TABLE.y, pose = null) => {
    const [w, d] = rng.pick(sizes);
    const color = rng.pick(colors);
    const h = rng.chance(0.28) ? PLATE : BRICK;
    const a = rng() * Math.PI * 2;
    const p = pose ?? (rng() < 0.7 ? 'flat' : rng() < 0.6 ? 'side' : 'flip');
    let q = yaw(a), height = h;
    if (p === 'side') { q = mul(q, [half, 0, 0, half]); height = d; }
    if (p === 'flip') q = mul(q, [1, 0, 0, 0]);
    m.box(x - w / 2, y + height / 2 - h / 2, z - d / 2, w, h, d, color, { quat: q, studs: false, silent: true });
    // studs follow the brick's own rotation
    for (let i = 0; i < w; i++) {
      for (let j = 0; j < d; j++) {
        const local = [i + 0.5 - w / 2, h / 2, j + 0.5 - d / 2];
        const [qx, qy, qz, qw] = q;
        const tx = 2 * (qy * local[2] - qz * local[1]), ty = 2 * (qz * local[0] - qx * local[2]), tz = 2 * (qx * local[1] - qy * local[0]);
        const rx = local[0] + qw * tx + (qy * tz - qz * ty);
        const ry = local[1] + qw * ty + (qz * tx - qx * tz);
        const rz = local[2] + qw * tz + (qx * ty - qy * tx);
        studs.push([x + rx, y + height / 2 + ry, z + rz, color, q]);
      }
    }
  };

  // heaps and strays in a ring outside the town
  for (let i = 0; i < 520; i++) {
    const side = rng.int(0, 3);
    let x, z;
    const out = 3 + Math.pow(rng(), 1.7) * 34;
    if (side === 0) { x = BOUNDS.x0 - out; z = rng.range(BOUNDS.z0 - 20, BOUNDS.z1 + 20); }
    else if (side === 1) { x = BOUNDS.x1 + out; z = rng.range(BOUNDS.z0 - 20, BOUNDS.z1 + 20); }
    else if (side === 2) { z = BOUNDS.z0 - out; x = rng.range(BOUNDS.x0, BOUNDS.x1); }
    else { z = BOUNDS.z1 + out; x = rng.range(BOUNDS.x0, BOUNDS.x1); }
    loose(x, z);
  }
  for (const [hx, hz] of [[-112, -48], [108, 58], [-40, -96], [58, 98], [-108, 70], [110, -70]]) {
    for (let i = 0; i < 70; i++) {
      const r = Math.pow(rng(), 0.8) * 9;
      const a = rng() * Math.PI * 2;
      const lift = Math.max(0, 1 - r / 9) * rng() * 4.5;
      loose(hx + Math.cos(a) * r, hz + Math.sin(a) * r, TABLE.y + lift, lift > 1 ? rng.pick(['flat', 'side', 'flip']) : null);
    }
  }
  // the open box
  const bx = -118, bz = -92, W = 42, D = 30, H = 14;
  const card = (x, y, z, w, h, d, color) => m.box(x, y, z, w, h, d, color, { studs: false, silent: true, rough: 0.55 });
  card(bx, TABLE.y, bz, W, 0.8, D, C.darkBlue);
  card(bx, TABLE.y, bz, W, H, 0.8, C.blue);
  card(bx, TABLE.y, bz + D - 0.8, W, H, 0.8, C.blue);
  card(bx, TABLE.y, bz, 0.8, H, D, C.blue);
  card(bx + W - 0.8, TABLE.y, bz, 0.8, H, D, C.blue);
  card(bx - 0.1, TABLE.y + H * 0.55, bz - 0.1, W + 0.2, 2.2, D + 0.2, C.yellow);
  for (let i = 0; i < 220; i++) loose(bx + rng.range(3, W - 3), bz + rng.range(3, D - 3), TABLE.y + rng.range(6, 12));
  for (let i = 0; i < 60; i++) loose(bx + W + rng.range(1, 14), bz + D * 0.5 + rng.range(-9, 14));

  const data = compile(m, { x: 0, y: 0, z: 0 }, { duration: 0.001, fall: [0, 0], fallTime: [0.001, 0.001] }, 5, chunkOf);
  const extra = new Map();
  for (const [sx, sy, sz, color, q] of studs) {
    const key = `${chunkOf(sx, sz)}|stud`;
    if (!extra.has(key)) extra.set(key, []);
    extra.get(key).push(sx, sy, sz, 0, q[0], q[1], q[2], q[3], 0, 0, 0, 0, color.r, color.g, color.b, 0.24, 0, 1e9, 0.001, rng());
  }
  const lists = new Map();
  for (const key of new Set([...data.lists.keys(), ...extra.keys()])) {
    lists.set(key, new Float32Array([...(data.lists.get(key) ?? []), ...(extra.get(key) ?? [])]));
  }
  return { lists, boxColliders: [[bx, bz, bx + W, bz + D]] };
}

export { ROAD_LOOP, CROSS_STREET };
