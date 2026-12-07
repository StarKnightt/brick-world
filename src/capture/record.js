// Frame-by-frame capture driven by tools/record.mjs: fixed 1/60 s steps, so clips are smooth
// whatever the machine is doing, with every sound logged and rendered again offline.
import { renderSoundtrack, toWav } from '../audio/audio.js';

export function installCapture({ game, audio, canvas }) {
  const out = document.createElement('canvas');
  const out2d = out.getContext('2d', { alpha: false });
  let t0 = 0;

  window.__capture = {
    // render at (width x ratio) and hand back frames scaled down to width x height
    setup(width, height, ratio = 2) {
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      game.resize(width, height, ratio);
      out.width = width;
      out.height = height;
      out2d.imageSmoothingQuality = 'high';
    },
    shot(index, fps = 60) {
      audio.log.length = 0;
      game.setMode('drive');
      game.setMode('cinematic');
      game.director.state.loop = false;
      game.director.enter(index);
      // settle the lens and the parked actors without advancing the shot
      t0 = game.state.time;
      return { name: game.director.shot.name, duration: game.director.shot.duration, frames: Math.round(game.director.shot.duration * fps) };
    },
    async frame(dt, quality = 0.95) {
      game.simulate(dt, null);
      game.render();
      // copy in the same task as the render: a WebGPU canvas is gone once the frame is presented
      out2d.drawImage(canvas, 0, 0, out.width, out.height);
      const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', quality));
      return blob;
    },
    async send(url, dt) {
      const blob = await this.frame(dt);
      await fetch(url, { method: 'POST', body: blob });
      return blob.size;
    },
    events() {
      return audio.log.map((e) => ({ ...e, t: +(e.t - t0).toFixed(4) }));
    },
    async sound(url, events, duration, options) {
      const buffer = await renderSoundtrack(events, duration, options);
      await fetch(url, { method: 'POST', body: toWav(buffer) });
    },
  };
}
