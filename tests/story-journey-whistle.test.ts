import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { STEP, type Context, type Keeper, type Stop } from '../src/api'
import { callPip } from '../src/interaction/whistle'
import journey from '../src/journey'
import { advance, makeStep } from '../src/keeper/gait'
import { refugeX } from '../src/layout'
import { createSim } from '../src/sim'
import { advanceStory, pressLamp, GREETING, opening, stations, train } from '../src/story/state'

type Calls = 'quiet' | 'once' | 'repeat' | 'ineligible' | 'stress'
const where = { skiff: -26, signal: -36, beacon: -51, bell: -61 }

// Use the live simulation, optics, bell, journey and planted-foot solver.
// Supply the result of the rescue at the skiff to isolate pace and response.
function crossing(calls: Calls) {
  const sim: Context['sim'] = createSim()
  const story = opening()
  const keeper: Keeper = {
    x: 0, y: 1.72, z: 0, yaw: 0, speed: 0, stride: 0, raise: 0,
    waiting: false, home: false, lantern: new Vector3(),
  }
  const ctx = { sim, keeper, story } as Context
  const route = journey(ctx)
  let previous = makeStep(), current = makeStep()
  let peak = 0, maxDepth = 0
  let greetingUntil = -1
  sim.moon = .60
  function tick() {
    const { x, y, z, stride } = keeper
    const quietZone = z > -14 || z < -60 || story.stop || sim.time < greetingUntil
    if (calls === 'once' && z <= -38 && story.callAt < 0) assert.ok(callPip(ctx))
    if (calls === 'repeat' || (calls === 'ineligible' && quietZone)) callPip(ctx)
    // Deliberately exceed the control's rate limit for the alarm test.
    if (calls === 'stress' && sim.tick % 45 === 0) story.callAt = sim.time
    sim.step(STEP)
    advanceStory(ctx, STEP)
    route.update!(STEP)
    advance(current, previous, keeper, sim, STEP)
    const distance = Math.hypot(x - keeper.x, z - keeper.z)
    const stone = sim.sample(keeper.x, keeper.z)
    maxDepth = Math.max(maxDepth, stone.depth)
    peak = Math.max(peak, keeper.speed)
    if (!(distance <= 5.001 * STEP && stone.depth <= .26 && Math.abs(y - keeper.y) <= .2 &&
        Math.abs(keeper.stride - stride - distance * 2 * Math.PI / 1.48) < 1e-8)) {
      assert.fail(JSON.stringify({ tick: sim.tick, stone, keeper, distance, stride }))
    }
    for (const { p, air } of current.soles) {
      const bed = sim.sample(p.x, p.z).bed
      assert.ok(air >= 0 && Math.abs(p.y - bed - air - .083) < 1e-6)
    }
    const swap = previous
    previous = current
    current = swap
  }
  function run(seconds: number, done?: () => boolean) {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      tick()
      if (done?.()) return
    }
    if (done) assert.fail(JSON.stringify({ calls, keeper, story, tick: sim.tick }))
  }
  function arrive(stop: Stop) {
    if (story.stop !== stop) run(30, () => story.stop === stop)
    assert.equal(keeper.z, where[stop])
    const time = sim.tick
    run(1.5)
    assert.equal(story.stop, stop)
    assert.equal(keeper.speed, 0)
    return time
  }
  function answer(stop: Stop) {
    if (stop === 'skiff') {
      story.haul = story.hauled = 1
      story.secured = story.rescued = true
      greetingUntil = sim.time + GREETING
      run(GREETING)
      assert.equal(keeper.z, -26)
      assert.equal(keeper.speed, 0)
    } else if (stop === 'bell') story.pull = 1
    else {
      const i = stop === 'signal' ? 0 : 1
      // As at the boat, substitute the dog’s result when testing pace alone.
      if (i === 0) {
        story.pipLine = 1
        train(story, 0, stations[1])
      } else for (let j=0; j<3; j++) pressLamp(story)
    }
  }
  function measure() {
    const result = peak
    peak = 0
    return result
  }
  return { sim, story, keeper, run, arrive, answer, measure, maxDepth: () => maxDepth }
}

