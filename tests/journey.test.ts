import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../src/api'
import journey from '../src/journey'
import { COURT, roadX } from '../src/layout'
import { createSim } from '../src/sim'

const crossing = (COURT.near + COURT.far) / 2

function initialKeeper(): Keeper {
  return {
    x: 0, y: 1.72, z: 0, yaw: 0, speed: 0, stride: 0, raise: 0,
    waiting: false, home: false, lantern: new Vector3(.42, 2.55, 0),
  }
}

// Exercise the actual fixed-step chain. No renderer or wall clock is involved.
function harbor() {
  const sim: Context['sim'] = createSim()
  const keeper = initialKeeper()
  const ctx = {
    sim, keeper, gatePosition: new Vector3(5.45, 1.92, -7),
    controls: { reduced: false },
  } as Context
  const route = journey(ctx)
  const stats = { ticks: 0, maxDepth: 0 }
  const stone = () => sim.sample(keeper.x, keeper.z)
  const pool = () => sim.sample(roadX(crossing), crossing)
  function tick() {
    const { x, y, z } = keeper
    sim.step(STEP)
    route.update!(STEP)
    const ground = stone()
    ++stats.ticks
    stats.maxDepth = Math.max(stats.maxDepth, ground.depth)
    const speed = Math.hypot(keeper.x - x, keeper.z - z) / STEP
    // Catch a discontinuity on either axis, including a jump onto a refuge.
    if (!(speed <= 5.001 && Math.abs(keeper.y - y) <= .20 &&
        Math.abs(keeper.y - ground.bed) <= .08 && ground.depth <= .26)) {
      assert.fail(JSON.stringify({
        tick: sim.tick, moon: sim.moon, gate: sim.gate, sea: sim.sea, court: sim.court,
        previous: { x, y, z }, keeper, speed, ground,
      }))
    }
    assert.ok(Number.isFinite(keeper.yaw + keeper.speed + keeper.stride + keeper.raise))
    if (keeper.home) assert.ok(keeper.z <= -62, 'the window lights only at the quay')
  }
  function run(seconds: number, done?: () => boolean) {
    for (let i = 0; i < Math.round(seconds / STEP); ++i) {
      tick()
      if (done?.()) return
    }
    if (done) assert.fail(`unreached at tick ${sim.tick}, z=${keeper.z}, gate=${sim.gate}, moon=${sim.moon}`)
  }
  function reset() {
    sim.reset()
    Object.assign(keeper, initialKeeper())
    route.reset!()
  }
  return { sim, keeper, stone, pool, tick, run, reset, stats }
}

test('the keeper waits by the full court, crosses on exposed stone and stays home at flood', () => {
  const { sim, keeper, pool, run, stone } = harbor()
  run(4)
  assert.ok(Math.abs(keeper.z) < .15 && !keeper.home && !keeper.waiting)
  sim.moon = 1
  run(12, () => keeper.waiting)
  run(4)
  assert.ok(keeper.waiting && keeper.raise > .5 && Math.abs(keeper.z - COURT.near) < 1.5)
  assert.ok(pool().depth > .5 && stone().depth <= .05)
  sim.gateTarget = 1
  run(1)
  assert.ok(sim.flow > 0 && pool().depth > .2)
  assert.ok(keeper.z > crossing)
  run(12, () => keeper.z <= crossing)
  assert.ok(pool().depth < .15)
  run(47, () => keeper.home)
  const arrival = keeper.z
  sim.moon = 0
  run(12)
  assert.ok(keeper.home && Math.abs(keeper.z - arrival) < .25)
  assert.ok(sim.sea > 1.4 && stone().depth === 0)
})

test('reset during drainage clears the route and replays the same steps', () => {
  const { sim, keeper, run, reset } = harbor()
  function draining() {
    sim.moon = 1
    run(12)
    sim.gateTarget = .5
    run(1.5)
    assert.ok(sim.flow > 0)
    return { ...keeper, lantern: keeper.lantern.clone(), sea: sim.sea, court: sim.court }
  }
  const first = draining()
  reset()
  assert.ok(!keeper.home && !keeper.waiting && Math.abs(keeper.z) < .15)
  assert.deepEqual(draining(), first)
  run(60, () => keeper.home)
})

test('a closed, drained gate permits passage while a closed, retained gate blocks it', () => {
  const { sim, keeper, pool, run } = harbor()
  sim.moon = 1
  run(13)
  assert.ok(keeper.waiting && pool().depth > .5)
  sim.gateTarget = 1
  run(6, () => pool().depth === 0)
  sim.gateTarget = 0
  run(1)
  assert.equal(sim.gate, 0)
  run(60, () => keeper.home)
})

