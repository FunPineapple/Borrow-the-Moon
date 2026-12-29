import assert from 'node:assert/strict'
import test from 'node:test'
import { STEP } from '../api'
import { FixedClock } from '../clock'
import { createSim } from '../sim'
import { makeGravity } from './gravity'

function harbor() {
  const sim = createSim(), motion = makeGravity(sim)
  function tick() {
    sim.step(STEP)
    motion.update(STEP)
  }
  function run(n: number) {
    for (let i = 0; i < n; i++) tick()
  }
  return { sim, motion, tick, run }
}

function sample(motion: ReturnType<typeof makeGravity>, alpha = 1) {
  motion.render(alpha)
  const { fall, rise } = motion
  const a = [fall.x, fall.y, fall.z, rise.x, rise.y, rise.z]
  assert.ok(a.every(v => v >= 0 && v <= 1))
  return a
}

test('a short pull excites less swell than a sustained drive, and reduced motion scales the train', () => {
  function crest(moon:number, reduced=false) {
    const sim=createSim(), tide=makeGravity(sim)
    sim.moon=moon
    let max=0
    for(let i=0;i<600;i++){
      sim.step(STEP)
      tide.update(STEP,reduced)
      tide.render(1)
      const local=Math.abs(tide.wave(-6,-18))
      max=Math.max(max,local)
    }
    return max
  }
  const full=crest(1)
  assert.ok(full>.10 && full<.28)
  assert.ok(crest(.14)<.55*full)
  assert.ok(crest(1,true)<.46*full)
})

test('only moving water excites the three reaches, and both tides settle to silence', () => {
  const { sim, motion, run } = harbor()
  run(60)
  for (const moon of [1, 0]) {
    sim.moon = moon
    motion.update(STEP) // command changed, hydraulic levels have not
    assert.ok(sample(motion).every(v => v === 0))
    run(15 * 60)
    const stage = sim.sea
    run(12 * 60)
    assert.ok(Math.abs(sim.sea - stage) < .001)
    assert.ok(sample(motion).every(v => v === 0))
  }
})

test('sustained ebb exceeds a small adjustment and overlaps the returning flood', () => {
  const { sim, motion, run, tick } = harbor()
  sim.moon = .01
  run(12)
  const small = sample(motion)
  sim.reset()
  motion.reset()
  sim.moon = 1
  run(120)
  const ebb = sample(motion)
  for (let i = 0; i < 3; i++) {
    assert.ok(ebb[i] > Math.max(.1, small[i]))
    assert.equal(ebb[i+3], 0)
  }
  sim.moon = 0
  const overlap = [false, false, false]
  for (let t = 0; t < 90; t++) {
    tick()
    const a = sample(motion)
    for (let i = 0; i < 3; i++) overlap[i] ||= a[i] > 0 && a[i+3] > 0
  }
  assert.ok(overlap.every(Boolean))
  assert.ok(sample(motion).slice(3).every(v => v > .1))
  motion.reset()
  for (const fresh of [motion, makeGravity(sim)]) {
    fresh.update(STEP)
    assert.ok(sample(fresh, 0).concat(sample(fresh)).every(v => v === 0))
  }
})

test('replay after reset and interpolated draws preserve the same fixed-step history', () => {
  const { sim, motion, tick } = harbor()
  function replay() {
    sim.moon = sim.tick < 60 ? 1 : 0
    tick()
  }
  for (let i = 0; i < 69; i++) replay()
  const prior = sample(motion)
  replay()
  const current = sample(motion)
  for (const hz of [24, 60, 144]) {
    sim.reset()
    motion.reset()
    const clock = new FixedClock()
    for (let frame = 0; frame <= 7 * hz / 6; frame++) {
      clock.advance(frame * 1000 / hz, replay)
      sample(motion, clock.alpha)
    }
    assert.equal(sim.tick, 70)
    assert.deepEqual(sample(motion, 0), prior)
    assert.deepEqual(sample(motion), current)
  }
})
