// Houses and shops. Model space: centred on the footprint, front faces +z.
import { Model, BRICK, PLATE, C } from '../bricks/model.js';

// A window piece: frame, mullion, glass. `face` is the wall it sits in.
function windowPiece(m, face, at, y, len, courses, wallPlane, { lit = false, shutters = null, box = false, rng, frame = C.white } = {}) {
  const h = courses * BRICK;
  const alongX = face === 's' || face === 'n';
  const out = face === 's' || face === 'e' ? 1 : -1;
  // put(a0, len, y, h, depthOffset, depth): a box in wall space
  const put = (a, l, yy, hh, off, dp, color, o = {}) => {
    const p0 = out > 0 ? wallPlane - off - dp : wallPlane + off;
    if (alongX) m.box(a, yy, p0, l, hh, dp, color, { studs: false, ...o });
    else m.box(p0, yy, a, dp, hh, l, color, { studs: false, ...o });
  };
  m.group(() => {
    const t = 0.28;
    const glass = lit ? { emissive: 0.85, rough: 0.3 } : { rough: 0.06 };
    put(at + t, len - 2 * t, y + t, h - 2 * t, 0.45, 0.2, lit ? C.glow : C.glass, glass);
    put(at, len, y, t, -0.06, 1.02, frame); // sill
    put(at, len, y + h - t, t, 0.02, 0.9, frame);
    put(at, t, y + t, h - 2 * t, 0.02, 0.9, frame);
    put(at + len - t, t, y + t, h - 2 * t, 0.02, 0.9, frame);
    put(at + len / 2 - 0.09, 0.18, y + t, h - 2 * t, 0.2, 0.3, frame);
    put(at + t, len - 2 * t, y + h * 0.56, 0.18, 0.2, 0.3, frame);
  });
  if (shutters) {
    m.group(() => {
      put(at - 0.78, 0.74, y, h, -0.2, 0.2, shutters);
      put(at + len + 0.04, 0.74, y, h, -0.2, 0.2, shutters);
    });
  }
  if (box) {
    m.group(() => {
      put(at, len, y - 0.46, 0.44, -0.62, 0.62, C.brown);
      for (let i = 0; i < len; i++) {
        const a = at + i + 0.5;
        const col = rng.pick([C.red, C.pink, C.yellow, C.white, C.brightGreen, C.brightGreen]);
        const off = out > 0 ? wallPlane + 0.3 : wallPlane - 0.3;
        if (alongX) m.round(a, y - 0.04, off, 0.62, 0.3, col, { silent: true });
        else m.round(off, y - 0.04, a, 0.62, 0.3, col, { silent: true });
      }
    });
  }
}

function door(m, at, wallPlane, color, courses, { awning = null } = {}) {
  const h = courses * BRICK;
  m.group(() => {
    m.box(at - 0.02, 0.4, wallPlane - 0.62, 0.22, h - 0.4, 0.74, C.white, { studs: false });
    m.box(at + 1.8, 0.4, wallPlane - 0.62, 0.22, h - 0.4, 0.74, C.white, { studs: false });
    m.box(at + 0.2, 0.4, wallPlane - 0.52, 1.6, h - 0.4, 0.3, color, { studs: false });
    m.box(at + 0.42, h - 1.5, wallPlane - 0.24, 1.16, 0.9, 0.06, C.glass, { studs: false, rough: 0.07 });
    m.round(at + 1.5, 2.3, wallPlane - 0.16, 0.34, 0.22, C.yellow, { studs: false, rough: 0.16 });
  });
  m.tile(at - 0.5, 0, wallPlane, 3, 1, C.lightGrey); // doorstep
  if (awning) {
    m.group(() => {
      for (let i = 0; i < 3; i++) {
        m.slope(at - 0.5 + i, h + 0.06, wallPlane - 1, 1, 's', i % 2 ? C.white : awning, { studs: false });
      }
    });
  }
}

