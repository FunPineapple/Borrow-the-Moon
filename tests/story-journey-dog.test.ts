import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scene, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../src/api'
import { callPip } from '../src/interaction/whistle'
import journey from '../src/journey'
import { refugeX } from '../src/layout'
import { createSim } from '../src/sim'
import { opening } from '../src/story/state'
import { follow } from '../src/terrier/follow'

// Supply a tied boat and completed light and bell inputs. The live terrier
// must make the jump, choose the same refuge and find its way home.
function crossing() {
  const sim: Context['sim'] = createSim()
  const story = opening()
  const keeper: Keeper = {
    x: 0, y: 1.72, z: 0, yaw: 0, speed: 0, stride: 0, raise: 0,
    waiting: false, home: false, lantern: new Vector3(),
  }
  const ctx = { sim, keeper, story, scene: new Scene() } as Context
  const route = journey(ctx), dog = follow(ctx, story)
  const stats = { ticks: 0, depth: 0, elevationChange: 0 }

  function run(interruptAtZ: number, afterArrival = -1, interruptDescent = false, whistle = false) {
    sim.reset()
    Object.assign(story, opening(story))
    route.reset!()
    dog.reset()
    sim.gateTarget = 1
    sim.moon = .60
    let arrival = -1, flood = -1, secondFlood = -1
    for (let i = 0; i < 120 / STEP; ++i) {
      if (whistle && i % 96 === 0) callPip(ctx)
      if (story.stop === 'skiff' && arrival < 0) {
        arrival = i
        story.skiff.set(7, .17, -26)
        story.secured = true
        story.haul = story.hauled = 1
      }
      if (story.stop === 'signal') story.lit[0] = true
      if (story.lit[0] && story.pipLine < 0 && keeper.z < -38) callPip(ctx)
      if (story.stop === 'beacon') story.beacon = 1
      if (story.stop === 'bell') story.bell = 1
      if (flood < 0 && (keeper.z < interruptAtZ ||
          (arrival >= 0 && i - arrival === afterArrival))) flood = i
      if (flood >= 0) sim.moon = i - flood < 8 / STEP ? 0 : 1
      if (interruptDescent && flood >= 0 && i - flood > 8 / STEP &&
          keeper.x < refugeX(-46) - .2) sim.moon = .592
      if (interruptDescent && keeper.z < -48.9 && secondFlood < 0) secondFlood = i
      if (secondFlood >= 0) sim.moon = i - secondFlood < 8 / STEP ? 0 : 1

      const previous = story.pet.y
      sim.step(STEP)
      route.update!(STEP)
      dog.update(STEP)
      stats.ticks++
      if (!story.rescued) continue
      const { x, y, z } = story.pet
      const { depth } = sim.sample(x, z)
      const change = Math.abs(y - previous)
      stats.depth = Math.max(stats.depth, depth)
      stats.elevationChange = Math.max(stats.elevationChange, change)
      if (!(depth < .26 && change < .16 && Math.hypot(x - keeper.x, z - keeper.z) < 2.5)) {
        assert.fail(JSON.stringify({ interruptAtZ, afterArrival, i, depth, change, x, y, z, keeper }))
      }
      if (keeper.home && z < -67.6) {
        assert.ok(flood >= 0)
        if (interruptDescent) assert.ok(secondFlood > flood)
        return
      }
    }
    assert.fail(`Lost the keeper or dog after reversal at ${interruptAtZ} / ${afterArrival}`)
  }

  return { run, stats }
}

test('the dog plants on the stairs during a reversal on a steep bend', () => {
  const { run } = crossing()
  // The first case used to cut the corner at the -31m refuge and leave
  // the terrier in deep water on the wrong side of its retaining wall.
  for (const z of [-28.5, -48.3, -53.5]) run(z)
  run(-100, 29)
})

test('a partial ebb during descent leaves both travellers headed for the same next refuge', () => {
  // Holding a level just above the resume mark lets a moving traveller
  // continue. The dog used to remain on the previous step in this case.
  crossing().run(-45.5, -1, true)
})

test('whistling near each signal does not separate the pair during a flood', () => {
  const { run } = crossing()
  for (const z of [-35.85, -36.2, -50.85, -51.2]) run(z, -1, false, true)
})

if (process.env.MOON_SWEEP === '1') {
  test('reversals during the leap, shake and shared walk to the landing', t => {
    const { run, stats } = crossing()
    for (let tick = 18; tick < 120; ++tick) run(-100, tick)
    for (let i = 0; i < 180; ++i) run(-26.1 - i * .2)
    t.diagnostic(JSON.stringify(stats))
  })
  test('the same 180 flood timings at the fastest permitted whistle rate', t => {
    const { run, stats } = crossing()
    for (let i = 0; i < 180; ++i) run(-26.1 - i * .2, -1, false, true)
    t.diagnostic(JSON.stringify(stats))
  })
}
