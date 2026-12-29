export const completionKey = 'borrow-the-moon.completed.v1'
export const chapters = ['gate', 'skiff', 'signal', 'cord', 'beacon', 'bell', 'return']

// Observe the actual controls, including ones hidden from the tab order.
// A new player should have no chapter actions in the document at all.
export async function checkChapterHelp(page, check, unlocked, when) {
  const dialog = page.getByRole('dialog')
  await dialog.waitFor({ state: 'visible' })
  const access = await dialog.evaluate((el, key) => ({
    saved: localStorage.getItem(key),
    advertised: /checkpoint/i.test(document.querySelector('#guide-keys').textContent),
    section: !!el.querySelector('.chapters'),
    title: !!el.querySelector('#checkpoint-title'),
    actions: [...document.querySelectorAll('[data-do^="chapter-"]')].map(b => b.dataset.do),
  }), completionKey)
  check(access.saved === (unlocked ? 'true' : null) && access.advertised === unlocked,
    'Completion and keyboard guidance ' + when)
  check(access.section === unlocked && access.title === unlocked &&
    access.actions.length === (unlocked ? chapters.length : 0) &&
    (!unlocked || chapters.every(ch => access.actions.includes('chapter-' + ch))),
    'Chapter controls ' + when)
  if (unlocked) check(await dialog.locator('.chapters').isVisible(), 'Visible checkpoints ' + when)
}