// Gable roof with the ridge along x. Slopes are 45 degrees, one stud of run per brick of rise.
function gableRoof(m, rng, W, D, y, roofColor, wallColor, { chimney = true, trim = C.white } = {}) {
  const hw = W / 2, hd = D / 2;
  const x0 = -hw - 1, x1 = hw + 1;
  let course = 0;
  let top = y;
  for (;;) {
    const front = hd + 1 - course; // outer edge of this course
    const cy = y + course * BRICK;
    for (const facing of ['s', 'n']) {
      let a = x0;
      while (a < x1) {
        const n = Math.min(rng.pick([2, 3, 4, 4]), x1 - a);
        const z = facing === 's' ? front - 2 : -front;
        m.slope(a, cy, z, n, facing, roofColor);
        a += n;
      }
    }
    // gable infill under the slopes
    const inner = front - 2;
    if (inner > 0) {
      for (const gx of [-hw, hw - 1]) m.brick(gx, cy, -inner, 1, inner * 2, wallColor);
    }
    top = cy + BRICK;
    course++;
    if (front - 1 <= 1.001) break;
  }
  // ridge cap over the two top stud rows
  m.tile(x0, top, -1, x1 - x0, 2, roofColor, { rough: 0.2 });
  top += PLATE;
  // little finials on the ridge ends
  m.round(x0 + 0.5, top, 0, 0.8, PLATE, trim);
  m.round(x1 - 0.5, top, 0, 0.8, PLATE, trim);
  if (chimney) {
    const cx = rng.chance(0.5) ? -hw + 1 : hw - 3;
    const cz = -hd + 1;
    let cy = y + BRICK;
    const ct = top + 0.7;
    while (cy < ct) {
      m.brick(cx, cy, cz, 2, 2, C.darkRed, { skipStud: () => true });
      cy += BRICK;
    }
    m.plate(cx, cy, cz, 2, 2, C.darkGrey);
    m.round(cx + 1, cy + PLATE, cz + 1, 1.1, 0.8, C.black);
  }
  return top;
}

function plinth(m, W, D, color) {
  const hw = W / 2, hd = D / 2;
  m.plate(-hw, 0, -hd, W, 1, color);
  m.plate(-hw, 0, hd - 1, W, 1, color);
  m.plate(-hw, 0, -hd + 1, 1, D - 2, color);
  m.plate(hw - 1, 0, -hd + 1, 1, D - 2, color);
}

export function house(rng, o) {
  const {
    W = 10, D = 8, courses = 6, wall = C.red, roof = C.darkGrey, doorColor = C.blue,
    shutters = null, boxes = true, accent = null, awning = null, chimney = true, doorAt = null,
  } = o;
  const m = new Model();
  const hw = W / 2, hd = D / 2;
  const y0 = PLATE;
  plinth(m, W, D, C.darkGrey);

  const two = courses >= 8;
  const doorX = doorAt ?? -hw + Math.round((W - 2) / 2) - (W >= 10 ? 0 : 1);
  const doorCourses = 4;
  const holes = { s: [], n: [], e: [], w: [] };
  const windows = [];
  const addWindow = (face, at, from, len = 2, tall = 2, extra = {}) => {
    const start = face === 's' || face === 'n' ? -hw : -hd + 1;
    holes[face].push({ at: at - start, len, from, to: from + tall });
    windows.push({ face, at, from, len, tall, ...extra });
  };

  holes.s.push({ at: doorX + hw, len: 2, from: 0, to: doorCourses });
  // ground floor windows either side of the door
  const leftRoom = doorX - (-hw + 1), rightRoom = hw - 1 - (doorX + 2);
  const frontY = 1;
  if (leftRoom >= 3) addWindow('s', -hw + 1 + Math.floor((leftRoom - 2) / 2), frontY, 2, 2, { front: true });
  if (rightRoom >= 3) addWindow('s', doorX + 2 + Math.ceil((rightRoom - 2) / 2), frontY, 2, 2, { front: true });
  if (two) {
    addWindow('s', -hw + 2, 5, 2, 2, { front: true });
    addWindow('s', hw - 4, 5, 2, 2, { front: true });
    if (W >= 12) addWindow('s', -1, 5, 2, 2, { front: true });
  }
  for (const face of ['n']) {
    addWindow(face, -hw + 2, frontY);
    addWindow(face, hw - 4, frontY);
    if (two) addWindow(face, -1, 5);
  }
  for (const face of ['e', 'w']) {
    addWindow(face, -1, frontY);
    if (two) addWindow(face, -1, 5);
  }

  // walls course by course, so the whole ring rises together
  for (let c = 0; c < courses; c++) {
    const y = y0 + c * BRICK;
    const course = (face, x, z, len, axis) => {
      const hs = holes[face].filter((h) => c >= h.from && c < h.to).map((h) => ({ at: h.at, len: h.len, from: 0, to: 1 }));
      const col = accent && accent.courses.includes(c) ? accent.color : wall;
      m.wall(rng, x, y, z, len, axis, 1, col, { holes: hs });
    };
    course('s', -hw, hd - 1, W, 'x');
    course('e', hw - 1, -hd + 1, D - 2, 'z');
    course('n', -hw, -hd, W, 'x');
    course('w', -hw, -hd + 1, D - 2, 'z');
  }

  const planes = { s: hd, n: -hd, e: hw, w: -hw };
  for (const w of windows) {
    windowPiece(m, w.face, w.at, y0 + w.from * BRICK, w.len, w.tall, planes[w.face], {
      lit: rng.chance(0.34),
      shutters: w.front ? shutters : null,
      box: boxes && w.front && w.from < 3,
      rng,
    });
  }
  door(m, doorX, hd, doorColor, doorCourses, { awning });

  const top = y0 + courses * BRICK;
  // belt course under the roof
  m.plate(-hw, top, hd - 1, W, 1, C.white);
  m.plate(-hw, top, -hd, W, 1, C.white);
  m.plate(-hw, top, -hd + 1, 1, D - 2, C.white);
  m.plate(hw - 1, top, -hd + 1, 1, D - 2, C.white);
  gableRoof(m, rng, W, D, top + PLATE, roof, wall, { chimney });

  // lamp by the door
  m.group(() => {
    m.box(doorX - 0.75, 3.6, hd - 0.05, 0.5, 0.16, 0.6, C.black, { studs: false });
    m.round(doorX - 0.5, 3.1, hd + 0.42, 0.52, 0.5, C.glow, { emissive: 1.4, studs: false });
  });

  m.solid(-hw - 0.2, -hd - 0.2, hw + 0.2, hd + 0.2);
  return m;
}

