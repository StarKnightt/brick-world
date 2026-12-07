// The town plan on the stud grid.
//   west (-x) is the lake, the sun is low in the west-north-west.
import { roundedRect, line } from './paths.js';
import { fbm2 } from '../core/rng.js';

export const BOUNDS = { x0: -96, x1: 96, z0: -80, z1: 80 };
export const TABLE = { x0: -150, x1: 150, z0: -128, z1: 128, y: -0.4 };

export const ROAD_HALF = 5;
export const WALK_HALF = 7;
export const ROAD_LOOP = roundedRect(-22, -30, 46, 42, 11);
export const CROSS_STREET = line([-22, 8], [46, 8]);
export const TRACK = roundedRect(-76, -62, 70, 62, 24);
export const WATER_TOP = -0.04;

export const T = { GRASS: 0, ROAD: 1, WALK: 2, WATER: 3, SAND: 4, PATH: 5, BED: 6, BASE: 7, PLAZA: 8, LAWN: 9 };

export function lakeField(x, z) {
  const dx = (x + 63) / 28.5, dz = (z + 1) / 49;
  const wobble = (fbm2(x * 0.09 + 11.3, z * 0.09 + 4.7, 3) - 0.45) * 0.55;
  return Math.hypot(dx, dz) + wobble; // < 1 is water
}

// Flat areas laid over the base map: [x0, z0, x1, z1, type]
const AREAS = [
  [-3, -43, 31, -37, T.PLAZA], // station square
  [-5, -59, 33, -54, T.PLAZA], // platform bed
  [6, 15, 23, 35, T.LAWN], // park
  [13, 15, 16, 35, T.PATH], // park path
  [6, 23, 23, 26, T.PATH],
];

export class GroundMap {
  constructor() {
    this.w = BOUNDS.x1 - BOUNDS.x0;
    this.d = BOUNDS.z1 - BOUNDS.z0;
    this.type = new Uint8Array(this.w * this.d);
    this.nostud = new Uint8Array(this.w * this.d);
    for (let j = 0; j < this.d; j++) {
      for (let i = 0; i < this.w; i++) {
        const x = BOUNDS.x0 + i + 0.5, z = BOUNDS.z0 + j + 0.5;
        this.type[j * this.w + i] = this.classify(x, z);
      }
    }
    for (const [x0, z0, x1, z1, type] of AREAS) this.fill(x0, z0, x1, z1, type);
  }

  classify(x, z) {
    const road = Math.min(ROAD_LOOP.distance(x, z), CROSS_STREET.distance(x, z));
    if (road <= ROAD_HALF) return T.ROAD;
    if (road <= WALK_HALF) return T.WALK;
    const rail = TRACK.distance(x, z);
    if (rail <= 3.4) return T.BED;
    const lake = lakeField(x, z);
    if (lake < 1) return T.WATER;
    if (lake < 1.1) return T.SAND;
    return T.GRASS;
  }

  fill(x0, z0, x1, z1, type, { keepRoads = true } = {}) {
    for (let z = Math.floor(z0); z < Math.ceil(z1); z++) {
      for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
        const k = this.index(x, z);
        if (k < 0) continue;
        if (keepRoads && (this.type[k] === T.ROAD || this.type[k] === T.WALK)) continue;
        this.type[k] = type;
      }
    }
  }

  // mark the inside of a building footprint so no hidden ground studs are drawn
  clearStuds(x0, z0, x1, z1) {
    for (let z = Math.ceil(z0); z < Math.floor(z1); z++) {
      for (let x = Math.ceil(x0); x < Math.floor(x1); x++) {
        const k = this.index(x, z);
        if (k >= 0) this.nostud[k] = 1;
      }
    }
  }

  index(x, z) {
    const i = Math.floor(x) - BOUNDS.x0, j = Math.floor(z) - BOUNDS.z0;
    if (i < 0 || j < 0 || i >= this.w || j >= this.d) return -1;
    return j * this.w + i;
  }

  at(x, z) {
    const k = this.index(x, z);
    return k < 0 ? -1 : this.type[k];
  }

  // height of the walkable surface (what wheels and feet rest on)
  height(x, z) {
    switch (this.at(x, z)) {
      case -1: return -0.4; // bare table
      case T.WALK: case T.PLAZA: return 0.4;
      case T.ROAD: case T.PATH: return 0;
      case T.WATER: return WATER_TOP;
      case T.BED: return 0.45;
      default: return 0.12; // on the studs
    }
  }
}
