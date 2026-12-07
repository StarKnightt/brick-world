// Street furniture, the pier, the lighthouse, fences and other small builds.
import { Model, BRICK, PLATE, C } from '../bricks/model.js';

export function lampPost() {
  const m = new Model();
  m.round(0, 0.4, 0, 1, PLATE, C.black, { studs: false });
  m.round(0, 0.8, 0, 0.42, 5.2, C.black, { studs: false });
  m.group(() => {
    m.round(0, 6.0, 0, 1.0, 0.18, C.black, { studs: false });
    m.round(0, 6.18, 0, 0.82, 0.72, C.glow, { emissive: 1.4, studs: false });
    m.round(0, 6.9, 0, 1.15, 0.3, C.black);
  });
  m.solid(-0.4, -0.4, 0.4, 0.4);
  return m;
}

export function bench() {
  const m = new Model();
  m.group(() => {
    m.box(-1.8, 0, -0.5, 0.3, 0.9, 1, C.black, { studs: false });
    m.box(1.5, 0, -0.5, 0.3, 0.9, 1, C.black, { studs: false });
  });
  m.box(-2, 0.9, -0.6, 4, 0.26, 0.55, C.nougat, { studs: false });
  m.box(-2, 0.9, 0.05, 4, 0.26, 0.55, C.nougat, { studs: false });
  m.box(-2, 1.5, -0.74, 4, 0.5, 0.2, C.nougat, { studs: false });
  m.box(-2, 2.1, -0.74, 4, 0.5, 0.2, C.nougat, { studs: false });
  m.solid(-2, -0.8, 2, 0.6);
  return m;
}

export function mailbox() {
  const m = new Model();
  m.round(0, 0.4, 0, 0.5, 1.4, C.black, { studs: false });
  m.brick(-0.8, 1.8, -0.6, 1.6, 1.2, C.red, { studs: false });
  m.round(0, 3.0, 0, 1.5, PLATE, C.red);
  m.box(-0.5, 2.4, 0.6, 1, 0.16, 0.06, C.black, { studs: false });
  m.solid(-0.8, -0.6, 0.8, 0.6);
  return m;
}

export function hydrant() {
  const m = new Model();
  m.round(0, 0.4, 0, 1, 1.1, C.red, { studs: false });
  m.round(0, 1.5, 0, 1.3, 0.2, C.red, { studs: false });
  m.round(0, 1.7, 0, 0.9, 0.4, C.red);
  m.box(-0.8, 0.9, -0.2, 1.6, 0.4, 0.4, C.yellow, { studs: false });
  m.solid(-0.6, -0.6, 0.6, 0.6);
  return m;
}

// Picket fence along +x from the origin.
export function fence(rng, length, color = C.white) {
  const m = new Model();
  for (let x = 0; x <= length; x += 1.6) {
    m.box(x - 0.18, 0, -0.18, 0.36, 1.5, 0.36, color, { studs: false, layer: 0 });
    m.round(x, 1.5, 0, 0.44, 0.2, color, { studs: false, layer: 1, silent: true });
  }
  for (let x = 0; x < length - 0.1; x += 3.2) {
    const w = Math.min(3.2, length - x);
    m.box(x, 0.55, -0.1, w, 0.18, 0.2, color, { studs: false, layer: 2 });
    m.box(x, 1.05, -0.1, w, 0.18, 0.2, color, { studs: false, layer: 3, silent: true });
  }
  return m;
}

