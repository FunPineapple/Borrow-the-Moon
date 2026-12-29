/**
 * Run after npm run build. Defaults to installed Chrome.
 * node tools/qa.mjs --browsers=chrome,phone,keyboard,edge,firefox,webkit --out=../qa-results
 * Firefox and WebKit use Playwright's builds, not retail Safari or stock Firefox.
 * --dist=dist selects a production folder. --smoke limits checks to startup.
 * Crossing scenarios run in real time unless --fixed is specified.
 */
import windowsChromeQA from './windowsChromeQA.mjs'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { resolve, extname, isAbsolute, relative, sep } from 'node:path'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { chromium, firefox, webkit } from 'playwright'
import { adverse, chapters, checkChapterHelp, completionKey, crossing, storyState } from './playtest.mjs'
import { crossings, snapshot, validatePlan } from './qa-snapshot.mjs'

const { values } = parseArgs({ options: {
  dist: { type: 'string', default: 'dist' },
  out: { type: 'string', default: 'private/qa-results' },
  browsers: { type: 'string', default: 'chrome,touch,adverse,recovery' },
  smoke: { type: 'boolean', default: false },
  fixed: { type: 'boolean', default: false },
} })
const output = resolve(values.out)
const fromDist = relative(resolve(values.dist), output)
assert(isAbsolute(fromDist) || fromDist === '..' || fromDist.startsWith('..' + sep),
  'Choose a QA output folder outside the distribution')
await mkdir(output, { recursive: true })
const report = { started: new Date().toISOString(), requested: values.browsers.split(','),
  smoke: values.smoke, fixed: values.fixed, complete: false, tests: [] }
const save = () => writeFile(resolve(output, 'qa.json'), JSON.stringify(report, null, 2) + '\n')
// A retry in the same folder must invalidate the previous pass even if setup fails.
await save()
validatePlan(report)
const files = new Map()
const types = {
  '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.zip': 'application/zip', '.bin': 'application/octet-stream',
}
async function collect(dir, prefix = '') {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const file = resolve(dir, item.name)
    if (item.isDirectory()) await collect(file, prefix + item.name + '/')
    if (item.isFile()) files.set(prefix + item.name, await readFile(file))
  }
}
await collect(resolve(values.dist))
assert(files.has('index.html'), 'No built index.html')
Object.assign(report, snapshot(files))
const subpath = '/studio/borrow-the-moon/'
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const key = decodeURIComponent(path.slice(path.startsWith(subpath) ? subpath.length : 1)) || 'index.html'
  if (!files.has(key)) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': types[extname(key)] ?? 'application/octet-stream',
    // Allow Chromium to retain a frozen page for the background test.
    // The browser still has to revalidate every fetched resource.
    'Cache-Control': 'no-cache' }).end(files.get(key))
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port

