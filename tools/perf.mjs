/**
 * Run from a production checkout after npm run build.
 * node tools/perf.mjs --out=timings.json
 * node tools/perf.mjs --touch --cycles=1 --out=portrait.json
 * --quick exercises only the hydraulic circuit for early iteration.
 * --smoke verifies the full story on the manual clock, without RAF metrics.
 * --journeys=live repeats the full story and an R reset in the same tab.
 * --journeys=manual checks that same route on the fixed-step test clock.
 * --noMirror requests the application's reflection diagnostic for A/B checks.
 * --profile enables optional application CPU counters and runs a separate
 * post-test draw probe at high and low tide with optional GPU timer queries.
 * Uses a private loopback HTTP server and installed Chrome. No browser flags
 * override vsync, WebGL support, or GPU selection. Journeys use local speeds.
 * The standard performance check throttles only the first load.
 * Its first ebb starts from a Playwright drag. Later cycles use the End key,
 * with controlled orbit and live keyboard actions at the stations.
 * The first cycle includes the full rescue. Repeat tides run without resets.
 */
import windowsChromeQA from './windowsChromeQA.mjs'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { cpus, platform, release } from 'node:os'
import { dirname, extname, resolve } from 'node:path'
import { parseArgs, promisify } from 'node:util'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright'

const { values } = parseArgs({ options: {
  dist: { type: 'string', default: 'dist' },
  out: { type: 'string' }, journeys: { type: 'string' },
  cycles: { type: 'string' }, smoke: { type: 'boolean' },
  touch: { type: 'boolean' }, quick: { type: 'boolean' }, profile: { type: 'boolean' },
  noMirror: { type: 'boolean' },
} })
const count = Number(values.cycles ?? (values.smoke ? 1 : 10))
assert(Number.isSafeInteger(count) && count > 0 && count <= 100)
if (values.journeys !== undefined) {
  assert(['live', 'manual'].includes(values.journeys), 'Choose --journeys=live or --journeys=manual')
  assert(!(values.quick || values.smoke || values.profile || values.noMirror),
    'Full journeys cannot use --quick, --smoke, --profile or --noMirror')
}
values.out ??= values.journeys ? 'private/journeys-' + values.journeys + '.json' : 'private/timings.json'
assert(!values.smoke || !(values.quick || values.profile || count !== 1), 'Smoke mode checks one whole story without profiling')
const files = new Map()
// Earlier builds never emit a late-window timing mark.
let trackDetails = false
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.json': 'application/json',
}
async function collect(dir, path = '') {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = resolve(dir, entry.name)
    const key = path + entry.name
    if (entry.isDirectory()) await collect(file, key + '/')
    if (entry.isFile()) {
      const raw = await readFile(file)
      if (key.endsWith('.js') && raw.includes('moon-details')) trackDetails = true
      const body = gzipSync(raw, { level: 9 })
      const hash = createHash('sha256').update(raw).digest('hex')
      files.set(key, { hash, raw: raw.length, gzip: body.length, body })
    }
  }
}
await collect(resolve(values.dist))
assert(files.has('index.html'), 'Build the static site first')
const server = createServer((req, res) => {
  const key = decodeURIComponent(new URL(req.url, 'http://localhost').pathname.slice(1)) || 'index.html'
  const file = files.get(key)
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, {
    'Content-Type': mime[extname(key)] || 'application/octet-stream',
    'Content-Length': file.gzip,
    'Content-Encoding': 'gzip',
    'Cache-Control': 'no-store',
  }).end(file.body)
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
const view = values.touch
  ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }
  : { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }
const result = {
  start: new Date().toISOString(),
  host: [platform(), release(), cpus()[0].model.trim()],
  view, cycles: [], warnings: [], errors: [],
  mode: values.smoke ? 'manual smoke' : values.quick ? 'live tides' : 'live story and tides',
  waitForHomeInFirstCycle: !values.quick, profile: !!values.profile, noMirror: !!values.noMirror,
  build: Object.fromEntries([...files].map(([key, { hash, raw, gzip }]) => [key, { hash, raw, gzip }])),
}
const save = () => writeFile(values.out, JSON.stringify(result, null, 2) + '\n')
await mkdir(dirname(resolve(values.out)), { recursive: true })

