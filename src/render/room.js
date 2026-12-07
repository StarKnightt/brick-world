// The room around the table, built in code: a window with the low sun in it, walls, a shelf, a lamp
// and a string of lights. Rendered once into a cube map for the background and the reflections.
import {
  Scene, Group, Mesh, MeshBasicNodeMaterial, SphereGeometry, PlaneGeometry, BoxGeometry, CylinderGeometry,
  CubeCamera, CubeRenderTarget, HalfFloatType, PMREMGenerator, Color, BackSide, DoubleSide,
} from 'three/webgpu';
import { vec3, float, mix, smoothstep, positionLocal, uv, mx_noise_float } from 'three/tsl';
import { SUN_DIR } from './lights.js';
import { mulberry32 } from '../core/rng.js';

const R = 400;
const col = (hex) => new Color(hex);
const v3 = (hex, k = 1) => { const c = col(hex); return vec3(c.r * k, c.g * k, c.b * k); };

function flat(hex, intensity = 1) {
  const m = new MeshBasicNodeMaterial({ side: DoubleSide });
  m.colorNode = v3(hex, intensity);
  m.fog = false;
  return m;
}

// place a group on the room sphere at azimuth (from +x towards +z) and elevation, facing the centre
function placeAt(group, azimuth, elevation, radius) {
  group.position.set(
    Math.cos(elevation) * Math.cos(azimuth) * radius,
    Math.sin(elevation) * radius,
    Math.cos(elevation) * Math.sin(azimuth) * radius,
  );
  group.lookAt(0, group.position.y, 0);
}