async function run(name) {
  const result = { name, checks: [], errors: [], warnings: [] }
  report.tests.push(result)
  let browser, page
  const touch = ['touch','phone','still'].includes(name)
  const route = !values.smoke && crossings.includes(name)
  const path = name === 'chrome' ? '/' : subpath
  const url = origin + path
  const check = (condition, label) => {
    assert(condition, label)
    result.checks.push(label)
  }
  const shot = async suffix => page.screenshot({ path: resolve(output, name + '-' + suffix + '.png'),
    timeout: 12000, animations: result.timing === 'fixed simulation ticks' ? 'disabled' : 'allow' })
  const advance = ticks => page.evaluate(n => window.__moon.step(n), ticks)
  const press = key => page.keyboard.press(key)
  const read = () => page.evaluate(() => {
    const { sim, keeper, camera, moonPosition, gatePosition, canvas, controls } = window.__moon
    const project = v => {
      const n = v.clone().project(camera)
      return [(n.x + 1) * innerWidth / 2, (1 - n.y) * innerHeight / 2]
    }
    return {
      ...controls, moon: sim.moon, target: sim.gateTarget, gate: sim.gate,
      sea: sim.sea, court: sim.court, flow: sim.flow, z: keeper.z, home: keeper.home,
      waiting: keeper.waiting, drag: canvas.dataset.dragging, depth: sim.sample(2.65, -10).depth,
      disc: project(moonPosition), wheel: project(gatePosition), tick: sim.tick,
    }
  })
  const visible = ([x, y]) => {
    const { width, height } = page.viewportSize()
    return x > 0 && x < width && y > 0 && y < height
  }
  const boot = async (manual = true) => {
    const query = name === 'classic' ? '?manual&classic' : name === 'links' ? '?manual&chapter=return' : '?manual'
    await page.goto(url + (manual ? query : ''), { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForFunction(() => window.__moon?.ready || !document.querySelector('#recovery')?.hidden, null, { timeout: 30000 })
    const info = await page.evaluate(() => {
      const m = window.__moon
      if (!m?.ready) return { failure: document.querySelector('#recovery')?.textContent }
      const gl = m.renderer.getContext()
      return { ...m.stats(), gl: gl.getParameter(gl.VERSION), ready: performance.getEntriesByName('moon-ready')[0]?.startTime }
    })
    if (info.failure) throw Error(info.failure)
    return info
  }
  // Each page owns a disposable context. Only replay fixtures receive the
  // completion flag, scoped to this run's loopback origin.
  const openPage = async completed => {
    const storageState = completed ? { cookies: [], origins: [
      { origin, localStorage: [{ name: completionKey, value: 'true' }] },
    ] } : undefined
    const device = touch ? {
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3,
      reducedMotion: name === 'phone' ? 'no-preference' : 'reduce',
    } : { viewport: { width: 1280, height: 720 }, reducedMotion: 'no-preference' }
    page = await browser.newPage({ ...device, storageState })
    page.setDefaultTimeout(12000)
    page.on('pageerror', e => result.errors.push(e.message))
    page.on('console', msg => {
      if (msg.type() === 'error') result.errors.push(msg.text().slice(0, 1600))
      if (msg.type() === 'warning' && result.warnings.length < 8) result.warnings.push(msg.text().slice(0, 400))
    })
    page.on('response', r => { if (r.status() >= 400) result.errors.push('HTTP ' + r.status() + ' ' + r.url()) })
    await page.route('**/*', route => {
      if (route.request().url().startsWith(url)) return route.continue()
      result.errors.push('Unexpected request outside mount ' + route.request().url())
      return route.abort()
    })
  }
  try {
    const engine = ({ firefox, webkit })[name] || chromium
    const options = engine === chromium ? { channel: name === 'edge' ? 'msedge' : 'chrome' } : {}
    const launchOptions = { ...options, headless: true,
      ignoreDefaultArgs: name === 'background' ? ['--disable-back-forward-cache'] : undefined }
    browser = await engine.launch(engine === chromium ? windowsChromeQA(launchOptions) : launchOptions)
    result.version = browser.version()
    await openPage(!values.smoke && ['touch', 'adverse', 'framing'].includes(name))
    if (name === 'recovery') {
      result.timing = 'recovery'
      await page.addInitScript(() => {
        if (sessionStorage.getItem('test-webgl')) return
        sessionStorage.setItem('test-webgl', 'on')
        const getContext = HTMLCanvasElement.prototype.getContext
        HTMLCanvasElement.prototype.getContext = function(kind, ...args) {
          return kind === 'webgl2' ? null : getContext.call(this, kind, ...args)
        }
      })
      await page.goto(url)
      await page.locator('#recovery button').waitFor({ state: 'visible' })
      check(await page.evaluate(() => document.activeElement === document.querySelector('#recovery button')),
        'No-WebGL recovery appeared with keyboard focus')
      result.expectedErrors = result.errors.filter(e => /webgl|unable to start/i.test(e))
      result.errors = result.errors.filter(e => !result.expectedErrors.includes(e))
      await shot('fallback')
      await Promise.all([page.waitForEvent('domcontentloaded'), press('Enter')])
      await page.waitForFunction(() => window.__moon?.ready && window.__moon.sim.tick > 5)
      check(await page.locator('#recovery').isHidden(), 'Reload button starts harbor after graphics recover')
      await restoreContext({ page, check, shot })
    } else {
      result.mount = path
      const live = values.smoke || (route && !values.fixed) || name === 'background'
      result.timing = live ? 'real time' : 'fixed simulation ticks'
      result.initial = await boot(!live)
      check(result.initial.calls > 0, 'WebGL draw on cold load')
      if (live) await page.waitForFunction(() => window.__moon.sim.tick > 4)
      const start = await read()
      check(visible(start.disc) && visible(start.wheel), 'Reachable moon and wheel')
      await shot('start')
      if (!values.smoke) {
        const [x, y] = start.disc
        if (route) {
          await crossing({ page, result, check, shot, live, touch, keys: name === 'keyboard' })
          if (name === 'keyboard') {
            await boot(!live)
            await press('?')
            await checkChapterHelp(page, check, true, 'on a later visit')
            await press('Escape')
          }
        } else if (name === 'background') {
          await background({ page, press, check, read, result })
        } else if (name === 'links') {
          check(!start.tick && !start.moon && !start.home && start.z === 0,
            'A direct link to Home starts a new player at the shore')
          await press('?')
          await checkChapterHelp(page, check, false, 'on a fresh direct link')
          await press('Escape')
          await press('End')
          await advance(180)
          const ebb = await read()
          check(ebb.moon === 1 && ebb.tick === 180, 'First ebb is in progress')
          for (const chapter of chapters) {
            await page.evaluate(ch => window.__moon.restartAt(ch), chapter)
            check(isDeepStrictEqual(await read(), ebb), 'Locked ' + chapter + ' jump leaves the ebb untouched')
          }
          await press('?')
          const stayedOpen = await page.getByRole('dialog').evaluate(dialog => {
            // Even a stale action reaching the delegated handler must do nothing.
            const button = document.createElement('button')
            button.dataset.do = 'chapter-bell'
            const focus = document.activeElement
            dialog.append(button)
            try {
              button.click()
              return dialog.open && document.activeElement === focus
            } finally { button.remove() }
          })
          check(stayedOpen && isDeepStrictEqual(await read(), ebb), 'Locked action preserves the crossing and Help focus')
          await press('Escape')
          await page.locator('nav [data-do=reset]').click()
          await advance(1)
          const shore = await read()
          check(shore.tick === 1 && !shore.moon && !shore.home && shore.z > -.3, 'Restart works before completion')
          await press('?')
          await checkChapterHelp(page, check, false, 'after an early restart')
          await page.close()
          await openPage(true)
          for (const chapter of chapters) {
            await page.goto(url + '?manual&chapter=' + chapter)
            await page.waitForFunction(() => window.__moon?.ready)
            const state = await page.evaluate(storyState)
            check(chapter === 'gate' ? state.waiting : chapter === 'return' ? state.home :
              chapter === 'cord' ? state.stop === null && state.z === -46 && state.lit[0] && state.rescued :
              state.stop === chapter, 'Direct chapter link for ' + chapter)
            const beyond = chapter === 'bell' || chapter === 'return'
            check(state.pipLine === (beyond || chapter === 'beacon' ? 1 : -1) &&
              state.signals === (beyond ? 3 : 0) && state.lit[1] === beyond,
              'Cord and shutter restored for ' + chapter)
            await shot(chapter)
          }
        } else if (name === 'adverse') {
          await checkHandwheel(page, check)
          await adverse({ page, press, advance, check, shot })
        } else if (name === 'framing') {
          await framing({ page, press, advance, result, check, shot })
        } else if (name === 'sizes') {
          for (const [width, height] of [[320,568],[360,800],[768,1024],[1024,768],[2560,1080],[854,393]]) {
            await page.setViewportSize({ width, height })
            await page.waitForFunction(() => Math.abs(window.__moon.camera.aspect - innerWidth / innerHeight) < .001)
            await press('r')
            await advance(1)
            const initial = await read()
            check(visible(initial.disc) && visible(initial.wheel), width + '×' + height + ' initial targets in frame')
            await press('End')
            await advance(720)
            const ebb = await read()
            check(visible(ebb.disc) && visible(ebb.wheel), width + '×' + height + ' ebb targets in frame')
            await shot('ebb-' + width)
          }
        } else if (touch) {
          check(start.reduced && result.initial.quality === 'low', 'Touch tier and OS reduced motion')
          const cdp = await page.context().newCDPSession(page)
          const send = (type, ...points) => cdp.send('Input.dispatchTouchEvent', {
            type, touchPoints: points.map(([x, y], id) => ({ x, y, id })),
          })
          await send('touchStart', start.disc)
          await send('touchMove', [x + 36, y - 20])
          await send('touchCancel')
          check(!(await read()).drag, 'Interrupted touch releases capture')
          await press('r')
          await advance(0)
          await send('touchStart', start.disc)
          await send('touchMove', [x + 75, y - 30])
          await send('touchEnd')
          check((await read()).moon === 1, 'Touch drag reaches ebb')
          await advance(720)
          const ebb = await read()
          check(ebb.waiting && visible(ebb.wheel) && visible(ebb.disc), 'Portrait retained court and reachability')
          await shot('retained')
          await page.touchscreen.tap(...ebb.wheel)
          await advance(100)
          check((await read()).gate > .9, 'Tap on wheel lifts sluice')
          await send('touchStart', [130, 500], [240, 500])
          await send('touchMove', [100, 500], [275, 500])
          await send('touchEnd')
          check((await read()).zoom > 1, 'Pinch zoom')
          await press('c')
          await page.setViewportSize({ width: 844, height: 390 })
          await page.waitForFunction(() => window.__moon.camera.aspect > 2)
          await advance(20)
          const landscape = await read()
          check(visible(landscape.disc) && visible(landscape.wheel), 'Landscape rotation keeps controls visible')
          await shot('rotated')
          await page.locator('nav [data-do=help]').tap()
          const dialog = page.getByRole('dialog')
          await dialog.waitFor({ state: 'visible' })
          await page.setViewportSize({ width: 320, height: 568 })
          await page.waitForFunction(() => innerWidth === 320)
          await shot('narrow-help')
          check(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1),
            'Help fits a 320px screen without horizontal scroll')
          await send('touchStart', [161, 468])
          for (let y = 444; y > 83; y -= 32) await send('touchMove', [161, y])
          await send('touchEnd')
          await page.waitForFunction(() => document.querySelector('.guide-help').scrollTop > 30)
          check(await dialog.evaluate(el => el.scrollTop > 30), 'Swipe scrolls the narrow help sheet')
          await dialog.locator('[data-do=chapter-cord]').tap()
          await advance(60)
          const bend = await page.evaluate(storyState)
          check(bend.stop === null && bend.z === -46 && bend.lit[0] && bend.pipLine === -1 && bend.target,
            'The paw opens the bend before Pip pulls the cord')
          await page.touchscreen.tap(...bend.target)
          await advance(240)
          const pulled = await page.evaluate(storyState)
          check(pulled.pipLine === 1 && !pulled.signals && !pulled.beacon,
            'Tapping the cord sends Pip and leaves the shutter closed')
          await page.locator('nav [data-do=help]').tap()
          await dialog.waitFor({ state: 'visible' })
          await dialog.locator('[data-do=chapter-beacon]').tap()
          await advance(60)
          const relay = await page.evaluate(storyState)
          const { tower } = relay
          check(relay.stop === 'beacon' && relay.pipLine === 1 && !relay.signals &&
            relay.grab && !relay.target && visible(relay.grab) && visible(tower),
            'Narrow screen can reach the shutter and the tower')
          await page.touchscreen.tap(...relay.grab)
          await advance(60)
          await send('touchStart', tower)
          await advance(60)
          check((await read()).drag === 'story', 'Tower shares the physical shutter control')
          await send('touchCancel')
          await advance(72)
          const canceled = await page.evaluate(storyState)
          check(!canceled.drag && canceled.signals === 1 && !canceled.beacon,
            'Canceling a second flash preserves the first reply')
          await page.touchscreen.tap(...relay.grab)
          await advance(60)
          await send('touchStart', relay.grab)
          await advance(120)
          const held = await page.evaluate(storyState)
          check(held.drag === 'story' && held.signals === 2 && !held.lit[1] && !held.beacon,
            'The last flash stays open until release')
          await shot('held-shutter')
          await send('touchEnd')
          await advance(30)
          const waiting = await page.evaluate(storyState)
          check(!waiting.drag && waiting.signals === 2 && !waiting.lit[1] && !waiting.beacon,
            'The third flash must reach the headland before ignition')
          await advance(18)
          const received = await page.evaluate(storyState)
          check(received.signals === 3 && received.lit[1] && received.beacon > 0,
            'The third reply starts the lighthouse motor')
          await page.locator('nav [data-do=help]').tap()
          await dialog.waitFor({ state: 'visible' })
          await dialog.locator('[data-do=chapter-bell]').tap()
          await advance(60)
          const bell = await page.evaluate(storyState)
          check(bell.stop === 'bell' && bell.grab, 'Touch checkpoint opens the landing bell')
          await send('touchStart', bell.grab)
          check((await read()).drag === 'story', 'Narrow screen rope acquisition')
          await send('touchMove', [bell.grab[0], bell.grab[1] + 16])
          await send('touchCancel')
          await advance(60)
          const released = await page.evaluate(storyState)
          check(!released.pull && !released.bell && !released.drag, 'Canceled rope tug releases without ringing')
          await send('touchStart', released.grab)
          await send('touchMove', [released.grab[0], Math.min(released.grab[1] + 135, 565)])
          await send('touchEnd')
          await advance(60)
          check((await page.evaluate(storyState)).bell === 1, 'Second touch rings after cancellation')
          await checkHandwheel(page, check, send)
        } else if (name === 'classic') {
          await page.mouse.move(x, y)
          await page.mouse.down()
          await page.mouse.move(x, 1, { steps: 5 })
          await page.mouse.up()
          const dragged = await read()
          check(dragged.moon > .99 && dragged.yaw === 0, 'Mouse drag raises moon without orbit')
          await advance(720)
          result.retained = await read()
          check(result.retained.waiting && result.retained.depth > .2 && result.retained.sea < 0, 'Keeper waits above lower sea')
          await shot('retained')
          await page.mouse.click(...result.retained.wheel)
          await advance(64)
          check((await read()).gate > .9, 'World-space wheel click')
          await advance(4200)
          const drained = await read()
          check(drained.depth < .1 && drained.home, 'Drained court and keeper home')
          await press('g')
          await press('Home')
          await advance(1200)
          const high = await read()
          check(high.court > 1.1 && high.gate < .01 && high.home, 'Refilled over sill after gate closes')
          await press('?')
          await checkChapterHelp(page, check, false, 'after the classic crossing')
          await press('Escape')
          await press('r')
          await advance(1)
          const reset = await read()
          check(reset.moon === 0 && reset.z > -.3 && !reset.home, 'Restart after home')
          await desktopChecks({ page, read, press, advance, check })
        }
      }
    }
    check(!result.errors.length, 'No unexpected console, JavaScript or HTTP errors')
    result.pass = true
  } catch (e) {
    result.pass = false
    result.failure = e.message.slice(0, 600)
    if (page && !page.isClosed()) {
      result.last = await read().catch(() => null)
      if (name !== 'classic') result.detail = await page.evaluate(storyState).catch(() => null)
      await shot('failure').catch(() => {})
    }
    process.exitCode = 1
  } finally {
    await browser?.close()
    console.log(JSON.stringify(result))
    await save()
  }
}

// A player traces a slightly lopsided circle on the screen. A linear
// fallback can reach full lift, back all the way down, then open again.
// Sample the whole stroke, including the turn back while still holding.
async function checkHandwheel(page, check, touch) {
  const [cx, cy, radius] = await page.evaluate(() => {
    const g = window.__moon
    g.restartAt('gate')
    g.step(56)
    const wheel = g.scene.getObjectByName('Brass handwheel')
    const p = wheel.getWorldPosition(g.gatePosition.clone())
    const z = -p.clone().applyMatrix4(g.camera.matrixWorldInverse).z
    const r = g.canvas.getBoundingClientRect()
    p.project(g.camera)
    return [r.left+(1+p.x)*r.width/2, r.top+(1-p.y)*r.height/2,
      .5*r.height*g.camera.projectionMatrix.elements[5]/(2*z)]
  })
  const point = i => {
    const a = i*Math.PI/30 * (touch ? -1 : 1)
    const r = .94 + .09*Math.cos(3*a-.7)
    return [Math.round(cx + radius*(.23 + r*Math.sin(a))),
      Math.round(cy + radius*(.20 - r*Math.cos(a)))]
  }
  const read = ticks => page.evaluate(n => {
    const g = window.__moon
    g.step(n)
    const mesh = name => g.scene.getObjectByName(name)
    return { grip:g.canvas.dataset.dragging, target:g.sim.gateTarget, gate:g.sim.gate,
      rotation:mesh('Brass handwheel').rotation.z, blade:mesh('Drop gate').position.y,
      rack:mesh('Lifting rack').position.y }
  }, ticks)
  if (touch) await touch('touchStart', point(0))
  else {
    await page.mouse.move(...point(0))
    await page.mouse.down()
  }
  let last = await read(1), retreats = 0, error = 0
  check(last.grip === 'gate', 'Grabbed the wheel at an offset from the rim')
  for (let i=1; i<=84; i++) {
    const xy = point(i<=60 ? i : 120-i)
    if (touch) await touch('touchMove', xy)
    else await page.mouse.move(...xy)
    const s = await read(2)
    if (i<=60) retreats += Math.max(0,last.target-s.target)
    error = Math.max(error, Math.abs(s.blade-s.rack),
      Math.abs(Math.abs(s.rotation-last.rotation)*2/Math.PI - Math.abs(s.gate-last.gate)))
    last = s
    if (i===60) {
      check(s.grip==='gate' && s.gate>.995 && retreats<.01,
        'Continuous turn holds the sluice up without backtracking')
    }
  }
  check(error<1e-6, 'Wheel and gate travel together through the reversal')
  if (touch) await touch('touchEnd')
  else await page.mouse.up()
  const released = await read(60)
  check(last.grip==='gate' && last.target===0 && !released.grip && released.gate<.005,
    'Reversing the circle lowers the gate and releases the grip')
  await page.keyboard.press('r')
  await read(5)
}

async function background({ page, press, check, read, result }) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Page.enable')
  cdp.on('Page.backForwardCacheNotUsed', e => { result.eviction = e.notRestoredExplanations })
  await press('End')
  await page.waitForFunction(() => window.__moon.sim.sea < 1.1)
  const [x,y] = (await read()).disc
  await page.mouse.move(x,y)
  await page.mouse.down()
  check((await read()).drag === 'moon', 'Grabbed the moon before backgrounding')
  await page.evaluate(() => {
    window.lifecycle = []
    for (const event of ['visibilitychange', 'freeze', 'resume']) {
      document.addEventListener(event, () => {
        const { tick, dropped } = window.__moon.stats()
        window.lifecycle.push({ event, tick, dropped, time: performance.now(), hidden: document.hidden })
      })
    }
  })
  // A second headless window leaves the first visible. Navigate away
  // and back to exercise real hidden, frozen and resumed events.
  await page.goto('about:blank')
  await page.waitForTimeout(1250)
  await page.goBack({ waitUntil: 'commit' })
  await page.waitForFunction(() => window.__moon?.ready)
  await page.mouse.move(x,y+220)
  await page.mouse.up()
  const events = result.lifecycle = await page.evaluate(() => window.lifecycle || [])
  const frozen = events.find(e => e.event === 'freeze')
  const resumed = events.find(e => e.event === 'resume')
  check(frozen?.hidden && resumed && resumed.time - frozen.time > 1000, 'Browser hid and resumed a frozen tab')
  check(frozen.tick === resumed.tick, 'No simulation time advances while frozen')
  await page.waitForFunction(t => !document.hidden && window.__moon.sim.tick > t + 3, resumed.tick)
  const state = await read()
  check(!state.drag && state.moon === 1, 'Backgrounding interrupts a grab')
  check(await page.evaluate(() => window.__moon.stats().dropped) - frozen.dropped < .1,
    'Returning to the tab adds no background clock debt')
  await cdp.detach()
}