export function cafe(rng) {
  const m = new Model();
  const W = 10, D = 8, hw = 5, hd = 4;
  const y0 = PLATE;
  plinth(m, W, D, C.darkTan);
  const courses = 6;
  for (let c = 0; c < courses; c++) {
    const y = y0 + c * BRICK;
    const col = c < 1 ? C.darkRed : C.tan;
    const front = c >= 1 && c < 4 ? [{ at: 1, len: 5, from: 0, to: 1 }, { at: 7, len: 2, from: 0, to: 1 }] : c === 0 ? [{ at: 7, len: 2, from: 0, to: 1 }] : [];
    m.wall(rng, -hw, y, hd - 1, W, 'x', 1, col, { holes: front });
    m.wall(rng, hw - 1, y, -hd + 1, D - 2, 'z', 1, col);
    m.wall(rng, -hw, y, -hd, W, 'x', 1, col);
    m.wall(rng, -hw, y, -hd + 1, D - 2, 'z', 1, col);
  }
  windowPiece(m, 's', -4, y0 + BRICK, 5, 3, hd, { lit: true, rng });
  door(m, 2, hd, C.darkGreen, 4);
  // striped awning
  m.group(() => {
    for (let i = 0; i < 10; i++) m.slope(-hw + i, y0 + 4 * BRICK + 0.1, hd - 0.9, 1, 's', i % 2 ? C.white : C.red, { studs: false });
  });
  const top = y0 + courses * BRICK;
  // flat roof with a parapet and a cup built from round pieces
  m.plate(-hw, top, -hd, W, D, C.darkTan, { skipStud: (x, z) => Math.abs(x) < 2 && Math.abs(z) < 2 });
  for (let i = 0; i < W; i += 2) {
    m.brick(-hw + i, top + PLATE, hd - 1, 2, 1, i % 4 ? C.white : C.red);
    m.brick(-hw + i, top + PLATE, -hd, 2, 1, i % 4 ? C.white : C.red);
  }
  m.round(0, top + PLATE, 0, 3, BRICK, C.white);
  m.round(0, top + PLATE + BRICK, 0, 3.4, PLATE, C.white, { studs: false });
  m.round(0, top + PLATE + BRICK + PLATE, 0, 2.4, 0.16, C.brown, { studs: false });
  m.box(1.4, top + PLATE + 0.35, -0.2, 0.7, 0.9, 0.4, C.white, { studs: false });
  // pavement tables
  for (const tx of [-3.5, 0.5]) {
    m.group(() => {
      m.round(tx, 0.4, hd + 2.2, 0.5, 1.4, C.darkGrey, { studs: false });
      m.round(tx, 1.8, hd + 2.2, 2.2, PLATE, C.white);
    });
    m.round(tx - 1.7, 0.4, hd + 2.2, 0.9, 0.9, C.brown);
    m.round(tx + 1.7, 0.4, hd + 2.2, 0.9, 0.9, C.brown);
  }
  m.solid(-hw - 0.2, -hd - 0.2, hw + 0.2, hd + 0.2);
  return m;
}

