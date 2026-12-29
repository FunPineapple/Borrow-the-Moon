import test from 'node:test'
import assert from 'node:assert/strict'
import { createSim } from '../sim'
import { STEP } from '../api'
import { centerline, courtStone, lastStone, reading, station } from './survey'

test('the road ruler includes the original court gauge and the whole walk in order', () => {
  assert.equal(station(-2),0)
  assert.equal(station(4.68),5)
  assert.equal(station(120),lastStone)
  assert.equal(centerline[courtStone],2.65)
  const sim = createSim()
  let previous = -1
  for (let i=0; i<=lastStone; i++) {
    const { distance } = reading(i,sim.sample(centerline[i],-i))
    assert.ok(distance > previous)
    previous = distance
  }
  assert.ok(previous > lastStone)
})

test('the selected stretch dries while the stone in the court remains underwater', () => {
  const sim = createSim()
  function sample(i:number) {
    return reading(i,sim.sample(centerline[i],-i))
  }
  function step(n:number) { for (let i=0; i<n; i++) sim.step(STEP) }
  assert.equal(sample(0).state,'Dry stone')
  assert.equal(sample(5).moisture,100)
  assert.equal(sample(5).state,'55 cm deep')
  sim.moon = 1
  step(228)
  const just = sample(5)
  assert.match(just.state,/In air/)
  step(300)
  const few = sample(5)
  step(600)
  const more = sample(5)
  assert.ok(100 > just.moisture && just.moisture > few.moisture && few.moisture > more.moisture && more.moisture > 0)
  const retained = sample(courtStone)
  assert.equal(retained.moisture,100)
  assert.match(retained.state,/deep/)
  sim.gateTarget = 1
  step(420)
  const dry = sample(courtStone)
  assert.ok(dry.moisture < retained.moisture && dry.moisture > more.moisture)
  assert.match(dry.state,/In air/)
  sim.moon = 0
  step(720)
  assert.match(sample(courtStone).state,/deep/)
  assert.equal(sample(5).moisture,100)
  sim.reset()
  assert.equal(sample(5).state,'55 cm deep')
})

test('a cap on exposure age cannot make a claim about the most recent flood', () => {
  assert.equal(reading(0,{wetness:0,exposure:120,depth:0}).state,'Dry stone')
  assert.equal(reading(0,{wetness:1,exposure:0,depth:.001}).state,'<1 cm deep')
})