async function framing({ page, press, advance, result, check, shot }) {
  const sizes = [[320,568], [360,800], [390,844], [768,1024], [1024,768],
    [1280,720], [2560,1080], [844,390]]
  const resize = async (width, height) => {
    await page.setViewportSize({ width, height })
    await page.waitForFunction(() => Math.abs(window.__moon.camera.aspect - innerWidth / innerHeight) < .001)
    await advance(2)
  }
  for (const [w,h] of [[1,480], [640,1], [1280,720]]) {
    await resize(w,h)
    check(await page.evaluate(() => {
      const { width, height, calls } = window.__moon.stats()
      return width >= 1 && height >= 1 && calls > 0 && window.__moon.renderer.getContext().getError() === 0
    }), 'Renderable after ' + w + '×' + h + ' resize')
  }
  result.obstructions = []
  for (const chapter of ['skiff','signal','cord','beacon','bell','return']) {
    // Layout fixture only. Never used in the browser playthroughs.
    await page.evaluate(ch => window.__moon.restartAt(ch), chapter)
    if (chapter === 'skiff') await press('Home')
    await advance(360)
    for (const [width, height] of sizes) {
      await resize(width,height)
      const state = await page.evaluate(storyState)
      const points = {
        skiff: ['disc','grab','keeper'],
        signal: ['grab','target'], cord: ['pet','grab','target'], beacon: ['grab','tower'],
        bell: ['grab'], return: ['disc'],
      }[chapter]
      const problems = await page.evaluate(({ points, state }) => points.filter(key => {
        const p = state[key]
        return !p || document.elementFromPoint(...p) !== window.__moon.canvas
      }), { points, state })
      if (problems.length) {
        result.obstructions.push({ width, height, chapter, problems, state })
        await shot(chapter + '-' + width)
      } else check(true, chapter + ' targets clear at ' + width + '×' + height)
    }
  }
  check(!result.obstructions.length, 'All default station cues accessible across viewport sizes')
}

