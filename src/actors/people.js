// Little townsfolk: original toy figures with mitten hands and drawn faces, all parts instanced.
import {
  InstancedMesh, MeshStandardNodeMaterial, Matrix4, Quaternion, Vector3, Euler, Color,
  CapsuleGeometry, SphereGeometry, CylinderGeometry, LatheGeometry, Vector2, CanvasTexture, SRGBColorSpace,
} from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/rng.js';
import { damp, dampAngle, clamp } from '../core/math.js';

const STEP = 1.55; // ground covered per half stride, matches the leg swing

function faceTexture(kind) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 192;
  const g = c.getContext('2d');
  g.lineCap = 'round';
  const eye = (x) => {
    g.fillStyle = '#16100c';
    g.beginPath(); g.ellipse(x, 78, 13, 17, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(x - 4, 71, 4.5, 0, Math.PI * 2); g.fill();
  };
  eye(86); eye(170);
  g.strokeStyle = '#2a140c';
  g.lineWidth = 8;
  if (kind === 0) { g.beginPath(); g.arc(128, 104, 36, 0.18 * Math.PI, 0.82 * Math.PI); g.stroke(); }
  else if (kind === 1) {
    g.fillStyle = '#5a1c14';
    g.beginPath(); g.moveTo(92, 120); g.quadraticCurveTo(128, 178, 164, 120); g.closePath(); g.fill(); g.stroke();
  } else if (kind === 2) {
    g.beginPath(); g.arc(128, 108, 30, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    g.fillStyle = 'rgba(150,70,30,0.75)';
    for (const [x, y] of [[66, 108], [78, 118], [60, 120], [190, 108], [178, 118], [196, 120]]) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
  } else {
    g.beginPath(); g.arc(128, 108, 32, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    g.lineWidth = 6;
    for (const x of [86, 170]) { g.beginPath(); g.arc(x, 78, 27, 0, Math.PI * 2); g.stroke(); }
    g.beginPath(); g.moveTo(113, 76); g.lineTo(143, 76); g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function taperedBox(w0, w1, h, d, r) {
  const g = new RoundedBoxGeometry(1, h, d, 2, r);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getY(i) / h + 0.5;
    p.setX(i, p.getX(i) * (w0 + (w1 - w0) * u));
  }
  g.computeVertexNormals();
  return g;
}

const lathe = (pts, seg = 20) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg);

function hairGeometries() {
  const dome = (r, phi) => new SphereGeometry(r, 22, 12, 0, Math.PI * 2, 0, phi);
  const clean = (g) => { const n = g.toNonIndexed(); n.deleteAttribute('uv'); return n; };
  // short crop
  const short = dome(0.69, Math.PI * 0.46); short.scale(1, 0.95, 1); short.translate(0, 0.02, -0.03);
  // bob: dome plus a skirt round the back
  const top = dome(0.71, Math.PI * 0.45); top.translate(0, 0.04, -0.02);
  const skirt = new CylinderGeometry(0.71, 0.76, 0.8, 22, 1, true, Math.PI * 0.4, Math.PI * 1.2);
  skirt.translate(0, -0.28, -0.02);
  const bob = mergeGeometries([clean(top), clean(skirt)]);
  // cap with a brim
  const crown = dome(0.68, Math.PI * 0.48); crown.translate(0, 0.06, 0);
  const brim = new CylinderGeometry(0.5, 0.5, 0.1, 20); brim.scale(1, 1, 1.1); brim.translate(0, 0.16, 0.5);
  const cap = mergeGeometries([clean(crown), clean(brim)]);
  // top-knot
  const base = dome(0.69, Math.PI * 0.46);
  const bun = new SphereGeometry(0.28, 14, 10); bun.translate(0, 0.7, -0.18);
  const knot = mergeGeometries([clean(base), clean(bun)]);
  return [short, bob, cap, knot];
}

const SHIRTS = [0xc4160c, 0x0a57b8, 0xf7c317, 0x22772f, 0xeeece4, 0xf57a10, 0x36aebf, 0xa88bc9, 0xf07fa6, 0x3c4043];
const TROUSERS = [0x0c3566, 0x3c4043, 0x5b2c13, 0x948360, 0x17191b, 0x12492b, 0x7a1010];
const SKINS = [0xf7c13a, 0xf1c08c, 0xc98a55, 0x8a5433, 0xf7c13a, 0xe9ac74];
const HAIR = [0x3a1c0c, 0x17191b, 0x8a4a1c, 0xd9a441, 0x9ea2a2, 0xa62f12];
const CAPS = [0xc4160c, 0x0a57b8, 0x22772f, 0xf7c317];

// where everyone starts and what they do
function cast() {
  const walk = (a, b, y, extra = {}) => ({ mode: 'walk', a, b, y, ...extra });
  const loop = (c, r, y, extra = {}) => ({ mode: 'loop', c, r, y, ...extra });
  const stand = (x, z, y, face, extra = {}) => ({ mode: 'stand', x, z, y, face, ...extra });
  const sit = (x, z, y, face) => ({ mode: 'sit', x, z, y, face });
  const E = Math.PI / 2, W = -Math.PI / 2, S = 0, N = Math.PI;
  return [
    walk([-15.9, -21], [-15.9, 2], 0.4),
    walk([-15.9, 1.5], [-15.9, -9], 0.4),
    walk([-27.5, 34], [-27.5, -20], 0.4),
    walk([-27.5, -22], [-27.5, 8], 0.4, { small: true }),
    walk([-8, 35.9], [37, 35.9], 0.4),
    walk([34, 36.2], [-6, 36.2], 0.4, { small: true }),
    walk([-11, -23.8], [37, -23.8], 0.4),
    walk([-1, -38.6], [30, -38.6], 0.4),
    walk([-11, 1.8], [24, 1.8], 0.4),
    loop([14.5, 24.5], 5.6, 0.1),
    loop([14.5, 24.5], 6.6, 0.1, { small: true, back: true }),
    walk([14.4, 33.5], [14.4, 29.5], 0.1),
    stand(1.5, -57.2, 1.6, N),
    stand(8.5, -57.4, 1.6, N + 0.5, { small: true }),
    stand(10.2, -57.1, 1.6, N - 0.4),
    stand(21.5, -57.3, 1.6, W),
    sit(-31.6, -13.8, 0.12, W),
    sit(26.8, 1.2, 0.4, E),
    sit(34.2, 1.2, 0.4, W),
    stand(-54, -8.2, 0.6, 0.35, { greeter: true }),
    stand(-15.8, 6, 0.4, W - 0.7, { greeter: true }),
    stand(-1.5, 26, 0.12, W, { greeter: true }),
    stand(7, -40, 0.4, S, { greeter: true }),
    stand(-30.8, 9, 0.12, E - 0.5, { greeter: true }),
  ];
}

export function createPeople(scene) {
  const rng = mulberry32(4711);
  const list = cast();
  const n = list.length;
  const material = new MeshStandardNodeMaterial({ roughness: 0.27, metalness: 0 });

  const mesh = (geometry, count, mat = material, shadow = true) => {
    const m = new InstancedMesh(geometry, mat, count);
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  };

  const legGeo = new RoundedBoxGeometry(0.66, 1.5, 0.78, 2, 0.14);
  legGeo.translate(0, -0.72, 0);
  const foot = new RoundedBoxGeometry(0.68, 0.34, 0.98, 2, 0.12);
  foot.translate(0, -1.34, 0.1);
  const legs = mesh(mergeGeometries([legGeo, foot]), n * 2);
  const hips = mesh(new RoundedBoxGeometry(1.42, 0.34, 0.82, 2, 0.1), n);
  const torso = mesh(taperedBox(1.58, 1.16, 1.5, 0.82, 0.14), n);
  const armGeo = new CapsuleGeometry(0.21, 0.82, 6, 12);
  armGeo.translate(0, -0.5, 0);
  const arms = mesh(armGeo, n * 2);
  const handGeo = new SphereGeometry(0.25, 14, 10);
  handGeo.scale(0.9, 1.1, 1);
  handGeo.translate(0, -1.2, 0);
  const hands = mesh(handGeo, n * 2);
  const heads = mesh(lathe([[0, -0.58], [0.34, -0.58], [0.4, -0.52], [0.5, -0.5], [0.61, -0.4], [0.63, -0.2], [0.63, 0.3], [0.6, 0.45], [0.48, 0.55], [0, 0.56]], 28), n);
  const faces = [0, 1, 2, 3].map((k) => {
    const g = new CylinderGeometry(0.638, 0.638, 0.84, 24, 1, true, -0.95, 1.9);
    const mat = new MeshStandardNodeMaterial({ map: faceTexture(k), alphaTest: 0.35, roughness: 0.27 });
    return mesh(g, n, mat, false);
  });
  const hairs = hairGeometries().map((g) => mesh(g, n));

  const zero = new Matrix4().makeScale(0, 0, 0);
  for (const m of [legs, arms, hands]) for (let i = 0; i < n * 2; i++) m.setMatrixAt(i, zero);
  for (const m of [hips, torso, heads, ...faces, ...hairs]) for (let i = 0; i < n; i++) m.setMatrixAt(i, zero);

  const colour = new Color();
  const people = list.map((spec, i) => {
    const shirt = rng.pick(SHIRTS), legsColour = rng.pick(TROUSERS), skin = rng.pick(SKINS);
    const style = rng.int(0, 3);
    const hairColour = style === 2 ? rng.pick(CAPS) : rng.pick(HAIR);
    const face = rng.int(0, 3);
    for (const k of [0, 1]) {
      legs.setColorAt(i * 2 + k, colour.setHex(legsColour));
      arms.setColorAt(i * 2 + k, colour.setHex(shirt));
      hands.setColorAt(i * 2 + k, colour.setHex(skin));
    }
    hips.setColorAt(i, colour.setHex(legsColour));
    torso.setColorAt(i, colour.setHex(shirt));
    heads.setColorAt(i, colour.setHex(skin));
    for (const f of faces) f.setColorAt(i, colour.setHex(0xffffff));
    for (const h of hairs) h.setColorAt(i, colour.setHex(hairColour));
    const p = {
      ...spec, i, style, face,
      scale: (spec.small ? 0.74 : 0.98) * rng.range(0.96, 1.04),
      speed: rng.range(1.7, 2.7) * (spec.small ? 1.1 : 1),
      phase: rng() * 6, t: rng() * 40, wave: 0, born: null, heading: spec.face ?? 0,
      px: spec.x ?? 0, pz: spec.z ?? 0, along: rng(), dir: spec.back ? -1 : 1, pause: 0,
      hopX: 0, hopZ: 0, hop: 0, walkAmount: 0, headTurn: 0, headGoal: 0, headTimer: 0,
      waveTimer: rng.range(3, 12),
    };
    position(p, 0);
    return p;
  });

  function position(p, dt) {
    if (p.mode === 'walk') {
      const dx = p.b[0] - p.a[0], dz = p.b[1] - p.a[1];
      const len = Math.hypot(dx, dz);
      if (p.pause <= 0) p.along += (p.dir * p.speed * p.walkAmount * dt) / len;
      if (p.along > 1) { p.along = 1; p.dir = -1; p.pause = 1.5 + (p.t % 2); }
      if (p.along < 0) { p.along = 0; p.dir = 1; p.pause = 1.5 + (p.t % 3); }
      p.px = p.a[0] + dx * p.along;
      p.pz = p.a[1] + dz * p.along;
      return Math.atan2(dx * p.dir, dz * p.dir);
    }
    if (p.mode === 'loop') {
      p.along += (p.dir * p.speed * p.walkAmount * dt) / p.r;
      p.px = p.c[0] + Math.cos(p.along) * p.r;
      p.pz = p.c[1] + Math.sin(p.along) * p.r;
      return Math.atan2(-Math.sin(p.along) * p.dir, Math.cos(p.along) * p.dir);
    }
    return p.face;
  }

  const root = new Matrix4(), part = new Matrix4(), local = new Matrix4();
  const q = new Quaternion(), e = new Euler(), v = new Vector3(), s = new Vector3(), one = new Vector3(1, 1, 1);

  // put one part: offset and rotation in the figure's own space, with its assembly drop
  function put(mesh_, index, p, time, order, x, y, z, rx = 0, ry = 0, rz = 0) {
    const t = time - p.born - order * 0.09;
    if (t < 0) { mesh_.setMatrixAt(index, zero); return; }
    const k = clamp(t / 0.34, 0, 1);
    const drop = (1 - k * k) * 5.5;
    e.set(rx, ry, rz, 'XYZ');
    q.setFromEuler(e);
    local.compose(v.set(x, y + drop / p.scale, z), q, one);
    part.multiplyMatrices(root, local);
    mesh_.setMatrixAt(index, part);
  }

  function pose(p, time, y) {
    const i = p.i;
    e.set(0, p.heading, 0);
    q.setFromEuler(e);
    const sitting = p.mode === 'sit';
    const swing = Math.sin(p.phase) * 0.5 * p.walkAmount;
    const bob = Math.abs(Math.cos(p.phase)) * 0.09 * p.walkAmount + Math.sin(p.t * 1.9) * 0.012;
    const lean = Math.sin(p.t * 0.8) * 0.03 * (1 - p.walkAmount);
    root.compose(v.set(p.px + p.hopX, y + p.hop, p.pz + p.hopZ), q, s.setScalar(p.scale));

    const hipY = sitting ? 1.2 : 1.45;
    const legA = sitting ? -1.5 : swing, legB = sitting ? -1.5 : -swing;
    put(legs, i * 2, p, time, 0, -0.36, hipY, 0, legA);
    put(legs, i * 2 + 1, p, time, 1, 0.36, hipY, 0, legB);
    put(hips, i, p, time, 2, 0, hipY + 0.06, 0);
    put(torso, i, p, time, 3, 0, hipY + 0.94 + bob, 0, 0, 0, lean);

    const shoulder = hipY + 1.45 + bob;
    const w = p.wave;
    const waveZ = 2.55 + Math.sin(p.t * 9) * 0.38;
    const restA = sitting ? -0.5 : -swing * 0.9, restB = sitting ? -0.5 : swing * 0.9;
    // the figure's right hand (-x) does the waving
    put(arms, i * 2, p, time, 4, -0.86, shoulder, 0, restA * (1 - w), 0, -0.14 * (1 - w) - waveZ * w);
    put(hands, i * 2, p, time, 4, -0.86, shoulder, 0, restA * (1 - w), 0, -0.14 * (1 - w) - waveZ * w);
    put(arms, i * 2 + 1, p, time, 5, 0.86, shoulder, 0, restB, 0, 0.14);
    put(hands, i * 2 + 1, p, time, 5, 0.86, shoulder, 0, restB, 0, 0.14);

    const headY = hipY + 2.3 + bob * 1.2;
    put(heads, i, p, time, 6, 0, headY, 0, 0, p.headTurn);
    for (let k = 0; k < 4; k++) {
      if (k === p.face) put(faces[k], i, p, time, 6, 0, headY, 0, 0, p.headTurn);
      if (k === p.style) put(hairs[k], i, p, time, 7.5, 0, headY + 0.08, 0, 0, p.headTurn);
    }
  }

  // ready: (x, z) => boolean, true once the ground there has been built
  function update(dt, time, car, ready, onAppear) {
    for (const p of people) {
      if (p.born === null) {
        if (!ready(p.px, p.pz, p.y)) continue;
        p.born = time + 0.2 + ((p.i * 0.37) % 1.1);
        onAppear?.(p);
      }
      p.t += dt;
      const dx = car.x - p.px, dz = car.z - p.pz;
      const dist = Math.hypot(dx, dz);

      // wave at the car, or now and then at nobody in particular
      p.waveTimer -= dt;
      if (p.waveTimer < -2.2) p.waveTimer = 6 + (p.t % 7);
      const wantsWave = (dist < 17 && dist > 4) || (p.greeter && p.waveTimer < 0) || (p.mode === 'stand' && p.waveTimer < -0.8);
      p.wave = damp(p.wave, wantsWave ? 1 : 0, 6, dt);

      p.pause = Math.max(0, p.pause - dt);
      const walking = (p.mode === 'walk' || p.mode === 'loop') && p.pause <= 0 && !(dist < 9 && Math.abs(car.speed) < 3);
      p.walkAmount = damp(p.walkAmount, walking && time > p.born + 1 ? 1 : 0, 7, dt);

      let heading = position(p, dt);
      if (p.walkAmount > 0.05) p.phase += (p.speed * p.walkAmount * dt / (STEP * p.scale)) * Math.PI;

      // turn to face a nearby car when not walking
      if (p.walkAmount < 0.3 && p.mode !== 'sit' && dist < 17) heading = Math.atan2(dx, dz);
      p.heading = dampAngle(p.heading, heading, 5, dt);

      p.headTimer -= dt;
      if (p.headTimer <= 0) { p.headTimer = 1.5 + ((p.t * 7) % 3); p.headGoal = Math.sin(p.t * 13) * 0.7; }
      let goal = p.headGoal;
      if (dist < 22) goal = clamp(Math.atan2(Math.sin(Math.atan2(dx, dz) - p.heading), Math.cos(Math.atan2(dx, dz) - p.heading)), -1.1, 1.1);
      p.headTurn = damp(p.headTurn, goal, 5, dt);

      // hop out of the way of the bumper
      let jx = 0, jz = 0;
      if (dist < 6.5 && Math.abs(car.speed) > 1.5 && p.mode !== 'sit') {
        const side = Math.sign(dx * Math.cos(car.heading) - dz * Math.sin(car.heading)) || 1;
        jx = -Math.cos(car.heading) * side * 4.2;
        jz = Math.sin(car.heading) * side * 4.2;
      }
      const gx = damp(p.hopX, jx, jx || jz ? 9 : 1.4, dt), gz = damp(p.hopZ, jz, jx || jz ? 9 : 1.4, dt);
      const moved = Math.hypot(gx - p.hopX, gz - p.hopZ) / Math.max(dt, 1e-4);
      p.hop = damp(p.hop, moved > 4 ? 1.3 : 0, 10, dt);
      p.hopX = gx; p.hopZ = gz;

      pose(p, time, p.y);
    }
    for (const m of [legs, hips, torso, arms, hands, heads, ...faces, ...hairs]) m.instanceMatrix.needsUpdate = true;
  }

  function reset() {
    for (const p of people) { p.born = null; p.hop = p.hopX = p.hopZ = 0; }
    for (const m of [legs, arms, hands]) { for (let i = 0; i < n * 2; i++) m.setMatrixAt(i, zero); m.instanceMatrix.needsUpdate = true; }
    for (const m of [hips, torso, heads, ...faces, ...hairs]) { for (let i = 0; i < n; i++) m.setMatrixAt(i, zero); m.instanceMatrix.needsUpdate = true; }
  }

  return { update, reset, people };
}

// A figure sitting in the player's car (static, merged into a few meshes).
export function createDriver(parent) {
  const mat = (hex) => new MeshStandardNodeMaterial({ color: hex, roughness: 0.27 });
  const group = [];
  const add = (geometry, material, x, y, z, rx = 0, rz = 0) => {
    const m = new InstancedMesh(geometry, material, 1);
    const q = new Quaternion().setFromEuler(new Euler(rx, 0, rz));
    m.setMatrixAt(0, new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(1, 1, 1)));
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    parent.add(m);
    group.push(m);
    return m;
  };
  const shirt = mat(0xeeece4), skin = mat(0xf7c13a);
  add(taperedBox(1.58, 1.16, 1.5, 0.82, 0.14), shirt, 0, 2.55, -0.8);
  const arm = new CapsuleGeometry(0.21, 0.82, 6, 12);
  arm.translate(0, -0.5, 0);
  for (const side of [-1, 1]) {
    add(arm, shirt, side * 0.8, 3.05, -0.8, -1.05, side * 0.1);
    add(new SphereGeometry(0.24, 12, 8), skin, side * 0.72, 2.5, 0.22);
  }
  add(lathe([[0, -0.58], [0.34, -0.58], [0.4, -0.52], [0.5, -0.5], [0.61, -0.4], [0.63, -0.2], [0.63, 0.3], [0.6, 0.45], [0.48, 0.55], [0, 0.56]], 28), skin, 0, 3.9, -0.8);
  add(new CylinderGeometry(0.638, 0.638, 0.84, 24, 1, true, -0.95, 1.9), new MeshStandardNodeMaterial({ map: faceTexture(1), alphaTest: 0.35, roughness: 0.27 }), 0, 3.9, -0.8);
  const hat = hairGeometries()[2];
  add(hat, mat(0x1565c0), 0, 3.98, -0.8);
  return { show: (v) => group.forEach((m) => (m.visible = v)) };
}