// Browser-driven crossing. In real time all page reads are observational.
// The fixed mode advances only the clock between the same browser gestures.
export async function crossing({ page, result, check, shot, live, touch, keys }) {
  const press = key => page.keyboard.press(key)
  const cdp = touch && await page.context().newCDPSession(page)
  const send = (type, point) => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: point ? [{ x: point[0], y: point[1], id: 1 }] : [],
  })
  const read = () => page.evaluate(storyState)
  const record = async name => {
    const state = await read()
    result.route.push({ name, ...state })
    await shot(name)
    console.log(result.name, name, state.tick, state.tip)
    return state
  }
  const wait = async (ok, seconds = 10) => {
    let state = await read()
    const deadline = Date.now() + (seconds * 2500 + 5000)
    const finalTick = state.tick + Math.ceil(seconds * 60)
    while (!ok(state)) {
      if (state.tick > finalTick || Date.now() > deadline) {
        throw Error('Timed out at ' + result.route.at(-1)?.name + ' waiting for ' + ok.toString())
      }
      if (live) await page.waitForTimeout(80)
      else await page.evaluate(() => window.__moon.step(15))
      state = await read()
    }
    return state
  }
  async function settle(seconds) {
    const end = (await read()).tick + Math.round(seconds * 60)
    return wait(s => s.tick >= end, seconds + 1)
  }
  const { width, height } = page.viewportSize()
  const onScreen = p => p && p[0] > 0 && p[0] < width && p[1] > 0 && p[1] < height
  async function drag(from, to, kind) {
    check(onScreen(from) && onScreen(to), kind + ' drag targets on screen')
    if (touch) await send('touchStart', from)
    else {
      await page.mouse.move(...from)
      await page.mouse.down()
    }
    check((await read()).drag === kind, 'Grabbed ' + kind)
    if (touch) {
      for (let i = 1; i <= 6; i++) {
        await send('touchMove', from.map((v, j) => v + (to[j] - v) * i / 6))
      }
      await send('touchEnd')
    } else {
      await page.mouse.move(...to, { steps: 10 })
      await page.mouse.up()
    }
    check(!(await read()).drag, 'Released ' + kind)
  }
  async function moon(up) {
    if (keys) return press(up ? 'End' : 'Home')
    const { disc } = await read()
    await drag(disc, [disc[0], up ? 1 : Math.min(height - 2, disc[1] + height * .23)], 'moon')
  }
  async function hold(until) {
    await page.keyboard.down('Space')
    try { await wait(until) } finally { await page.keyboard.up('Space') }
  }
  result.route = []
  result.input = keys ? 'keyboard' : touch ? 'touch' : 'mouse'
  const completion = () => page.evaluate(key => localStorage.getItem(key), completionKey)
  check(await completion() === null, 'First crossing starts without saved completion')
  await moon(true)
  check((await read()).moon > .99, 'Raised moon')
  if (touch && !live) {
    // The next button must respond to the first tap after a fast canvas swipe.
    const dialog = page.getByRole('dialog')
    await page.locator('nav [data-do=help]').tap()
    await dialog.waitFor({ state: 'visible', timeout: 3000 })
    check(await dialog.evaluate(d => d.open && d.contains(document.activeElement)), 'First tap opens Help after the swipe')
    await checkChapterHelp(page, check, false, 'on the first swipe')
    await dialog.locator('[data-do=help]').tap()
    await dialog.waitFor({ state: 'hidden', timeout: 3000 })
    check((await read()).moon > .99, 'Closing Help preserves the raised moon')
  }
  await wait(s => s.waiting && s.sea < 0, 25)
  await settle(1)
  const gate = await record('gate')
  check(gate.depth > .2 && gate.gate === 0, 'Court holds water above exposed road')
  if (keys) await press('g')
  else if (touch) await page.touchscreen.tap(...gate.wheel)
  else await page.mouse.click(...gate.wheel)
  await wait(s => s.gate > .9)
  check((await read()).flow > 0, 'Sluice opens and drains')
  await wait(s => s.stop === 'skiff', 34)
  await settle(1.2)
  const beached = await record('beached')
  check(beached.depth < .1 && !beached.afloat && !beached.secured, 'Court drains, skiff grounded')
  await moon(false)
  await wait(s => s.afloat && s.grab, 15)
  await settle(1.5)
  const skiff = await record('skiff')
  check(skiff.sea > beached.sea && skiff.hauled === 0, 'Rising sea floats the skiff')
  if (keys) await hold(s => s.secured)
  else await drag(skiff.grab, skiff.keeper, 'story')
  await wait(s => s.secured)
  const secured = await record('secured')
  check(secured.hauled > .98 && !secured.rescued, 'Skiff tied, dog still aboard')
  await moon(true)
  await wait(s => s.rescued, 18)
  const rescued = await record('rescued')
  check(rescued.sea < secured.sea && !rescued.lit[0], 'Dog reaches shore before the lamps')
  for (let i = 0; i < 2; i++) {
    const stop = i ? 'beacon' : 'signal'
    await wait(s => s.stop === stop, 28)
    await settle(1.6)
    await wait(s => s.grab && (i ? !s.target : s.target), 4)
    const lamp = await record('lamp-' + (i + 1))
    check(lamp.stop === stop && (!i || lamp.z < result.route.find(s => s.name === 'lamp-1').z - 5),
      'Keeper reaches the ' + stop + ' station')
    check(lamp.lit[0] === !!i && !lamp.lit[1] && lamp.beacon === 0, 'Only previous lamp is latched')
    if (keys) await hold(s => s.lit[i])
    else if (i === 0) await drag(lamp.grab, lamp.target, 'story')
    else {
      for (let pulse = 1; pulse <= 3; pulse++) {
        const view = await read()
        // The ring disappears briefly after a reply. Keep the same physical
        // handle for the next stroke while its matching caption is visible.
        const cue = result.name !== 'still' ? 'Two short flashes. One long.' :
          pulse === 2 ? 'Tap the lamp once more.' : 'Hold the lamp for a long flash.'
        const repeat = pulse > 1 && view.follow === 'on' && !view.drag && !view.target && view.tip === cue
        const point = view.grab ?? (repeat ? lamp.grab : null)
        check(view.stop === 'beacon' && view.signals === pulse - 1 && !view.beacon && onScreen(point),
          'Shutter ready for flash ' + pulse)
        if (pulse === 3) {
          if (touch) await send('touchStart', point)
          else { await page.mouse.move(...point); await page.mouse.down() }
          try {
            await settle(.96)
            const held = await read()
            check(held.drag === 'story' && held.signals === 2 && !held.beacon &&
              held.tip === 'Release to send the flash.', 'Long flash waits for release')
          } finally {
            if (touch) await send('touchEnd')
            else await page.mouse.up()
          }
        } else if (touch) await page.touchscreen.tap(...point)
        else await page.mouse.click(...point)
        await wait(s => s.signals === pulse, 3)
        if (pulse < 3) check(!(await read()).beacon, 'Tower motor is still off')
      }
    }
    await wait(s => s.lit[i], i ? 5 : 3)
    check((await read()).lit[i], i ? 'Headland received three flashes' : 'First lamp aimed')
    if (i === 0) {
      await wait(s => s.z < -38)
      const bend = await record('bend')
      check(bend.pipLine < 0 && !bend.lit[1], 'Pip awaits the player')
      if (keys) await press('p')
      else if (touch) await page.touchscreen.tap(...bend.pet)
      else await page.mouse.click(...bend.pet)
      await wait(s => s.pipLine >= 0, 2)
      await wait(s => s.pipLine >= .45, 16)
      const tug = await record('tug')
      check(tug.z === -46 && !tug.beacon, 'Keeper waits for the rope')
      await wait(s => s.pipLine === 1, 3)
    }
  }
  await wait(s => s.beacon >= .99)
  await record('lighthouse')
  await wait(s => s.stop === 'bell', 27)
  await settle(1.5)
  const bell = await record('bell')
  check(!bell.bell && !bell.home, 'Keeper waits at the silent bell')
  if (keys) await hold(s => s.bell)
  else await drag(bell.grab, [bell.grab[0], Math.min(height - 4, bell.grab[1] + 156)], 'story')
  await wait(s => s.bell, 3)
  await wait(s => s.home, 18)
  await settle(1.8)
  const home = await record('home')
  check(home.bell && home.finish === 0, 'Bell permits homecoming, tide still out')
  check(await completion() === null, 'Reaching home alone does not unlock checkpoints')
  if (keys) {
    await press('?')
    await checkChapterHelp(page, check, false, 'before returning the moon')
    await press('Escape')
  }
  const reduced = result.name === 'still'
  // Keep the first ending and its screenshot in the original route. The
  // second tide exercises the same controls, without another caption.
  const approach = async () => {
    await moon(false)
    return wait(s => s.finish > 2.2 && (reduced || moving(s.landing, 1)), 25)
  }
  const follow = async first => {
    if (reduced) return null
    let stairs, before, hidden
    const hand = await wait(s => {
      if (s.title === closing) throw Error('Title before the greeting')
      if (!stairs && walking(s.landing, 1)) stairs = s
      return s.landing?.touch >= .4
    }, 10)
    const stance = await wait(s => {
      if (s.title === closing) throw Error('Title before the keeper stopped')
      if (planted(s.landing)) return true
      before = s
      return false
    }, 6)
    // Bound the start of the title between actual observations. A live
    // browser and the fixed clock need not land on the same animation frame.
    const after = await wait(s => {
      if (s.title === closing) {
        if (!first) throw Error('Closing title repeated on the second flood')
        return true
      }
      hidden = s
      return !first && s.tick >= stance.tick + pauseTicks + 15
    }, 4)
    return { stairs, hand, before, stance, hidden, after }
  }
  const first = await approach()
  const climb = await follow(true)
  // The DOM text arrives on the first frame of a CSS fade. Let the browser
  // paint a readable title even if the simulation clock is held still.
  await page.waitForFunction(() => {
    const node = document.querySelector('.crossing-caption.last')
    return node && !node.hidden && Number(getComputedStyle(node).opacity) >= .95
  }, null, { timeout: 5000 })
  await record('ending')
  check(await completion() === 'true', 'Returning the moon saves completion')
  await moon(true)
  const retreat = reduced ? null : await wait(s => moving(s.landing, -1), 10)
  const descent = reduced ? null : await wait(s => walking(s.landing, -1), 8)
  const ebb = await wait(s => s.sea < -.88 && !s.finish && s.landing?.open === 0 && resting(s.landing), 19)
  const second = await approach()
  const again = await follow(false)
  result.homecoming = { first, climb, retreat, descent, ebb, second, again, reunited: await read() }
  await shot('reunited')
  verifyHomecoming(result, check)
  if (keys) {
    await press('?')
    await checkChapterHelp(page, check, true, 'after both tides')
    await press('Escape')
    await press('r')
    const shore = await settle(.25)
    check(!shore.home && !shore.moon && !shore.finish, 'Restart returns to shore after completion')
    await press('?')
    await checkChapterHelp(page, check, true, 'after restarting')
    await press('Escape')
  }
}

