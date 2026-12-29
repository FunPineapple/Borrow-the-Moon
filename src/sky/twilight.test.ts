import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STEP } from '../api'
import { createSim, targetLevel } from '../sim'
import { eveningProgress, twilight } from './twilight'

test('the sky first answers the hand, settles with the tide and recovers after a reversal', () => {
  const sim = createSim(), sky = twilight(sim)
  const exposure = () => eveningProgress(0, sky.level())
  assert.equal(exposure(), 0)
  sim.moon = 1
  assert.ok(exposure() > 0 && exposure() < .1)
  let last = exposure()
  for (let i=1; i<=540; i++) {
    sim.step(STEP)
    sky.update(STEP)
    const now = exposure()
    assert.ok(now >= last - 1e-10 && now - last < .025)
    if (i === 60) {
      assert.ok(now > .30 && now < .40)
      assert.ok(sim.sea > 1)
    }
    last = now
  }
  assert.ok(Math.abs(last-.48)<.0001)
  sim.moon = 0
  for (let i=1; i<=540; i++) {
    sim.step(STEP)
    sky.update(STEP)
    const now = exposure()
    assert.ok(now <= last + 1e-10)
    last = now
  }
  assert.ok(last<.0001)
  sim.moon = 1
  sky.update(STEP)
  sim.reset()
  sky.reset()
  assert.equal(exposure(), 0)
})

test('a partial stroke retains its own light and cannot undo the walk into night', () => {
  for (const moon of [0,.12,.32,.5,.69,.9,1]) {
    const sim = { moon, sea: targetLevel(moon) }
    const sky = twilight(sim)
    assert.ok(Math.abs(sky.level()-moon) < 1e-12)
    let previous = -1
    for (let i=0; i<=60; i++) {
      const value = eveningProgress(i/60, sky.level())
      assert.ok(value > previous && value >= 0 && value <= 1)
      previous = value
    }
    assert.ok(previous >= .84)
  }
  assert.equal(eveningProgress(1,1), 1)
})

test('extra display and mirror samples cannot advance evening', () => {
  function run(stride: number) {
    const sim = createSim(), sky = twilight(sim)
    const trace: number[] = []
    for (let i=0; i<1020; i++) {
      if (i%41 === 0) sim.moon = .5 + .5*Math.cos(i*.081)
      sim.step(STEP)
      sky.update(STEP)
      if (i % stride === 0) for (let j=0;j<3;j++) sky.level()
      if (i%5 === 0) trace.push(sky.level())
    }
    return trace
  }
  const reference = run(1)
  for (const stride of [2,3,5,13]) assert.deepEqual(run(stride), reference)
})

test('a visible keyboard stroke carries direct light without advancing the tide', () => {
  const sim = { moon: 0, sea: targetLevel(0) }
  const sky = twilight(sim), direct = twilight(sim)
  sim.moon = 1
  for (let n=0; n<=16; n++) {
    const k = n/16
    const visible = k*k*(3-2*k)
    const level = sky.level(visible)
    assert.ok(Math.abs(direct.level()-level-.1*(1-visible)) < 1e-12)
    assert.equal(sky.level(visible), level)
    assert.equal(sky.level(), direct.level())
    sky.update(STEP)
    direct.update(STEP)
  }
  sim.moon = 0
  assert.ok(Math.abs(sky.level(1)-direct.level()-.1) < 1e-12)
  sky.reset()
  assert.equal(sky.level(), 0)
})
