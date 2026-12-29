// Playwright supplies the player's gestures and keys. The only write through
// the game API is advancing its fixed clock in a ?manual tab.
async function observe({ names, manual, origin }) {
  const app = window.__moon
  if (!app?.ready || !app.story) throw Error('The full crossing is unavailable')
  if (new URLSearchParams(location.search).has('manual') !== manual)
    throw Error('The page and route clocks differ')
  if (origin !== undefined && origin !== performance.timeOrigin) throw Error('Navigation during a crossing')
  const { sim, keeper: k, story: s, camera, canvas, controls } = app
  const gate = document.querySelector('.guide-gate')
  const hint = document.querySelector('.guide-hint')
  const caption = document.querySelector('.crossing-caption')
  const trace = document.querySelector('.guide-glint:not(.receiver)')
  const receiver = document.querySelector('.guide-glint.receiver')
  const boats = app.scene.userData.boats
  const { entrance, keeperHome, pipHome } = app.scene.userData
  if (!entrance?.dash || !entrance.follow || !Number.isFinite(keeperHome?.z) || !Number.isFinite(pipHome?.z))
    throw Error('Missing doorstep animation state or rendered positions')
  const { dash, follow: walk } = entrance
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const title = () => !caption.hidden && caption.querySelector('span').textContent === 'They both made it home.'
  const quiet = () => entrance.climb === 0 && dash.active === false && dash.stride === 0 &&
    dash.sit === 0 && dash.pat === 0 && dash.touch === 0 && walk.active === false && walk.stride === 0 &&
    walk.direction === 1 && walk.pivot === false && walk.moving === false
  const quay = () => Math.abs(keeperHome.z + 68.7) < .25 && Math.abs(pipHome.z - s.pet.z) < .25
  const contact = () => entrance.open === 1 && entrance.climb === 4 && dash.active && dash.direction === 1 &&
    dash.stride === 16 && dash.sit === 1 && dash.pat === 1 && dash.touch >= .4 && Math.abs(pipHome.z + 78) < .25
  const arrived = () => walk.active && walk.direction === 1 && walk.stride === 16 && !walk.pivot &&
    !walk.moving && Math.abs(keeperHome.z + 77.28) < .25
  const courtStone = () => sim.sample(2.65, -10)
  const distance = () => Math.hypot(s.pet.x - k.x, s.pet.z - k.z)
  const reply = () => !s.lit[1] && !s.beacon && !s.bell
  const opening = () => sim.moon === 0 && sim.gateTarget === 0 && sim.gate === 0 &&
    sim.gateVelocity === 0 && !sim.gateByHand && sim.flow === 0 && sim.sea > 1.45 && sim.court > 1.45 &&
    !k.home && !k.waiting && k.z === 0 && !k.stride && !s.stop && s.afloat &&
    !s.haul && !s.hauled && !s.secured && !s.rescued && s.pipLine === -1 &&
    s.callAt < 0 && s.welcomeAt < 0 && !s.lit.some(Boolean) && !s.charge && !s.dusk &&
    !s.shutter.ordered && !s.shutter.sent && !s.shutter.held && !s.shutter.age &&
    !s.beacon && !s.pull && !s.bell && !s.finish && boats.length === 3 && boats.every(b => !b.grounded) &&
    !canvas.dataset.dragging && canvas.dataset.follow === 'on' && !controls.yaw &&
    !controls.pitch && controls.zoom === 1 && !hint.hidden && hint.textContent === 'Drag the moon.' &&
    gate.hidden && caption.hidden && trace.hidden && receiver.hidden && quiet() && entrance.open === 0 &&
    Math.abs(keeperHome.z) < .25 && Math.abs(pipHome.z + 27) < 1

  // The story coordinates stay on the quay. Track the actual walk, including
  // a stride from each character in both directions and their rendered roots.
  function strides(name, keeperName, direction) {
    if (!milestones[name] && entrance.climb === 4 && dash.active && dash.direction === direction &&
        dash.stride > 0 && dash.stride < 16 && dash.touch === 0 &&
        pipHome.z < -71 && pipHome.z > -77) milestones[name] = snapshot()
    if (!milestones[keeperName] && entrance.climb === 4 && walk.active && walk.direction === direction &&
        walk.moving && !walk.pivot && walk.stride > 0 && walk.stride < 16 &&
        keeperHome.z < -71 && keeperHome.z > -77) milestones[keeperName] = snapshot()
    return !!milestones[name] && !!milestones[keeperName]
  }
  let lastStep = -1
  function flood(dt, first) {
    if (!first && title()) throw Error('Repeated closing title')
    if (reduced) {
      if (entrance.open !== 1 || !quay()) return false
    } else {
      const name = first ? 'arrival' : 'secondArrival'
      const seen = first ? strides('approach', 'keeperApproach', 1) : strides('reapproach', 'keeperReapproach', 1)
      // The title clock starts on the heel strike. Moving clears one tick
      // later. Bound the onset by the last sample before the final plant.
      if (walk.stride < 16) lastStep = sim.tick
      if (title() && (!contact() || !arrived() || sim.tick - lastStep <= 72)) throw Error('Early closing title')
      if (!seen || !contact() || !arrived()) {
        if (milestones[name]) throw Error('Lost the greeting at the door')
        return false
      }
      if (!milestones[name]) milestones[name] = snapshot()
      // Wait the same 1.2 seconds on the silent return so a replay of the
      // title cannot pass simply because the second check stopped early.
      if (sim.tick - milestones[name].tick < 72) return false
    }
    return dt >= 8.5 && sim.sea > 1.4 && sim.court > 1.31 && s.finish > 2.2
  }
  const together = () => sim.moon === 0 && !sim.gate && !sim.gateTarget && k.home && distance() < 2 &&
    s.rescued && s.secured && s.pipLine === 1 && s.lit.every(Boolean) && s.shutter.sent === 3 &&
    s.beacon >= .99 && s.bell === 1 && hint.hidden

  // Each phase has a simulation deadline, manual ticks per rendered sample,
  // a completion condition and (where needed) an independent state check.
  // Coarse batches on walks still execute every 1/60 s step of every system.
  const phases = {
    start: [0, 0, () => true, opening],
    reset: [2, 30, () => sim.tick >= 30, () => sim.tick < 120 && opening()],
    raised: [0, 0, () => true, () => sim.moon === 1 && !canvas.dataset.dragging],
    orbit: [2, 15, dt => dt >= .5, () => controls.yaw > .1 && controls.pitch > .02],
    centered: [3, 30, dt => dt >= 1, () => !controls.yaw && !controls.pitch && canvas.dataset.follow === 'off'],
    retained: [22, 48, () => sim.sea < -.88 && k.waiting && !gate.hidden,
      () => !sim.gate && !sim.gateTarget && !sim.flow && sim.court > 1 && courtStone().depth > .2 &&
        canvas.dataset.follow === 'on' && !s.stop],
    openingGate: [3, 12, () => sim.gate >= .4, () => sim.gateTarget === 1 && sim.flow > 0],
    drained: [18, 45, () => sim.gate === 1 && sim.court < .05,
      () => !k.waiting && !courtStone().depth && sim.moon === 1],
    skiff: [35, 90, () => s.stop === 'skiff',
      () => k.z === -26 && !s.hauled && !s.afloat && !s.secured && !s.rescued && !s.lit[0]],
    afloat: [12, 30, () => s.afloat,
      () => Math.abs(sim.moon - .4) < .001 && !s.hauled && !s.secured && !s.rescued],
    secured: [12, 24, () => s.secured, () => s.hauled >= .94 && !s.rescued],
    rescued: [16, 30, () => s.rescued, () => sim.moon === 1 && s.secured && !s.lit[0]],
    signal: [30, 60, () => s.stop === 'signal', () => k.z === -36 && !s.lit.some(Boolean)],
    signalCue: [5, 18, () => !trace.hidden && !receiver.hidden, () => !s.lit.some(Boolean)],
    firstLamp: [5, 18, () => s.lit[0], () => reply() && s.pipLine === -1],
    bend: [8, 30, () => k.z < -38.5, () => s.pipLine === -1 && !s.shutter.ordered && reply()],
    call: [0, 0, () => true, () => s.pipLine === 0 && s.callAt >= 0],
    tug: [14, 20, () => s.pipLine >= .45,
      () => k.z === -46 && Math.abs(s.pet.z + 45.5) < .8 && s.pipLine < 1 && reply()],
    cord: [3, 20, () => s.pipLine === 1, () => !s.shutter.ordered && reply()],
    beaconStation: [16, 30, () => s.stop === 'beacon' && !trace.hidden,
      () => k.z === -51 && receiver.hidden && !s.shutter.ordered && !s.shutter.sent && reply()],
    reply1: [2, 12, () => s.shutter.sent >= 1, () => s.shutter.sent === 1 && reply()],
    reply2: [2, 12, () => s.shutter.sent >= 2, () => s.shutter.sent === 2 && reply()],
    secondLamp: [4, 12, () => s.lit[1], () => s.shutter.sent === 3 && s.shutter.ordered === 3],
    beacon: [6, 30, () => s.beacon >= .99, () => !s.bell],
    bellRope: [30, 60, () => s.stop === 'bell', () => k.z === -61 && !s.bell && !k.home],
    bell: [5, 12, () => s.bell === 1, () => !k.home],
    home: [20, 60, () => k.home && distance() < 2, () => !s.finish && s.welcomeAt < 0],
    window: [4, 51, dt => dt >= 2.55, () => k.home && !s.finish],
    welcome: [1, 12, () => s.welcomeAt >= 0, () => s.welcomeAt === s.callAt],
    returnCue: [8, 45, () => (!hint.hidden && hint.textContent === 'Return the moon.') ||
      (!caption.hidden && caption.querySelector('span').textContent === 'Return the moon.')],
    closed: [3, 15, () => sim.gate === 0, () => !sim.gateTarget && !sim.flow && !s.finish],
    refilled: [18, 18, dt => flood(dt, true), () => together() && title()],
    ebb: [18, 18, () => (reduced || strides('retreat', 'keeperRetreat', -1)) &&
      quiet() && quay() && entrance.open === 0 && sim.sea < -.88,
      () => sim.moon === 1 && !sim.gate && !sim.gateTarget && k.home && !s.finish && !title()],
    reunited: [18, 18, dt => flood(dt, false), () => together() && caption.hidden],
  }

  function snapshot() {
    const { frames, dropped, calls, triangles } = app.stats()
    return {
      now: performance.now(), frames, dropped, calls, triangles, tick: sim.tick, time: sim.time,
      moon: sim.moon, sea: sim.sea, court: sim.court, depth: courtStone().depth,
      gate: sim.gate, target: sim.gateTarget, flow: sim.flow, grounded: boats.map(b => b.grounded),
      cameraX: camera.position.x, cameraZ: camera.position.z, yaw: controls.yaw, pitch: controls.pitch,
      follow: canvas.dataset.follow, z: k.z, waiting: k.waiting, home: k.home, stop: s.stop,
      afloat: s.afloat, hauled: s.hauled, secured: s.secured, rescued: s.rescued,
      dogZ: s.pet.z, distance: distance(), callAt: s.callAt, pipLine: s.pipLine, lit: [...s.lit],
      signals: s.shutter.sent, beacon: s.beacon, bell: s.bell, welcomeAt: s.welcomeAt, finish: s.finish,
      reduced, climb: entrance.climb, door: entrance.open, dash: { active: dash.active, direction: dash.direction,
        stride: dash.stride, sit: dash.sit, touch: dash.touch, pat: dash.pat },
      keeperZ: keeperHome.z, pipZ: pipHome.z, keeperWalk: { active: walk.active, direction: walk.direction,
        stride: walk.stride, pivot: walk.pivot, moving: walk.moving },
      hint: gate.hidden ? hint.hidden ? null : hint.textContent : gate.textContent,
      caption: caption.hidden ? null : caption.querySelector('span').textContent,
    }
  }

  const samples = { calls: [], triangles: [] }
  const milestones = {}
  for (const name of names) {
    const [limit, stride, reached, valid] = phases[name]
    const start = sim.tick
    const timeout = 3000 + 2000 * limit
    const fail = message => Error(name + ' ' + message + ' ' + JSON.stringify(snapshot()).slice(0, 1000))
    const done = () => {
      const dt = (sim.tick - start) / 60
      if (dt < 0 || dt > limit || document.hidden || app !== window.__moon) throw fail('interrupted or late')
      if (controls.reduced !== reduced || (reduced && !quiet())) throw fail('unexpected motion')
      return reached(dt)
    }
    if (manual) {
      const until = performance.now() + timeout
      while (!done()) {
        if (performance.now() > until || !stride || samples.calls.length >= 256) throw fail('step limit')
        const before = sim.tick
        app.step(Math.min(stride, Math.max(1, start + limit * 60 - before)))
        if (sim.tick <= before) throw fail('clock stalled')
        const { calls, triangles } = app.renderer.info.render
        samples.calls.push(calls)
        samples.triangles.push(triangles)
      }
    } else if (!done()) {
      await new Promise((resolve, reject) => {
        let handle
        const timer = setTimeout(() => {
          cancelAnimationFrame(handle)
          reject(fail('wall timeout'))
        }, timeout)
        function check() {
          try {
            if (!done()) return void (handle = requestAnimationFrame(check))
            clearTimeout(timer)
            resolve()
          } catch (error) {
            clearTimeout(timer)
            reject(error)
          }
        }
        handle = requestAnimationFrame(check)
      })
    }
    if (valid && !valid()) throw fail('invalid state')
    milestones[name] = snapshot()
  }
  const disc = names.includes('start') ? app.moonPosition.clone().project(camera) : null
  const point = disc && { x: (1 + disc.x) * innerWidth / 2, y: (1 - disc.y) * innerHeight / 2 }
  return { milestones, samples, point, origin: performance.timeOrigin }
}