const closing = 'They both made it home.'
const pauseTicks = 72
const contactSeconds = 3.1
const resting = p => p?.climb === 0 && p.active === false && p.stride === 0 &&
  p.sit === 0 && p.pat === 0 && p.touch === 0 && p.walk?.active === false && p.walk.stride === 0 &&
  !p.walk.moving && !p.walk.pivot && p.keeperZ > -71
const moving = (p, direction) => p?.climb === 4 && p.active === true && p.direction === direction &&
  p.stride > 0 && p.stride < 16 && p.touch === 0
const greeted = p => p?.open === 1 && p.climb === 4 && p.active === true && p.direction === 1 &&
  p.stride === 16 && p.sit === 1 && p.pat === 1 && p.touch >= .4 && Math.abs(p.dogZ + 78) < .25
const walking = (p, direction) => p?.walk?.active && p.walk.direction === direction && !p.walk.pivot &&
  p.walk.moving && p.walk.stride > 2 && p.walk.stride < 14 && p.keeperZ < -69 && p.keeperZ > -77
const planted = p => p?.walk?.active && p.walk.direction === 1 && !p.walk.pivot && p.walk.stride === 16
const together = p => greeted(p) && planted(p) && !p.walk.moving && Math.abs(p.keeperZ + 77.28) < .25

