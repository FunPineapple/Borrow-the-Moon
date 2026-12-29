import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { STEP, type Context, type Keeper, type Stop } from '../src/api'
import journey from '../src/journey'
import { refugeX, roadX } from '../src/layout'
import { createSim } from '../src/sim'
import { opening } from '../src/story/state'

const station = { skiff: -26, signal: -36, beacon: -51, bell: -61 }
const chapters = ['skiff', 'signal', 'beacon', 'bell'] as const

// Exercise the real water and walking systems. Publish only the external
// results usually produced by the boat, dog, beacon and bell systems.
function walk() {
  const sim: Context['sim'] = createSim()
  const story = opening()
  const keeper: Keeper = {
    x: 0, y: 1.72, z: 0, yaw: 0, speed: 0, stride: 0, raise: 0,
    waiting: false, home: false, lantern: new Vector3(.42, 2.55, 0),
  }
  const route = journey({ sim, keeper, story } as Context)
  const stats = { ticks: 0, maxDepth: 0 }
  function tick() {
    const { x, y, z } = keeper
    sim.step(STEP)
    if (keeper.z === -46 && story.lit[0]) story.pipLine = 1 // the external terrier finishes the pull
    route.update!(STEP)
    const stone = sim.sample(keeper.x, keeper.z)
    stats.ticks++
    stats.maxDepth = Math.max(stats.maxDepth, stone.depth)
    const speed = Math.hypot(keeper.x - x, keeper.z - z) / STEP
    const blocked = !story.rescued ? 'skiff' : !story.lit[0] ? 'signal' :
      story.beacon < .99 ? 'beacon' : story.bell < 1 ? 'bell' : null
    if (!(speed <= 5.001 && Math.abs(y - keeper.y) <= .2 && stone.depth <= .26 &&
        Math.abs(keeper.y - stone.bed) <= .08 &&
        (!blocked || (!keeper.home && keeper.z >= station[blocked] - .01)))) {
      assert.fail(JSON.stringify({ tick: sim.tick, blocked, speed, keeper, stone, story }))
    }
  }
  function run(seconds: number, until?: () => boolean) {
    for (let i = 0; i < Math.round(seconds / STEP); ++i) {
      tick()
      if (until?.()) return
    }
    if (until) assert.fail(JSON.stringify({ tick: sim.tick, keeper, story, sea: sim.sea }))
  }
  function at(stop: Stop) {
    if (story.stop !== stop) run(30, () => story.stop === stop)
    assert.ok(Math.abs(keeper.z - station[stop]) < .05 && !keeper.home)
  }
  function complete(stop: Stop) {
    if (stop === 'skiff') {
      story.haul = story.hauled = 1
      story.secured = story.rescued = true
    } else if (stop === 'signal') story.lit[0] = true
    else if (stop === 'beacon') story.beacon = 1
    else story.bell = 1
  }
  function flood(stop: Stop) {
    sim.moon = 0
    run(10)
    assert.equal(story.stop, stop)
    assert.ok(sim.sea > 1.4 && keeper.speed < .05)
    const z = station[stop]
    assert.ok(Math.abs(keeper.z - z) < .05)
    if (stop !== 'bell') {
      assert.ok(Math.abs(keeper.x - refugeX(z)) < .05 && keeper.y > sim.sea)
      assert.ok(sim.sample(roadX(z), z).depth > .9)
    }
  }
  function reset() {
    sim.reset()
    Object.assign(story, opening(story))
    route.reset!()
  }
  function reaction() {
    const { x, z } = keeper
    tick()
    assert.equal(story.stop, null, 'clear the prompt as soon as the objective is complete')
    run(.55)
    assert.ok(Math.hypot(x - keeper.x, z - keeper.z) < .05, 'hold the reaction before moving on')
  }
  return { sim, keeper, story, run, at, complete, flood, reaction, reset, stats }
}

