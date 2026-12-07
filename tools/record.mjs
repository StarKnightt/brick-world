// Frame-by-frame recorder. Every frame is a fixed 1/60 s step rendered at 3840x2160, scaled to 1080p and
// piped into NVENC; the sounds the game made are logged and rendered again offline, so picture and sound
// stay in step however long a frame takes.
//   node tools/record.mjs                     all six clips plus the 60 s cut
//   node tools/record.mjs --shots 0,3 --no-cut
//   node tools/record.mjs --seconds 2 --out .shots/rec     (a quick test)
import { serve, launch, open, bye, checkShaders, root, onExit } from './lib/browser.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const value = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const shots = value('shots', '0,1,2,3,4,5').split(',').map(Number);
const FPS = 60, WIDTH = 1920, HEIGHT = 1080;
const limit = Number(value('seconds', '0'));
const outDir = path.resolve(root, value('out', 'media/cinematic'));
const work = path.join(root, '.shots', 'record');
mkdirSync(outDir, { recursive: true });
mkdirSync(work, { recursive: true });

function ffmpeg(list) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...list], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${list.join(' ')}`);
}

function loudness(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const mean = Number(/mean_volume: (-?[\d.]+)/.exec(r.stderr)?.[1]);
  const peak = Number(/max_volume: (-?[\d.]+)/.exec(r.stderr)?.[1]);
  return { mean, peak };
}

const { url } = await serve();
const { page, errors } = await launch({ width: WIDTH, height: HEIGHT });

// the page posts frames and sound to its own origin; they are caught here, no second server needed
let encoder = null, wavTarget = null;
await page.route('**/__frame', async (route) => {
  const body = route.request().postDataBuffer();
  if (!encoder.stdin.write(body)) await new Promise((r) => encoder.stdin.once('drain', r));
  await route.fulfill({ status: 204 });
});
await page.route('**/__sound', async (route) => {
  writeFileSync(wavTarget, route.request().postDataBuffer());
  await route.fulfill({ status: 204 });
});

await open(page, `${url}?hud=0&nostar&capture&quality=high`, errors);
await page.evaluate(([w, h]) => window.__capture.setup(w, h, 2), [WIDTH, HEIGHT]);

const clips = [];
for (const index of shots) {
  const info = await page.evaluate(([i, fps]) => window.__capture.shot(i, fps), [index, FPS]);
  const duration = limit || info.duration;
  const frames = Math.round(duration * FPS);
  const base = `${String(index + 1).padStart(2, '0')}-${info.name}`;
  const silent = path.join(work, `${base}.video.mp4`);
  encoder = spawn('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v', 'h264_nvenc', '-preset', 'p7', '-tune', 'hq', '-rc', 'vbr', '-cq', '19', '-b:v', '0',
    '-maxrate', '30M', '-bufsize', '60M', '-g', '60', '-profile:v', 'high',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-movflags', '+faststart', silent,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const current = encoder;
  onExit(() => current.kill());
  const finished = new Promise((resolve, reject) => current.on('exit', (c) => (c === 0 ? resolve() : reject(new Error(`encoder exit ${c}`)))));

  const t0 = Date.now();
  for (let done = 0; done < frames; done += 30) {
    const n = Math.min(30, frames - done);
    await page.evaluate(async ([count, dt]) => {
      for (let i = 0; i < count; i++) await window.__capture.send('/__frame', dt);
    }, [n, 1 / FPS]);
    checkShaders(errors);
  }
  encoder.stdin.end();
  await finished;

  const events = await page.evaluate(() => window.__capture.events());
  wavTarget = path.join(work, `${base}.wav`);
  await page.evaluate(([e, d, seed]) => window.__capture.sound('/__sound', e, d, { seed }), [events, duration, 5 + index]);
  console.log(`[rec] ${base}: ${frames} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s, ${events.length} sound events`);
  clips.push({ base, silent, wav: wavTarget, events, duration });
}

// one loudness lift for everything, so quiet shots stay quieter than busy ones
let peak = -60;
for (const clip of clips) {
  const l = loudness(clip.wav);
  console.log(`[rec] ${clip.base}: sound mean ${l.mean} dB, peak ${l.peak} dB`);
  if (!Number.isFinite(l.mean) || l.mean < -60) throw new Error(`${clip.base} is silent`);
  peak = Math.max(peak, l.peak);
}
const gain = Math.max(0, Math.min(14, -1.5 - peak));
const master = (duration, fadeIn) => `volume=${(gain + 3).toFixed(1)}dB,alimiter=limit=0.84:level=false,afade=t=in:d=${fadeIn},afade=t=out:st=${(duration - 0.45).toFixed(2)}:d=0.45`;

for (const clip of clips) {
  const out = path.join(outDir, `${clip.base}.mp4`);
  ffmpeg(['-i', clip.silent, '-i', clip.wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', master(clip.duration, 0.12), '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out]);
  console.log('[rec] wrote', path.relative(root, out));
}

if (!args.includes('--no-cut') && clips.length > 1) {
  // one continuous music and ambience bed under all the shots
  let offset = 0;
  const events = [];
  for (const clip of clips) {
    for (const e of clip.events) if (e.t >= 0 && e.t < clip.duration) events.push({ ...e, t: e.t + offset });
    offset += clip.duration;
  }
  wavTarget = path.join(work, 'cut.wav');
  await page.evaluate(([e, d]) => window.__capture.sound('/__sound', e, d, { seed: 5 }), [events, offset]);
  const listFile = path.join(work, 'cut.txt');
  writeFileSync(listFile, clips.map((c) => `file '${c.silent.replace(/\\/g, '/')}'`).join('\n'));
  const out = path.join(outDir, `brick-world-${Math.round(offset)}s.mp4`);
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', listFile, '-i', wavTarget, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', master(offset, 0.3), '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out]);
  console.log('[rec] wrote', path.relative(root, out));
}

const noisy = [...new Set(errors)].filter((e) => !/powerPreference/.test(e));
if (noisy.length) console.log(noisy.slice(0, 8).join('\n'));
rmSync(work, { recursive: true, force: true });
await bye(0);
