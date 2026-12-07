// The pictures for the README, cut from the recorded clips (run tools/record.mjs first).
//   node tools/media.mjs
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(fileURLToPath(import.meta.url), '../..');
const clips = path.join(root, 'media', 'cinematic');
const out = path.join(root, 'media');

function ffmpeg(list) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...list], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${list.join(' ')}`);
}
const clip = (shot) => {
  const name = readdirSync(clips).find((f) => /^\d\d-/.test(f) && f.slice(3) === `${shot}.mp4`);
  if (!name) throw new Error(`clip ${shot} not found in media/cinematic`);
  return path.join(clips, name);
};

// [shot, second, file name]
const STILLS = [
  ['first-bricks', 1.15, '01-first-bricks'],
  ['first-bricks', 9.2, '02-two-houses'],
  ['main-street', 2.1, '03-lake-road'],
  ['park', 6.2, '04-park'],
  ['station', 9.7, '05-station'],
  ['harbour', 3.6, '06-harbour'],
  ['reveal', 9.6, '07-whole-table'],
  ['flyover', 5.0, '08-flyover'],
  ['car-macro', 2.0, '09-wheel-height'],
];
for (const [n, at, name] of STILLS) {
  ffmpeg(['-ss', String(at), '-i', clip(n), '-frames:v', '1', '-vf', 'scale=1600:-2:flags=lanczos', '-c:v', 'libwebp', '-quality', '84', path.join(out, `${name}.webp`)]);
}

// the reel: a moment of each of the main shots
const REEL = [['first-bricks', 0.2, 2.4], ['car-macro', 1.6, 1.6], ['park', 2.4, 1.6], ['station', 7.9, 1.6], ['harbour', 3.0, 1.5], ['flyover', 3.0, 1.6], ['reveal', 3.4, 2.7]];
const inputs = REEL.flatMap(([n, at, len]) => ['-ss', String(at), '-t', String(len), '-i', clip(n)]);
const chains = REEL.map((_, i) => `[${i}:v]fps=12,scale=800:-2:flags=lanczos,setpts=PTS-STARTPTS[v${i}]`).join(';');
const concat = `${REEL.map((_, i) => `[v${i}]`).join('')}concat=n=${REEL.length}:v=1:a=0[v]`;
ffmpeg([...inputs, '-filter_complex', `${chains};${concat}`, '-map', '[v]', '-c:v', 'libwebp_anim', '-quality', '62', '-compression_level', '5', '-loop', '0', path.join(out, 'reel.webp')]);

for (const f of readdirSync(out).filter((n) => n.endsWith('.webp'))) {
  console.log(f, `${(statSync(path.join(out, f)).size / 1024).toFixed(0)} KB`);
}
