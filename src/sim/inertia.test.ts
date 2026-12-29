import assert from 'node:assert/strict'
import test from 'node:test'
import { STEP } from '../api'
import { createSim, targetLevel } from './index'

test('the offshore slope starts on the first tick, ahead of the moving shoreline', () => {
  const sim = createSim()
  for (const moon of [1, 0]) {
    const initial = sim.sea
    const travel = () => Math.abs(sim.sea - initial)
    sim.moon = moon
    sim.step(STEP)
    const { outer, mid, near } = sim.diagnostics()
    assert.ok(Math.abs(outer - mid) > 1e-5 && Math.abs(outer - mid) < .002)
    // The last film over the closed court sill is still draining at ebb.
    assert.ok(Math.abs(mid - near) < .0001, 'remaining slope ' + (mid - near))
    for (let i = 2; i <= 900; i++) {
      sim.step(STEP)
      if (i === 12) assert.ok(travel() > .0005 && travel() < .012)
      if (i === 27) assert.ok(travel() > .022)
      if (i === 60) assert.ok(travel() > .18)
    }
    assert.ok(Math.abs(sim.sea - targetLevel(moon)) < .0001, 'remaining head ' + (sim.sea - targetLevel(moon)))
  }
})

test('reversing a full pull brakes the current immediately and turns the near water in half a second', () => {
  for (const ticks of [120, 278]) {
    const sim = createSim()
    sim.moon = 1
    for (let i = 0; i < ticks; i++) sim.step(STEP)
    const prior = sim.diagnostics()
    sim.moon = 0
    sim.step(STEP)
    const after = sim.diagnostics()
    assert.ok(after.outerFlow > prior.outerFlow && after.outerFlow < 0)
    assert.ok(sim.sea < prior.near)
    for (let i = 2; i <= 30; i++) {
      const before = sim.sea
      sim.step(STEP)
      if (i === 30) assert.ok(sim.sea > before)
    }
  }
})

test('tiny pulls and intermediate holds approach the chosen level without ringing', () => {
  const sim = createSim()
  // Drain and isolate the court below its sill so that its long tail of
  // trickle flow cannot mask a millimetre-scale change of the open sea.
  sim.moon = sim.gateTarget = 1
  for (let i = 0; i < 1200; i++) sim.step(STEP)
  sim.gateTarget = 0
  for (let i = 0; i < 600; i++) sim.step(STEP)
  for (const moon of [.9995, .44, .435, .4355]) {
    const target = targetLevel(moon)
    const sign = Math.sign(target - sim.sea)
    sim.moon = moon
    for (let i = 0; i < 900; i++) {
      const before = sim.diagnostics()
      sim.step(STEP)
      const after = sim.diagnostics()
      if (i === 0) assert.ok(sign * (after.outer - before.outer) > 0)
      for (const k of ['outer', 'mid', 'near'] as const) {
        assert.ok(sign * (after[k] - before[k]) >= -1e-9)
        assert.ok(sign * (target - after[k]) >= -1e-9)
      }
    }
    assert.ok(Math.abs(sim.sea - target) < 1e-7, 'remaining head ' + (sim.sea - target))
  }
})
