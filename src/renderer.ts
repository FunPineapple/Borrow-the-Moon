import {
  InstancedMesh,
  LinearSRGBColorSpace,
  PCFShadowMap,
  WebGLRenderer,
} from 'three'
import type { Quality } from './api'
import type { Display, Sampling } from './clarity'

// Scene detail is fixed at load. Only the drawing buffer adapts during play.
// Picking and camera framing always use the CSS dimensions.
const pixelBudget = {
  low: 1280 * 800,
  high: 2048 * 1152,
  capture: 4096 * 2304,
} as const

export function displayFor(touch: boolean, shortSide: number, cores: number, memory?: number, saveData = false): Display {
  const limited = saveData || (memory != null && memory > 0 && memory <= 4) || (cores > 0 && cores <= 2)
  // A tablet needs positive evidence for the heavier geometry and textures.
  // An unknown phone can still earn a sharper image from its frame cadence.
  const tablet = shortSide >= 700 && cores >= 8 && (memory ?? 0) >= 8
  return { quality: limited || (touch && !tablet) ? 'low' : 'high', touch, limited }
}

export function defaultQuality() {
  const hints = navigator as Navigator & { deviceMemory?: number, connection?: { saveData?: boolean } }
  return displayFor(
    matchMedia('(pointer: coarse), (hover: none)').matches,
    Math.min(screen.width, screen.height), hints.hardwareConcurrency,
    hints.deviceMemory, hints.connection?.saveData,
  )
}

// Draw hooks can reject the entire street after Three builds its list.
// Keep those hooks, including restoration, but skip program setup and
// submission when there are no indices or instances left for this pass.
export function omitEmptyDraws(renderer: WebGLRenderer) {
  const submit = renderer.renderBufferDirect
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    if (geometry.drawRange.count === 0 || (object instanceof InstancedMesh && object.count === 0)) return
    submit.call(this, camera, scene, geometry, material, object, group)
  }
}

export function createRenderer(canvas: HTMLCanvasElement, quality: Quality = defaultQuality().quality): WebGLRenderer {
  const query = new URLSearchParams(location.search)
  const options = {
    powerPreference: 'high-performance',
    // Use the same resolvable 24/8 attachment on every tier. An ANGLE
    // canvas that reports 24/0 may still have a packed backing surface.
    stencil: true,
  } as const
  // Keep coverage for fine rigging and moving silhouettes on auto.
  // Explicit low is the minimum-memory path. Ask
  // before Three installs its context-error handler so an unavailable MSAA
  // surface can fall back quietly to its ordinary single-sample request.
  let context: WebGL2RenderingContext | null = null
  if (quality !== 'low' || query.get('quality') !== 'low') {
    try { context = canvas.getContext('webgl2', { ...options, antialias: true }) }
    catch { /* Some drivers reject the request instead of returning null. */ }
  }
  const renderer = new WebGLRenderer({ canvas, ...options, context: context ?? undefined })
  omitEmptyDraws(renderer)
  renderer.setClearAlpha(1)
  // The display pass applies ACES and sRGB at the original shader hooks.
  renderer.outputColorSpace = LinearSRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  // The first mirror draw normally reuses the previous frame's shadow.
  // Prime that map before the first reflection, even with autoUpdate off.
  renderer.shadowMap.needsUpdate = true
  return renderer
}

export function resizeRenderer(
  renderer: WebGLRenderer,
  width: number,
  height: number,
  quality: Quality,
  detail: Sampling | null = null,
): void {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const edge = renderer.capabilities.maxTextureSize / Math.max(w, h)
  const base = Math.min(window.devicePixelRatio || 1, Math.sqrt(pixelBudget[quality] / (w * h)), edge)
  // Scale the already capped buffer. Otherwise a phone at DPR 3 can stay
  // pinned to its original pixel budget through every downward step.
  const ratio = !detail ? base : detail.factor < 1
    ? Math.max(base * detail.factor, Math.min(base, Math.sqrt(400_000 / (w * h))))
    : Math.min(base * detail.factor, Math.sqrt(Math.max(detail.maxPixels ?? 0, pixelBudget[quality]) / (w * h)), edge)
  // Three updates its viewport and DPR together here, without reallocating
  // an intermediate full-resolution buffer on each orientation change.
  renderer.setDrawingBufferSize(w, h, Math.max(ratio, 1 / Math.min(w, h)))
}
