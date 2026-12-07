// Scripted playtest: a real keyboard drives a lap while frame times are logged, then wall, water and
// bounds checks. Screenshots land in .perf/.
//   node tools/perf.mjs [--size 1920x1080] [--query quality=low] [--seconds 26] [--tag name]
//   node tools/perf.mjs --tour        frame times for each shot of the cinematic tour instead
import { serve, launch, open, bye, checkShaders, root } from './lib/browser.mjs';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { ROAD_LOOP } from '../src/world/layout.js';

const args = process.argv.slice(2);
const value = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const [width, height] = value('size', '1920x1080').split('x').map(Number);
const seconds = Number(value('seconds', '26'));
const tag = value('tag', 'drive');
const out = path.join(root, '.perf');
mkdirSync(out, { recursive: true });

const { url } = await serve();
const { page, errors } = await launch({ width, height });
const tour = args.includes('--tour');
await open(page, `${url}?nostar&${tour ? 'director=0&hud=0&' : ''}${value('query', '')}`, errors);

if (tour) {
  await page.evaluate(() => {
    const g = window.__game;
    window.__rows = Array.from({ length: g.director.count }, () => ({ name: '', ft: [], slow: [], calls: 0, tris: 0 }));
    g.director.enter(0);
    let last = performance.now(), skip = 2, shot = 0;
    const tick = (now) => {
      const i = g.director.state.index;
      if (i !== shot) {
        if (shot === g.director.count - 1 && i === 0) { window.__done = true; return; }
        shot = i; skip = 1;
      }
      const row = window.__rows[i];
      row.name = g.director.shot.name;
      // the frame in which a shot is set up is reported separately from the running shot
      if (skip > 0) { skip--; row.cut = now - last; } else {
        row.ft.push(now - last);
        if (now - last > 40) row.slow.push(`${g.director.state.t.toFixed(2)}s:${(now - last).toFixed(0)}ms@${new Date().toTimeString().slice(0, 8)}`);
      }
      row.calls = Math.max(row.calls, g.renderer.info.render.drawCalls);
      row.tris = Math.max(row.tris, g.renderer.info.render.triangles);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.waitForFunction(() => window.__done, null, { timeout: 360000, polling: 500 });
  const rows = await page.evaluate(() => window.__rows);
  const stats = (ft) => {
    const a = [...ft].sort((x, y) => x - y);
    const q = (p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
    return `| ${a.length} | ${q(0.5).toFixed(1)} | ${q(0.95).toFixed(1)} | ${q(0.99).toFixed(1)} | ${a[a.length - 1].toFixed(1)} | ${a.filter((x) => x > 20).length} |`;
  };
  console.log('| Shot | Frames | Median | 95th | 99th | Worst | Over 20 ms | cut frame | draws | triangles |');
  for (const r of rows) console.log(`| ${r.name} ${stats(r.ft)} ${r.cut?.toFixed(0)} | ${r.calls} | ${(r.tris / 1e6).toFixed(1)}M |`);
  console.log(`| all ${stats(rows.flatMap((r) => r.ft))}`);
  for (const r of rows) if (r.slow.length) console.log(`slow in ${r.name}: ${r.slow.slice(0, 14).join(' ')}`);
  checkShaders(errors);
  await bye(0);
}
const wait = (ms) => page.waitForTimeout(ms);
const car = () => page.evaluate(() => {
  const g = window.__game, c = g.car.state;
  return { x: c.x, z: c.z, h: c.heading, v: c.speed, built: g.builder.progress, calls: g.renderer.info.render.drawCalls, tris: g.renderer.info.render.triangles };
});

await wait(1500);
await page.evaluate(() => {
  window.__ft = [];
  let last = performance.now();
  const tick = (now) => { window.__ft.push(now - last); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});

// ---- a lap with the keyboard ----------------------------------------------------------
const held = new Set();
const set = async (key, on) => {
  if (on && !held.has(key)) { held.add(key); await page.keyboard.down(key); }
  if (!on && held.has(key)) { held.delete(key); await page.keyboard.up(key); }
};
const point = [0, 0, 0, 0];
let s = null;
function nearest(x, z) {
  let best = 0, bestD = Infinity;
  const from = s === null ? 0 : s - 6, to = s === null ? ROAD_LOOP.length : s + 14;
  for (let u = from; u <= to; u += 0.5) {
    ROAD_LOOP.at(u, point);
    const lx = point[0] - point[3] * 2.4, lz = point[1] + point[2] * 2.4;
    const d = Math.hypot(lx - x, lz - z);
    if (d < bestD) { bestD = d; best = u; }
  }
  return [best, bestD];
}

const start = Date.now();
let shot = 0, worstOff = 0, topSpeed = 0;
while (Date.now() - start < seconds * 1000) {
  const c = await car();
  const [at, off] = nearest(c.x, c.z);
  s = at;
  worstOff = Math.max(worstOff, off);
  topSpeed = Math.max(topSpeed, c.v);
  ROAD_LOOP.at(s + 8, point);
  const tx = point[0] - point[3] * 2.4, tz = point[1] + point[2] * 2.4;
  const want = Math.atan2(tx - c.x, tz - c.z);
  const error = Math.atan2(Math.sin(want - c.h), Math.cos(want - c.h));
  await set('KeyA', error > 0.1);
  await set('KeyD', error < -0.1);
  await set('KeyW', c.v < 13);
  if (Date.now() - start > shot * (seconds * 1000 / 5)) {
    await page.screenshot({ path: path.join(out, `${tag}-${shot}.png`) });
    console.log(`t=${((Date.now() - start) / 1000).toFixed(1)}s at (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) v=${c.v.toFixed(1)} built=${(c.built * 100).toFixed(0)}% calls=${c.calls} tris=${(c.tris / 1e6).toFixed(1)}M`);
    shot++;
  }
  await wait(60);
}
for (const k of [...held]) await set(k, false);
const stats = await page.evaluate(() => {
  const a = window.__ft.slice(5).sort((x, y) => x - y);
  const q = (p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
  return { frames: a.length, avg: a.reduce((x, y) => x + y, 0) / a.length, p50: q(0.5), p99: q(0.99), max: a[a.length - 1], slow: a.filter((x) => x > 20).length };
});
console.log(`[perf] lap: ${stats.frames} frames, avg ${(1000 / stats.avg).toFixed(0)} fps, p50 ${stats.p50.toFixed(1)} ms, p99 ${stats.p99.toFixed(1)} ms, worst ${stats.max.toFixed(1)} ms, over 20 ms: ${stats.slow}`);
console.log(`lap: top speed ${topSpeed.toFixed(1)}, furthest from lane ${worstOff.toFixed(1)}`);

// ---- walls, water, edges --------------------------------------------------------------
async function ram(name, x, z, heading, hold = 2200) {
  await page.evaluate(([px, pz, h]) => {
    const g = window.__game;
    g.builder.prebuildWhere(() => true);
    g.car.park(px, pz, h);
  }, [x, z, heading]);
  await wait(200);
  await page.keyboard.down('KeyW');
  let deepest = 0, wet = false;
  for (let t = 0; t < hold; t += 100) {
    await wait(100);
    const r = await page.evaluate(() => {
      const g = window.__game, c = g.car.state;
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      let deep = 0;
      for (const a of [1.9, -1.9]) {
        const x = c.x + fx * a, z = c.z + fz * a;
        for (const b of g.builder.colliders) {
          const dx = x - Math.max(b[0], Math.min(b[2], x)), dz = z - Math.max(b[1], Math.min(b[3], z));
          deep = Math.max(deep, 2.15 - Math.hypot(dx, dz));
        }
      }
      return { deep, wet: g.map.at(c.x, c.z) === 3 };
    });
    deepest = Math.max(deepest, r.deep);
    wet ||= r.wet;
  }
  await page.keyboard.up('KeyW');
  const c = await car();
  await page.screenshot({ path: path.join(out, `${tag}-${name}.png`) });
  console.log(`${name}: ended (${c.x.toFixed(1)}, ${c.z.toFixed(1)}), deepest wall overlap ${deepest.toFixed(2)}, in water: ${wet}`);
  return { deepest, wet, c };
}
const wall = await ram('wall', -19.6, 20, Math.PI / 2);
const water = await ram('water', -24, -2, -Math.PI / 2, 3000);
const edge = await ram('edge', 100, 100, 0.75, 4000);

checkShaders(errors);
const noisy = [...new Set(errors)].filter((e) => !/powerPreference/.test(e));
if (noisy.length) console.log(noisy.slice(0, 10).join('\n'));
const failed = wall.deepest > 0.9 || water.wet || edge.c.x > 145 || edge.c.z > 123;
console.log(failed ? 'PLAYTEST: FAILED' : 'PLAYTEST: ok');
await bye(failed ? 1 : 0);