// Check the measured states again when reviewing an exported report. The
// logical pet stays on the quay, so also sample Pip's rendered position.
export function verifyHomecoming(result, check) {
  const reduced = result.name === 'still'
  const end = result.route.at(-1)
  const { first, climb, retreat, descent, ebb, second, again, reunited } = result.homecoming ?? {}
  const sequence = [first, end, ...(reduced ? [] : [retreat]), ebb, second, reunited]
  check(sequence.every((s, i) => s?.landing?.reduced === reduced && Number.isSafeInteger(s.tick) &&
    Number.isFinite(s.landing.dogZ) && Number.isFinite(s.landing.keeperZ) && s.home &&
    s.rescued && s.beacon > .99 && s.bell === 1 &&
    (!i || s.tick > sequence[i - 1].tick ||
      (reduced && (s === end || s === reunited) && s.tick === sequence[i - 1].tick))),
    'Ordered homecoming on the expected motion setting')
  check([first, end, second, reunited].every(s => s.finish > 2.2 && s.sea > 1.345),
    'High tide completes the crossing with keeper, terrier and light')
  check(end.title === closing && end.titleOpacity >= .95 && !reunited.title && !second.title,
    'Closing caption visible at the first greeting only')
  check(ebb.moon > .99 && ebb.sea < -.88 && ebb.finish === 0 && ebb.landing.open === 0 &&
    resting(ebb.landing) && ebb.landing.dogZ > -71 && !ebb.title, 'Ebb brings Pip back and closes the door')
  if (reduced) {
    check(retreat === null && descent === null && climb === null && again === null &&
      first.title === end.title && sequence.every(s => resting(s.landing) &&
      s.landing.dogZ > -71) && end.landing.open === 1 && reunited.landing.open === 1,
      'Reduced motion keeps Pip on the quay through both greetings')
  } else {
    check(!first.title && moving(first.landing, 1) && moving(retreat.landing, -1) && moving(second.landing, 1),
      'Pip runs in both directions and the title waits for contact')
    check(walking(descent?.landing, -1) && retreat.tick <= descent.tick && descent.tick < ebb.tick,
      'The keeper walks back down the steps')
    for (const [trip, start, stop] of [[climb, first, end], [again, second, reunited]]) {
      const { stairs, hand, before, stance, hidden, after } = trip ?? {}
      const points = [start, stairs, hand, before, stance, hidden, after, stop]
      check(points.every((s, i) => Number.isSafeInteger(s?.tick) && (!i || s.tick >= points[i - 1].tick)) &&
        walking(stairs.landing, 1) && !stairs.title && greeted(hand.landing) && !hand.title &&
        !planted(before.landing) && !before.title && planted(stance.landing) && !stance.title &&
        before.tick < stance.tick && !hidden.title && planted(hidden.landing) && together(after.landing),
        'Pip meets the hand and the keeper follows up all sixteen steps')
      if (trip === climb) {
        const contactTick = hand.tick + Math.round((contactSeconds - hand.landing.touch) * 60)
        check(after.title === closing && after.landing.touch >= contactSeconds - 1e-8 &&
          after.tick >= contactTick && after.tick > before.tick + pauseTicks &&
          hidden.tick < Math.max(stance.tick + pauseTicks, contactTick) && hidden.tick < after.tick,
          'The closing words wait for the keeper to stand with Pip')
      } else check(!after.title && after.tick >= stance.tick + pauseTicks,
        'No second title through the pause at the door')
    }
    check(together(end.landing) && together(reunited.landing), 'Pip and the keeper reach the door on both floods')
  }
}

