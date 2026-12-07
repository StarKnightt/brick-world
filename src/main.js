import { createRenderer, pickQuality } from './render/renderer.js';
import { createGame } from './game.js';
import { createAudio } from './audio/audio.js';
import { createInput } from './ui/input.js';
import { createHUD } from './ui/hud.js';
import { installCapture } from './capture/record.js';
import { installWorldTaste } from './world-taste-hook.js';

const params = new URLSearchParams(location.search);
const showHUD = params.get('hud') !== '0';
const capture = params.has('capture');

// fixed shots, used by ?cam=name and by the visual checks
const CAMERAS = {
  hero: { position: [-19.6, 8.6, 49], target: [-19.2, 3.4, 19], fov: 34, lens: { deep: 1.5, near: 0.9, tilt: 0.9 }, focus: 24 },
  wide: { position: [-68, 52, 96], target: [-4, 0, 2], fov: 38, shadow: 110, lens: { deep: 1.4, near: 0.8 } },
  ground: { position: [-25.5, 3.9, 7.5], target: [-11, 3.1, 19.5], fov: 34, lens: { deep: 0.9 }, noTraffic: true },
  away: { position: [-62, 11, -2], target: [-20, 2, 14], fov: 36, lens: { deep: 1.2 } },
  motion: { position: [31, 8, -75], target: [12, 3, -58], fov: 36, lens: { deep: 1.3 }, train: -14 },
};

// the loading screen is plain HTML in index.html, up before this script has even arrived
const loader = window.__loader;
// let what has just changed on it reach the screen before the next long stretch (a hidden tab gets no frames)
const painted = () => new Promise((r) => { setTimeout(r, 120); requestAnimationFrame(() => setTimeout(r, 0)); });

async function boot() {
  loader.set(0.2, 'finding the baseplates');
  await painted();
  const canvas = document.getElementById('view');
  const quality = pickQuality(params);
  let renderer, gpu;
  try {
    ({ renderer, gpu } = await createRenderer(canvas, quality, params));
  } catch (e) {
    loader.fail('this browser could not start 3D graphics (WebGPU or WebGL 2)');
    throw e;
  }
  // Building the town and the first shader compiles can each stop the screen drawing, the second for more
  // than a second. So: let the falling bricks land first, and change only the words until it is over.
  loader.set(0.2, 'sorting the colours');
  await loader.settled();
  await painted();

  const audio = createAudio({ record: capture });
  const game = createGame({ renderer, quality, params, audio });
  const touch = matchMedia('(pointer: coarse)').matches;
  let hud = null;

  const resize = () => {
    if (!capture) game.resize(innerWidth, innerHeight);
  };

  function action(name) {
    if (name === 'cinematic') {
      const next = game.state.mode === 'cinematic' ? 'drive' : 'cinematic';
      game.setMode(next);
      input.release();
      hud?.setCinematic(next === 'cinematic');
    } else if (name === 'escape' && game.state.mode === 'cinematic') action('cinematic');
    else if (name === 'sound') {
      audio.unlock();
      audio.setMuted(!audio.muted);
      hud?.setSound(!audio.muted);
    } else if (name === 'rebuild') {
      if (game.state.mode === 'cinematic') game.director.enter(game.director.state.index);
      else game.restart();
    } else if (name === 'next' && game.state.mode === 'cinematic') game.director.next();
    else if (name === 'hud') hud?.toggle();
  }

  if (showHUD && !capture) {
    hud = createHUD({ onAction: action, touch });
    hud.setSound(!audio.muted);
  }
  const input = createInput(canvas, {
    onAction: action,
    onGesture: () => audio.unlock(),
    onLock: (lock) => hud?.setLock(lock),
    canLook: () => game.state.mode === 'drive' && !game.state.free,
    stick: hud?.stick,
  });
  hud?.setLock(input.lock);

  addEventListener('resize', resize);
  game.resize(innerWidth, innerHeight);
  loader.set(0.2, 'warming up the sun');
  await painted();

  // warm up: draw one frame with everything present so no shader compiles in the middle of a build
  game.restart({ everything: true });
  for (const rig of [game.car.rig, ...game.traffic.cars.map((c) => c.rig), ...game.train.cars.map((c) => c.rig), ...game.boats.boats.map((b) => b.rig)]) rig.build();
  game.camera.position.set(-70, 60, 100);
  game.camera.lookAt(0, 0, 0);
  game.camera.updateMatrixWorld();
  await game.post.compile((done) => loader.set(0.5 + done * 0.42, 'warming up the sun'));
  loader.set(0.94, 'opening the box');
  await painted();
  game.render();
  await new Promise((r) => setTimeout(r, 0));
  game.restart({ everything: params.has('all') });

  const view = params.get('view');
  if (view) {
    const n = view.split(',').map(Number);
    game.state.free = { position: n.slice(0, 3), target: n.slice(3, 6), fov: n[6] || 36 };
  }
  if (params.has('director')) {
    game.setMode('cinematic');
    game.director.enter(Number(params.get('director')) || 0);
    if (params.has('hold')) game.director.state.loop = false;
    hud?.setCinematic(true);
  }

  installWorldTaste({
    camera: game.camera,
    cameras: CAMERAS,
    setView: (shot) => {
      game.state.free = { ...shot, build: false };
      game.director.stop();
      game.builder.prebuildWhere(() => true);
      game.traffic.show(!shot.noTraffic);
      if (shot.train !== undefined) game.rollTrain(shot.train);
    },
    setTimeScale: (s) => { game.state.timeScale = s; },
  });

  let frames = 0, last = performance.now();
  // the town holds still until the loading screen starts to lift, so its first moves are not hidden
  let revealed = false;
  const fps = [];
  function frame(now) {
    const dt = revealed ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 0;
    last = now;
    if (game.director.active) {
      const drive = input.read();
      if (drive.throttle || drive.steer) action('cinematic');
    }
    game.simulate(dt * game.state.timeScale, input);
    game.render();
    hud?.update(dt, game.builder.progress, Math.abs(game.car.state.speed) > 2);
    if (frames === 2) loader.done(() => { revealed = true; });
    frames++;
    if (params.has('debug')) {
      fps.push(dt);
      if (fps.length === 240) {
        const sorted = [...fps].sort((a, b) => a - b);
        console.log('[perf] fps', (240 / fps.reduce((a, b) => a + b, 0)).toFixed(1), 'p99ms', (sorted[237] * 1000).toFixed(1), 'calls', renderer.info.render.drawCalls, 'tris', renderer.info.render.triangles);
        fps.length = 0;
      }
    }
  }

  document.addEventListener('visibilitychange', () => {
    audio.suspend(document.hidden);
    last = performance.now();
  });

  if (capture) installCapture({ game, audio, canvas });
  else renderer.setAnimationLoop(() => frame(performance.now()));

  window.__game = {
    ...game, gpu, quality, renderer, audio, input, action,
    get frames() { return frames; },
    get time() { return game.state.time; },
    ready: true,
  };
}

boot().catch((e) => {
  console.error(e);
  loader.fail('something went wrong while building the town: reload to try again');
  window.__bootError = String(e?.stack ?? e);
});
