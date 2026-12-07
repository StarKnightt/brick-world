// A model is a list of parts on the stud grid. compile() turns it into pool records: it orders the
// parts bottom-up for assembly, adds studs, and works out which studs get covered (and when).
import { NEVER, record } from './pool.js';
import { mulberry32 } from '../core/rng.js';
import { C } from './colors.js';

export const PLATE = 0.4;
export const BRICK = 1.2;
const GAP = 0.022; // half the seam between neighbouring bricks

const FACING = { s: 0, e: 1, n: 2, w: 3 };

export class Model {
  constructor() {
    this.parts = [];
    this.colliders = [];
    this.nextGroup = 1;
  }

  add(part) {
    part.seq = this.parts.length;
    this.parts.push(part);
    return part;
  }

  // parts that drop as one assembled piece (windows, doors, lamp heads)
  group(fn) {
    const id = this.nextGroup++;
    const from = this.parts.length;
    fn();
    for (let i = from; i < this.parts.length; i++) this.parts[i].group = id;
  }

  box(x, y, z, w, h, d, color, o = {}) {
    return this.add({ shape: 'box', x, y, z, w, h, d, color, studs: true, ...o });
  }
  brick(x, y, z, w, d, color, o) { return this.box(x, y, z, w, BRICK, d, color, o); }
  plate(x, y, z, w, d, color, o) { return this.box(x, y, z, w, PLATE, d, color, o); }
  tile(x, y, z, w, d, color, o) { return this.box(x, y, z, w, PLATE, d, color, { studs: false, ...o }); }

  // cx, cz = centre
  round(cx, y, cz, diameter, h, color, o = {}) {
    return this.add({ shape: 'round', x: cx - diameter / 2, y, z: cz - diameter / 2, w: diameter, h, d: diameter, color, studs: true, ...o });
  }
  cone(cx, y, cz, color, o = {}) {
    return this.add({ shape: 'cone', x: cx - 0.5, y, z: cz - 0.5, w: 1, h: BRICK, d: 1, color, studs: true, ...o });
  }
  // x,z = min corner of the footprint; w = studs along the ridge; facing = way the slope drops
  slope(x, y, z, w, facing, color, o = {}) {
    const alongX = facing === 's' || facing === 'n';
    return this.add({ shape: 'slope', x, y, z, w: alongX ? w : 2, h: BRICK, d: alongX ? 2 : w, span: w, facing, color, studs: true, ...o });
  }
  stud(cx, y, cz, color, o = {}) {
    return this.add({ shape: 'stud', x: cx - 0.5, y, z: cz - 0.5, w: 1, h: 0.21, d: 1, color, studs: false, ...o });
  }

  // A straight run of 1-wide wall, split into mixed brick lengths with staggered joints.
  // holes: [{ at, len, from, to }] in studs along the wall and course numbers.
  wall(rng, x, y, z, len, axis, courses, color, { holes = [], course0 = 0, accent = null } = {}) {
    for (let c = 0; c < courses; c++) {
      const cy = y + c * BRICK;
      const col = accent && accent.courses.includes(c + course0) ? accent.color : color;
      let a = 0;
      let first = true;
      while (a < len) {
        const hole = holes.find((h) => c >= h.from && c < h.to && a >= h.at && a < h.at + h.len);
        if (hole) { a = hole.at + hole.len; first = false; continue; }
        let n = first && c % 2 ? 1 : rng.pick([2, 2, 3, 4, 4]);
        first = false;
        n = Math.min(n, len - a);
        for (const h of holes) if (c >= h.from && c < h.to && h.at > a && h.at < a + n) n = h.at - a;
        if (axis === 'x') this.brick(x + a, cy, z, n, 1, col);
        else this.brick(x, cy, z + a, 1, n, col);
        a += n;
      }
    }
  }

  // collision footprint in model space
  solid(x0, z0, x1, z1) {
    this.colliders.push([x0, z0, x1, z1]);
  }
}

// rotate a model-space point by k quarter turns around +y
export function turn(x, z, k) {
  switch (((k % 4) + 4) % 4) {
    case 1: return [z, -x];
    case 2: return [-x, -z];
    case 3: return [-z, x];
    default: return [x, z];
  }
}

const yawQuat = (k) => {
  const a = (k * Math.PI) / 4;
  return [0, Math.sin(a), 0, Math.cos(a)];
};