function timed(calls: Calls) {
  const { sim, keeper, run, arrive, answer, measure } = crossing(calls)
  run(12, () => keeper.waiting)
  run(2)
  assert.ok(keeper.waiting && keeper.speed === 0)
  sim.gateTarget = 1
  run(10, () => keeper.z <= -14)
  const court = sim.tick
  assert.ok(measure() < 1.70)
  const ticks = [], peaks = []
  for (const stop of ['skiff', 'signal', 'beacon', 'bell'] as const) {
    ticks.push(arrive(stop))
    peaks.push(measure())
    answer(stop)
  }
  run(12, () => keeper.home)
  const afterBell = sim.tick - ticks[3]
  assert.ok(measure() < 1.70)
  sim.moon = 0
  run(10)
  assert.ok(keeper.home && keeper.speed === 0)
  return { court, ticks, peaks, afterBell }
}

test('whistles change only the open walk, leaving the court, greeting and final approach intact', t => {
  const quiet = timed('quiet')
  const once = timed('once')
  const repeat = timed('repeat')
  assert.deepEqual(timed('ineligible'), quiet, 'a whistle cannot queue behind a stop or greeting')
  assert.equal(once.court, quiet.court)
  assert.equal(repeat.court, quiet.court)
  assert.equal(repeat.afterBell, quiet.afterBell)
  assert.deepEqual(once.ticks.slice(0, 2), quiet.ticks.slice(0, 2))
  assert.ok(once.ticks[2] < quiet.ticks[2], 'a single call at -38 m advances arrival at -51 m')
  assert.equal(once.ticks[3] - once.ticks[2], quiet.ticks[3] - quiet.ticks[2])
  assert.ok(once.peaks[2] > 2 && once.peaks[3] < 1.70)
  for (let leg = 0; leg < 4; leg++) {
    assert.ok(quiet.peaks[leg] > 1.65 && quiet.peaks[leg] < 1.70)
    assert.ok(repeat.peaks[leg] > 2.1 && repeat.peaks[leg] < 2.25)
    assert.ok(repeat.ticks[leg] < quiet.ticks[leg])
  }
  for (const [name, result] of Object.entries({ quiet, once, repeat })) {
    const arrival = (result.ticks[3] + result.afterBell) * STEP
    t.diagnostic(`${name} • home at ${arrival.toFixed(3)} s • peak ${Math.max(...result.peaks).toFixed(3)} m/s`)
  }
})

test('a repeated whistle cannot override a flood alarm approaching either signal', t => {
  const { sim, keeper, story, run, arrive, answer, maxDepth } = crossing('stress')
  sim.gateTarget = 1
  arrive('skiff')
  answer('skiff')
  for (const stop of ['signal', 'beacon'] as const) {
    const z = where[stop]
    run(20, () => keeper.z <= z + 1.6)
    assert.ok(keeper.speed > 2)
    sim.moon = 0
    run(10)
    assert.equal(story.stop, stop)
    assert.equal(keeper.z, z)
    assert.ok(Math.abs(keeper.x - refugeX(z)) < .05 && keeper.y > sim.sea)
    assert.equal(keeper.speed, 0)
    sim.moon = .60
    run(10)
    assert.equal(story.stop, stop)
    answer(stop)
  }
  arrive('bell')
  answer('bell')
  run(12, () => keeper.home)
  t.diagnostic(`Peak depth under the keeper ${maxDepth().toFixed(4)} m`)
})

test('one call builds gradually, fades on the bend and yields to a sudden flood', () => {
  const { sim, keeper, story, run, arrive, answer } = crossing('once')
  sim.gateTarget = 1
  arrive('skiff')
  answer('skiff')
  arrive('signal')
  answer('signal')
  run(8, () => story.callAt >= 0)
  assert.ok(keeper.speed < 1.73)
  run(.55)
  assert.ok(keeper.speed > 2.1)
  run(5)
  assert.ok(keeper.speed < 1.90 && keeper.speed > 1.68)
  run(3, () => keeper.z <= -48.45)
  sim.moon = 0
  run(10)
  assert.ok(keeper.y > sim.sea && keeper.speed === 0)
  sim.moon = .60
  arrive('beacon')
  answer('beacon')
  arrive('bell')
  answer('bell')
  run(12, () => keeper.home)
})
