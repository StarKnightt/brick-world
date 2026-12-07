// Baseplates, roads, pavements, the lake and the rails, cut into pieces that snap in one by one.
import { Model, PLATE, C } from '../bricks/model.js';
import { BOUNDS, T, ROAD_LOOP, CROSS_STREET, TRACK, lakeField } from './layout.js';
import { fbm2, mulberry32 } from '../core/rng.js';

export const GROUND_TILE = 16;

const yawQ = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];

// colour class per cell: patches of different greens, deeper blue further from shore, and so on
function look(map, x, z) {
  const t = map.at(x, z);
  const cx = x + 0.5, cz = z + 0.5;
  switch (t) {
    case T.GRASS: {
      const f = fbm2(cx * 0.085 + 31.7, cz * 0.085 + 5.1, 3);
      if (f > 0.55) return { t, color: C.brightGreen, max: 4 };
      if (f < 0.3) return { t, color: C.darkGreen, max: 4 };
      if (fbm2(cx * 0.19, cz * 0.19, 2) > 0.57) return { t, color: C.olive, max: 2 };
      return { t, color: C.green, max: 8 };
    }
    case T.LAWN: return { t, color: fbm2(cx * 0.3, cz * 0.3, 2) > 0.45 ? C.brightGreen : C.green, max: 4 };
    case T.ROAD: return { t, color: C.asphalt, max: 4 };
    case T.WALK: return { t, color: C.lightGrey, max: 2 };
    case T.SAND: return { t, color: fbm2(cx * 0.4, cz * 0.4, 2) > 0.56 ? C.darkTan : C.tan, max: 4 };
    case T.PATH: return { t, color: C.tan, max: 2 };
    case T.BED: return { t, color: fbm2(cx * 0.5, cz * 0.5, 2) > 0.5 ? C.darkTan : C.darkGrey, max: 4 };
    case T.PLAZA: return { t, color: ((x >> 1) + (z >> 1)) & 1 ? C.tan : C.lightGrey, max: 2 };
    case T.WATER: {
      const f = lakeField(cx, cz);
      const color = f > 0.88 ? C.lakeShallow : f > 0.66 ? C.waterDeep : C.lakeBed;
      return { t, color, max: 2 };
    }
    default: return { t, color: C.green, max: 4 };
  }
}

// One 16x16 ground piece as a model in world coordinates.
export function groundTile(map, tx, tz) {
  const m = new Model();
  const x0 = BOUNDS.x0 + tx * GROUND_TILE, z0 = BOUNDS.z0 + tz * GROUND_TILE;
  const rng = mulberry32(tx * 131 + tz * 977 + 5);
  const done = new Uint8Array(GROUND_TILE * GROUND_TILE);
  const cells = [];
  for (let j = 0; j < GROUND_TILE; j++) {
    for (let i = 0; i < GROUND_TILE; i++) cells.push(look(map, x0 + i, z0 + j));
  }
  const same = (a, b) => a.t === b.t && a.color === b.color;
  for (let j = 0; j < GROUND_TILE; j++) {
    for (let i = 0; i < GROUND_TILE; i++) {
      if (done[j * GROUND_TILE + i]) continue;
      const c = cells[j * GROUND_TILE + i];
      const maxW = c.max === 8 ? rng.pick([4, 6, 8]) : c.max;
      let w = 1;
      while (w < maxW && i + w < GROUND_TILE && !done[j * GROUND_TILE + i + w] && same(cells[j * GROUND_TILE + i + w], c)) w++;
      let d = 1;
      const maxD = c.max === 8 ? rng.pick([4, 6, 8]) : c.max;
      grow: while (d < maxD && j + d < GROUND_TILE) {
        for (let k = 0; k < w; k++) {
          const at = (j + d) * GROUND_TILE + i + k;
          if (done[at] || !same(cells[at], c)) break grow;
        }
        d++;
      }
      for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) done[(j + b) * GROUND_TILE + i + a] = 1;

      const x = x0 + i, z = z0 + j;
      const layer = Math.floor((i + j) / 3);
      const skipStud = (sx, sz) => {
        const k = map.index(sx, sz);
        return k >= 0 && map.nostud[k] === 1;
      };
      switch (c.t) {
        case T.ROAD:
          m.box(x, -0.4, z, w, 0.4, d, c.color, { studs: false, rough: 0.34, layer });
          break;
        case T.WALK:
          m.box(x, -0.4, z, w, 0.8, d, c.color, { studs: false, rough: 0.3, layer });
          break;
        case T.PLAZA:
          m.box(x, -0.4, z, w, 0.8, d, c.color, { studs: false, layer });
          break;
        case T.PATH:
          m.box(x, -0.4, z, w, 0.4, d, c.color, { studs: false, layer });
          break;
        case T.WATER:
          m.box(x, -0.4, z, w, 0.16, d, c.color, { studs: false, layer, silent: true });
          m.box(x, -0.24, z, w, 0.2, d, c.color === C.lakeShallow ? C.water : C.mediumBlue, {
            studs: false, water: true, rough: 0.1, layer: layer + 3,
            quat: [(rng() - 0.5) * 0.045, 0, (rng() - 0.5) * 0.045, 1],
          });
          break;
        default:
          m.box(x, -0.4, z, w, 0.4, d, c.color, { layer, skipStud, rough: 0.27 });
      }
    }
  }
  addMarkings(m, x0, z0);
  return m;
}