export function clockTower(rng) {
  const m = new Model();
  const y0 = PLATE;
  plinth(m, 8, 8, C.darkGrey);
  const courses = 13;
  for (let c = 0; c < courses; c++) {
    const y = y0 + c * BRICK;
    const col = c === 4 || c === 8 ? C.white : C.sandBlue;
    const slit = c >= 5 && c < 7 ? [{ at: 2, len: 2, from: 0, to: 1 }] : [];
    const doorHole = c < 4 ? [{ at: 2, len: 2, from: 0, to: 1 }] : slit;
    m.wall(rng, -3, y, 2, 6, 'x', 1, col, { holes: doorHole });
    m.wall(rng, 2, y, -2, 4, 'z', 1, col);
    m.wall(rng, -3, y, -3, 6, 'x', 1, col, { holes: slit });
    m.wall(rng, -3, y, -2, 4, 'z', 1, col);
  }
  door(m, -1, 3, C.darkRed, 4);
  windowPiece(m, 's', -1, y0 + 5 * BRICK, 2, 2, 3, { lit: true, rng });
  windowPiece(m, 'n', -1, y0 + 5 * BRICK, 2, 2, -3, { lit: true, rng });
  // clock faces on all four sides
  const cy = y0 + 10.6 * BRICK;
  const half = Math.SQRT1_2;
  for (const [dx, dz, q] of [[0, 1, [half, 0, 0, half]], [0, -1, [-half, 0, 0, half]], [1, 0, [0, 0, -half, half]], [-1, 0, [0, 0, half, half]]]) {
    m.group(() => {
      const px = dx * 3.12, pz = dz * 3.12;
      m.round(px, cy - 0.12, pz, 3.6, 0.24, C.white, { quat: q, studs: false, rough: 0.2 });
      const hx = dx * 3.3, hz = dz * 3.3;
      m.box(hx - (dx ? 0.06 : 0.1), cy - 0.1, hz - (dz ? 0.06 : 0.1), dx ? 0.12 : 0.2, 1.4, dz ? 0.12 : 0.2, C.black, { studs: false });
      m.box(hx - (dx ? 0.06 : 0.05), cy - 0.1, hz - (dz ? 0.06 : 0.05), dx ? 0.12 : 1.0, 0.2, dz ? 0.12 : 1.0, C.black, { studs: false });
    });
  }
  const top = y0 + courses * BRICK;
  m.plate(-4, top, -4, 8, 8, C.white);
  let y = top + PLATE;
  // stepped pyramid roof
  for (let i = 0; i < 3; i++) {
    const r = 4 - i;
    m.slope(-r, y, r - 2, r * 2, 's', C.darkRed);
    m.slope(-r, y, -r, r * 2, 'n', C.darkRed);
    if (r - 2 > 0) {
      m.slope(r - 2, y, -r + 2, r * 2 - 4, 'e', C.darkRed);
      m.slope(-r, y, -r + 2, r * 2 - 4, 'w', C.darkRed);
    }
    y += BRICK;
  }
  m.brick(-1, y, -1, 2, 2, C.darkRed);
  y += BRICK;
  m.cone(0, y, 0, C.yellow, { rough: 0.15 });
  m.solid(-4, -4, 4, 4);
  return m;
}

