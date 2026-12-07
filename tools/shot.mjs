// Screenshot the running game.
//   node tools/shot.mjs --q "all&view=..." --wait 2000 --out .shots/a.png [--size 1600x900]
//   several shots in one browser: repeat --shot "name|query|waitMs"
import { serve, launch, open, bye, checkShaders, root } from './lib/browser.mjs';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const value = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const [width, height] = value('size', '1600x900').split('x').map(Number);
const dpr = Number(value('dpr', '1'));
const shots = [];
for (let i = 0; i < args.length; i++) if (args[i] === '--shot') shots.push(args[i + 1]);
if (!shots.length) shots.push(`${value('name', 'shot')}|${value('q', '')}|${value('wait', '2500')}`);

const out = path.join(root, value('dir', '.shots'));
mkdirSync(out, { recursive: true });

const { url } = await serve();
const { page, errors } = await launch({ width, height, dpr, mobile: args.includes('--mobile') });
for (const spec of shots) {
  const [name, query, wait] = spec.split('|');
  errors.length = 0;
  const t0 = Date.now();
  await open(page, `${url}?nostar&${query}`, errors);
  const boot = Date.now() - t0;
  await page.waitForTimeout(Number(wait ?? 2500));
  checkShaders(errors);
  const file = path.join(out, `${name}.png`);
  await page.screenshot({ path: file });
  const info = await page.evaluate(() => {
    const g = window.__game;
    const r = g.renderer.info.render;
    return { frames: g.frames, time: +g.time.toFixed(2), drawCalls: r.drawCalls, triangles: r.triangles, built: +g.builder.progress.toFixed(3) };
  });
  console.log(name, 'boot', boot, 'ms', JSON.stringify(info), '->', file);
  const noisy = [...new Set(errors)];
  if (noisy.length) console.log(noisy.slice(0, 12).join('\n'));
}
await bye(0);