test('reflooding the lantern stop leads to shelter, then a fresh wait at the sill', () => {
  const { sim, keeper, stone, run } = harbor()
  sim.moon = 1
  run(12, () => keeper.waiting)
  sim.gateTarget = .5
  run(1)
  sim.gateTarget = sim.moon = 0
  run(12)
  assert.ok(!keeper.home && keeper.z > crossing && stone().depth === 0)
  assert.ok(!keeper.waiting && keeper.speed < .05)
  sim.moon = 1
  run(16, () => keeper.waiting)
  sim.gateTarget = 1
  run(60, () => keeper.home)
})

test('a returning tide at different strides leaves a dry retreat and a route back', () => {
  for (const z of [-3, -6, crossing, -12, -17, -26, -36, -48, -55]) {
    const { sim, keeper, run, stone } = harbor()
    sim.moon = sim.gateTarget = 1
    run(60, () => keeper.z <= z)
    sim.moon = 0
    run(11)
    assert.ok(stone().depth === 0 && keeper.speed < .05, `no safe landing from z=${z}`)
    sim.moon = 1
    run(60, () => keeper.home)
  }
})

test('a flood at the steep bend after a partial ebb stays below boot height', () => {
  // The S bend adds considerable walking distance between two low landings.
  // At .590 the keeper can continue. At .565 the shorter escape window
  // once left him in 32 cm of water. An early retreat is safe in that case.
  for (const [moon, z] of [[.590, -48.475], [.565, -48.45]]) {
    const { sim, keeper, run, stone, tick } = harbor()
    sim.gateTarget = 1
    sim.moon = .60
    run(15, () => keeper.z <= -9)
    sim.moon = moon
    for (let i = 0; i < 35 / STEP && keeper.z > z; ++i) tick()
    if (moon === .590) assert.ok(keeper.z <= z)
    sim.moon = 0
    run(11)
    assert.ok(stone().depth === 0 && keeper.speed < .05)
    sim.moon = 1
    run(60, () => keeper.home)
  }
})

test('rapid reversals and a partly raised gate cannot strand the keeper', () => {
  const { sim, keeper, run } = harbor()
  sim.gateTarget = .5
  sim.moon = 1
  run(15, () => keeper.z <= -5)
  // Interrupt steps with short impulses and hold at intermediate levels.
  for (let i = 0; i < 4; ++i) {
    for (const [moon, seconds] of [[0, 1.7], [1, .2], [.43, 3], [0, .4], [.65, 2], [1, 4]]) {
      sim.moon = moon
      run(seconds)
    }
  }
  run(60, () => keeper.home)
})

// Set MOON_SWEEP=1 for the longer release checks. Run all 60 random streams
// from a fresh state so a failing stream can be replayed by seed alone.
if (process.env.MOON_SWEEP === '1') {
  test('release sweep across both ramps of the steep bend and the rest of the road', t => {
    const { sim, keeper, stone, tick, run, reset, stats } = harbor()
    for (const [start, end, spacing] of [[1, 61, .25], [43, 53, .025]]) {
      for (let z = -start; z >= -end; z -= spacing) {
        reset()
        sim.moon = .60
        sim.gateTarget = 1
        for (let n = 0; n < 60 / STEP && keeper.z > z; ++n) {
          if (keeper.z <= -9) sim.moon = .590
          tick()
        }
        assert.ok(keeper.z <= z, `could not reach z=${z}`)
        sim.moon = 0
        run(9)
        assert.equal(stone().depth, 0, `no dry landing after z=${z}`)
      }
    }
    t.diagnostic(JSON.stringify(stats))
  })

  test('release sweep of 121 flood timings and 60 seeded moon and gate schedules', t => {
    const { sim, keeper, stone, run, reset, stats } = harbor()
    for (let z = -1; z >= -61; z -= .5) {
      reset()
      sim.gateTarget = sim.moon = 1
      run(60, () => keeper.z <= z)
      sim.moon = 0
      run(10)
      assert.equal(stone().depth, 0, `no dry landing after z=${z}`)
    }
    for (let seed = 1; seed <= 60; ++seed) {
      reset()
      sim.gateTarget = sim.moon = 1
      let rng = seed
      const roll = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 2 ** 32
      run(seed * 32 * STEP)
      for (let j = 0; j < 24; ++j) {
        sim.moon = roll() < .6 ? (roll() < .5 ? 0 : 1) : roll()
        sim.gateTarget = roll() < .25 ? roll() : 1
        run((10 + Math.floor(roll() * 175)) * STEP)
      }
      sim.gateTarget = sim.moon = 1
      if (!keeper.home) run(60, () => keeper.home)
    }
    t.diagnostic(JSON.stringify(stats))
  })
}