const rounded = n => Math.round(n * 1000) / 1000
function summarize(values) {
  if (!values.length) return null
  const sorted = [...values].sort((a,b) => a-b)
  const p = q => rounded(sorted[Math.ceil(q * sorted.length)-1])
  const mean = values.reduce((a,b) => a+b, 0) / values.length
  return { n: values.length, median: p(.5), p95: p(.95), p99: p(.99), max: p(1), mean: rounded(mean) }
}
async function gpuSnapshot() {
  try {
    const fields = 'temperature.gpu,clocks.gr,utilization.gpu,memory.used'
    const data = await promisify(execFile)('nvidia-smi', ['--query-gpu=' + fields, '--format=csv,noheader,nounits'], { timeout: 2500, windowsHide: true })
    const [temperatureC, clockMHz, utilizationPercent, usedMiB] = data.stdout.trim().split(',').map(Number)
    return { temperatureC, clockMHz, utilizationPercent, usedMiB }
  } catch { return null }
}
let browser
try {
  browser = await chromium.launch(windowsChromeQA({ channel: 'chrome', headless: true }))
  result.chrome = browser.version()
  const page = await browser.newPage(view)
  if (values.journeys) {
    const { runJourneys } = await import('./durability.mjs')
    await runJourneys({ page, origin, result, save, count, summarize, gpuSnapshot,
      touch: !!values.touch, manual: values.journeys === 'manual' })
  } else {
    await runTides(page)
  }
  result.finish = new Date().toISOString()
  if (result.errors.length) process.exitCode = 1
} catch (e) {
  result.errors.push(e.message.slice(0,1000))
  console.error(e.message)
  process.exitCode = 1
} finally {
  await browser?.close()
  server.closeAllConnections()
  server.close()
  await save()
}