test('a retained court blocks access, and the keeper shelters until the dog is ashore', () => {
  const { sim, keeper, story, run, at, flood, reaction } = walk()
  sim.moon = 1
  run(12)
  assert.ok(keeper.waiting && keeper.z > -8)
  assert.equal(story.stop, null)
  sim.gateTarget = 1
  at('skiff')
  story.haul = 1
  run(4)
  assert.equal(story.stop, 'skiff', 'taking up the rope cannot rescue a grounded skiff')
  flood('skiff')
  story.afloat = true
  story.hauled = 1
  story.secured = true
  run(2)
  assert.equal(story.stop, 'skiff', 'a tied boat is not yet a landed dog')
  story.rescued = true
  reaction()
  run(3)
  assert.ok(Math.abs(keeper.x - refugeX(-26)) < .05, 'stay off the flooded causeway')
  sim.moon = 1
  at('signal')
  run(4)
  assert.equal(story.stop, 'signal')
  flood('signal')
  story.lit[0] = true
  reaction()
  run(2)
  assert.ok(Math.abs(keeper.x - refugeX(-36)) < .05)
  sim.moon = 1
  at('beacon')
  story.beacon = .5
  run(4)
  assert.equal(story.stop, 'beacon')
  flood('beacon')
  story.beacon = .99
  reaction()
  run(2)
  assert.ok(Math.abs(keeper.x - refugeX(-51)) < .05)
  sim.moon = 1
  at('bell')
  flood('bell')
  sim.moon = 1
  run(8)
  assert.equal(story.stop, 'bell')
  story.bell = 1
  reaction()
  run(12, () => keeper.home)
  assert.equal(story.stop, null)
  sim.moon = 0
  run(10)
  assert.ok(keeper.home && keeper.z < -64)
})

test('a last-stride flood reaches each refuge without skipping its unfinished objective', () => {
  const { sim, keeper, story, run, complete, flood, reaction } = walk()
  // A partial ebb lets us trigger the escape just before normal arrival.
  sim.moon = .60
  sim.gateTarget = 1
  for (const stop of chapters) {
    const z = station[stop]
    run(35, () => keeper.z <= z + 1)
    assert.equal(story.stop, null)
    flood(stop)
    sim.moon = .60
    run(10)
    assert.equal(story.stop, stop)
    assert.ok(Math.abs(keeper.z - z) < .05)
    complete(stop)
    reaction()
  }
  run(12, () => keeper.home)
})

test('reversing a rescue twice and resetting in shelter starts a new crossing', () => {
  const { sim, keeper, story, run, at, flood, reset } = walk()
  sim.moon = sim.gateTarget = 1
  at('skiff')
  for (let i = 0; i < 2; ++i) {
    flood('skiff')
    story.haul = .75
    story.hauled = .4
    sim.moon = 1
    run(8)
    assert.equal(story.stop, 'skiff')
  }
  flood('skiff')
  reset()
  run(2)
  assert.ok(Math.abs(keeper.z) < .05 && !keeper.home && !keeper.waiting)
  assert.equal(sim.gate, 0)
  assert.deepEqual(story, opening())
  sim.moon = 1
  run(12)
  assert.ok(keeper.waiting && keeper.z > -8)
  sim.gateTarget = 1
  at('skiff')
})

test('a retreat to the previous refuge does not award the upcoming stop', () => {
  const { sim, keeper, story, run, at, complete } = walk()
  sim.moon = .60
  sim.gateTarget = 1
  for (const stop of chapters) {
    const z = station[stop]
    run(35, () => keeper.z <= z + 3.75)
    sim.moon = 0
    run(10)
    assert.equal(story.stop, null)
    assert.ok(keeper.z > z + 3 && keeper.y > sim.sea)
    sim.moon = .60
    at(stop)
    complete(stop)
  }
  run(12, () => keeper.home)
})

if (process.env.MOON_SWEEP === '1') {
  test('release sweep of 348 flood timings around four chapter arrivals and departures', t => {
    const { sim, keeper, run, at, complete, reset, stats } = walk()
    function exercise(stop: Stop, interrupt: () => void, solved: boolean) {
      reset()
      sim.moon = .60
      sim.gateTarget = 1
      for (const next of chapters) {
        if (next === stop) {
          interrupt()
          run(10)
          sim.moon = .60
          if (solved) continue
        }
        at(next)
        complete(next)
      }
      if (!keeper.home) run(12, () => keeper.home)
    }
    for (const stop of chapters) {
      // Every eighth of a metre between the previous refuge and this one.
      for (let dz = 0; dz <= 5; dz += .125) {
        exercise(stop, () => {
          run(30, () => keeper.z <= station[stop] + dz)
          sim.moon = 0
        }, false)
      }
      // Flood from .75 seconds before release to 1.5 seconds after.
      for (let ticks = -45; ticks <= 90; ticks += 3) {
        exercise(stop, () => {
          at(stop)
          if (ticks < 0) sim.moon = 0
          else complete(stop)
          run(Math.abs(ticks) * STEP)
          if (ticks < 0) complete(stop)
          else sim.moon = 0
        }, true)
      }
    }
    t.diagnostic(JSON.stringify(stats))
  })
}
