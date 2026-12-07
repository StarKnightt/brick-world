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
const clip = (n) => {
  const name = readdirSync(clips).find((f) => f.startsWith(String(n).padStart(2, '0') + '-') && f.endsWith('.mp4'));
  if (!name) throw new Error(`clip ${n} not found in media/cinematic`);
  return path.join(clips, name);
};

// [clip, second, file name]
const STILLS = [
  [1, 1.15, '01-first-bricks'],
  [1, 9.2, '02-two-houses'],
  [2, 2.1, '03-lake-road'],
  [3, 6.2, '04-park'],
  [4, 9.7, '05-station'],
  [5, 3.6, '06-harbour'],
  [6, 9.6, '07-whole-table'],
];
for (const [n, at, name] of STILLS) {
  ffmpeg(['-ss', String(at), '-i', clip(n), '-frames:v', '1', '-vf', 'scale=1600:-2:flags=lanczos', '-c:v', 'libwebp', '-quality', '84', path.join(out, `${name}.webp`)]);
}

// the reel: a couple of seconds of each shot
const REEL = [[1, 0.2, 2.4], [2, 1.2, 1.7], [3, 2.4, 1.7], [4, 7.9, 1.8], [5, 3.0, 1.7], [6, 3.4, 3.0]];
const inputs = REEL.flatMap(([n, at, len]) => ['-ss', String(at), '-t', String(len), '-i', clip(n)]);
const chains = REEL.map((_, i) => `[${i}:v]fps=12,scale=800:-2:flags=lanczos,setpts=PTS-STARTPTS[v${i}]`).join(';');
const concat = `${REEL.map((_, i) => `[v${i}]`).join('')}concat=n=${REEL.length}:v=1:a=0[v]`;
ffmpeg([...inputs, '-filter_complex', `${chains};${concat}`, '-map', '[v]', '-c:v', 'libwebp_anim', '-quality', '62', '-compression_level', '5', '-loop', '0', path.join(out, 'reel.webp')]);

for (const f of readdirSync(out).filter((n) => n.endsWith('.webp'))) {
  console.log(f, `${(statSync(path.join(out, f)).size / 1024).toFixed(0)} KB`);
}
