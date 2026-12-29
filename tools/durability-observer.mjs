// One observer per fresh Playwright page. The caller owns the CDP session.
// Install before navigation and collect an opening checkpoint before the first
// begin(). Leave GC, disk I/O and hardware probes outside begin()/end().
export async function createDurabilityObserver(page, origin, { manual = false, cdp }) {
  const host = new URL(origin).origin
  const errors = [], warnings = []
  const counts = {
    errors: 0, warnings: 0, requests: 0, failedRequests: 0, badResponses: 0,
    externalRequests: 0, pageErrors: 0, consoleErrors: 0, crashes: 0, navigations: 0,
  }
  // A substring alone can retain an entire shader log. Copy only its prefix.
  const append = (target, message) => {
    if (target.length < 12) target.push(Buffer.from(message.slice(0, 512)).toString())
  }
  const error = message => { counts.errors++; append(errors, message) }
  const listeners = {
    crash() { counts.crashes++; error('Page crashed') },
    pageerror(e) { counts.pageErrors++; error(e.message || 'Uncaught page error') },
    console(message) {
      if (message.type() === 'error') {
        counts.consoleErrors++
        error(message.text())
      } else if (message.type() === 'warning') {
        counts.warnings++
        append(warnings, message.text())
      }
    },
    request(request) {
      counts.requests++
      const url = new URL(request.url())
      if (url.protocol !== 'data:' && url.origin !== host) {
        counts.externalRequests++
        error('Unexpected request outside test origin: ' + url.origin)
      }
    },
    requestfailed(request) {
      counts.failedRequests++
      error('Request failed: ' + new URL(request.url()).pathname)
    },
    response(response) {
      if (response.status() >= 400) {
        counts.badResponses++
        error('HTTP ' + response.status() + ' ' + new URL(response.url()).pathname)
      }
    },
    framenavigated(frame) {
      if (frame === page.mainFrame() && ++counts.navigations > 1) error('Main frame navigated again')
    },
  }
  await page.addInitScript(install, { manual, host })
  for (const [name, listener] of Object.entries(listeners)) page.on(name, listener)
  const totals = () => ({ ...counts })
  let closed = false
  return {
    totals,
    report() {
      return {
        errors: [...errors], warnings: [...warnings], totals: totals(),
        droppedErrors: counts.errors - errors.length, droppedWarnings: counts.warnings - warnings.length,
      }
    },
    begin: () => page.evaluate(() => window.__durability.begin()),
    end: () => page.evaluate(() => window.__durability.end()),
    async checkpoint() {
      const state = await page.evaluate(() => window.__durability.checkpoint())
      const before = await cdp.send('Runtime.getHeapUsage')
      await cdp.send('HeapProfiler.collectGarbage')
      const [after, dom] = await Promise.all([
        cdp.send('Runtime.getHeapUsage'), cdp.send('Memory.getDOMCounters'),
      ])
      return {
        ...state, preGCHeapBytes: before.usedSize, postGCHeapBytes: after.usedSize,
        totalHeapBytes: after.totalSize, backingStorageBytes: after.backingStorageSize ?? null,
        embedderHeapBytes: after.embedderHeapUsedSize ?? null,
        documents: dom.documents, nodes: dom.nodes, jsEventListeners: dom.jsEventListeners,
      }
    },
    async close() {
      if (closed) return
      closed = true
      for (const [name, listener] of Object.entries(listeners)) page.off(name, listener)
      if (page.isClosed()) return
      // A stalled renderer must not prevent the caller from closing Chrome.
      let timer
      try {
        await Promise.race([
          page.evaluate(() => window.__durability?.dispose()).catch(() => {}),
          new Promise(resolve => { timer = setTimeout(resolve, 500) }),
        ])
      } finally { clearTimeout(timer) }
    },
  }
}

