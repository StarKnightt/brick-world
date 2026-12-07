// Median-ish colour of regions in a reference photo. usage: node tools/sample.mjs file "name:x,y,w,h" ...
// Coordinates are fractions of the image size.
import { spawnSync } from 'node:child_process';

const [file, ...regions] = process.argv.slice(2);
for (const r of regions) {
  const [name, box] = r.split(':');
  const [x, y, w, h] = box.split(',').map(Number);
  const vf = `crop=iw*${w}:ih*${h}:iw*${x}:ih*${y},scale=32:32:flags=area`;
  const out = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', vf, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
  const px = [];
  for (let i = 0; i < out.length; i += 3) px.push([out[i], out[i + 1], out[i + 2]]);
  px.sort((a, b) => (a[0] * 2 + a[1] * 7 + a[2]) - (b[0] * 2 + b[1] * 7 + b[2]));
  const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const mean = (list) => [0, 1, 2].map((k) => list.reduce((s, p) => s + p[k], 0) / list.length);
  const n = px.length;
  console.log(`${name.padEnd(18)} median ${hex(mean(px.slice(n * 0.4, n * 0.6)))}  bright ${hex(mean(px.slice(n * 0.9)))}  dark ${hex(mean(px.slice(0, n * 0.1)))}`);
}