export function fountain() {
  const m = new Model();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const q = [0, Math.sin(-a / 2), 0, Math.cos(-a / 2)];
    m.box(Math.cos(a) * 3 - 0.5, 0, Math.sin(a) * 3 - 0.85, 1, BRICK, 1.7, i % 2 ? C.lightGrey : C.white, { quat: q, studs: false, layer: 0 });
  }
  m.round(0, 0, 0, 5.4, 0.7, C.mediumBlue, { studs: false, rough: 0.06, layer: 1 });
  m.round(0, 0.7, 0, 1.2, BRICK * 1.5, C.white, { studs: false, layer: 2 });
  m.round(0, 2.5, 0, 2.4, PLATE, C.white, { layer: 3 });
  m.round(0, 2.9, 0, 0.6, BRICK, C.water, { studs: false, rough: 0.05, emissive: 0.15, layer: 4 });
  m.round(0, 4.1, 0, 1, PLATE, C.water, { rough: 0.05, emissive: 0.15, layer: 5 });
  m.solid(-3.5, -3.5, 3.5, 3.5);
  return m;
}

// Pier running west (-x) from the shore, with an end deck, posts, bollards and cargo.
export function pier(rng) {
  const m = new Model();
  const len = 22;
  for (let x = 0; x < len; x++) {
    const col = rng.pick([C.brown, C.brown, C.darkTan, C.nougat]);
    m.box(-x - 1, 0.2, -2, 1, PLATE, 4, col, { studs: false, layer: Math.floor(x / 2) });
  }
  for (let z = -6; z < 6; z++) {
    const col = rng.pick([C.brown, C.darkTan, C.brown]);
    m.box(-len - 6, 0.2, z, 6, PLATE, 1, col, { studs: false, layer: 12 + (z & 1) });
  }
  const post = (x, z, layer) => {
    m.round(x, -0.4, z, 0.9, 1.5, C.darkBrown, { layer });
  };
  for (let x = 1; x <= len; x += 4) { post(-x, -2.4, 14); post(-x, 2.4, 14); }
  for (const z of [-6.3, 6.3]) { post(-len - 0.6, z, 15); post(-len - 5.4, z, 15); }
  // bollards, crates and barrels
  for (const [x, z] of [[-len - 5.2, -4], [-len - 5.2, 4], [-8, 1.4], [-15, -1.4]]) {
    m.round(x, 0.6, z, 0.7, 0.7, C.black, { layer: 16, studs: false });
    m.round(x, 1.3, z, 1.0, 0.24, C.black, { layer: 17 });
  }
  m.brick(-len - 3, 0.6, 3, 2, 2, C.nougat, { layer: 16 });
  m.brick(-len - 5, 0.6, 3, 2, 2, C.brown, { layer: 16 });
  m.brick(-len - 3.5, 1.8, 3.2, 2, 2, C.tan, { layer: 17 });
  for (const [x, z] of [[-len - 1.2, -4.6], [-len - 2.6, -4.8]]) {
    m.round(x, 0.6, z, 1.3, 1.5, C.darkRed, { layer: 16 });
  }
  m.group(() => {
    m.round(-len - 0.8, 0.6, 0, 0.36, 4.4, C.black, { studs: false, layer: 18 });
    m.round(-len - 0.8, 5.0, 0, 0.8, 0.7, C.glow, { emissive: 1.5, layer: 18, studs: false });
    m.round(-len - 0.8, 5.7, 0, 1.0, 0.24, C.black, { layer: 18 });
  });
  return m;
}