// Runs in the page. No bindings, frame-by-frame protocol messages, GL hooks,
// resource handles, persistent log of events, or mutations to game state.
function install({ manual, host }) {
  if (window.top !== window || location.origin !== host) return
  const controller = new AbortController()
  const options = { signal: controller.signal, passive: true }
  const capture = { ...options, capture: true }
  let lostContexts = 0, restoredContexts = 0, hiddenTransitions = 0, resourceTimingOverflow = 0
  addEventListener('webglcontextlost', () => lostContexts++, capture)
  addEventListener('webglcontextrestored', () => restoredContexts++, capture)
  document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenTransitions++ }, options)
  performance.addEventListener('resourcetimingbufferfull', () => resourceTimingOverflow++, options)

  // Fixed 1 MiB backing store for all live trips. Sort the populated portions
  // in place after stopping. A run past capacity is invalid, never truncated.
  const capacity = manual ? 0 : 65_536
  const intervals = new Float64Array(capacity)
  const calls = new Uint32Array(capacity)
  const triangles = new Uint32Array(capacity)
  const pending = []
  let app, trip, raf, previous, n, overflow, pointerId, priorMoon, priorGate
  const round = value => Math.round(value * 1000) / 1000
  function summarize(vector) {
    const values = vector.subarray(0, n).sort()
    const p = q => round(values[Math.ceil(q * n) - 1])
    let sum = 0
    for (let i = 0; i < n; i++) sum += values[i]
    return { n, median: p(.5), p95: p(.95), p99: p(.99), max: p(1), mean: round(sum / n) }
  }

  function observe(now) {
    if (pending.length) {
      const seen = performance.now()
      for (const { sample, stamp } of pending) sample.eventToFrameMs = round(seen - stamp)
      pending.length = 0
    }
    const sizes = trip.renderSizes
    const last = sizes[sizes.length - 1]
    const { width, height } = app.canvas
    if (!last || width !== last.width || height !== last.height) {
      if (sizes.length === 16) { overflow = 'drawing buffer transitions'; return }
      sizes.push({ frame: n, width, height })
    }
    if (previous !== undefined && now > previous) {
      if (n === capacity) { overflow = 'RAF intervals'; return }
      const ms = now - previous
      intervals[n] = ms
      if (ms > 20) trip.over20ms++
      if (ms > 50) trip.over50ms++
      const render = app.renderer.info.render
      calls[n] = render.calls
      triangles[n] = render.triangles
      n++
    }
    previous = now
    raf = requestAnimationFrame(observe)
  }
  function sample(name, e, state) {
    if (trip[name]) return
    const value = trip[name] = { state, eventToStateMs: null, eventToFrameMs: null }
    if (manual) return
    const stamp = e.timeStamp
    const now = performance.now()
    if (!(stamp > 0 && stamp <= now)) return
    value.eventToStateMs = round(now - stamp)
    // One pending scalar pair per named input at most, never the DOM event.
    pending.push({ sample: value, stamp })
  }

  function down(e) {
    if (!trip || pointerId !== undefined || !e.isTrusted || e.button !== 0 ||
        e.target !== app.canvas || app.canvas.dataset.dragging !== 'moon') return
    pointerId = e.pointerId
    if (!manual) raf = requestAnimationFrame(observe)
  }
  function before(e) {
    if (!trip || !e.isTrusted) return
    priorMoon = app.sim.moon
    priorGate = app.sim.gateTarget
  }
  function move(e) {
    if (!trip || !e.isTrusted || e.pointerId !== pointerId || !(e.buttons & 1) ||
        app.canvas.dataset.dragging !== 'moon') return
    trip.observedMoves++
    const moon = app.sim.moon
    if (moon > priorMoon && moon <= 1) {
      trip.confirmedMoves++
      sample('drag', e, moon)
    }
  }
  function key(e) {
    if (!trip || !e.isTrusted || !e.defaultPrevented || e.repeat) return
    const { moon, gateTarget } = app.sim
    if (e.key === 'End' && priorMoon < 1 && moon === 1) sample('endKey', e, moon)
    if (e.key === 'Home' && priorMoon > 0 && moon === 0) sample('home', e, moon)
    if (e.key.toLowerCase() === 'g') {
      if (priorGate < .5 && gateTarget === 1) sample('open', e, gateTarget)
      if (priorGate >= .5 && gateTarget === 0) sample('close', e, gateTarget)
    }
  }
  function ready() {
    if (app) return
    if (!window.__moon?.ready) throw Error('Game not ready for observation')
    if (manual !== new URLSearchParams(location.search).has('manual')) throw Error('Clock mode mismatch')
    app = window.__moon
    // Register bubble handlers after the game. Compare the same trusted event
    // on its capture path to confirm that the state actually changed.
    addEventListener('pointerdown', down, options)
    addEventListener('pointermove', before, capture)
    addEventListener('pointermove', move, options)
    addEventListener('keydown', before, capture)
    addEventListener('keydown', key, options)
  }
  function stop() {
    if (raf !== undefined) cancelAnimationFrame(raf)
    trip = raf = previous = overflow = pointerId = undefined
    pending.length = 0
  }
  window.__durability = {
    begin() {
      ready()
      if (trip) throw Error('Previous crossing still under observation')
      n = 0
      trip = {
        drag: null, open: null, endKey: null, close: null, home: null, observedMoves: 0, confirmedMoves: 0,
        frameMs: null, calls: null, triangles: null, over20ms: manual ? null : 0, over50ms: manual ? null : 0,
        renderSizes: manual ? null : [],
      }
    },
    end() {
      const result = trip
      const exceeded = overflow
      stop()
      if (!result?.drag) throw Error('No trusted moon pointermove raised the tide control')
      if (exceeded) throw Error('Observer capacity exceeded for ' + exceeded)
      if (!manual) {
        if (!n) throw Error('No live RAF intervals captured')
        result.frameMs = summarize(intervals)
        result.calls = summarize(calls)
        result.triangles = summarize(triangles)
      }
      return result
    },
    checkpoint() {
      ready()
      if (trip) throw Error('Memory checkpoint during timed crossing')
      return {
        stats: app.stats(), timeOrigin: performance.timeOrigin,
        resourceEntries: performance.getEntriesByType('resource').length,
        resourceTimingOverflow, lostContexts, restoredContexts, hiddenTransitions,
      }
    },
    dispose() {
      stop()
      controller.abort()
      delete window.__durability
    },
  }
}