function addMarkings(m, x0, z0) {
  const inside = (x, z) => x >= x0 && x < x0 + GROUND_TILE && z >= z0 && z < z0 + GROUND_TILE;
  const dash = (path, skip) => {
    const out = [0, 0, 0, 0];
    for (let s = 1; s < path.length; s += 4) {
      path.at(s, out);
      const [x, z, tx, tz] = out;
      if (!inside(x, z) || skip(x, z)) continue;
      m.box(x - 0.2, -0.03, z - 1, 0.4, 0.07, 2, C.white, { studs: false, quat: yawQ(Math.atan2(tx, tz)), layer: 20, rough: 0.3 });
    }
  };
  dash(ROAD_LOOP, (x, z) => CROSS_STREET.distance(x, z) < 6);
  dash(CROSS_STREET, (x, z) => ROAD_LOOP.distance(x, z) < 6.5);
  // zebra crossings
  for (const [cx, cz, alongZ] of [[14, -30, false], [-22, -3, true], [14.5, 8, false]]) {
    for (let k = -4; k <= 4; k += 1.6) {
      const x = alongZ ? cx + k : cx;
      const z = alongZ ? cz : cz + k;
      if (!inside(x, z)) continue;
      if (alongZ) m.box(x - 0.45, -0.02, z - 1.5, 0.9, 0.07, 3, C.white, { studs: false, layer: 21 });
      else m.box(x - 1.5, -0.02, z - 0.45, 3, 0.07, 0.9, C.white, { studs: false, layer: 21 });
    }
  }
}

// A length of rail: sleepers with studs, two rails, and a causeway where it crosses the lake.
export function trackPiece(map, s0, s1) {
  const m = new Model();
  const out = [0, 0, 0, 0];
  for (let s = s0 + 0.8; s < s1; s += 2) {
    TRACK.at(s, out);
    const [x, z, tx, tz] = out;
    const a = Math.atan2(tx, tz);
    const q = yawQ(a);
    const wet = map.at(x, z) === T.WATER || map.at(x + tz * 3, z - tx * 3) === T.WATER || map.at(x - tz * 3, z + tx * 3) === T.WATER;
    if (wet) {
      m.box(x - 3, -0.4, z - 1.05, 6, 0.55, 2.1, (s | 0) % 4 < 2 ? C.lightGrey : C.darkGrey, { quat: q, studs: false, layer: 0 });
      for (const side of [-1, 1]) {
        const ex = x + tz * 2.75 * side, ez = z - tx * 2.75 * side;
        m.round(ex, 0.15, ez, 0.8, 0.5, C.darkGrey, { layer: 1, silent: true });
      }
    }
    const base = wet ? 0.15 : 0;
    m.box(x - 2.4, base, z - 0.45, 4.8, 0.3, 0.9, C.brown, { quat: q, studs: false, layer: 2, rough: 0.35 });
    for (const side of [-1, 1]) {
      const ex = x + tz * 2.05 * side, ez = z - tx * 2.05 * side;
      m.stud(ex, base + 0.3, ez, C.brown, { layer: 3, silent: true });
    }
  }
  for (let s = s0; s < s1 - 0.01; s += 2) {
    TRACK.at(s + 1, out);
    const [x, z, tx, tz] = out;
    const q = yawQ(Math.atan2(tx, tz));
    const wet = map.at(x, z) === T.WATER || map.at(x + tz * 3, z - tx * 3) === T.WATER || map.at(x - tz * 3, z + tx * 3) === T.WATER;
    const base = wet ? 0.45 : 0.3;
    for (const side of [-1, 1]) {
      const ex = x + tz * 1.35 * side, ez = z - tx * 1.35 * side;
      m.box(ex - 0.17, base, ez - 1.04, 0.34, 0.34, 2.08, C.lightGrey, { quat: q, studs: false, rough: 0.14, layer: 4 });
    }
  }
  return m;
}

export const PLATE_H = PLATE;