// quaternion product a * b
export function quatMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

function studCentres(p) {
  const out = [];
  if (p.shape === 'box') {
    const nx = Math.round(p.w), nz = Math.round(p.d);
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) out.push([p.x + i + 0.5, p.z + j + 0.5]);
    }
  } else if (p.shape === 'round') {
    const r = p.w / 2, cx = p.x + r, cz = p.z + r;
    if (p.w <= 1) out.push([cx, cz]);
    else {
      const n = Math.floor(p.w);
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const px = cx - n / 2 + i + 0.5, pz = cz - n / 2 + j + 0.5;
          if (Math.hypot(px - cx, pz - cz) <= r - 0.28) out.push([px, pz]);
        }
      }
    }
  } else if (p.shape === 'cone') {
    out.push([p.x + 0.5, p.z + 0.5]);
  } else if (p.shape === 'slope') {
    for (let i = 0; i < p.span; i++) {
      if (p.facing === 's') out.push([p.x + i + 0.5, p.z + 0.5]);
      else if (p.facing === 'n') out.push([p.x + i + 0.5, p.z + 1.5]);
      else if (p.facing === 'e') out.push([p.x + 0.5, p.z + i + 0.5]);
      else out.push([p.x + 1.5, p.z + i + 0.5]);
    }
  }
  return out;
}

function covers(p, px, pz, py) {
  if (py < p.y || py > p.y + p.h) return false;
  if (p.shape === 'stud') return false;
  if (p.shape === 'round') return Math.hypot(px - (p.x + p.w / 2), pz - (p.z + p.d / 2)) < p.w / 2 - 0.1;
  if (p.shape === 'slope') {
    // only the high (studded) half of a slope covers what is below its top
    if (!(px > p.x && px < p.x + p.w && pz > p.z && pz < p.z + p.d)) return false;
    return true;
  }
  return px > p.x && px < p.x + p.w && pz > p.z && pz < p.z + p.d;
}

