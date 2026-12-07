// WebGPU renderer (WebGL 2 fallback), quality tiers, and an honest report of which GPU we got.
import { WebGPURenderer, NeutralToneMapping, PCFShadowMap } from 'three/webgpu';

export const QUALITY = {
  high: { name: 'high', dpr: 2, maxPixels: 2560 * 1440, shadow: 4096, shadowHalf: 52, samples: 4, dof: 88, bloom: true, studNear: 46, studSegments: 16, mirror: true },
  medium: { name: 'medium', dpr: 1.5, maxPixels: 1920 * 1080, shadow: 2048, shadowHalf: 48, samples: 4, dof: 48, bloom: true, studNear: 38, studSegments: 12 },
  low: { name: 'low', dpr: 1.5, maxPixels: 1400 * 900, shadow: 2048, shadowHalf: 38, samples: 4, dof: 28, bloom: false, studNear: 26, studSegments: 10 },
};

export function pickQuality(params) {
  const asked = params.get('quality');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const auto = !coarse ? 'high' : Math.min(screen.width, screen.height) < 600 ? 'low' : 'medium';
  const quality = { ...(QUALITY[asked] ?? QUALITY[auto]) };
  if (params.get('mirror') === '0') quality.mirrorOn = false;
  return quality;
}

export async function createRenderer(canvas, quality, params) {
  const renderer = new WebGPURenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    forceWebGL: params.has('webgl'),
  });
  await renderer.init();
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const gpu = await describeGPU(renderer);
  if (params.has('debug')) console.log('[gpu]', JSON.stringify(gpu), 'quality', quality.name);
  return { renderer, gpu };
}

async function describeGPU(renderer) {
  if (renderer.backend.isWebGPUBackend) {
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      const i = adapter?.info ?? {};
      return { api: 'webgpu', vendor: i.vendor ?? '', architecture: i.architecture ?? '', device: i.device ?? '', description: i.description ?? '' };
    } catch (e) {
      return { api: 'webgpu', vendor: 'unknown', error: String(e) };
    }
  }
  const gl = renderer.backend.gl;
  const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  return { api: 'webgl2', description: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown' };
}

export function fitRenderer(renderer, quality, width, height, forcedRatio = null) {
  let ratio = forcedRatio ?? Math.min(window.devicePixelRatio || 1, quality.dpr);
  if (forcedRatio === null && width * height * ratio * ratio > quality.maxPixels) {
    ratio = Math.max(1, Math.sqrt(quality.maxPixels / (width * height)));
  }
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height, false);
  return ratio;
}
