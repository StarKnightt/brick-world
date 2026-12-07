// Every sound in the game, synthesised. Works on a live AudioContext or an OfflineAudioContext:
// all calls take the time `when`, so a recorded run can be rendered again sample for sample.
import { mulberry32 } from '../core/rng.js';

const TAU = Math.PI * 2;

// ---- brick snaps, generated sample by sample ---------------------------------
function snapBuffer(ctx, rng, big) {
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * (big ? 0.16 : 0.09));
  const buf = ctx.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  const f1 = (big ? 820 : 1500) * rng.range(0.9, 1.12);
  const f2 = f1 * rng.range(2.25, 2.6);
  const gap = Math.floor(sr * rng.range(0.006, 0.011)); // the second half of the snap
  let lp = 0, hp = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const white = rng() * 2 - 1;
    lp += (white - lp) * 0.55;
    hp = 0.86 * (hp + lp - prev);
    prev = lp;
    let s = hp * Math.exp(-t * 900) * 0.9;
    s += Math.sin(TAU * f1 * t) * Math.exp(-t * (big ? 70 : 120)) * 0.42;
    s += Math.sin(TAU * f2 * t + 1) * Math.exp(-t * 190) * 0.2;
    if (i > gap) {
      const u = (i - gap) / sr;
      s += hp * Math.exp(-u * 1300) * 0.75 + Math.sin(TAU * f1 * 1.34 * u) * Math.exp(-u * 160) * 0.22;
    }
    if (big) s += Math.sin(TAU * 170 * t) * Math.exp(-t * 48) * 0.55;
    d[i] = s * Math.min(1, i / 12) * Math.min(1, (n - i) / 200);
  }
  return buf;
}

function noiseBuffer(ctx, rng, seconds, brown = false) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) {
    const w = rng() * 2 - 1;
    if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w;
  }
  return buf;
}

function impulse(ctx, rng, seconds = 1.1) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      lp += (rng() * 2 - 1 - lp) * 0.4;
      d[i] = lp * Math.pow(1 - i / n, 3.2) * (i < 200 ? i / 200 : 1);
    }
  }
  return buf;
}

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// C major with gentle borrowed colour, two bars per chord
const CHORDS = [
  { bass: 48, tones: [60, 64, 67, 71] }, // Cmaj7
  { bass: 45, tones: [60, 64, 69, 72] }, // Am7
  { bass: 41, tones: [60, 65, 69, 72] }, // Fmaj
  { bass: 43, tones: [62, 67, 71, 74] }, // G
  { bass: 40, tones: [59, 64, 67, 71] }, // Em7
  { bass: 45, tones: [60, 64, 69, 76] }, // Am
  { bass: 38, tones: [60, 65, 69, 74] }, // Dm7
  { bass: 43, tones: [59, 62, 67, 74] }, // G
];
const BEAT = 60 / 76;