// Turn a model into records placed in the world.
//   at: { x, y, z, turn }   timing: { duration, fall: [lo, hi], fallTime: [lo, hi] }
// Returns { lists: Map<"shape", number[]>, temp: number[], lands: [{t,size,x,y,z}], end, colliders, bounds }
export function compile(model, at, timing, seed = 1, chunkOf = () => 0) {
  const rng = mulberry32(seed * 7919 + 17);
  const { x: ox = 0, y: oy = 0, z: oz = 0, turn: k = 0 } = at;
  const { duration = 3, fall = [6, 10], fallTime = [0.42, 0.55] } = timing;

  const order = [...model.parts].sort((a, b) => {
    const la = a.layer ?? Math.round(a.y * 5), lb = b.layer ?? Math.round(b.y * 5);
    return la - lb || a.seq - b.seq;
  });

  // one slot per part or group
  const slots = new Map();
  let slotCount = 0;
  for (const p of order) {
    if (p.group) {
      if (!slots.has(p.group)) slots.set(p.group, { index: slotCount++ });
      p.slot = slots.get(p.group);
    } else p.slot = { index: slotCount++ };
  }
  const step = duration / Math.max(1, slotCount);
  for (const p of order) {
    const s = p.slot;
    if (s.delay === undefined) {
      // pieces arrive faster as the build gets going
      const u = s.index / Math.max(1, slotCount - 1);
      s.delay = duration * (u * 0.55 + 0.45 * (1 - Math.pow(1 - u, 1.6))) + rng() * step * 0.5;
      s.dur = rng.range(...fallTime);
      s.drop = rng.range(...fall);
      s.seed = rng();
    }
    p.delay = s.delay; p.dur = s.dur; p.drop = s.drop; p.seed = s.seed;
  }

  // levels for the coverage test
  const levels = new Map();
  for (const p of model.parts) {
    const from = Math.floor(p.y / 0.2), to = Math.ceil((p.y + p.h) / 0.2);
    for (let l = from; l <= to; l++) {
      if (!levels.has(l)) levels.set(l, []);
      levels.get(l).push(p);
    }
  }

  const lists = new Map();
  const temp = [];
  const lands = [];
  let end = 0;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const push = (shape, chunk, data) => {
    const key = `${chunk}|${shape}`;
    let list = lists.get(key);
    if (!list) lists.set(key, (list = []));
    record(list, data);
  };

  for (const p of order) {
    const cx = p.x + p.w / 2, cz = p.z + p.d / 2, cy = p.y + p.h / 2;
    const [rx, rz] = turn(cx, cz, k);
    const wx = ox + rx, wy = oy + cy, wz = oz + rz;
    const odd = k % 2 !== 0;
    const chunk = chunkOf(wx, wz);
    const common = {
      x: wx, y: wy, z: wz,
      drop: p.drop, color: p.color, rough: p.rough ?? 0.24, emissive: p.emissive ?? 0,
      spawn: p.delay, dur: p.dur, seed: p.seed,
    };
    const shape = p.water ? 'water' : p.shape;
    // a tilted part keeps its own tilt inside a turned model; an upright one just swaps width and depth
    const q = p.quat ? quatMul(yawQuat(k), p.quat) : null;
    const swap = odd && !p.quat;
    if (p.shape === 'box') {
      push(shape, chunk, {
        ...common, q,
        sx: (swap ? p.d : p.w) - GAP * 2, sy: p.h - 0.006, sz: (swap ? p.w : p.d) - GAP * 2,
      });
    } else if (p.shape === 'round') {
      push(shape, chunk, { ...common, q, sx: p.w - GAP * 2, sy: p.h - 0.006, sz: p.w - GAP * 2 });
    } else if (p.shape === 'cone') {
      push(shape, chunk, common);
    } else if (p.shape === 'slope') {
      push(shape, chunk, { ...common, q: yawQuat(FACING[p.facing] + k), sx: p.span - GAP * 2 });
    } else if (p.shape === 'stud') {
      push('stud', chunk, { ...common, y: oy + p.y, q, sx: 0, sy: 0, sz: 0 });
    }

    const landT = p.delay + p.dur;
    end = Math.max(end, landT);
    if (!p.silent) lands.push({ t: landT, size: p.w * p.d, x: wx, y: wy, z: wz });
    min[0] = Math.min(min[0], wx - p.w / 2); max[0] = Math.max(max[0], wx + p.w / 2);
    min[1] = Math.min(min[1], wy - p.h / 2); max[1] = Math.max(max[1], wy + p.h / 2);
    min[2] = Math.min(min[2], wz - p.d / 2); max[2] = Math.max(max[2], wz + p.d / 2);

    if (!p.studs) continue;
    const top = p.y + p.h;
    const bucket = levels.get(Math.floor((top + 0.1) / 0.2)) ?? [];
    for (const [sx, sz] of studCentres(p)) {
      if (p.skipStud && p.skipStud(sx, sz)) continue;
      let cover = null;
      for (const q of bucket) {
        if (q !== p && covers(q, sx, sz, top + 0.1)) {
          if (!cover || q.delay < cover.delay) cover = q;
        }
      }
      const [tx, tz] = turn(sx, sz, k);
      const rec = {
        x: ox + tx, y: oy + top - 0.004, z: oz + tz,
        sx: ox + tx - wx, sy: oy + top - 0.004 - wy, sz: oz + tz - wz,
        drop: p.drop, color: p.color, rough: p.rough ?? 0.24, emissive: p.emissive ?? 0,
        spawn: p.delay, dur: p.dur, seed: p.seed,
      };
      if (!cover) {
        push(p.water ? 'waterStud' : 'stud', chunkOf(rec.x, rec.z), rec);
      } else {
        const hide = cover.delay + cover.dur * 0.9;
        if (hide > landT + 0.03) record(temp, { ...rec, hide });
      }
    }
  }

  lands.sort((a, b) => a.t - b.t);
  const colliders = model.colliders.map(([x0, z0, x1, z1]) => {
    const [ax, az] = turn(x0, z0, k), [bx, bz] = turn(x1, z1, k);
    return [ox + Math.min(ax, bx), oz + Math.min(az, bz), ox + Math.max(ax, bx), oz + Math.max(az, bz)];
  });
  return {
    lists, temp, lands, end, colliders,
    bounds: { min, max, x: (min[0] + max[0]) / 2, z: (min[2] + max[2]) / 2, r: Math.hypot(max[0] - min[0], max[2] - min[2]) / 2 },
  };
}

export { C };