async function desktopChecks({ page, read, press, advance, check }) {
  await press('End')
  await advance(720)
  for (let i = 0; i < 5; i++) await press(']')
  await advance(45)
  const half = await read()
  check(half.gate > .4 && half.gate < .6 && half.flow > 0, 'Half-open gate discharges')
  await press('r')
  await advance(1)
  const fresh = await read()
  check(fresh.moon === 0 && fresh.gate === 0 && fresh.court > 1, 'Restart during drainage')
  await press('i')
  check((await read()).inspect, 'Inspect keyboard toggle')
  await press('h')
  check((await read()).hidden, 'Hide UI')
  await press('Escape')
  check(!(await read()).hidden, 'Unhide UI')
  await press('Escape')
  await press('m')
  check((await read()).muted !== fresh.muted, 'Toggle mute')
  await press('m')
  await press('/')
  const help = page.getByRole('dialog')
  await help.waitFor({ state: 'visible' })
  check(await help.evaluate(el => el.contains(document.activeElement)), 'Keyboard focus enters help dialog')
  const motion = help.getByRole('button', { name: /reduced motion/i })
  await motion.click()
  check((await read()).reduced !== fresh.reduced, 'Reduced motion override')
  await motion.click()
  await press('Escape')
  check(await help.isHidden(), 'Dismiss help by keyboard')
  await press('ArrowUp')
  check((await read()).moon > 0, 'Nudge moon')
  await press('Home')
  await advance(2)
  await page.mouse.move(510, 510)
  await page.mouse.down()
  await page.mouse.move(640, 530, { steps: 3 })
  await page.mouse.up()
  check(Math.abs((await read()).yaw) > .05, 'Background drag orbits')
  await press('c')
  check((await read()).yaw === 0, 'Recenter camera')
  await advance(30)
  for (const reason of ['blur','resize','lostpointercapture']) {
    const [x,y] = (await read()).disc
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 16, y)
    check((await read()).drag === 'moon', 'Begin drag before ' + reason)
    if (reason === 'blur') await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    if (reason === 'resize') {
      await page.setViewportSize({ width: 1090, height: 765 })
      await page.waitForFunction(() => Math.abs(window.__moon.camera.aspect - innerWidth / innerHeight) < .001)
    }
    if (reason === 'lostpointercapture') {
      await page.evaluate(() => window.__moon.canvas.releasePointerCapture(1))
      await page.mouse.move(x + 18, y)
    }
    const paused = await read()
    await page.mouse.move(x + 160, y)
    await page.mouse.up()
    check(!paused.drag && (await read()).moon === paused.moon, 'Drag cancelled on ' + reason)
    await press('r')
    await advance(20)
  }
}