async function liftMoon(page, point, touch, cdp) {
  const { x, y } = point
  const { width, height } = page.viewportSize()
  if (!(x > 0 && x < width && y > 12 && y < height)) throw Error('Moon is off screen')
  const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  if (touch) await send('touchStart', point)
  else {
    await page.mouse.move(x, y)
    await page.mouse.down()
  }
  try {
    if (!await page.evaluate(() => window.__moon.canvas.dataset.dragging === 'moon'))
      throw Error('The opening gesture missed the moon')
    if (touch) {
      await send('touchMove', { x, y: y / 2 })
      await send('touchMove', { x, y: 1 })
    } else await page.mouse.move(x, 1, { steps: 2 })
  } finally {
    if (touch) await send('touchEnd')
    else await page.mouse.up()
  }
}

/** One whole trip. The caller owns the tab, observers and outer timeout. */
export async function runCrossing(page, { manual = false, cycle, touch = false, cdp }) {
  const milestones = {}
  const manualSamples = manual ? { calls: [], triangles: [] } : undefined
  let origin
  async function visit(...names) {
    const result = await page.evaluate(observe, { names, manual, origin })
    origin = result.origin
    Object.assign(milestones, result.milestones)
    if (manual) {
      manualSamples.calls.push(...result.samples.calls)
      manualSamples.triangles.push(...result.samples.triangles)
    }
    return result.point
  }
  const press = key => page.keyboard.press(key)
  async function hold(...names) {
    await page.keyboard.down('Space')
    try { await visit(...names) } finally { await page.keyboard.up('Space') }
  }

  const point = await visit('start')
  await liftMoon(page, point, touch, cdp)
  await visit('raised')
  await press('d')
  await press('d')
  await press('w')
  await visit('orbit')
  await press('c')
  await visit('centered')
  const { start, orbit, centered } = milestones
  if (Math.abs(orbit.cameraX - start.cameraX) < .5 ||
      Math.hypot(centered.cameraX - start.cameraX, centered.cameraZ - start.cameraZ) > .05)
    throw Error('Orbit or return to the signature view failed')
  await press('f')
  await visit('retained')
  await press('g')
  await visit('openingGate', 'drained', 'skiff')
  for (let i = 0; i < 6; i++) await press('ArrowDown')
  await visit('afloat')
  await hold('secured')
  await press('End')
  await visit('rescued', 'signal', 'signalCue')
  await hold('firstLamp')
  await visit('bend')
  await press('p')
  await visit('call', 'tug', 'cord', 'beaconStation')
  await hold('reply1', 'reply2', 'secondLamp')
  await visit('beacon', 'bellRope')
  await hold('bell')
  await visit('home', 'window')
  await press('p')
  await visit('welcome', 'returnCue')
  await press('g')
  await visit('closed')
  await press('Home')
  await visit('refilled')
  await press('End')
  await visit('ebb')
  await press('Home')
  await visit('reunited')

  const end = milestones.reunited
  const frames = end.frames - start.frames
  if (manual && frames !== manualSamples.calls.length) throw Error('Unaccounted manual draws')
  for (const state of Object.values(milestones)) {
    state.wallMs = state.now - start.now
    state.elapsed = state.time - start.time
    state.frame = state.frames - start.frames
  }
  return { cycle, manual, wallMs: end.wallMs, elapsed: end.elapsed, frames, milestones, manualSamples }
}

/** Use the ordinary restart shortcut outside the measured crossing. */
export async function resetCrossing(page, { manual = false }) {
  const before = await page.evaluate(() => {
    const { keeper, story, stats } = window.__moon
    if (!keeper.home || story.finish < 2.2) throw Error('Reset before a complete homecoming')
    return { origin: performance.timeOrigin, frames: stats().frames, now: performance.now() }
  })
  await page.keyboard.press('r')
  const { milestones: { reset } } = await page.evaluate(observe, { names: ['reset'], manual, origin: before.origin })
  if (reset.frames <= before.frames || (manual && reset.tick !== 30)) throw Error('Missing reset frame or clock restart')
  return { ...reset, wallMs: reset.now - before.now, elapsed: reset.time, frame: reset.frames - before.frames }
}
