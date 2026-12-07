// Trees built from round plates, flowers, bushes, rocks and reeds.
import { Model, BRICK, PLATE, C } from '../bricks/model.js';

const LEAF_SETS = {
  green: () => [C.green, C.brightGreen, C.green, C.darkGreen, C.brightGreen],
  deep: () => [C.darkGreen, C.green, C.darkGreen, C.green, C.green],
  fresh: () => [C.brightGreen, C.lime, C.brightGreen, C.green, C.lime],
  autumn: () => [C.olive, C.orange, C.olive, C.lime, C.orange],
  blossom: () => [C.brightGreen, C.pink, C.green, C.pink, C.brightGreen],
};

// A round-plate tree: stacked discs, each nudged off centre.
export function plateTree(rng, { kind = 'green', size = 1 } = {}) {
  const m = new Model();
  const leaves = LEAF_SETS[kind]();
  const trunk = Math.max(2, Math.round(rng.range(2, 3.4) * size));
  let y = 0;
  for (let i = 0; i < trunk; i++) {
    m.round(0, y, 0, 1, BRICK, i % 2 ? C.brown : C.darkBrown, { studs: i === trunk - 1 });
    y += BRICK;
  }
  const rings = size > 1.05 ? [4, 6, 6, 5, 4, 3, 2] : size < 0.85 ? [3, 4, 3, 2] : [4, 5, 5, 4, 3, 2];
  let ox = 0, oz = 0;
  rings.forEach((d, i) => {
    const color = leaves[(i + rng.int(0, 1)) % leaves.length];
    ox = Math.max(-0.5, Math.min(0.5, ox + rng.pick([-0.5, 0, 0.5])));
    oz = Math.max(-0.5, Math.min(0.5, oz + rng.pick([-0.5, 0, 0.5])));
    const h = i > 0 && i < rings.length - 1 && rng.chance(0.45) ? PLATE * 2 : PLATE;
    m.round(ox, y, oz, d, h, color);
    // sprigs poking out at the edge
    if (d >= 4 && rng.chance(0.7)) {
      const a = rng() * Math.PI * 2;
      const r = d / 2 - 0.1;
      m.round(ox + Math.cos(a) * r, y + h - PLATE, oz + Math.sin(a) * r, 1.4, PLATE, rng.pick(leaves), { silent: true });
    }
    y += h;
  });
  if (kind === 'green' && rng.chance(0.3)) {
    for (let i = 0; i < 3; i++) {
      const a = rng() * Math.PI * 2;
      m.round(Math.cos(a) * 1.9, y - 2.2 - rng() * 0.8, Math.sin(a) * 1.9, 0.6, 0.5, C.red, { studs: false, silent: true, rough: 0.15 });
    }
  }
  m.solid(-0.7, -0.7, 0.7, 0.7);
  return m;
}

// A fir: discs and cones narrowing upwards.
export function pine(rng, { size = 1 } = {}) {
  const m = new Model();
  const col = rng.pick([C.darkGreen, C.darkGreen, C.green]);
  let y = 0;
  m.round(0, y, 0, 1, BRICK, C.darkBrown, { studs: false });
  y += BRICK;
  const tiers = size > 1 ? [5, 4, 4, 3, 2] : [4, 3, 3, 2];
  tiers.forEach((d, i) => {
    m.round(0, y, 0, d, PLATE, col);
    y += PLATE;
    if (d > 2) {
      m.round(0, y, 0, d - 1.6, PLATE, i % 2 ? C.green : col, { studs: false, silent: true });
      y += PLATE;
    }
  });
  m.cone(0, y, 0, col);
  y += BRICK;
  m.cone(0, y, 0, col);
  m.solid(-0.7, -0.7, 0.7, 0.7);
  return m;
}

export function flowers(rng, { count = 9, spread = 2.6, colors = [C.red, C.yellow, C.white, C.pink] } = {}) {
  const m = new Model();
  const main = rng.pick(colors);
  const used = new Set();
  for (let i = 0; i < count; i++) {
    const x = Math.round(rng.range(-spread, spread)) + 0.5;
    const z = Math.round(rng.range(-spread, spread)) + 0.5;
    const key = `${x},${z}`;
    if (used.has(key)) continue;
    used.add(key);
    const h = rng.pick([0.4, 0.4, 0.8, 1.2]);
    m.round(x, 0, z, 0.44, h, C.green, { studs: false, silent: true, layer: 0 });
    if (rng.chance(0.75)) {
      m.round(x, h, z, 0.92, PLATE * 0.8, rng.chance(0.8) ? main : rng.pick(colors), { layer: 1 });
    } else {
      m.round(x, h, z, 0.9, PLATE, C.brightGreen, { layer: 1 });
    }
  }
  return m;
}

export function bush(rng) {
  const m = new Model();
  const col = rng.pick([C.green, C.brightGreen, C.darkGreen]);
  m.round(0, 0, 0, 2, BRICK, col);
  m.round(rng.pick([-0.5, 0.5]), BRICK, rng.pick([-0.5, 0.5]), 1, BRICK * 0.66, rng.pick([col, C.brightGreen]));
  m.round(1.4, 0, 0.5, 1, BRICK * 0.66, C.green);
  return m;
}

export function rocks(rng, { count = 5 } = {}) {
  const m = new Model();
  for (let i = 0; i < count; i++) {
    const x = Math.round(rng.range(-2.5, 1.5)), z = Math.round(rng.range(-2.5, 1.5));
    const col = rng.pick([C.darkGrey, C.lightGrey, C.darkGrey, C.darkTan]);
    if (rng.chance(0.4)) m.slope(x, 0, z, rng.int(1, 2), rng.pick(['n', 's', 'e', 'w']), col, { layer: 0 });
    else if (rng.chance(0.5)) m.round(x + 0.5, 0, z + 0.5, rng.pick([1, 2]), rng.pick([PLATE, BRICK]), col, { layer: 0 });
    else m.box(x, 0, z, rng.int(1, 2), rng.pick([PLATE, BRICK]), rng.int(1, 2), col, { layer: 0 });
  }
  return m;
}

export function reeds(rng) {
  const m = new Model();
  for (let i = 0; i < 7; i++) {
    const x = rng.range(-1.6, 1.6), z = rng.range(-1.6, 1.6);
    const h = rng.range(1.2, 3.2);
    m.round(x, -0.2, z, 0.26, h, rng.pick([C.olive, C.green, C.brightGreen]), { studs: false, silent: i > 2, layer: 0 });
    if (rng.chance(0.45)) m.round(x, h - 0.2, z, 0.4, 0.7, C.brown, { studs: false, silent: true, layer: 1 });
  }
  return m;
}
