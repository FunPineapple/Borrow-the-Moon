// Exercise context loss during early shader linking, then again during play.
// A test-only browser observer follows native WebGL calls. The clock runs live.
import windowsChromeQA from './windowsChromeQA.mjs'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { lstat, mkdir, readdir, readFile, realpath, rename, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { chromium } from 'playwright'
import { snapshot } from './qa-snapshot.mjs'

const { values } = parseArgs({ options: {
  dist: { type: 'string', default: 'dist' },
  out: { type: 'string', default: 'private/startup.json' },
  audit: { type: 'string' },
  'allow-unsupported': { type: 'boolean', default: false },
} })
const dist = resolve(values.dist), out = resolve(values.out)
const report = { started: new Date().toISOString(), complete: false, pass: false,
  status: 'running', phases: [], warnings: [], errors: [] }
const message = e => String(e?.message || e).split('\n')[0].slice(0, 240)
function note(error) {
  if (report.errors.length < 8) report.errors.push(message(error))
}
async function publish() {
  const staging = out + '.' + randomUUID() + '.tmp'
  await writeFile(staging, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' })
  await rename(staging, out)
}
function outside(root, file) {
  const path = relative(root, file)
  return isAbsolute(path) || path === '..' || path.startsWith('..' + sep)
}

// Hash and serve the same immutable buffers, even if dist changes mid-test.
const files = new Map()
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream', '.txt': 'text/plain', '.md': 'text/plain',
}
let bytes = 0
async function collect(dir, prefix = '') {
  assert(prefix.split('/').length <= 8, 'Too many directory levels in site')
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const key = prefix + e.name, file = join(dir, e.name)
    assert(!e.name.startsWith('.') && !e.isSymbolicLink(), 'Unexpected hidden file or link in site')
    if (e.isDirectory()) {
      await collect(file, key + '/')
      continue
    }
    assert(e.isFile() && Object.hasOwn(types, extname(key)), 'Unexpected site file')
    bytes += (await lstat(file)).size
    assert(bytes <= 32 * 1024 * 1024 && files.size < 256, 'Expected a small static distribution')
    files.set(key, await readFile(file))
  }
}
async function verifyAudit(path) {
  const info = await lstat(path)
  assert(info.isFile() && info.size <= 2 * 1024 * 1024, 'Expected a distribution audit')
  const raw = await readFile(path)
  report.auditSha256 = createHash('sha256').update(raw).digest('hex')
  const audit = JSON.parse(raw.toString('utf8').replace(/^\uFEFF/, ''))
  assert(audit.reproducible === true && Array.isArray(audit.changed) && !audit.changed.length &&
    Array.isArray(audit.files) && audit.files.length === files.size, 'Distribution audit incomplete or mismatched')
  const pending = new Set(files.keys())
  for (const f of audit.files) {
    assert(pending.delete(f.path) && report.build[f.path].raw === f.bytes &&
      report.build[f.path].hash === f.sha256, 'Duplicate or mismatched file in distribution audit')
  }
}

// Observe only the game's WebGL 2 context. Trigger a real loss after the
// first tidal link is submitted, before the water system builds its mirrors.
function instrument() {
  const open = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function(...args) {
    const gl = open.apply(this, args)
    if (this.id !== 'world' || args[0] !== 'webgl2' || !gl || window.__startup) return gl
    const supported = gl.getSupportedExtensions()
    const missing = ['KHR_parallel_shader_compile', 'WEBGL_lose_context'].filter(name => !supported.includes(name))
    const shaders = new WeakSet(), sea = new WeakSet()
    const p = window.__startup = { missing, khr: false, flushes: 0, links: 0, draws: 0,
      water: 0, down: 0, losses: [], restores: [], timerGrants: 0, staleTimers: 0 }
    let extension, lastLoss, current, timerTarget, timerEnabled = false
    function observe(key, after) {
      const native = gl[key].bind(gl)
      gl[key] = (...args) => {
        const result = native(...args)
        after(result, ...args)
        return result
      }
    }
    observe('getExtension', (value, name) => {
      if (name === 'KHR_parallel_shader_compile' && value) p.khr = true
      if (name === 'EXT_disjoint_timer_query_webgl2' && value) {
        timerTarget = value.TIME_ELAPSED_EXT
        timerEnabled = true
        p.timerGrants++
      }
    })
    observe('beginQuery', (_, target) => { if (target === timerTarget && !timerEnabled) p.staleTimers++ })
    observe('shaderSource', (_, shader, src) => {
      if (src.includes('#define SHADER_NAME Tidal optics')) shaders.add(shader)
    })
    observe('attachShader', (_, program, shader) => { if (shaders.has(shader)) sea.add(program) })
    observe('linkProgram', (_, program) => { if (sea.has(program)) p.links++ })
    observe('useProgram', (_, program) => { current = program })
    for (const op of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      observe(op, () => { p.draws++; if (sea.has(current)) p.water++ })
    }
    this.addEventListener('pointerdown', e => { if (e.isTrusted && e.pointerType === 'mouse') p.down++ })
    this.addEventListener('webglcontextlost', e => {
      lastLoss = e
      timerEnabled = false
      p.losses.push({ trusted: e.isTrusted, ready: !!window.__moon, draws: p.draws, links: p.links })
    })
    this.addEventListener('webglcontextrestored', e => p.restores.push(e.isTrusted))
    p.lose = () => {
      extension = gl.getExtension('WEBGL_lose_context')
      if (!extension) throw Error('Advertised loss extension unavailable')
      extension.loseContext()
    }
    p.restore = () => extension.restoreContext()
    p.read = () => ({
      khr: p.khr, timerGrants: p.timerGrants, staleTimers: p.staleTimers, flushes: p.flushes,
      links: p.links, draws: p.draws, water: p.water, down: p.down, losses: p.losses, restores: p.restores,
      prevented: lastLoss?.defaultPrevented, isLost: gl.isContextLost(), ready: !!window.__moon?.ready,
    })
    observe('flush', () => {
      p.flushes++
      if (!missing.length && p.khr && p.links && p.flushes === 1 && !p.draws && !window.__moon) {
        p.triggered = true
        p.lose()
      }
    })
    return gl
  }
}