export function storyState() {
  const { camera, keeper: k, story: s, sim, moonPosition, gatePosition, canvas, controls, scene } = window.__moon
  const { entrance, pipHome, keeperHome } = scene.userData
  const dash = entrance?.dash
  const caption = document.querySelector('.crossing-caption')
  const tip = caption?.querySelector('span')?.textContent
  const project = v => {
    const n = v.clone().project(camera)
    return [(n.x + 1) * innerWidth / 2, (1 - n.y) * innerHeight / 2]
  }
  const cue = selector => {
    const node = document.querySelector(selector)
    if (!node || node.hidden) return null
    const r = node.getBoundingClientRect()
    return [r.x + r.width / 2, r.y + r.height / 2]
  }
  return {
    tick: sim.tick, sea: sim.sea, moon: sim.moon, gate: sim.gate, flow: sim.flow,
    depth: sim.sample(2.65, -10).depth, z: k.z, waiting: k.waiting, home: k.home,
    stop: s.stop, afloat: s.afloat, haul: s.haul, hauled: s.hauled,
    aim: s.aim, tilt: s.tilt, pull: s.pull, signals: s.shutter.sent,
    secured: s.secured, rescued: s.rescued, lit: s.lit, beacon: s.beacon, bell: s.bell, finish: s.finish,
    pipLine: s.pipLine, pet: project(s.pet.clone().add({ x: 0, y: .2, z: 0 })),
    disc: project(moonPosition), wheel: project(gatePosition),
    // The glass shares the lever's action, without a second input ring.
    tower: project(moonPosition.clone().set(48.4, 18.46, -89)),
    keeper: project(moonPosition.clone().set(k.x, k.y + .35, k.z)),
    grab: cue('.guide-glint:not(.receiver)'), target: cue('.guide-glint.receiver'),
    drag: canvas.dataset.dragging, follow: canvas.dataset.follow,
    tip, title: caption && !caption.hidden ? tip : null,
    titleOpacity: k.home && caption && !caption.hidden ? Number(getComputedStyle(caption).opacity) : 0,
    landing: k.home && dash ? { reduced: controls.reduced, open: entrance.open, climb: entrance.climb,
      active: dash.active, direction: dash.direction, stride: dash.stride, sit: dash.sit, pat: dash.pat,
      touch: dash.touch, dogZ: pipHome?.z, keeperZ: keeperHome?.z, walk: entrance.follow } : undefined,
  }
}

