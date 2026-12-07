// Brick vehicles. Model space: forward is +z, the road surface is y = 0.
import { Model, C, BRICK, PLATE } from '../bricks/model.js';

const H = Math.SQRT1_2;
const FACE_Z = [H, 0, 0, H];  // stand a round part up so it faces forward
const FACE_X = [0, 0, H, H];  // ... or sideways

export const WHEEL_R = 0.95;
export const CAR_WHEELS = [[-1.95, WHEEL_R, 2.15, true], [1.95, WHEEL_R, 2.15, true], [-1.95, WHEEL_R, -2.15, false], [1.95, WHEEL_R, -2.15, false]];

function lamps(m, z, front, y = 1.9) {
  for (const x of [-1.15, 1.15]) {
    if (front) m.round(x, y - 0.12, z, 0.78, 0.24, C.glow, { quat: FACE_Z, studs: false, emissive: 0.45, rough: 0.1 });
    else m.round(x, y - 0.1, z, 0.55, 0.2, C.red, { quat: FACE_Z, studs: false, emissive: 0.9, rough: 0.1 });
  }
}

// The open two-seater you drive.
export function playerCar(body = C.red, stripe = C.white) {
  const m = new Model();
  // chassis and sills
  m.box(-1.4, 0.7, -3.4, 2.8, PLATE, 6.8, C.darkGrey, { studs: false, layer: 0 });
  m.box(-2, 1.1, -1.25, 4, 0.8, 2.5, body, { studs: false, layer: 1 });
  // front: hood with a nose slope
  m.box(-2, 1.1, 1.25, 4, 0.8, 0.9, body, { studs: false, layer: 1 });
  m.box(-1.4, 1.1, 2.1, 2.8, 0.8, 1.5, body, { studs: false, layer: 1 });
  m.box(-2, 1.9, 1.25, 4, PLATE, 1.7, body, { studs: false, layer: 2 });
  m.box(-0.5, 2.3, 1.25, 1, 0.14, 2.0, stripe, { studs: false, layer: 3 });
  m.box(-1.4, 1.9, 2.95, 2.8, 0.22, 0.65, body, { studs: false, layer: 2 });
  // fenders over the wheels
  for (const x of [-2.55, 1.55]) {
    for (const z of [1.15, -3.15]) {
      m.box(x, 2.02, z, 1, 0.3, 2, body, { studs: false, layer: 3, rough: 0.18 });
    }
  }
  // rear deck
  m.box(-2, 1.1, -2.15, 4, 0.8, 0.9, body, { studs: false, layer: 1 });
  m.box(-1.4, 1.1, -3.5, 2.8, 0.8, 1.4, body, { studs: false, layer: 1 });
  m.box(-2, 1.9, -3.3, 4, 0.8, 1.7, body, { layer: 2 });
  m.box(-2, 2.7, -3.3, 4, PLATE, 0.8, stripe, { layer: 4 });
  // cockpit: side walls, seats, wheel, windscreen
  for (const x of [-2, 1.4]) m.box(x, 1.9, -1.6, 0.6, 0.7, 2.85, body, { studs: false, layer: 3 });
  m.box(-1.4, 1.9, -1.6, 2.8, 1.5, 0.45, C.black, { studs: false, layer: 3 });
  m.round(0.55, 2.55, 0.55, 1.0, 0.16, C.black, { quat: [0.42, 0, 0, 0.91], studs: false, layer: 4 });
  m.group(() => {
    m.box(-1.9, 2.3, 1.2, 0.2, 1.5, 0.22, C.black, { studs: false, layer: 5 });
    m.box(1.7, 2.3, 1.2, 0.2, 1.5, 0.22, C.black, { studs: false, layer: 5 });
    m.box(-1.9, 3.7, 1.2, 3.8, 0.2, 0.22, C.black, { studs: false, layer: 5 });
    m.box(-1.8, 2.3, 1.24, 3.6, 0.2, 0.14, C.lightGrey, { studs: false, layer: 5, rough: 0.12 });
  });
  // bumpers, lamps, plate without text
  m.box(-2.1, 0.8, 3.55, 4.2, 0.55, 0.45, C.lightGrey, { studs: false, layer: 5, rough: 0.14 });
  m.box(-2.1, 0.8, -3.95, 4.2, 0.55, 0.45, C.lightGrey, { studs: false, layer: 5, rough: 0.14 });
  lamps(m, 3.62, true, 1.7);
  lamps(m, -3.52, false, 1.75);
  m.box(-0.6, 1.2, -3.98, 1.2, 0.5, 0.06, C.white, { studs: false, layer: 6 });
  return m;
}

export const SEAT = { x: 0.0, y: 1.5, z: -0.75 };

