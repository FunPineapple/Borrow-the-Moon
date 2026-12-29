import test from 'node:test'
import assert from 'node:assert/strict'
import { STEP } from '../api'
import { createSim } from '../sim'
import { rush } from './coast'
import { outfall } from './outfall'

test('water in flight lands after the opening and the last drop follows the stop', () => {
  for (const interval of [2, 3, 4]) {
    const sim = createSim(), spray = outfall()
    sim.moon = 1
    for (let i = 0; i < 480; i++) sim.step(STEP)
    spray.update(sim, 0)
    let first = 0, seated = 0, last = 0
    for (let i = 1; i <= 180; i++) {
      sim.gateTarget = i <= 60 ? 1 : 0
      sim.step(STEP)
      if (!sim.gate && !seated) seated = i
      if (i % interval) continue
      const water = rush(sim.flow, sim.court - sim.sea)
      const {level, offset} = spray.update(sim, water)
      assert.ok(level >= .2 * water && level <= 1)
      if (level > .2 * water + .01) {
        assert.ok(offset > 0)
        if (!first) first = i
        last = i
      }
    }
    assert.ok(first >= 24 && first <= 25 + 2 * interval)
    assert.ok(seated > 60 && (last - seated) * STEP >= .24 && (last - seated) * STEP < .54)
  }
})

test('a submerged slot keeps its boil and a reversal cannot land in the old pool', () => {
  const spray = outfall()
  const g = {time: 0, gate: 1, sea: 1.21, court: 1.36, flow: 2}
  for (let i = 0; i <= 33; i++) {
    g.time += STEP * 2
    assert.equal(spray.update(g, .55).level, .55)
  }
  g.sea = -.94
  for (let i = 0; i < 32; i++) {
    g.time += STEP * 2
    spray.update(g, .8)
  }
  assert.ok(spray.update({...g,time:g.time+STEP*2}, .8).offset > 0)
  Object.assign(g, {time:g.time+STEP*4, sea:1.25, court:-.47, flow:-9})
  const first = spray.update(g, .7)
  assert.ok(first.level < .15 && first.offset < 0)
  for (let i = 0; i < 31; i++) {
    g.time += STEP * 2
    spray.update(g, .7)
  }
  g.time += STEP * 2
  const landing = spray.update(g, .7)
  assert.ok(landing.level > .69 && landing.offset < -.62)
  Object.assign(g, {time:g.time+STEP*2, gate:0, flow:0})
  const tail = spray.update(g, 0)
  assert.ok(tail.level > 0 && tail.offset < 0)
  Object.assign(g, {time:g.time+STEP*2, gate:1, flow:5, court:1.14, sea:-.94})
  const reopened = spray.update(g, .7)
  assert.ok(reopened.level < .15 && reopened.offset > 0)
})

test('an interruption drops pending splashes and joins an active stream at its present level', () => {
  const spray = outfall()
  const g = {time: 3, gate: 1, sea: -.94, court: 1.14, flow: 5}
  assert.ok(Math.abs(spray.update(g, .7).level - .7) < 1e-6)
  spray.reset()
  for (let i = 0; i < 32; i++) {
    g.time += STEP * 2
    assert.equal(spray.update({...g, gate:0, flow:0}, 0).level, 0)
  }
})