async function runTides(page) {
  // Drive the same single-switch controls as the accessible game. Avoid
  // writing the rescue, light locks, bell latch or home state directly.
  await page.exposeFunction('crossingKey', async (key, action = 'press') => {
    assert(['Space', 'ArrowDown', 'End', 'Home', 'g'].includes(key))
    assert(['press', 'up', 'down'].includes(action))
    await page.keyboard[action](key)
  })
  await page.addInitScript(trackDetails => {
    // The first drag can happen during the last image request. Only the
    // full-detail measurement waits for the entire download.
    addEventListener('load', async () => {
      await document.fonts.ready
      await Promise.all(Array.from(document.images, img => img.decode()))
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
      while (!window.__moon?.ready) await frame()
      if (trackDetails) {
        while (!performance.getEntriesByName('moon-details').length) await frame()
      }
      await frame()
      await frame()
      performance.mark('assets-and-frame')
    }, { once: true })
  }, trackDetails)
  page.on('pageerror', e => result.errors.push(e.message.slice(0,1000)))
  page.on('requestfailed', request => result.errors.push('Request failed ' + request.url()))
  page.on('console', msg => {
    const target = msg.type() === 'error' ? result.errors : msg.type() === 'warning' ? result.warnings : null
    if (target && target.length < 10) target.push(msg.text().slice(0,1000))
  })
  page.on('response', r => {
    if (r.status() >= 400 || !r.url().startsWith(origin + '/')) result.errors.push('HTTP ' + r.status() + ' ' + r.url())
  })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 20, downloadThroughput: 25e6 / 8, uploadThroughput: 25e6 / 8,
  })
  const url = new URL('/', origin)
  if (values.smoke) url.searchParams.set('manual', '1')
  if (values.profile) url.searchParams.set('profile', '1')
  if (values.noMirror) url.searchParams.set('noMirror', '1')
  await page.goto(url.href, { timeout: 60000, waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => window.__moon?.ready || !document.querySelector('#recovery')?.hidden)
  const point = await page.evaluate(() => {
    const m = window.__moon
    if (!m) throw Error(document.querySelector('#recovery')?.textContent)
    const n = m.moonPosition.clone().project(m.camera)
    window.dragSample = {}
    // Measure first confirmed state change and first animation callback
    // following it. This does not claim physical display scanout latency.
    addEventListener('pointermove', e => {
      if (!e.buttons || !m.sim.moon || window.dragSample.acceptMs) return
      const acceptMs = performance.now()
      window.dragSample = { acceptMs, dispatchToStateMs: acceptMs - e.timeStamp, moon: m.sim.moon }
      requestAnimationFrame(() => {
        window.dragSample.nextFrameMs = performance.now()
        window.dragSample.eventToFrameMs = window.dragSample.nextFrameMs - e.timeStamp
      })
    })
    addEventListener('keydown', e => {
      if (e.key !== 'End' || m.sim.moon !== 1) return
      window.keySample = { dispatchToStateMs: performance.now() - e.timeStamp }
      requestAnimationFrame(() => {
        window.keySample.eventToFrameMs = performance.now() - e.timeStamp
      })
    })
    return { x: (1+n.x)*innerWidth/2, y: (1-n.y)*innerHeight/2 }
  })
  if (values.touch) {
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    await touch('touchStart', point)
    await touch('touchMove', { x:point.x + 110, y:Math.max(1, point.y - 56) })
    await touch('touchEnd')
  } else {
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
    await page.mouse.move(point.x, 1)
    await page.mouse.up()
  }
  await page.waitForFunction(() => window.dragSample.nextFrameMs && performance.getEntriesByName('assets-and-frame').length, null, { timeout: 10000 })
  result.cold = await page.evaluate(async () => {
    await document.fonts.ready
    const m = window.__moon
    const gl = m.renderer.getContext()
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
    const ready = performance.getEntriesByName('moon-ready')[0].startTime
    const details = performance.getEntriesByName('moon-details')[0]?.startTime
    const bytesAt = time => entries.reduce((n,r) => n + (r.responseEnd <= time ? r.encodedBodySize : 0), 0)
    return {
      gpu: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      samples: gl.getParameter(gl.SAMPLES),
      readyAfterFirstDrawMs: ready,
      roomDetailReadyMs: details ?? null,
      completeBodiesAtReady: bytesAt(ready),
      completeBodiesAtDrag: bytesAt(window.dragSample.acceptMs),
      assetsAndFrameMs: performance.getEntriesByName('assets-and-frame')[0]?.startTime,
      firstContentfulPaintMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      ...window.dragSample,
      gzipBodyBytes: entries.reduce((s,r) => s + r.encodedBodySize, 0),
      transferBytes: entries.reduce((s,r) => s + r.transferSize, 0),
      requests: entries.map(r => [new URL(r.name).pathname, r.encodedBodySize, r.responseEnd]),
      initial: m.stats(),
    }
  })
  console.log('Cold @ 25 Mbps + 20 ms', JSON.stringify(result.cold))
  await save()
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
  })
  const heap = async () => {
    // Only outside measured sections. Compare reachable data at each endpoint.
    await cdp.send('HeapProfiler.collectGarbage')
    return (await cdp.send('Runtime.getHeapUsage')).usedSize
  }
  result.startHeapBytes = await heap()
  if (values.profile) await page.evaluate(() => {
    // Count churn even when a target is disposed and replaced in one frame.
    const gl = window.__moon.renderer.getContext()
    const counts = window.resourceCalls = {}
    for (const type of ['Texture', 'Framebuffer', 'Renderbuffer', 'Buffer']) {
      for (const prefix of ['create', 'delete']) {
        const key = prefix + type
        counts[key] = 0
        const original = gl[key]
        gl[key] = function(...args) {
          counts[key]++
          return original.apply(this, args)
        }
      }
    }
    for (const name of ['bufferData', 'bufferSubData']) {
      const original = gl[name]
      const bytes = name + 'Bytes'
      counts[name] = counts[bytes] = 0
      gl[name] = function(...args) {
        const data = args[name === 'bufferData' ? 1 : 2]
        const size = data?.BYTES_PER_ELEMENT ?? 1
        counts[name]++
        counts[bytes] += typeof data === 'number' ? data
          : args[4] ? args[4] * size : Math.max(0, (data?.byteLength ?? 0) - (args[3] ?? 0) * size)
        return original.apply(this, args)
      }
    }
  })
  const intervals = []
  for (let i = 0; i < count; i++) {
    let keySample
    if (i > 0) {
      await page.evaluate(() => { window.keySample = undefined })
      await page.keyboard.press('End')
      await page.waitForFunction(() => window.keySample?.eventToFrameMs !== undefined, null, { timeout: 5000 })
      keySample = await page.evaluate(() => window.keySample)
    }
    const cycle = await page.evaluate(async ({ home, smoke }) => {
      const app = window.__moon, { sim, keeper, controls, story } = app
      if (!story) throw Error('The full crossing is unavailable')
      const key = window.crossingKey
      const frames = [], calls = [], triangles = [], milestones = {}, stalls = []
      const supported = ['longtask', 'long-animation-frame']
        .filter(type => PerformanceObserver.supportedEntryTypes.includes(type))
      const events = []
      const collect = list => {
        for (const item of list) {
          if (events.length >= 400) break
          const { entryType, startTime, duration, blockingDuration, renderStart, scripts } = item
          events.push({ entryType, startTime, duration, blockingDuration, renderStart,
            scripts: scripts?.slice(0, 10).map(s => ({
              invokerType: s.invokerType, duration: s.duration, startTime: s.startTime,
              functionName: s.sourceFunctionName, forcedLayoutMs: s.forcedStyleAndLayoutDuration,
            })) })
        }
      }
      const observer = new PerformanceObserver(entries => collect(entries.getEntries()))
      if (!smoke && supported.length) observer.observe({ entryTypes: supported })
      const state = () => ({
        elapsed: sim.time - start, sea: sim.sea, court: sim.court, gate: sim.gate,
        home: keeper.home, waiting: keeper.waiting, z: keeper.z, moon: sim.moon,
        stop: story.stop, afloat: story.afloat, hauled: story.hauled, secured: story.secured,
        rescued: story.rescued, dogZ: story.pet.z, lit: [...story.lit],
        pipLine: story.pipLine, signals: story.shutter.sent,
        beacon: story.beacon, bell: story.bell, finish: story.finish,
      })
      // Keep collecting even while Playwright is sending a key. Otherwise
      // a sequence of keypresses can hide frames and inflate the next interval.
      let prev, handle, stage = 'starting', majorCount = 0
      // Reuse one before-frame snapshot. Only serialize full details for
      // jank events so the observer does not allocate on every game frame.
      const before = {}
      const observe = now => {
        const info = app.renderer.info
        const render = info.render
        if (prev !== undefined && now > prev) {
          frames.push(now - prev)
          const ms = now - prev
          if (ms > 20 && (stalls.length < 100 || (ms > 50 && majorCount < 100))) {
            const event = { ms, startMs: prev, endMs: now, stage, frame: frames.length, ...state() }
            if (ms > 50) {
              majorCount++
              const { calls, triangles, geometries, textures, programs, dropped, tick } = app.stats()
              event.before = { ...before }
              event.after = { calls, triangles, geometries, textures, programs, dropped, tick, observedMs: performance.now() }
              if (window.resourceCalls) {
                event.after.bufferDataBytes = window.resourceCalls.bufferDataBytes
                event.after.bufferSubDataBytes = window.resourceCalls.bufferSubDataBytes
              }
            }
            stalls.push(event)
          }
          calls.push(render.calls)
          triangles.push(render.triangles)
        }
        before.observedMs = performance.now()
        before.tick = sim.tick
        before.calls = render.calls
        before.triangles = render.triangles
        before.programs = info.programs?.length
        before.geometries = info.memory.geometries
        before.textures = info.memory.textures
        before.bufferDataBytes = window.resourceCalls?.bufferDataBytes
        before.bufferSubDataBytes = window.resourceCalls?.bufferSubDataBytes
        prev = now
        handle = requestAnimationFrame(observe)
      }
      const raf = () => new Promise(resolve => requestAnimationFrame(resolve))
      if (!smoke) {
        handle = requestAnimationFrame(observe)
        await raf()
      }
      const start = sim.time, startStats = app.stats()
      if (sim.moon < .95) throw Error('Input did not reach the end of the arc')
      const phase = async (name, condition, limit) => {
        stage = name
        const t0 = sim.time, wall = performance.now()
        while (!condition(sim.time - t0)) {
          if (sim.time - t0 > limit || performance.now() - wall > 2 * limit * 1000)
            throw Error('Timeout at ' + name + ' ' + JSON.stringify(state()))
          if (smoke) {
            app.step(12)
            const render = app.renderer.info.render
            calls.push(render.calls)
            triangles.push(render.triangles)
          } else await raf()
          const t = Math.min(1,(sim.time-start)/10)
          controls.yaw = .42 * Math.sin(2*Math.PI*t)
          controls.pitch = .11 * Math.sin(Math.PI*t)
        }
        milestones[name] = { frame: calls.length, ...state() }
      }
      const hold = async (name, reached, limit) => {
        await key('Space', 'down')
        try { await phase(name, reached, limit) }
        finally { await key('Space', 'up') }
      }
      await phase('retained', dt => dt >= 6.4 && sim.sea < -.88 && (!home || keeper.waiting), 22)
      if (sim.court < 1.0) throw Error('Court leaked at low tide')
      await key('g')
      await phase('drained', dt => dt >= 4 && sim.gate > .99 && sim.court < .05, 18)
      if (home) {
        await phase('skiff', () => story.stop === 'skiff', 35)
        if (story.secured || story.rescued || story.afloat) throw Error('Expected a stranded skiff at the first stop')
        for (let n=0;n<6;n++) await key('ArrowDown')
        await phase('afloat', () => story.afloat, 12)
        await hold('secured', () => story.secured && story.hauled >= .94, 12)
        if (story.rescued) throw Error('Dog disembarked before the water receded')
        await key('End')
        await phase('rescued', () => story.rescued, 16)
        await phase('signal', () => story.stop === 'signal', 30)
        if (story.lit.some(Boolean)) throw Error('A lamp locked before the signal station')
        // Wait out the blackout announcement. Share the existing station
        // budgets across the new milestones, including that visible wait.
        const cue = document.querySelector('.guide-glint:not(.receiver)')
        const target = document.querySelector('.guide-glint.receiver')
        const ready = () => cue && target && !cue.hidden && !target.hidden
        const aimBy = sim.time + 8
        await phase('signalCue', ready, 4)
        await hold('firstLamp', () => story.lit[0], aimBy - sim.time)
        const arriveBy = sim.time + 30
        await phase('bend', () => keeper.z < -38.5, 8)
        if (story.pipLine !== -1 || story.lit[1] || story.shutter.ordered || story.beacon)
          throw Error('The first hold sent Pip or activated the next lamp')
        await key('Space')
        if (story.pipLine !== 0) throw Error('Pip missed the call at the bend')
        await phase('tug', () => story.pipLine >= .45, 14)
        if (keeper.z !== -46 || Math.abs(story.pet.z + 45.5) > .8 || story.pipLine >= 1)
          throw Error('The cord must move under tension with both travelers at the bend')
        await phase('cord', () => story.pipLine === 1, 3)
        // The tower replies automatically to the shutter. Only the lever has
        // an input marker here. The lens at the earlier station still needs both.
        await phase('beaconStation', () => story.stop === 'beacon' && cue && !cue.hidden, arriveBy - sim.time)
        if (!target.hidden) throw Error('Shutter showed an aiming target')
        if (story.lit[1] || story.shutter.ordered || story.shutter.sent || story.beacon)
          throw Error('Lighthouse responded before the first flash')
        // A single uninterrupted Space hold drives the cam. Observe every
        // reply without resetting the original eight-second timeout.
        let received = 0
        await hold('secondLamp', () => {
          const { sent } = story.shutter
          if (sent < 3 && (story.lit[1] || story.beacon)) throw Error('Motor started before the third reply')
          if (sent !== received) {
            if (sent !== received + 1 || sent > 3) throw Error('Skipped a shutter reply')
            received = sent
            if (sent < 3) milestones['reply' + sent] = { frame: calls.length, ...state() }
          }
          return received === 3 && story.lit[1]
        }, 8)
        await phase('beacon', () => story.beacon >= .99, 6)
        await phase('bellRope', () => story.stop === 'bell', 30)
        if (story.bell) throw Error('Bell answered before the rope was pulled')
        await hold('bell', () => story.bell >= 1, 5)
        await phase('home', () => keeper.home && Math.hypot(story.pet.x - keeper.x, story.pet.z - keeper.z) < 2, 20)
      }
      await key('g')
      await phase('closed', () => sim.gate < .01, 3)
      await key('Home')
      await phase('refilled', dt => dt >= 6.4 && sim.sea > 1.40 && sim.court > 1.31, 18)
      if (home && story.finish < 1) throw Error('Missing ending after full flood')
      if (handle !== undefined) cancelAnimationFrame(handle)
      const endStats = app.stats()
      const cpuMsPerFrame = {}
      for (const [key, ms] of Object.entries(endStats.cpu ?? {})) {
        if (key.startsWith('setup:')) continue
        cpuMsPerFrame[key] = (ms - (startStats.cpu[key] ?? 0)) / (endStats.frames - startStats.frames)
      }
      delete endStats.cpu
      collect(observer.takeRecords())
      observer.disconnect()
      for (const stall of stalls) {
        if (!stall.after) continue
        stall.overlap = events.filter(e => e.startTime < stall.after.observedMs && e.startTime + e.duration > stall.startMs)
      }
      return { frames, calls, triangles, milestones, stalls, supported, endStats, cpuMsPerFrame, resources: window.resourceCalls }
    }, { home: i === 0 && !values.quick, smoke: !!values.smoke })
    intervals.push(...cycle.frames)
    let start = 0
    for (const event of Object.values(cycle.milestones)) {
      event.frameMs = summarize(cycle.frames.slice(start, event.frame))
      start = event.frame
    }
    const info = {
      n: i+1, keySample, frameMs: summarize(cycle.frames), calls: summarize(cycle.calls),
      triangles: summarize(cycle.triangles), milestones: cycle.milestones,
      over20ms: cycle.frames.filter(ms => ms > 20).length, over50ms: cycle.frames.filter(ms => ms > 50).length,
      observedEvents: cycle.supported, firstStalls: cycle.stalls,
      end: cycle.endStats, cpuMsPerFrame: cycle.cpuMsPerFrame,
      cumulativeGLCalls: cycle.resources,
      gpu: await gpuSnapshot(), postGCHeapBytes: await heap(),
    }
    result.cycles.push(info)
    result.frameMs = summarize(intervals)
    result.ebbKeyToNextCallbackMs = summarize(result.cycles.slice(1).map(c => c.keySample.eventToFrameMs))
    console.log('Cycle', i+1, JSON.stringify({ frameMs: info.frameMs, calls: info.calls, triangles: info.triangles,
      heap: info.postGCHeapBytes, gpu: info.gpu, errorCount: result.errors.length }))
    await save()
  }
  if (values.profile) {
    // Restore the signature composition after the timed run. The ending
    // camera is already offshore and cannot show the court's reflection.
    await page.keyboard.press('r')
    await page.waitForFunction(() => {
      const { sim, keeper } = window.__moon
      return sim.tick > 20 && sim.moon === 0 && sim.gate === 0 && keeper.z === 0
    })
    result.passProbe = await page.evaluate(profileDrawGroups)
    console.log('High-tide draw groups', JSON.stringify(result.passProbe))
    await page.keyboard.press('End')
    await page.waitForFunction(() => window.__moon.sim.sea < -.90, null, { timeout: 30000 })
    result.retainedPassProbe = await page.evaluate(profileDrawGroups)
    console.log('Low-tide draw groups', JSON.stringify(result.retainedPassProbe))
  }
  console.log('Aggregate RAF ms', result.frameMs)
}