export async function adverse({ page, press, advance, check, shot }) {
  const read = () => page.evaluate(storyState)
  const dialog = page.getByRole('dialog')
  const select = async chapter => {
    await press('?')
    await dialog.waitFor({ state: 'visible' })
    await dialog.locator('[data-do=chapter-' + chapter + ']').click()
    await dialog.waitFor({ state: 'hidden' })
    await advance(60)
    return read()
  }
  const grab = async () => {
    const s = await read()
    await page.mouse.move(...s.grab)
    await page.mouse.down()
    check((await read()).drag === 'story', 'Pointer capture at ' + s.stop)
    return s.grab
  }
  const gate = await select('gate')
  check(gate.waiting && !gate.gate && !gate.rescued, 'Gate checkpoint starts at the impounded court')
  await page.locator('[data-do=gate]').click()
  await advance(72)
  check((await read()).flow > 0, 'Gate cue discharges court')
  await press('Home')
  await advance(480)
  const refuge = await read()
  check(!refuge.home && !refuge.stop && refuge.sea > 1.3, 'Early flood stops the crossing')
  await press('End')
  await advance(1800)
  const beached = await read()
  check(beached.stop === 'skiff' && !beached.afloat, 'Ebb resumes travel from shelter')
  await page.keyboard.down('Space')
  await advance(180)
  await page.keyboard.up('Space')
  check((await read()).haul === 0, 'Grounded skiff resists a pull')
  await press('Home')
  await advance(300)
  const start = await read()
  check(start.afloat && !start.secured && start.grab, 'Skiff prompt reached after a flood')
  await page.mouse.click(...start.grab)
  await advance(60)
  const partial = await read()
  check(partial.hauled > 0 && partial.hauled < .5 && !partial.rescued, 'Tap takes up only part of the line')
  await press('End')
  await advance(480)
  const aground = await read()
  check(!aground.afloat && !aground.secured && !aground.rescued, 'Interrupted haul leaves the dog aboard')
  await press('Home')
  await advance(420)
  await grab()
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForFunction(() => window.__moon.camera.aspect > 2)
  await page.mouse.move(761, 150)
  await page.mouse.up()
  await advance(30)
  const rotated = await read()
  check(!rotated.drag && rotated.haul === aground.haul, 'Rotation cancels a haul')
  await shot('rotated-haul')
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.waitForFunction(() => window.__moon.camera.aspect < 2)
  const skiff = await select('skiff')
  check(skiff.stop === 'skiff' && !skiff.haul && !skiff.rescued, 'Skiff checkpoint clears partial haul')
  const signal = await select('signal')
  check(signal.stop === 'signal' && signal.rescued && !signal.lit[0], 'Signal checkpoint follows dog rescue')
  await press('c')
  await advance(260)
  check((await read()).follow === 'off', 'Recenter returns to the harbor')
  await press('f')
  await advance(280)
  const refocused = await read()
  check(refocused.follow === 'on' && refocused.grab && refocused.target, 'Follow recovers both lamps')
  await grab()
  await page.mouse.move(60, 542, { steps: 6 })
  await page.mouse.up()
  await advance(60)
  const miss = await read()
  check(!miss.lit[0] && !miss.lit[1] && !miss.beacon && miss.aim[0] !== signal.aim[0],
    'Misdirected beam does not latch')
  await page.keyboard.down('Space')
  await advance(1100)
  await page.keyboard.up('Space')
  const knot = await read()
  check(knot.z === -46 && knot.pipLine < 0, 'One long hold cannot send Pip')
  await press('Space')
  await advance(600)
  const first = await read()
  check(first.stop === 'beacon' && first.lit[0] && !first.lit[1] && !first.beacon, 'One Space hold can light only one lamp')
  await page.keyboard.down('Space')
  await advance(4)
  await press('?')
  const paused = await read()
  await advance(180)
  await page.keyboard.up('Space')
  const still = await read()
  check(!still.lit[1] && still.aim[1] === paused.aim[1], 'Opening help cancels a held Space')
  await press('Escape')
  const beacon = await select('beacon')
  check(beacon.stop === 'beacon' && beacon.lit[0] && !beacon.lit[1], 'Beacon checkpoint restores the first lamp only')
  const bell = await select('bell')
  check(bell.stop === 'bell' && bell.lit[1] && bell.beacon === 1 && !bell.bell, 'Bell checkpoint restores both lamps')
  const speaker = page.locator('nav [data-do=mute]')
  await speaker.click()
  await advance(1)
  const pressed = await speaker.getAttribute('aria-pressed')
  await page.keyboard.down('Space')
  await advance(14)
  await page.keyboard.up('Space')
  check((await read()).pull > .4, 'Space pulls the rope after clicking the speaker')
  await advance(15)
  check(await speaker.getAttribute('aria-pressed') === pressed, 'Releasing Space leaves sound unchanged')
  await speaker.click()
  const [x,y] = await grab()
  await page.mouse.move(x, y + 12, { steps: 3 })
  await page.mouse.up()
  await advance(90)
  const weak = await read()
  check(!weak.pull && !weak.bell && !weak.home, 'Short tug falls back without ringing')
  await grab()
  await press('r')
  await page.mouse.move(x, y + 140)
  await page.mouse.up()
  await advance(45)
  const reset = await read()
  check(!reset.drag && !reset.bell && !reset.stop && !reset.lit[0] && !reset.rescued && !reset.haul,
    'Reset during bell capture clears progress and releases pointer')
  const home = await select('return')
  check(home.home && home.bell && !home.finish && home.moon === 1, 'Home checkpoint awaits return of the moon')
  await press('Home')
  await advance(25)
  await press('End')
  await advance(300)
  check(!(await read()).finish && await page.locator('.guide-hint').isVisible(),
    'Interrupted final flood recovers the return cue')
  await press('Home')
  await advance(540)
  check((await read()).finish > 1, 'Return of the moon reaches the ending')
  await advance(300)
  const greeting = await read()
  check(greeted(greeting.landing) && !greeting.title, 'Interrupted flood recovers Pip before the closing words')
  // Turn back after the last step, before the words appear. On the next
  // climb Pip can arrive late. Both the keeper's pause and the pat matter.
  const arrive = async limit => {
    for (let n = 0; n <= limit; n += 6) {
      const state = await read()
      if (state.title === closing) throw Error('Title before the keeper arrived')
      if (planted(state.landing)) return state
      await advance(6)
    }
    throw Error('Keeper did not reach the door')
  }
  await arrive(180)
  await advance(44)
  check(!(await read()).title, 'No title during the first pause')
  await press('End')
  await advance(144)
  const down = await read()
  check(walking(down.landing, -1) && !down.title, 'An ebb can interrupt the pause at the door')
  await press('Home')
  const returned = await arrive(720)
  let family = returned
  while (family.tick - returned.tick < 360 && family.title !== closing) {
    await advance(6)
    family = await read()
    if (family.tick - returned.tick >= pauseTicks && family.landing.touch >= contactSeconds - 1e-8 &&
        family.title !== closing) throw Error('Missing words after both arrivals')
  }
  check(together(family.landing) && family.title === closing && family.tick - returned.tick >= pauseTicks - 5 &&
    family.landing.touch >= contactSeconds - 1e-8,
    'Interrupted flood recovers the greeting and caption')
  await press('End')
  await advance(3)
  check(!(await read()).finish, 'A short reversal leaves the ending')
  await press('Home')
  await advance(56)
  const pivot = await read()
  check(pivot.home && !pivot.title, 'The title stays retired through a quick turn')
  await press('r')
  await advance(5)
  const shore = await read()
  check(!shore.home && !shore.finish && !shore.moon && !shore.beacon, 'Replay clears ending')
}
