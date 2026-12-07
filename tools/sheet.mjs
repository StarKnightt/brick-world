// Labelled contact sheet of images, made with ffmpeg (2D only, no GPU work).
// usage: node tools/sheet.mjs out.png cols file...
import { spawnSync } from 'node:child_process';

const [out, colsArg, ...files] = process.argv.slice(2);
const cols = +colsArg;
const W = 420, H = 300;
const args = ['-y', '-v', 'error'];
for (const f of files) args.push('-i', f);
const parts = files.map((f, i) => {
  const label = f.replace(/\\/g, '/').split('/').slice(-2).join('/').slice(0, 44).replace(/[':%\\]/g, '_');
  return `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0x222222,` +
    `drawtext=fontfile='C\\:/Windows/Fonts/arial.ttf':text='${label}':x=6:y=6:fontsize=15:fontcolor=white:box=1:boxcolor=black@0.65[v${i}]`;
});
const layout = files.map((_, i) => `${(i % cols) * W}_${Math.floor(i / cols) * H}`).join('|');
const tail = files.length > 1
  ? files.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${files.length}:layout=${layout}:fill=0x222222[o]`
  : '[v0]null[o]';
args.push('-filter_complex', `${parts.join(';')};${tail}`, '-map', '[o]', '-frames:v', '1', out);
const r = spawnSync('ffmpeg', args, { stdio: 'inherit' });
process.exit(r.status ?? 1);