export function station(rng) {
  const m = new Model();
  const W = 28, D = 8, hw = 14, hd = 4;
  const y0 = PLATE;
  plinth(m, W, D, C.darkGrey);
  const courses = 6;
  const bays = [-12, -8, -4, 2, 6, 10];
  for (let c = 0; c < courses; c++) {
    const y = y0 + c * BRICK;
    const col = c === 0 ? C.darkRed : c === 4 ? C.darkRed : C.tan;
    const holes = [];
    if (c >= 1 && c < 4) for (const b of bays) holes.push({ at: b + hw, len: 2, from: 0, to: 1 });
    if (c < 4) holes.push({ at: hw - 2, len: 4, from: 0, to: 1 });
    m.wall(rng, -hw, y, hd - 1, W, 'x', 1, col, { holes });
    m.wall(rng, hw - 1, y, -hd + 1, D - 2, 'z', 1, col);
    m.wall(rng, -hw, y, -hd, W, 'x', 1, col, { holes });
    m.wall(rng, -hw, y, -hd + 1, D - 2, 'z', 1, col);
  }
  for (const b of bays) {
    windowPiece(m, 's', b, y0 + BRICK, 2, 3, hd, { lit: rng.chance(0.55), rng, frame: C.white });
    windowPiece(m, 'n', b, y0 + BRICK, 2, 3, -hd, { lit: rng.chance(0.55), rng });
  }
  door(m, -2, hd, C.darkGreen, 4);
  door(m, 0, hd, C.darkGreen, 4);
  door(m, -1, -hd + 0.6, C.darkGreen, 4);
  const top = y0 + courses * BRICK;
  m.plate(-hw, top, -hd, W, 1, C.white);
  m.plate(-hw, top, hd - 1, W, 1, C.white);
  const roofTop = gableRoof(m, rng, W, D, top + PLATE, C.darkGreen, C.tan, { chimney: true });
  // centre gable with the station clock
  m.group(() => {
    m.box(-2, top + PLATE, hd + 0.2, 4, 3.0, 1.0, C.tan, { studs: false });
    m.round(0, top + PLATE + 1.4, hd + 1.32, 2.2, 0.2, C.white, { quat: [Math.SQRT1_2, 0, 0, Math.SQRT1_2], studs: false });
    m.box(-0.09, top + PLATE + 1.4, hd + 1.46, 0.18, 0.85, 0.12, C.black, { studs: false });
    m.box(-0.09, top + PLATE + 1.4, hd + 1.46, 0.65, 0.16, 0.12, C.black, { studs: false });
    m.slope(-2, top + PLATE + 3.0, hd - 0.6, 4, 's', C.darkRed);
  });
  m.solid(-hw - 0.2, -hd - 0.2, hw + 0.2, hd + 0.2);
  m.roofTop = roofTop;
  return m;
}

// The platform with its canopy, benches and lamps. Track side faces -z.
export function platform(rng) {
  const m = new Model();
  // deck
  for (let x = -18; x < 18; x += 2) {
    m.box(x, 0.4, -2, 2, 0.8, 4, C.lightGrey, { studs: false, layer: 0 });
    m.tile(x, 1.2, -2.5, 2, 0.5, C.yellow, { layer: 1 });
    m.tile(x, 1.2, -1.5, 2, 3.5, (x / 2) % 2 ? C.tan : C.lightGrey, { layer: 1 });
  }
  // canopy posts and roof
  for (const x of [-14, -7, 0, 7, 14]) {
    m.round(x, 1.6, 0.8, 0.6, 4.8, C.darkGreen, { layer: 2, studs: false });
    m.round(x, 1.6, 0.8, 1.1, PLATE, C.darkGreen, { layer: 2, studs: false });
    m.box(x - 0.2, 5.8, -1.6, 0.4, 0.6, 4.0, C.darkGreen, { layer: 3, studs: false });
  }
  for (let x = -16; x < 16; x += 2) {
    m.plate(x, 6.4, -2.2, 2, 5, (x / 2) % 2 ? C.white : C.darkRed, { layer: 4 });
    m.slope(x, 6.8, 0.8, 2, 's', C.darkRed, { layer: 5 });
  }
  // benches and hanging lamps
  for (const x of [-10.5, 3.5, 10.5]) {
    m.group(() => {
      m.box(x - 1.8, 1.6, 1.0, 0.3, 0.7, 0.8, C.black, { studs: false, layer: 6 });
      m.box(x + 1.5, 1.6, 1.0, 0.3, 0.7, 0.8, C.black, { studs: false, layer: 6 });
      m.box(x - 2, 2.3, 0.9, 4, 0.24, 1.1, C.brown, { studs: false, layer: 6 });
      m.box(x - 2, 2.9, 1.9, 4, 0.9, 0.2, C.brown, { studs: false, layer: 6 });
    });
  }
  for (const x of [-10.5, 3.5, 10.5]) {
    m.round(x, 5.7, -0.8, 0.7, 0.6, C.glow, { emissive: 1.4, layer: 7, studs: false });
  }
  m.solid(-18, -2, 18, 2.4);
  return m;
}