export function lighthouse(rng) {
  const m = new Model();
  // rocky islet
  for (let i = 0; i < 46; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 6.2;
    const x = Math.round(Math.cos(a) * r - 1), z = Math.round(Math.sin(a) * r - 1);
    m.box(x, -0.4, z, rng.int(1, 3), rng.range(0.6, 1.4) + (r < 3 ? 0.6 : 0), rng.int(1, 3), rng.pick([C.darkGrey, C.lightGrey, C.darkTan]), { layer: 0 });
  }
  let y = 1.4;
  m.round(0, y, 0, 8, PLATE, C.lightGrey);
  y += PLATE;
  const courses = [6, 6, 5.6, 5.2, 4.8, 4.6, 4.2, 4];
  courses.forEach((d, i) => {
    const col = Math.floor(i / 2) % 2 ? C.white : C.red;
    m.round(0, y, 0, d, BRICK, col);
    y += BRICK;
    m.round(0, y, 0, d, PLATE, col);
    y += PLATE;
  });
  m.box(-0.8, 1.8, 2.7, 1.6, 2.6, 0.4, C.darkBrown, { studs: false });
  m.round(0, y, 0, 6, PLATE, C.darkGrey);
  y += PLATE;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    m.box(Math.cos(a) * 2.7 - 0.12, y, Math.sin(a) * 2.7 - 0.12, 0.24, 1.0, 0.24, C.black, { studs: false, silent: true });
  }
  m.round(0, y, 0, 2.6, BRICK * 1.6, C.glow, { emissive: 2.0, studs: false });
  y += BRICK * 1.6;
  m.round(0, y, 0, 4, PLATE, C.darkGrey);
  y += PLATE;
  m.round(0, y, 0, 3, BRICK * 0.7, C.red);
  y += BRICK * 0.7;
  m.round(0, y, 0, 2, BRICK * 0.7, C.red);
  y += BRICK * 0.7;
  m.cone(0, y, 0, C.red);
  m.solid(-6, -6, 6, 6);
  return m;
}

export function windmill(rng) {
  const m = new Model();
  let y = 0;
  const courses = 9;
  for (let c = 0; c < courses; c++) {
    const r = 4 - Math.floor(c / 3);
    const col = c === 0 ? C.darkGrey : C.white;
    const holes = c < 3 && c >= 0 ? [{ at: r - 1, len: 2, from: 0, to: 1 }] : [];
    m.wall(rng, -r, y, r - 1, r * 2, 'x', 1, col, { holes });
    m.wall(rng, r - 1, y, -r + 1, r * 2 - 2, 'z', 1, col);
    m.wall(rng, -r, y, -r, r * 2, 'x', 1, col);
    m.wall(rng, -r, y, -r + 1, r * 2 - 2, 'z', 1, col);
    y += BRICK;
  }
  m.box(-1, 0, 3.2, 2, 3.6, 0.4, C.darkRed, { studs: false });
  m.round(0, y, 0, 6, PLATE, C.darkRed);
  y += PLATE;
  m.round(0, y, 0, 5, BRICK, C.darkRed);
  y += BRICK;
  m.round(0, y, 0, 3.4, BRICK, C.darkRed);
  y += BRICK;
  m.cone(0, y, 0, C.darkRed);
  // fixed sails
  const hubY = courses * BRICK - 0.6;
  m.group(() => {
    m.box(-0.5, hubY - 0.5, 2.0, 1, 1, 1.4, C.brown, { studs: false });
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.5;
    const q = [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
    m.group(() => {
      const cx = -Math.sin(a) * 4, cy = Math.cos(a) * 4;
      m.box(cx - 0.18, hubY + cy - 3.8, 3.2, 0.36, 7.6, 0.24, C.brown, { quat: q, studs: false });
      const ox = Math.cos(a) * 0.9, oy = Math.sin(a) * 0.9;
      m.box(cx + ox - 0.75, hubY + cy + oy - 2.8, 3.24, 1.5, 5.6, 0.14, C.tan, { quat: q, studs: false });
    });
  }
  m.solid(-4.2, -4.2, 4.2, 4.2);
  return m;
}

// A grey-and-white zebra crossing and a no-text road sign.
export function sign(rng, color = C.blue) {
  const m = new Model();
  m.round(0, 0.4, 0, 0.36, 3.2, C.lightGrey, { studs: false });
  m.group(() => {
    m.round(0, 3.6, 0, 2, 0.22, color, { quat: [Math.SQRT1_2, 0, 0, Math.SQRT1_2], studs: false });
    m.box(-0.55, 3.6, 0.1, 1.1, 0.24, 0.1, C.white, { studs: false });
  });
  m.solid(-0.3, -0.3, 0.3, 0.3);
  return m;
}
