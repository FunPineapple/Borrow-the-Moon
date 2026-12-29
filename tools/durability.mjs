// Optional full crossings for perf.mjs. Browser, server and artifact lifetime
// stay with the caller. This module never navigates after the first load.
import assert from 'node:assert/strict'
import { createDurabilityObserver } from './durability-observer.mjs'
import { runCrossing, resetCrossing } from './durability-route.mjs'

async function within(seconds, name, task) {
  let timer
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Error(name + ' exceeded ' + seconds + ' seconds')), seconds * 1000)
  })
  try { return await Promise.race([task(), deadline]) }
  finally { clearTimeout(timer) }
}

function difference(after, before) {
  return Object.fromEntries(Object.entries(after).map(([key, value]) => [key, value - before[key]]))
}

// Compare equivalent openings after R, keeping cold startup separate. Resource
// growth is evidence for investigation, not proof of a leak or a pass threshold.
function compareOpenings(cycles) {
  const span = values => {
    if (!values.every(Number.isFinite)) return null
    const first = values[0], last = values.at(-1)
    return { first, last, delta: last - first, min: Math.min(...values), max: Math.max(...values),
      increases: values.filter((v, i) => i && v > values[i - 1]).length }
  }
  const report = {}
  for (const key of ['postGCHeapBytes', 'backingStorageBytes', 'embedderHeapBytes', 'documents',
    'nodes', 'jsEventListeners', 'resourceEntries', 'geometries', 'textures', 'programs']) {
    report[key] = span(cycles.map(({ checkpoint }) => checkpoint[key] ?? checkpoint.stats[key]))
  }
  return report
}

async function loadGame(page, origin, manual) {
  await page.goto(origin + (manual ? '/?manual=1' : '/'), { waitUntil: 'load', timeout: 30000 })
  const ready = await page.waitForFunction(() => window.__moon?.ready || !document.querySelector('#recovery')?.hidden,
    null, { timeout: 30000 })
  await ready.dispose()
  return page.evaluate(async () => {
    const app = window.__moon
    if (!app?.ready || !app.story) throw Error(document.querySelector('#recovery')?.textContent || 'Story unavailable')
    await document.fonts.ready
    await Promise.all(Array.from(document.images, image => image.decode()))
    const gl = app.renderer.getContext()
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      gpu: gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      samples: gl.getParameter(gl.SAMPLES),
      readyAfterFirstDrawMs: performance.getEntriesByName('moon-ready')[0]?.startTime,
    }
  })
}

function verifyTab(checkpoint, initial, totals) {
  assert(totals.navigations === 1 && checkpoint.timeOrigin === initial.timeOrigin, 'Page changed during durability run')
  assert(!checkpoint.lostContexts && !checkpoint.restoredContexts, 'WebGL context interruption')
  assert(!checkpoint.hiddenTransitions, 'The test page was backgrounded')
  assert(checkpoint.stats.calls > 0 && checkpoint.stats.triangles > 0, 'Missing scene draw')
  assert(checkpoint.postGCHeapBytes > 0, 'Missing post-collection heap data')
  assert(totals.errors === 0, 'Browser failures recorded in the report')
}

export async function runJourneys({ page, origin, result, save, count, summarize, gpuSnapshot, touch, manual }) {
  result.mode = manual ? 'manual full journeys' : 'live full journeys'
  result.requested = count
  result.complete = false
  const cdp = await page.context().newCDPSession(page)
  const observer = await createDurabilityObserver(page, origin, { manual, cdp })
  const updateReport = () => Object.assign(result, observer.report())
  try {
    await within(45, 'Startup', async () => {
      result.cold = await loadGame(page, origin, manual)
      result.initial = await observer.checkpoint()
    })
    updateReport()
    result.initialTotals = result.totals
    verifyTab(result.initial, result.initial, result.initialTotals)
    await save()
    let previous = result.initialTotals
    for (let n = 1; n <= count; n++) {
      console.log('Starting journey', n, 'of', count, result.mode)
      await within(manual ? 60 : 240, 'Journey ' + n, async () => {
        await observer.begin()
        const { manualSamples, ...route } = await runCrossing(page, { cycle: n, manual, touch, cdp })
        const data = await observer.end()
        const end = await page.evaluate(() => window.__moon.stats())
        const gpu = await gpuSnapshot()
        const reset = await resetCrossing(page, { manual })
        const checkpoint = await observer.checkpoint()
        const totals = observer.totals()
        const events = difference(totals, previous)
        previous = totals
        if (manual) {
          data.calls = summarize(manualSamples.calls)
          data.triangles = summarize(manualSamples.triangles)
        }
        result.cycles.push({ n, ...route, ...data, end, gpu, reset, checkpoint, events })
        verifyTab(checkpoint, result.initial, totals)
        assert(data.calls?.n > 0 && data.triangles?.n === data.calls.n, 'Missing render samples')
        assert(manual ? data.frameMs === null : data.frameMs?.n === data.calls.n, 'Invalid frame timing coverage')
        for (const key of ['drag', 'open', 'endKey', 'close', 'home']) {
          const input = data[key]
          assert(input, 'Missing confirmed input at ' + key)
          if (!manual) assert(Number.isFinite(input.eventToStateMs) && Number.isFinite(input.eventToFrameMs),
            'Missing live input timing at ' + key)
        }
        console.log('Reset', n, JSON.stringify({ wallMs: route.wallMs, simSeconds: route.elapsed,
          p95ms: data.frameMs?.p95, medianCalls: data.calls.median, heap: checkpoint.postGCHeapBytes,
          events: { errors: events.errors, warnings: events.warnings, requests: events.requests } }))
      })
      result.afterReset = compareOpenings(result.cycles)
      updateReport()
      await save()
    }
    result.complete = result.cycles.length === count && !observer.totals().errors
  } finally {
    updateReport()
    await within(5, 'Observer cleanup', () => observer.close())
  }
}