function buildRoom() {
  const scene = new Scene();
  const rng = mulberry32(31);

  // walls, floor and ceiling as one gradient sphere
  const shell = new MeshBasicNodeMaterial({ side: BackSide });
  const dir = positionLocal.normalize();
  const sunDir = vec3(SUN_DIR.x, SUN_DIR.y, SUN_DIR.z);
  // floor boards and a rug below the horizon, seen past the table from higher angles
  const boards = mx_noise_float(vec3(dir.x.mul(3.0), dir.z.mul(26.0), float(2))).mul(0.18).add(1);
  const rug = smoothstep(0.04, 0.09, mx_noise_float(vec3(dir.x.mul(2.2), dir.z.mul(2.2), float(7))));
  let floorColour = mix(v3(0x7c4c2c).mul(boards), v3(0x39566b), rug.mul(0.75));
  // pools of window light across the floor
  const patch = smoothstep(0.12, 0.2, mx_noise_float(vec3(dir.x.mul(5.5), dir.z.mul(3.2), float(11))));
  floorColour = floorColour.add(v3(0xffb56a, 0.34).mul(patch));
  // skirting board, then a pale wall
  let c = mix(floorColour, v3(0xcdbba2), smoothstep(-0.112, -0.104, dir.y));
  c = mix(c, v3(0x8f7a68), smoothstep(-0.084, -0.078, dir.y));
  c = mix(c, v3(0xa59484), smoothstep(-0.08, 0.1, dir.y));
  c = mix(c, v3(0xc4b29b), smoothstep(0.12, 0.42, dir.y));
  c = mix(c, v3(0x6e5c50), smoothstep(0.5, 0.88, dir.y));
  const near = dir.dot(sunDir).max(0);
  c = c.add(v3(0xffa75a, 0.5).mul(near.pow(5)));
  c = c.mul(mx_noise_float(dir.mul(6)).mul(0.13).add(1));
  shell.colorNode = c;
  scene.add(new Mesh(new SphereGeometry(R, 48, 32), shell));

  const box = (g, w, h, d, x, y, z, mat) => {
    const m = new Mesh(new BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };

  // the window: warm sky, a treeline, mullions, curtains
  const windowAt = (azimuth, elevation, width, height, radius, glow, top, bottom, curtains) => {
    const g = new Group();
    const pane = new MeshBasicNodeMaterial({ side: DoubleSide });
    const t = uv().y;
    let sky = mix(v3(bottom), v3(top), smoothstep(0.08, 0.85, t)).mul(glow);
    sky = sky.mul(mx_noise_float(vec3(uv().x.mul(5), t.mul(7), float(0))).mul(0.16).add(1));
    // far trees and roofs seen through the glass
    const ridge = mx_noise_float(vec3(uv().x.mul(9), float(3), float(0))).mul(0.12).add(0.2);
    sky = mix(v3(0x66743a, 1.5), sky, smoothstep(ridge, ridge.add(0.025), t));
    pane.colorNode = sky;
    g.add(new Mesh(new PlaneGeometry(width, height), pane));
    const frame = flat(0xe8c9a4, 0.75);
    const f = width * 0.035;
    box(g, width + f * 2, f, 2, 0, height / 2, 1, frame);
    box(g, width + f * 3, f * 1.6, 5, 0, -height / 2, 2, frame);
    box(g, f, height, 2, -width / 2, 0, 1, frame);
    box(g, f, height, 2, width / 2, 0, 1, frame);
    box(g, f * 0.7, height, 2, -width / 6, 0, 1, frame);
    box(g, f * 0.7, height, 2, width / 6, 0, 1, frame);
    box(g, width, f * 0.7, 2, 0, height * 0.12, 1, frame);
    if (curtains) {
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const w = width * 0.055;
          box(g, w, height * 1.28, 4, side * (width / 2 + w * (i + 0.8)), -height * 0.04, 4 + (i % 2) * 4, flat(i % 2 ? 0xc98a5c : 0xa96a45, i % 2 ? 0.9 : 0.62));
        }
      }
    }
    placeAt(g, azimuth, elevation, radius);
    scene.add(g);
    return g;
  };
  const sunAz = Math.atan2(SUN_DIR.z, SUN_DIR.x);
  windowAt(sunAz, 0.3, 215, 165, 340, 3.8, 0xbfd8f8, 0xffc27a, true);
  // the sun itself, small and fierce, for a crisp glint on glossy tops
  const sunBall = new Mesh(new SphereGeometry(9, 16, 12), flat(0xffd49a, 9));
  sunBall.position.copy(SUN_DIR).multiplyScalar(325);
  scene.add(sunBall);
  // a second, cooler window on the far side
  windowAt(sunAz + Math.PI * 0.86, 0.22, 150, 120, 350, 1.7, 0x9dc0f4, 0xe8e6e4, false);

  // bookshelf along the north wall
  const shelf = new Group();
  const wood = flat(0x6b4128, 0.85);
  const books = [0xb8442f, 0x2f6aa8, 0xd8a531, 0x3f7a4a, 0xd9cdb4, 0x7a3f63, 0x30404f];
  for (let row = 0; row < 3; row++) {
    const y = row * 40 - 28;
    box(shelf, 170, 4, 24, 0, y, 0, wood);
    let x = -80;
    while (x < 78) {
      const w = rng.range(4, 9), h = rng.range(16, 31);
      if (rng.chance(0.14)) { x += rng.range(8, 22); continue; }
      box(shelf, w, h, 18, x + w / 2, y + 2 + h / 2, 0, flat(rng.pick(books), rng.range(0.4, 0.85)));
      x += w + 0.6;
    }
  }
  box(shelf, 5, 130, 24, -87, 10, 0, wood);
  box(shelf, 5, 130, 24, 87, 10, 0, wood);
  placeAt(shelf, -Math.PI * 0.46, 0.09, 330);
  scene.add(shelf);

  // standing lamp
  const lamp = new Group();
  const shade = new Mesh(new CylinderGeometry(17, 27, 30, 24, 1, true), flat(0xffc27a, 2.6));
  shade.position.y = 34;
  lamp.add(shade);
  box(lamp, 3, 110, 3, 0, -34, 0, flat(0x3a2a20, 0.8));
  placeAt(lamp, -Math.PI * 0.12, 0.1, 300);
  scene.add(lamp);

  // a potted plant
  const plant = new Group();
  const pot = new Mesh(new CylinderGeometry(20, 15, 30, 20), flat(0xb0603c, 0.8));
  pot.position.y = -22;
  plant.add(pot);
  for (let i = 0; i < 70; i++) {
    const leaf = new Mesh(new SphereGeometry(rng.range(5, 10), 8, 6), flat(rng.pick([0x31502a, 0x46692f, 0x5d7c34]), rng.range(0.55, 1.1)));
    leaf.position.set(rng.range(-30, 30), rng.range(-6, 55), rng.range(-14, 14));
    leaf.scale.set(1, 0.45, 1);
    plant.add(leaf);
  }
  placeAt(plant, sunAz + 0.62, 0.08, 305);
  scene.add(plant);

  // chair back and sofa shapes so the lower background has some structure
  for (const [az, hex, w, h] of [[Math.PI * 0.4, 0x6d7a86, 170, 55], [Math.PI * 0.68, 0x8a4b3a, 80, 70], [-Math.PI * 0.72, 0x59704f, 120, 48]]) {
    const g = new Group();
    box(g, w, h, 30, 0, 0, 0, flat(hex, 0.62));
    box(g, w * 1.04, h * 0.18, 36, 0, h / 2, 0, flat(hex, 0.85));
    placeAt(g, az, -0.05, 330);
    scene.add(g);
  }

  // low furniture and toy tubs standing on the floor, all the way round
  const tubs = [0xd8382c, 0x1f74c4, 0xf0b81d, 0x3f9a48, 0xe9e4d8];
  for (let i = 0; i < 17; i++) {
    const g = new Group();
    const az = (i / 17) * Math.PI * 2 + rng.range(-0.1, 0.1);
    if (i % 3 === 0) {
      // a sideboard with drawers and a few things on top
      const w = rng.range(60, 100);
      box(g, w, 34, 24, 0, 0, 0, flat(0x8a5c3a, 0.9));
      box(g, w + 4, 3, 28, 0, 18, 0, flat(0xc89a6a, 1));
      for (let d = -1; d <= 1; d++) box(g, w / 3.4, 12, 2, d * w / 3.2, 0, 13, flat(0xd8c4a4, 0.8));
      for (let k = 0; k < 3; k++) box(g, rng.range(6, 13), rng.range(8, 20), 10, rng.range(-w / 2.4, w / 2.4), 28, 0, flat(rng.pick(tubs), 0.8));
    } else {
      // a tub of spare bricks, or a floor cushion
      const w = rng.range(24, 46), h = rng.range(16, 28), hex = rng.pick(tubs);
      box(g, w, h, 22, 0, -8, 0, flat(hex, 0.62));
      box(g, w + 3, 3, 25, 0, -8 + h / 2, 0, flat(hex, 1.05));
      for (let k = 0; k < 9; k++) box(g, rng.range(5, 11), rng.range(4, 7), 7, rng.range(-w / 2.3, w / 2.3), -4 + h / 2 + rng.range(0, 4), rng.range(-5, 5), flat(rng.pick(tubs), rng.range(0.7, 1.1)));
    }
    placeAt(g, az, -0.135 + rng.range(-0.02, 0.015), 318);
    scene.add(g);
  }

  // picture frames
  for (const [az, el, w, h] of [[Math.PI * 0.22, 0.3, 44, 56], [Math.PI * 0.34, 0.24, 34, 34], [-Math.PI * 0.27, 0.34, 52, 40]]) {
    const g = new Group();
    box(g, w, h, 3, 0, 0, 0, flat(0x3b261a, 1));
    box(g, w - 9, h - 9, 4, 0, 0, 1, flat(rng.pick([0xd9c7a8, 0x9fb6c4, 0xe0a56a]), 0.9));
    placeAt(g, az, el, 340);
    scene.add(g);
  }

  // fairy lights, which the lens turns into round bokeh
  const bulbs = [0xffc36a, 0xffdca0, 0xff9d5c, 0xfff0cf];
  for (let i = 0; i < 130; i++) {
    const u = i / 130;
    const az = u * Math.PI * 2;
    const sag = Math.abs(Math.sin(u * Math.PI * 14));
    const el = 0.2 - sag * 0.055 + rng.range(-0.008, 0.008);
    const away = Math.cos(az - sunAz);
    if (away > 0.82) continue;
    const b = new Mesh(new SphereGeometry(1.7, 8, 6), flat(rng.pick(bulbs), rng.range(5, 11)));
    b.position.set(Math.cos(el) * Math.cos(az) * 312, Math.sin(el) * 312, Math.cos(el) * Math.sin(az) * 312);
    scene.add(b);
  }
  return scene;
}

export function createEnvironment(renderer, scene) {
  const room = buildRoom();

  const target = new CubeRenderTarget(1024, { type: HalfFloatType });
  const camera = new CubeCamera(1, 1200, target);
  camera.position.set(0, 0, 0);
  camera.update(renderer, room);
  scene.background = target.texture;
  scene.backgroundIntensity = 1;

  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.015, 1, 1200);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.76;
  pmrem.dispose();

  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return { background: target, env };
}
