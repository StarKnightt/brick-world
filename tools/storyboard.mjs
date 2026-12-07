// Renders each cinematic shot at fixed timestamps (deterministic, no realtime clock) into one sheet.
//   node tools/storyboard.mjs [--shots 0,1] [--times 1,4,7,9.8] [--size 640x360]
import { serve, launch, open, bye, checkShaders, root } from './lib/browser.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const args = process.argv.slice(2);
const value = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const asked = value('shots', '');
const times = value('times', '1,3.5,6.5,9.8').split(',').map(Number);
const [width, height] = value('size', '640x360').split('x').map(Number);
const out = path.join(root, '.shots', 'story');
mkdirSync(out, { recursive: true });

const { url } = await serve();
const { page, errors } = await launch({ width, height });
await open(page, `${url}?nostar&hud=0&capture&quality=high`, errors);
await page.evaluate(([w, h]) => window.__capture.setup(w, h, 2), [width, height]);
const count = await page.evaluate(() => window.__game.director.count);
const shots = asked ? asked.split(',').map(Number) : [...Array(count).keys()];

const files = [];
for (const index of shots) {
  const info = await page.evaluate((i) => window.__capture.shot(i), index);
  const dt = 1 / 30;
  let t = 0;
  for (const at of times) {
    const steps = Math.max(1, Math.round((at - t) / dt));
    const data = await page.evaluate(async ([n, step]) => {
      let blob;
      for (let i = 0; i < n; i++) {
        if (i < n - 1) window.__game.simulate(step, null);
        else blob = await window.__capture.frame(step, 0.92);
      }
      return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); });
    }, [steps, dt]);
    t += steps * dt;
    const file = path.join(out, `${index}-${info.name}-${String(at).replace('.', '_')}.jpg`);
    writeFileSync(file, Buffer.from(data, 'base64'));
    files.push(file);
  }
  checkShaders(errors);
  console.log('shot', index, info.name, 'done');
}
const sheet = path.join(root, '.shots', value('out', 'storyboard.png'));
execFileSync('node', [path.join(root, 'tools', 'sheet.mjs'), sheet, String(times.length), ...files], { stdio: 'inherit' });
console.log(sheet);
const noisy = [...new Set(errors)];
if (noisy.length) console.log(noisy.slice(0, 10).join('\n'));
await bye(0);