// Sample the cost of consecutive draw groups, separately from the RAF run.
// The GPU intervals exclude clears and work outside the groups. CPU values
// measure submission only. Timer queries never block to wait for a result.
async function profileDrawGroups() {
  const { renderer, camera, sim } = window.__moon
  const gl = renderer.getContext()
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const original = renderer.renderBufferDirect
  const groups = {}
  const queue = []
  let active, submitted, disjoint = false
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
  const end = () => {
    if (!active) return
    if (ext) gl.endQuery(ext.TIME_ELAPSED_EXT)
    active = undefined
  }
  const poll = () => {
    if (!ext) return
    disjoint ||= !!gl.getParameter(ext.GPU_DISJOINT_EXT)
    while (queue.length && gl.getQueryParameter(queue[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const { group, q } = queue.shift()
      group.gpuMs += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6
      gl.deleteQuery(q)
    }
  }
  await frame()
  renderer.renderBufferDirect = function(...args) {
    const [view, , , material] = args
    const target = renderer.getRenderTarget()
    const name = material.isMeshDepthMaterial || material.isMeshDistanceMaterial ? 'shadow'
      : view.isOrthographicCamera ? 'fullscreen'
      : target || view !== camera ? 'offscreen'
      : material.transparent ? 'transparent' : 'opaque'
    const group = groups[name] ??= { draws:0, cpuMs:0, gpuMs:0, frames:0 }
    if (active !== group) {
      end()
      active = group
      if (ext) {
        const q = gl.createQuery()
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
        queue.push({ group, q })
      }
    }
    if (!submitted.has(group)) group.frames++
    submitted.add(group)
    group.draws++
    const start = performance.now()
    const output = original.apply(this, args)
    group.cpuMs += performance.now() - start
    return output
  }
  const frames = 120
  try {
    for (let i = 0; i < frames; i++) {
      submitted = new Set()
      await frame()
      end()
      poll()
    }
  } finally {
    end()
    renderer.renderBufferDirect = original
  }
  for (let wait=0; queue.length && wait<60; wait++) {
    await frame()
    poll()
  }
  for (const {q} of queue) gl.deleteQuery(q)
  for (const group of Object.values(groups)) {
    group.draws /= frames
    group.cpuMs /= frames
    group.gpuMs = !ext || disjoint || queue.length ? null : group.gpuMs / frames
  }
  return { frames, sea: sim.sea, court: sim.court, timerQueries: !!ext, disjoint, pending: queue.length, perFrame: groups }
}