function read() {
  const m = window.__moon, stats = m?.stats(), canvas = document.getElementById('world')
  const overlay = document.getElementById('recovery')
  return { ...window.__startup.read(), tick: m?.sim.tick, moon: m?.sim.moon, sea: m?.sim.sea,
    overlay: !overlay.hidden, inert: canvas.inert, uiInert: document.getElementById('ui').inert,
    retry: document.activeElement === overlay.querySelector('button'), focus: document.activeElement === canvas,
    z: m?.keeper.z, gate: m?.sim.gate, drag: canvas.dataset.dragging || null,
    early: stats?.cpu?.['setup:sea'], setup: stats?.cpu?.['setup:water'], quality: stats?.quality,
    calls: stats?.calls, triangles: stats?.triangles, frames: stats?.frames }
}
function health() {
  const gl = window.__moon.renderer.getContext()
  return { errors: [gl.getError(), gl.getError(), gl.getError()], lossCode: gl.CONTEXT_LOST_WEBGL }
}
function healthy(state, gl, resumed = false) {
  assert(!state.isLost && !state.staleTimers && !state.drag && !state.overlay &&
    gl.errors.every((v, i) => !v || (resumed && i === 0 && v === gl.lossCode)), 'Invalid graphics or input state')
}

async function recover(page, phase) {
  const trial = { phase: phase === 1 ? 'preflight' : 'during play' }
  report.phases.push(trial)
  if (phase === 2) await page.evaluate(() => window.__startup.lose())
  await page.waitForFunction(n => window.__startup.losses.length === n && !document.getElementById('recovery').hidden, phase)
  const stopped = trial.paused = await page.evaluate(read)
  const loss = stopped.losses.at(-1)
  assert(stopped.isLost && stopped.prevented && loss.trusted && stopped.inert && stopped.uiInert &&
    stopped.retry && stopped.ready === (phase === 2) && loss.ready === stopped.ready, 'Incorrect recovery pause')
  if (phase === 1) {
    assert(stopped.khr && stopped.flushes === 1 && stopped.links > 0 && !stopped.draws, 'Missed tidal preflight')
    report.timerCoverage = stopped.timerGrants ? 'enabled before loss' : 'unavailable'
  }
  await page.evaluate(() => window.__startup.restore())
  await page.waitForFunction(([n, w]) => window.__startup.restores.length === n && window.__moon?.ready &&
    document.getElementById('recovery').hidden && window.__startup.water > w, [phase, stopped.water], { timeout: 22000 })
  const live = trial.resumed = await page.evaluate(read)
  healthy(live, trial.resumeGL = await page.evaluate(health), true)
  assert(live.focus && !live.inert && !live.uiInert && live.restores.every(Boolean) &&
    live.quality === 'high', 'Missing live graphics focus')
  assert(live.links > stopped.links && live.water > stopped.water && live.early >= 0 && live.setup >= 0 &&
    live.calls > 0 && live.triangles > 50000, 'Tide did not relink and draw')

  const [x, y] = await page.evaluate(() => {
    const m = window.__moon, p = m.moonPosition.clone().project(m.camera)
    return [(p.x + 1) * innerWidth / 2, (1 - p.y) * innerHeight / 2]
  })
  await page.mouse.move(x, y)
  await page.mouse.down()
  assert(await page.evaluate(() => window.__moon.canvas.dataset.dragging === 'moon'), 'Disc pickup failed')
  await page.mouse.move(x + 220, 2, { steps: 10 })
  await page.mouse.up()
  // The adaptive sampler waits 16 live frames before using GPU timers.
  await page.waitForFunction(([t, f]) => window.__moon.sim.tick > t + 2 && window.__moon.sim.moon > .8 &&
    window.__moon.sim.sea < 1.32 && window.__moon.stats().frames >= f + 32, [live.tick, live.frames])
  const moved = trial.dragged = await page.evaluate(read)
  healthy(moved, trial.dragGL = await page.evaluate(health))
  assert(moved.down === phase && moved.water > live.water, 'Missing trusted input or new tide draws')
  await page.keyboard.press('r')
  await page.waitForFunction(f => window.__moon.sim.moon === 0 && window.__moon.sim.sea > 1.42 &&
    window.__moon.stats().frames > f + 3, moved.frames)
  const reset = trial.reset = await page.evaluate(read)
  healthy(reset, trial.resetGL = await page.evaluate(health))
  assert(reset.water > moved.water && reset.z > -.3 && reset.gate === 0, 'Restart after loss failed')
}