async function restoreContext({ page, check, shot }) {
  const retry = page.locator('#recovery button')
  async function lose() {
    await page.evaluate(() => {
      const ext = window.__moon.renderer.getContext().getExtension('WEBGL_lose_context')
      if (!ext) throw Error('Context loss extension unavailable')
      window.restoreTestContext = () => ext.restoreContext()
      ext.loseContext()
    })
    await retry.waitFor({ state: 'visible' })
    check(await page.evaluate(() => !document.querySelector('dialog').open &&
      document.activeElement === document.querySelector('#recovery button')),
      'Graphics interruption leaves Reload focused outside Help')
    await retry.click({trial:true})
  }
  async function restore() {
    await page.evaluate(() => window.restoreTestContext())
    await page.locator('#recovery').waitFor({ state: 'hidden' })
    check(await page.evaluate(() => document.activeElement === window.__moon.canvas),
      'Graphics recovery returns focus to the crossing')
  }

  await page.locator('nav [data-do=help]').click()
  await page.locator('dialog [data-do=motion]').click()
  await lose()
  const state = () => page.evaluate(() => {
    const {controls,sim} = window.__moon
    return JSON.stringify([sim.tick,sim.moon,sim.gateTarget,controls])
  })
  const before = await state()
  await page.keyboard.press('Tab')
  check(await page.evaluate(() => !document.activeElement.closest('#ui,#world')),
    'Tab cannot reach the paused controls')
  for (const key of ['End','g','m','h','i','/']) await page.keyboard.press(key)
  check(await state() === before && !await page.locator('dialog').isVisible(),
    'Paused shortcuts leave the tide, preferences and Help alone')
  await shot('paused')
  await restore()
  check(await page.evaluate(() => window.__moon.controls.reduced), 'Motion preference survives graphics recovery')

  await page.locator('nav [data-do=inspect]').click()
  const profile = page.locator('.road-profile')
  await profile.evaluate(el => el.addEventListener('pointerdown', e => {
    window.testProbePointer = e.pointerId
  }, {once:true}))
  const captured = () => profile.evaluate(el => el.hasPointerCapture(window.testProbePointer))
  const box = await profile.boundingBox()
  await page.mouse.move(box.x + box.width*.72, box.y + box.height/2)
  await page.mouse.down()
  check(await captured(), 'Road gauge captures the pointer')
  await page.waitForFunction(() => Number(document.querySelector('.road-profile').getAttribute('aria-valuenow')) > 40)
  const stone = await profile.getAttribute('aria-valuenow')
  await lose()
  check(!await captured(), 'Graphics interruption releases the road gauge')
  await page.mouse.move(box.x + 3, box.y + box.height/2)
  await page.mouse.up()
  await restore()
  check(await profile.isVisible() && await profile.getAttribute('aria-valuenow') === stone,
    'The selected stone survives a cancelled drag')
  await page.locator('nav [data-do=inspect]').click()
  const tick = await page.evaluate(() => window.__moon.sim.tick)
  await page.keyboard.press('End')
  await page.waitForFunction(before => window.__moon.sim.tick > before + 2 && window.__moon.sim.sea < 1.4, tick)
  check(await page.evaluate(() => window.__moon.stats().calls > 0),
    'WebGL context restored with functioning tide input')
  await shot('restored')
}

try {
  for (const name of report.requested) await run(name)
  report.complete = true
  await save()
} finally {
  server.closeAllConnections()
  server.close()
}
