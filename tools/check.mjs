// Runs the world-taste world-check against refs/ with the dev server, then verifies it used the GPU.
//   node tools/check.mjs [--wait 6000]
import { serve, bye, root, onExit } from './lib/browser.mjs';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

// a clone of github.com/StarKnightt/world-taste next to this folder, or point WORLD_CHECK at the script
const script = process.env.WORLD_CHECK ?? path.resolve(root, '../world-taste/skills/world-taste/scripts/world-check.mjs');
const { url } = await serve();
const args = [script, '--url', `${url}?all&nostar&quality=high`, '--refs', 'refs', '--out', '.world-check', '--headed', '--size', '1600x900', '--wait', '20000'];
const code = await new Promise((resolve) => {
  const child = spawn(process.execPath, args, { cwd: root, stdio: 'inherit' });
  onExit(() => child.kill());
  child.on('exit', resolve);
});

// world-check allows a software fallback, so read its report and refuse anything that is not the GPU
const out = path.join(root, '.world-check');
const runs = readdirSync(out).map((d) => path.join(out, d)).filter((d) => statSync(d).isDirectory());
const latest = [out, ...runs].filter((d) => { try { statSync(path.join(d, 'report.md')); return true; } catch { return false; } })
  .sort((a, b) => statSync(path.join(b, 'report.md')).mtimeMs - statSync(path.join(a, 'report.md')).mtimeMs)[0];
const report = readFileSync(path.join(latest, 'report.md'), 'utf8');
const line = report.split('\n').find((l) => /renderer/i.test(l)) ?? '(no renderer line)';
console.log('[gpu]', line.trim());
console.log('report:', path.join(latest, 'report.md'));
if (!/nvidia/i.test(line)) await bye(1, `world-check did not run on the NVIDIA GPU: ${line}`);
await bye(code ?? 0);