// A little town car or van with a roof.
export function townCar(color, { van = false, roof = C.white } = {}) {
  const m = new Model();
  m.box(-1.4, 0.7, -3.2, 2.8, PLATE, 6.4, C.darkGrey, { studs: false, layer: 0 });
  m.box(-2, 1.1, -1.25, 4, 0.9, 2.5, color, { studs: false, layer: 1 });
  m.box(-2, 1.1, 1.25, 4, 0.9, 0.9, color, { studs: false, layer: 1 });
  m.box(-2, 1.1, -2.15, 4, 0.9, 0.9, color, { studs: false, layer: 1 });
  m.box(-1.4, 1.1, 2.1, 2.8, 0.9, 1.2, color, { studs: false, layer: 1 });
  m.box(-1.4, 1.1, -3.3, 2.8, 0.9, 1.2, color, { studs: false, layer: 1 });
  for (const x of [-2.55, 1.55]) for (const z of [1.15, -3.15]) m.box(x, 2.0, z, 1, 0.3, 2, color, { studs: false, layer: 2 });
  m.box(-2, 2.0, 1.1, 4, PLATE, 2.2, color, { layer: 2 });
  const back = van ? -3.3 : -2.1;
  if (!van) m.box(-2, 2.0, -3.3, 4, PLATE, 1.2, color, { layer: 2 });
  m.box(-1.9, 2.0, back, 3.8, BRICK, 1.1 - back, C.glass, { studs: false, rough: 0.06, layer: 3 });
  for (const x of [-1.95, 1.65]) {
    m.box(x, 2.0, back - 0.05, 0.3, BRICK, 0.4, color, { studs: false, layer: 3 });
    m.box(x, 2.0, 0.8, 0.3, BRICK, 0.4, color, { studs: false, layer: 3 });
    if (van) m.box(x, 2.0, -1.3, 0.3, BRICK, 1.0, color, { studs: false, layer: 3 });
  }
  if (van) m.box(-2, 2.0, back - 0.02, 4, BRICK, 1.2, color, { studs: false, layer: 3 });
  m.box(-2, 2.0 + BRICK, back - 0.05, 4, PLATE, 1.25 - back, roof, { layer: 4 });
  m.box(-2.1, 0.8, 3.25, 4.2, 0.55, 0.4, C.lightGrey, { studs: false, layer: 5 });
  m.box(-2.1, 0.8, -3.65, 4.2, 0.55, 0.4, C.lightGrey, { studs: false, layer: 5 });
  lamps(m, 3.32, true, 1.6);
  lamps(m, -3.32, false, 1.65);
  return m;
}

export const TRAIN_WHEEL_R = 0.8;
export const RAIL_TOP = 0.64;
const wheelY = RAIL_TOP + TRAIN_WHEEL_R;
export const LOCO_WHEELS = [[-1.55, wheelY, 2.4], [1.55, wheelY, 2.4], [-1.55, wheelY, 0.2], [1.55, wheelY, 0.2], [-1.55, wheelY, -2.2], [1.55, wheelY, -2.2]];
export const COACH_WHEELS = [[-1.55, wheelY, 2.6], [1.55, wheelY, 2.6], [-1.55, wheelY, -2.6], [1.55, wheelY, -2.6]];

export function locomotive() {
  const m = new Model();
  const y = 1.55;
  m.box(-1.1, y - 0.1, -4, 2.2, 0.5, 8, C.black, { studs: false, layer: 0 });
  m.box(-2, y + 0.4, -4, 4, PLATE, 8, C.darkRed, { studs: false, layer: 1 });
  // boiler lying along the engine
  m.round(0, y + 2.2 - 2.25, 1.45, 3.0, 4.5, C.darkGreen, { quat: FACE_Z, studs: false, layer: 2 });
  for (const z of [-0.3, 1.4, 3.1]) m.round(0, y + 2.2 - 0.14, z, 3.18, 0.28, C.yellow, { quat: FACE_Z, studs: false, rough: 0.14, layer: 3 });
  m.round(0, y + 2.2 - 0.2, 3.85, 2.6, 0.4, C.black, { quat: FACE_Z, studs: false, layer: 3 });
  m.round(0, y + 2.2 - 0.12, 4.12, 0.9, 0.24, C.glow, { quat: FACE_Z, studs: false, emissive: 1.1, layer: 4 });
  // chimney and dome
  m.round(0, y + 3.4, 2.7, 0.9, 1.3, C.black, { studs: false, layer: 4 });
  m.round(0, y + 4.7, 2.7, 1.5, PLATE, C.black, { studs: false, layer: 5 });
  m.round(0, y + 3.45, 0.6, 1.4, 0.8, C.yellow, { rough: 0.14, layer: 4 });
  // cab
  m.box(-2, y + 0.8, -4, 4, 1.4, 3, C.darkGreen, { studs: false, layer: 2 });
  for (const x of [-2, 1.5]) for (const z of [-4, -1.5]) m.box(x, y + 2.2, z, 0.5, 1.8, 0.5, C.darkGreen, { studs: false, layer: 3 });
  m.box(-1.9, y + 2.2, -3.55, 3.8, 1.8, 2.1, C.glow, { studs: false, emissive: 0.35, layer: 3 });
  m.box(-2.3, y + 4.0, -4.3, 4.6, PLATE, 3.6, C.red, { layer: 5 });
  // buffer beam and cow catcher
  m.box(-2, y, 4.0, 4, 0.8, 0.5, C.red, { studs: false, layer: 4 });
  m.slope(-1.5, y - 0.75, 3.4, 3, 's', C.black, { studs: false, layer: 4 });
  for (const x of [-1.2, 1.2]) m.round(x, y + 0.2, 4.65, 0.7, 0.4, C.lightGrey, { quat: FACE_Z, studs: false, layer: 5 });
  return m;
}

