// Live playback plus a log of every sound event, so recordings can re-render the same soundtrack.
import { createSynth } from './synth.js';

const STORE = 'brick-world:sound';

export function createAudio({ record = false } = {}) {
  let ctx = null, synth = null;
  let muted = false;
  try { muted = localStorage.getItem(STORE) === '0'; } catch {}
  const log = [];
  let logging = record;
  let simNow = 0;

  function unlock() {
    if (record) return;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC({ latencyHint: 'interactive' });
      synth = createSynth(ctx);
      synth.start(ctx.currentTime + 0.05);
      synth.fade(ctx.currentTime, muted ? 0 : 0.9, 0.5);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function play(name, args = {}, delay = 0) {
    if (logging) log.push({ t: simNow + delay, name, args: { ...args } });
    if (synth && !muted && ctx.state === 'running') synth[name](ctx.currentTime + 0.012 + delay, args);
  }

  function update(time) {
    simNow = time;
    if (synth && ctx.state === 'running') {
      synth.skipTo(ctx.currentTime);
      synth.schedule(ctx.currentTime + 0.35);
    }
  }

  function setMuted(v) {
    muted = v;
    try { localStorage.setItem(STORE, v ? '0' : '1'); } catch {}
    if (synth) synth.fade(ctx.currentTime, v ? 0 : 0.9, 0.08);
  }

  function suspend(hidden) {
    if (!ctx) return;
    if (hidden) ctx.suspend(); else ctx.resume();
  }

  return {
    unlock, play, update, setMuted, suspend, log,
    get muted() { return muted; },
    set logging(v) { logging = v; },
  };
}

// Render logged events (times relative to t0) plus music and ambience into one stereo buffer.
export async function renderSoundtrack(events, duration, { seed = 5, sampleRate = 48000, bedOnly = false } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
  const synth = createSynth(ctx, { seed });
  synth.start(0);
  synth.schedule(duration);
  if (!bedOnly) {
    for (const e of [...events].sort((a, b) => a.t - b.t)) {
      if (e.t < 0 || e.t >= duration) continue;
      synth[e.name](e.t, e.args);
    }
  }
  return ctx.startRendering();
}

export function toWav(buffer) {
  const channels = buffer.numberOfChannels, n = buffer.length, sr = buffer.sampleRate;
  const bytes = new ArrayBuffer(44 + n * channels * 2);
  const v = new DataView(bytes);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + n * channels * 2, true); str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * channels * 2, true); v.setUint16(32, channels * 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * channels * 2, true);
  const data = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < channels; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([bytes], { type: 'audio/wav' });
}