export function createSynth(ctx, { seed = 5, destination = ctx.destination } = {}) {
  const rng = mulberry32(seed);
  const master = ctx.createGain();
  master.gain.value = 0.9;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.knee.value = 8;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  master.connect(limiter);
  limiter.connect(destination);

  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(ctx, rng);
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  reverb.connect(wet);
  wet.connect(master);

  const bus = (level, send) => {
    const g = ctx.createGain();
    g.gain.value = level;
    g.connect(master);
    if (send) {
      const s = ctx.createGain();
      s.gain.value = send;
      g.connect(s);
      s.connect(reverb);
    }
    return g;
  };
  const sfx = bus(0.85, 0.16);
  const ambience = bus(0.55, 0.1);
  const music = bus(0.42, 0.4);

  const small = [0, 1, 2, 3, 4, 5, 6].map(() => snapBuffer(ctx, rng, false));
  const big = [0, 1, 2, 3].map(() => snapBuffer(ctx, rng, true));
  const white = noiseBuffer(ctx, rng, 1.5);
  const brown = noiseBuffer(ctx, rng, 4, true);

  const panner = (pan, to) => {
    if (!ctx.createStereoPanner) return to;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(to);
    return p;
  };

  function envelope(when, attack, peak, decay, to) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(peak, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);
    g.connect(to);
    return g;
  }

  function tone(when, type, freq, { attack = 0.004, peak = 0.2, decay = 0.4, to = sfx, glide = null } = {}) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, when);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, when + attack + decay);
    o.connect(envelope(when, attack, peak, decay, to));
    o.start(when);
    o.stop(when + attack + decay + 0.05);
    return o;
  }

  function noise(when, { type = 'bandpass', freq = 1000, q = 1, peak = 0.2, attack = 0.005, decay = 0.15, to = sfx, buffer = white } = {}) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f);
    f.connect(envelope(when, attack, peak, decay, to));
    src.start(when, (when * 7.31) % 1);
    src.stop(when + attack + decay + 0.05);
  }

  // ---- continuous voices ------------------------------------------------------
  const loop = (buffer, filterType, freq, q, to) => {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f);
    f.connect(g);
    g.connect(to);
    return { src, filter: f, gain: g };
  };
  const room = loop(brown, 'lowpass', 340, 0.4, ambience);
  const water = loop(brown, 'bandpass', 520, 0.7, ambience);
  const lap = ctx.createOscillator();
  lap.frequency.value = 0.37;
  const lapDepth = ctx.createGain();
  lapDepth.gain.value = 260;
  lap.connect(lapDepth);
  lapDepth.connect(water.filter.frequency);

  // toy motor: two buzzy partials chopped into putts
  const motorGain = ctx.createGain();
  motorGain.gain.value = 0;
  const motorFilter = ctx.createBiquadFilter();
  motorFilter.type = 'lowpass';
  motorFilter.frequency.value = 600;
  const chop = ctx.createGain();
  chop.gain.value = 0.75;
  const putt = ctx.createOscillator();
  putt.type = 'sine';
  putt.frequency.value = 18;
  const puttDepth = ctx.createGain();
  puttDepth.gain.value = 0.25;
  putt.connect(puttDepth);
  puttDepth.connect(chop.gain);
  const motorA = ctx.createOscillator();
  motorA.type = 'sawtooth';
  motorA.frequency.value = 58;
  const motorB = ctx.createOscillator();
  motorB.type = 'square';
  motorB.frequency.value = 117;
  const bGain = ctx.createGain();
  bGain.gain.value = 0.28;
  motorA.connect(motorFilter);
  motorB.connect(bGain);
  bGain.connect(motorFilter);
  motorFilter.connect(chop);
  chop.connect(motorGain);
  motorGain.connect(sfx);

  let started = false;
  let nextBeat = 0, beat = 0, nextBird = 0;
  const songRng = mulberry32(seed * 31 + 1);
  const birdRng = mulberry32(seed * 17 + 9);

  function marimba(when, note, velocity, pan = 0) {
    const out = panner(pan, music);
    const f = midi(note);
    tone(when, 'sine', f, { peak: 0.2 * velocity, decay: 1.1, to: out });
    tone(when, 'sine', f * 3.99, { peak: 0.05 * velocity, decay: 0.16, to: out });
    tone(when, 'triangle', f * 2, { peak: 0.025 * velocity, decay: 0.5, to: out });
  }

  function playBeat(when, i) {
    const bar = Math.floor(i / 4);
    const chord = CHORDS[Math.floor(bar / 2) % CHORDS.length];
    const inBar = i % 4;
    if (inBar === 0) {
      tone(when, 'sine', midi(chord.bass), { attack: 0.02, peak: 0.2, decay: 2.2, to: music });
      for (const n of chord.tones.slice(0, 3)) tone(when, 'triangle', midi(n - 12), { attack: 0.7, peak: 0.028, decay: BEAT * 4, to: music });
    }
    if (inBar === 2 && songRng.chance(0.6)) tone(when, 'sine', midi(chord.bass + 7), { attack: 0.02, peak: 0.1, decay: 1.2, to: music });
    // a rolling figure with gaps, so it breathes
    for (let h = 0; h < 2; h++) {
      const at = when + h * BEAT * 0.5 + (h ? 0.018 : 0);
      const chance = h === 0 ? 0.72 : 0.38;
      if (!songRng.chance(chance)) continue;
      const lift = songRng.chance(0.22) ? 12 : 0;
      const note = chord.tones[songRng.int(0, chord.tones.length - 1)] + lift;
      marimba(at, note, songRng.range(0.45, 0.85), songRng.range(-0.35, 0.35));
    }
    // music-box answer at the end of a phrase
    if (bar % 4 === 3 && inBar === 1) {
      [0, 1, 2].forEach((k) => tone(when + k * BEAT * 0.33, 'sine', midi(chord.tones[k + 1] + 24), { peak: 0.045, decay: 1.4, to: music }));
    }
  }

  function bird(when) {
    const pan = birdRng.range(-0.9, 0.9);
    const out = panner(pan, ambience);
    const base = birdRng.range(2500, 4600);
    const chirps = birdRng.int(2, 5);
    let t = when;
    for (let i = 0; i < chirps; i++) {
      const f = base * birdRng.range(0.85, 1.2);
      tone(t, 'sine', f, { attack: 0.012, peak: birdRng.range(0.012, 0.035), decay: birdRng.range(0.04, 0.11), to: out, glide: f * birdRng.range(0.7, 1.5) });
      t += birdRng.range(0.07, 0.17);
    }
  }

  return {
    master, sfx, music, ambience,

    start(when = ctx.currentTime) {
      if (started) return;
      started = true;
      for (const v of [room, water]) v.src.start(when);
      for (const o of [lap, putt, motorA, motorB]) o.start(when);
      room.gain.gain.setTargetAtTime(0.11, when, 1.5);
      nextBeat = when + 0.6;
      nextBird = when + 1.2;
    },

    // schedule music and birds up to `until`
    schedule(until) {
      while (nextBeat < until) { playBeat(nextBeat, beat); beat++; nextBeat += BEAT; }
      while (nextBird < until) { bird(nextBird); nextBird += birdRng.range(1.6, 5.5); }
    },
    skipTo(now) {
      if (nextBeat < now) nextBeat = now + 0.1;
      if (nextBird < now) nextBird = now + 1;
    },

    click(when, { size = 4, gain = 0.5, pan = 0, rise = 0 } = {}) {
      const heavy = size >= 8;
      const set = heavy ? big : small;
      const src = ctx.createBufferSource();
      src.buffer = set[rng.int(0, set.length - 1)];
      const sizePitch = heavy ? 1.15 - Math.min(0.35, size / 90) : 1.18 - Math.min(0.32, size / 22);
      src.playbackRate.value = sizePitch * (0.9 + rise * 0.28) * rng.range(0.95, 1.05);
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(panner(pan, sfx));
      src.start(when);
    },

    // a build is finished: one solid clunk and a little bright arpeggio
    complete(when, { gain = 0.5, pan = 0, step = 0 } = {}) {
      const src = ctx.createBufferSource();
      src.buffer = big[1];
      src.playbackRate.value = 0.7;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(panner(pan, sfx));
      src.start(when);
      const root = [72, 74, 76, 79, 81][step % 5];
      [0, 4, 7, 12].forEach((n, i) => {
        const out = panner(pan, sfx);
        tone(when + 0.07 + i * 0.075, 'sine', midi(root + n), { peak: 0.085 * gain, decay: 1.2, to: out });
        tone(when + 0.07 + i * 0.075, 'sine', midi(root + n) * 3.01, { peak: 0.018 * gain, decay: 0.3, to: out });
      });
    },

    whoosh(when, { gain = 0.2, pan = 0 } = {}) {
      noise(when, { type: 'bandpass', freq: 700, q: 0.8, peak: gain * 0.35, attack: 0.18, decay: 0.28, to: panner(pan, sfx) });
    },

    whistle(when, { gain = 0.5, pan = 0 } = {}) {
      const out = panner(pan, sfx);
      for (const [d, len] of [[0, 0.32], [0.42, 0.85]]) {
        for (const f of [587, 740, 880]) {
          const o = tone(when + d, 'triangle', f * 0.97, { attack: 0.06, peak: gain * 0.1, decay: len, to: out });
          o.frequency.setTargetAtTime(f, when + d, 0.05);
        }
        noise(when + d, { type: 'bandpass', freq: 1800, q: 2.5, peak: gain * 0.06, attack: 0.04, decay: len, to: out });
      }
    },

    chuff(when, { gain = 0.4, pan = 0 } = {}) {
      noise(when, { type: 'lowpass', freq: 1100, q: 0.5, peak: gain * 0.32, attack: 0.012, decay: 0.12, to: panner(pan, sfx) });
    },

    bump(when, { gain = 0.5 } = {}) {
      tone(when, 'sine', 120, { peak: gain * 0.5, decay: 0.16, glide: 55 });
      for (let i = 0; i < 4; i++) this.click(when + 0.012 + i * 0.028 * rng.range(0.7, 1.4), { size: rng.int(1, 5), gain: gain * 0.35, pan: rng.range(-0.4, 0.4) });
    },

    horn(when, { gain = 0.4 } = {}) {
      for (const d of [0, 0.2]) for (const f of [392, 494]) tone(when + d, 'square', f, { attack: 0.01, peak: gain * 0.06, decay: 0.13 });
    },

    hello(when, { gain = 0.2, pan = 0, note = 76 } = {}) {
      const out = panner(pan, sfx);
      tone(when, 'triangle', midi(note), { attack: 0.02, peak: gain * 0.18, decay: 0.12, to: out, glide: midi(note + 4) });
      tone(when + 0.15, 'triangle', midi(note + 2), { attack: 0.02, peak: gain * 0.18, decay: 0.18, to: out, glide: midi(note - 1) });
    },

    // speed 0..1, load 0..1
    engine(when, { speed = 0, load = 0, on = 1 } = {}) {
      const f = 52 + speed * 118 + load * 8;
      motorA.frequency.setTargetAtTime(f, when, 0.09);
      motorB.frequency.setTargetAtTime(f * 2.01, when, 0.09);
      putt.frequency.setTargetAtTime(13 + speed * 34, when, 0.09);
      motorFilter.frequency.setTargetAtTime(380 + speed * 1100 + load * 300, when, 0.1);
      motorGain.gain.setTargetAtTime(on * (0.022 + speed * 0.045 + load * 0.022), when, 0.12);
    },

    lake(when, { near = 0 } = {}) {
      water.gain.gain.setTargetAtTime(0.02 + near * 0.3, when, 0.4);
    },

    fade(when, level, time = 0.2) {
      master.gain.setTargetAtTime(level, when, time);
    },
  };
}