export function coach(color) {
  const m = new Model();
  const y = 1.55;
  m.box(-1.1, y - 0.1, -4, 2.2, 0.5, 8, C.black, { studs: false, layer: 0 });
  m.box(-2, y + 0.4, -4.2, 4, PLATE, 8.4, C.darkGrey, { studs: false, layer: 1 });
  m.box(-2, y + 0.8, -4.2, 4, 1.2, 8.4, color, { studs: false, layer: 2 });
  m.box(-1.85, y + 2.0, -4.05, 3.7, 1.5, 8.1, C.glow, { studs: false, emissive: 0.5, rough: 0.1, layer: 3 });
  for (const x of [-2, 1.75]) {
    for (let z = -4.2; z <= 4.0; z += 2.04) m.box(x, y + 2.0, z, 0.25, 1.5, 0.4, color, { studs: false, layer: 4 });
  }
  for (const z of [-4.2, 3.95]) m.box(-2, y + 2.0, z, 4, 1.5, 0.25, color, { studs: false, layer: 4 });
  m.box(-2, y + 3.5, -4.2, 4, PLATE, 8.4, C.white, { studs: false, layer: 5 });
  m.box(-1.6, y + 3.9, -3.8, 3.2, PLATE, 7.6, C.lightGrey, { layer: 6 });
  for (const z of [-4.6, 4.2]) m.box(-0.4, y + 0.1, z, 0.8, 0.4, 0.4, C.black, { studs: false, layer: 6 });
  return m;
}

// A harbour boat. Model space: bow towards +z, waterline y = 0.
export function boat(hull = C.blue, cabin = C.white) {
  const m = new Model();
  m.box(-2, -0.3, -3.5, 4, 0.6, 6.5, C.darkRed, { studs: false, layer: 0 });
  m.box(-1.2, -0.3, 3.0, 2.4, 0.6, 1.2, C.darkRed, { studs: false, layer: 0 });
  m.box(-2.3, 0.3, -3.8, 4.6, 0.9, 6.8, hull, { studs: false, layer: 1 });
  m.box(-1.6, 0.3, 3.0, 3.2, 0.9, 1.3, hull, { studs: false, layer: 1 });
  m.box(-0.8, 0.3, 4.3, 1.6, 0.9, 0.9, hull, { studs: false, layer: 1 });
  m.box(-2.3, 1.2, -3.8, 4.6, 0.3, 6.8, C.white, { studs: false, layer: 2 });
  m.box(-1.9, 1.3, -3.4, 3.8, 0.35, 6.2, C.nougat, { studs: false, layer: 3 });
  m.box(-1.4, 1.65, -2.6, 2.8, 1.9, 2.6, cabin, { studs: false, layer: 4 });
  m.box(-1.45, 2.4, -2.2, 2.9, 0.8, 1.8, C.glass, { studs: false, layer: 5, rough: 0.05 });
  m.box(-1.0, 2.4, -2.65, 2.0, 0.8, 2.7, C.glass, { studs: false, layer: 5, rough: 0.05 });
  m.box(-1.7, 3.55, -2.9, 3.4, PLATE, 3.2, C.red, { layer: 6 });
  m.round(0, 3.95, -2.0, 0.9, 1.0, C.red, { layer: 7 });
  m.round(0, 4.95, -2.0, 1.0, 0.25, C.black, { layer: 8 });
  m.round(0, 1.65, 2.2, 0.28, 3.8, C.lightGrey, { studs: false, layer: 6 });
  m.box(-0.04, 4.4, 2.2, 0.08, 0.9, 1.5, C.yellow, { studs: false, layer: 7 });
  m.round(0, 5.45, 2.2, 0.45, 0.4, C.glow, { studs: false, emissive: 1.8, layer: 8 });
  for (const x of [-2.4, 2.4]) {
    m.round(x, 0.6, -0.8, 1.3, 0.36, C.orange, { quat: FACE_X, studs: false, layer: 8 });
  }
  return m;
}
