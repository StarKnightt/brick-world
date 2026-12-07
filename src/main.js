import { createRenderer, pickQuality } from './render/renderer.js';
import { createGame } from './game.js';
import { createAudio } from './audio/audio.js';
import { createInput } from './ui/input.js';
import { createHUD, createLoader } from './ui/hud.js';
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

async function boot() {
  const loader = showHUD && !capture ? createLoader() : null;
  const canvas = document.getElementById('view');
  const quality = pickQuality(params);
  let renderer, gpu;
  try {
    ({ renderer, gpu } = await createRenderer(canvas, quality, params));
  } catch (e) {
    loader?.fail('this browser could not start 3D graphics (WebGPU or WebGL 2)');
    throw e;
  }
  // let the loader paint before the town is compiled
  await new Promise((r) => setTimeout(r, 30));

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
  const input = createInput(canvas, { onAction: action, onGesture: () => audio.unlock(), stick: hud?.stick });

  addEventListener('resize', resize);
  game.resize(innerWidth, innerHeight);

  // warm up: draw one frame with everything present so no shader compiles in the middle of a build
  game.restart({ everything: true });
  for (const rig of [game.car.rig, ...game.traffic.cars.map((c) => c.rig), ...game.train.cars.map((c) => c.rig), ...game.boats.boats.map((b) => b.rig)]) rig.build();
  game.camera.position.set(-70, 60, 100);
  game.camera.lookAt(0, 0, 0);
  game.camera.updateMatrixWorld();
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
  const fps = [];
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (game.director.active) {
      const drive = input.read();
      if (drive.throttle || drive.steer) action('cinematic');
    }
    game.simulate(dt * game.state.timeScale, input);
    game.render();
    hud?.update(dt, game.builder.progress, Math.abs(game.car.state.speed) > 2);
    if (frames === 2) loader?.done();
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
  window.__bootError = String(e?.stack ?? e);
});
