// Shared harness for the tools: a Vite server (or a static one) plus a GPU browser that always dies
// with the script, and a hard failure if we are not on the real GPU.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = path.resolve(fileURLToPath(import.meta.url), '../../..');

const closers = [];
let leaving = false;
export async function bye(code = 0, why) {
  if (leaving) return;
  leaving = true;
  if (why) console.error('[teardown]', why?.stack ?? why);
  for (const close of closers.reverse()) {
    try { await close(); } catch {}
  }
  process.exit(code);
}
export const onExit = (fn) => closers.push(fn);
process.on('SIGINT', () => bye(130, 'interrupted'));
process.on('SIGTERM', () => bye(143, 'terminated'));
process.on('uncaughtException', (e) => bye(1, e));
process.on('unhandledRejection', (e) => bye(1, e));

export async function serve(port = 0) {
  const server = await createServer({ configFile: path.join(root, 'vite.config.js'), server: { port: port || 5199, strictPort: false, host: '127.0.0.1', hmr: false, watch: null }, logLevel: 'error' });
  await server.listen();
  onExit(() => server.close());
  const url = server.resolvedUrls.local[0];
  return { url, server };
}

export async function launch({ width = 1920, height = 1080, dpr = 1, mobile = false, headless = true } = {}) {
  const browser = await chromium.launch({
    headless,
    channel: 'chromium',
    args: [
      '--use-angle=d3d11',
      '--use-gl=angle',
      '--enable-gpu',
      '--enable-gpu-rasterization',
      '--ignore-gpu-blocklist',
      '--force_high_performance_gpu',
      '--enable-unsafe-webgpu',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  onExit(() => browser.close());
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: dpr,
    ...(mobile ? { isMobile: true, hasTouch: true } : {}),
  });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => {
    const text = m.text();
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${text}`);
    if (/^\[(gpu|perf|rec)\]/.test(text)) console.log(text);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return { browser, context, page, errors };
}

// Wait for the game, then prove which GPU drew it.
export async function open(page, url, errors) {
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__game?.ready || window.__bootError, null, { timeout: 90000 })
    .catch((e) => { console.error(errors.join('\n')); throw e; });
  const bootError = await page.evaluate(() => window.__bootError);
  if (bootError) throw new Error(`${bootError}\n${errors.join('\n')}`);
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
    return { app: window.__game.gpu, webgl: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown' };
  });
  console.log('[gpu]', JSON.stringify(gpu.app), '|', gpu.webgl);
  const name = JSON.stringify(gpu);
  if (/swiftshader|llvmpipe|software|basic render/i.test(name) && !process.argv.includes('--allow-software')) {
    throw new Error(`CPU rasteriser: ${name}`);
  }
  if (gpu.app.api === 'webgpu' && !/nvidia/i.test(gpu.app.vendor) && !process.argv.includes('--allow-software')) {
    throw new Error(`not the discrete GPU: ${name}`);
  }
  return gpu;
}

// Shader or pipeline failures are fatal in every automated run.
export function checkShaders(errors) {
  const bad = errors.filter((e) => /shader|wgsl|pipeline|program|validation|TSL/i.test(e) && /error|invalid|fail/i.test(e));
  if (bad.length) throw new Error(`shader errors:\n${bad.slice(0, 8).join('\n')}`);
}