async function run(mount) {
  const browser = await chromium.launch(windowsChromeQA({ headless: true, channel: 'chrome', timeout: 16000 }))
  try {
    report.version = browser.version()
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })
    page.setDefaultTimeout(14000)
    page.on('pageerror', note)
    page.on('console', m => {
      if (m.type() === 'error') note(m.text())
      if (m.type() === 'warning' && report.warnings.length < 8) report.warnings.push(message(m.text()))
    })
    page.on('response', r => { if (r.status() >= 400) note('HTTP ' + r.status() + ' ' + r.url()) })
    page.on('requestfailed', r => note('Failed request ' + r.url()))
    await page.route('**/*', r => r.request().url().startsWith(mount) ? r.continue() : r.abort())
    await page.addInitScript(instrument)
    await page.goto(mount + '?profile', { waitUntil: 'domcontentloaded', timeout: 25000 })
    await page.waitForFunction(() => window.__startup?.losses.length || window.__moon?.ready ||
      !document.getElementById('recovery').hidden)
    report.missing = await page.evaluate(() => window.__startup?.missing)
    assert(report.missing, 'No WebGL 2 renderer')
    if (report.missing.length) {
      assert(await page.evaluate(() => window.__moon?.ready && window.__moon.stats().calls > 0),
        'Browser without required extensions also failed ordinary startup')
      return
    }
    assert(await page.evaluate(() => window.__startup.triggered), 'Missed initial loss')
    await recover(page, 1)
    await recover(page, 2)
  } finally {
    await browser.close()
  }
}

async function test() {
  assert((await lstat(dist)).isDirectory(), 'Expected a local site directory')
  await collect(dist)
  assert(files.has('index.html'), 'Build the site before running this test')
  Object.assign(report, snapshot(files))
  if (values.audit !== undefined) await verifyAudit(values.audit)
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0]
    const key = path.slice('/site/'.length) || 'index.html'
    if (req.headers.host !== '127.0.0.1:' + server.address().port || !path.startsWith('/site/') ||
      !['GET', 'HEAD'].includes(req.method) || !files.has(key)) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': types[extname(key)], 'Cache-Control': 'no-store' })
    res.end(req.method === 'GET' ? files.get(key) : undefined)
  })
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    await run('http://127.0.0.1:' + server.address().port + '/site/')
    assert(!report.errors.length && !report.warnings.length, 'Browser errors or warnings')
  } finally {
    server.closeAllConnections()
    server.close()
  }
}

assert(extname(out) === '.json' && outside(dist, out) &&
  (!values.audit || relative(resolve(values.audit), out)), 'Choose a separate JSON output outside the site')
await mkdir(dirname(out), { recursive: true })
const base = await realpath(dist).catch(() => dist)
const destination = join(await realpath(dirname(out)), basename(out))
assert(outside(base, destination), 'Output folder overlaps site')
if (values.audit) {
  const path = await realpath(values.audit).catch(() => resolve(values.audit))
  assert(relative(path, destination), 'Output would overwrite distribution audit')
}
await publish()
try {
  await test()
  report.pass = !report.missing.length
  report.status = report.pass ? 'passed' : 'unsupported'
  if (!report.pass && !values['allow-unsupported']) process.exitCode = 1
} catch (error) {
  note(error)
  report.status = 'failed'
  process.exitCode = 1
}
report.complete = true
await publish()
console.log(JSON.stringify({ status: report.status, treeSha256: report.treeSha256, timerCoverage: report.timerCoverage,
  missing: report.missing, errors: report.errors, warnings: report.warnings }))
