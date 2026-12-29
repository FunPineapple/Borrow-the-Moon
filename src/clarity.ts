const ceiling = 3840 * 2160

export interface Display {
  quality: 'low' | 'high'
  touch: boolean
  limited: boolean
}

export interface Sampling {
  factor: number
  maxPixels?: number
}

export function budget(pixels: number, ms: number): Sampling | null {
  // Mirrors, shadow maps and animation do not change with this choice.
  if (!Number.isFinite(ms) || ms < .12 || !Number.isFinite(pixels) || pixels < 1) return null
  const factor = ms <= 4.25 ? 2 : ms <= 6.6 ? 1.5 : 1
  const maxPixels = Math.min(ceiling, Math.ceil(pixels * factor * factor))
  if (factor === 1 || maxPixels < pixels * 1.38) return null
  return { factor, maxPixels }
}

/** A short, optional GPU probe justifies the large desktop upgrades. */
function measure(gl: WebGL2RenderingContext, upgrade: (choice: Sampling) => void) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  if (!ext) return
  const target: number = ext.TIME_ELAPSED_EXT
  const disjoint: number = ext.GPU_DISJOINT_EXT
  const gpu: number[] = []
  let pending: WebGLQuery | null = null
  let active = false, measuring = true
  let frame = 0, late = 0, previous = 0, pixels = 0
  function after() {
    if (!active) return
    gl.endQuery(target)
    active = false
  }
  function stop() {
    after()
    if (pending) gl.deleteQuery(pending)
    pending = null
    measuring = false
  }
  function lost() {
    // The driver owns outstanding queries once the context goes away.
    active = measuring = false
    pending = null
  }
  function before(now: number, dragging = false) {
    if (!measuring) return
    const delta = previous ? now - previous : 0
    previous = now
    const size = gl.drawingBufferWidth * gl.drawingBufferHeight
    if (frame++ < 16) {
      pixels = size
      return
    }
    if (gl.isContextLost()) return lost()
    if (pixels !== size || !size || frame > 200) return stop()
    if (delta > 20 && ++late > 3) return stop()
    if (pending) {
      if (!gl.getQueryParameter(pending, gl.QUERY_RESULT_AVAILABLE)) return
      const ms = gl.getQueryParameter(pending, gl.QUERY_RESULT) / 1e6
      if (!Number.isFinite(ms) || ms < .12) return stop()
      gpu.push(ms)
      gl.deleteQuery(pending)
      pending = null
    }
    if (gpu.length >= 14) {
      // Buffer allocation can hitch for a frame. Defer until the finger
      // or mouse is up, and abandon a probe that went stale during a drag.
      if (dragging) return
      stop()
      if (gl.getParameter(disjoint)) return
      gpu.sort((a,b)=>a-b)
      const choice = budget(pixels, gpu[6])
      if (choice) upgrade(choice)
      return
    }
    if (!gpu.length) gl.getParameter(disjoint)
    // A developer profiler may already be timing a draw on this context.
    if (gl.getQuery(target, gl.CURRENT_QUERY)) return stop()
    pending = gl.createQuery()
    if (!pending) return stop()
    gl.beginQuery(target, pending)
    active = true
  }
  return {
    before, after, lost,
    pause() { if (measuring && frame) stop() },
    dispose: stop,
  }
}

/** Watch actual presentation cadence even when GPU timers are unavailable.
 * A slow second can buy relief. Earning detail back takes several clean
 * seconds, and a failed recovery backs off before another attempt. */
export function useDetail(
  gl: WebGL2RenderingContext, resize: (choice: Sampling | null) => void,
  display: Display = { quality: 'high', touch: false, limited: false },
) {
  const desktop = display.quality === 'high' && !display.touch
  const probe = desktop ? measure(gl, change) : undefined
  let boost = !display.limited && !probe
  let factor = 1, previous = 0, warm = 16, calm = 0, trial = 0, retry = 0
  let count = 0, elapsed = 0, late = 0, fast = 0, paced = 0, disposed = false
  function clear() {
    count = elapsed = late = fast = paced = 0
  }
  function pause() {
    probe?.pause()
    clear()
    previous = calm = 0
    warm = 8
  }
  function change(choice: Sampling | null) {
    factor = choice?.factor ?? 1
    boost = false
    pause()
    resize(choice)
  }
  function before(now: number, dragging = false) {
    if (disposed) return
    probe?.before(now, dragging)
    const delta = previous ? now - previous : 0
    previous = now
    if (warm) { warm--; return }
    if (delta <= 0) return
    // One long stall cannot decide the whole window. A stable 30 Hz
    // display should neither lose native detail nor invite supersampling.
    elapsed += Math.min(delta, 100)
    count++
    if (delta > (desktop || factor > 1 ? 22 : 39)) late++
    if (delta <= 19) fast++
    if (delta >= 31 && delta <= 35) paced++
    if (elapsed < 1000) return
    const capped = paced >= .9 * count
    const pressure = late >= .2 * count && (factor > 1 || !capped)
    const smooth = fast >= .95 * count || (factor < 1 && capped)
    calm = smooth ? calm + 1 : 0
    if (retry) retry--
    if (!dragging && pressure && factor > .7) {
      if (trial) retry = 45
      trial = 0
      if (factor === 2) change({ factor: 1.5, maxPixels: ceiling })
      else if (factor > 1) change(null)
      else if (gl.drawingBufferWidth * gl.drawingBufferHeight > 440_000) {
        change({ factor: factor === 1 ? .84 : .7 })
      }
    } else if (!dragging && calm >= 6 && !retry) {
      if (factor < 1) {
        trial = 4
        change(factor === .7 ? { factor: .84 } : null)
      } else if (boost && (!desktop || elapsed / count < 13)) {
        // A smaller, once-only increase for smooth touch or high-refresh
        // displays. Keep the lightweight scene within 1.5 million pixels.
        change({ factor: 1.2, maxPixels: display.quality === 'low' ? 1_500_000 : 3_400_000 })
      }
    }
    if (trial) trial--
    clear()
  }
  return {
    before, after() { probe?.after() }, pause,
    lost() {
      probe?.lost()
      boost = false
      factor = 1
      retry = trial = 0
      pause()
    },
    dispose() { disposed = true; probe?.dispose() },
  }
}
