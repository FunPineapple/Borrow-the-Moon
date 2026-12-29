import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { STEP } from '../api'
import { createSim } from '../sim'
import { makeGravity } from '../water/gravity'
import { breaker, hullWash, listener, offshoreGain, rush, shingle, wash } from './coast'

test('the hull has to move through water before a wake can follow it', () => {
  assert.equal(hullWash(0), 0)
  assert.equal(hullWash(.06), 0)
  assert.ok(hullWash(.07) > 0 && hullWash(.07) < .01)
  assert.ok(hullWash(.15) < hullWash(.3))
  assert.ok(hullWash(.412) > .98 && hullWash(.412) < 1)
  assert.equal(hullWash(-.28), hullWash(.28))
  assert.equal(hullWash(-2), 1)
})

test('only the inland terrace recedes from the outer banks, with a floor on wide orbits', () => {
  const camera = new PerspectiveCamera(), p = camera.position
  const bank = (side: number) => offshoreGain(p, 1.46, 18 + 3 * side, side)
  for (const z of [4.2, -39, -55, -62.5, -64.76, -65]) {
    p.set(30, 11.5, z)
    assert.equal(bank(1), 1)
    assert.equal(bank(-1), 1)
  }
  p.set(15, 1.46, -73)
  const left = bank(-1), right = bank(1)
  assert.ok(Math.abs(left - Math.sqrt(10 / 18)) < 1e-9 && right < left)
  camera.rotation.y = Math.PI
  assert.equal(bank(-1), left)
  p.x = 21
  assert.equal(bank(1), left)
  assert.equal(bank(-1), right)
  p.y += 5
  assert.ok(bank(1) < left)
  p.z = -90
  assert.equal(bank(1), Math.SQRT1_2)
})

test('foam gathers after the pressure and drains quietly through sparse draws', () => {
  function impulse(dt: number) {
    let amount = 0
    for (let i = 0; i < Math.round(.4/dt); i++) amount = wash(amount, 1, dt)
    const crest = amount
    for (let i = 0; i < Math.round(.4/dt); i++) amount = wash(amount, 0, dt)
    return {crest, tail:amount}
  }
  const a = impulse(1/30), b = impulse(1/10)
  assert(a.crest > .8 && a.crest < 1 && a.tail > .2 && a.tail < .4)
  assert(Math.abs(a.crest-b.crest) < 1e-8 && Math.abs(a.tail-b.tail) < 1e-8)
  assert.equal(wash(a.tail, 0, .22), 0)
  assert.equal(wash(a.tail, 0, -1), 0)
})

test('the two offshore banks hear separate crests while a dry bank or trough stays quiet', () => {
  assert.equal(breaker(-.1, 1), 0)
  assert.equal(breaker(.2, .014), 0)
  assert.equal(breaker(.2, 1), 1)
  assert.ok(breaker(.1, .2) < breaker(.1, .6))
  const sim = createSim(), tide = makeGravity(sim)
  function listen(moon: number, reduced = false) {
    sim.reset()
    tide.reset()
    sim.moon = moon
    let strongest = 0, split = 0
    for (let tick = 0; tick < 480; tick++) {
      sim.step(STEP)
      tide.update(STEP, reduced)
      tide.render(1)
      const left = breaker(tide.wave(-19, -36), sim.sample(-19, -36).depth)
      const right = breaker(tide.wave(19, -36), sim.sample(19, -36).depth)
      strongest = Math.max(strongest, left, right)
      split = Math.max(split, Math.abs(left - right))
    }
    return { strongest, split }
  }
  const full = listen(1)
  assert.ok(full.strongest > .7 && full.split > .4)
  assert.ok(listen(1, true).strongest < full.strongest * .7)
  assert.ok(listen(.045).strongest < full.strongest * .4)
  assert.equal(listen(0).strongest, 0)
})

test('coast mixing follows head, discharge and film history', () => {
  assert.equal(rush(0, 2), 0)
  assert.equal(rush(5, 0), 0)
  assert.equal(rush(-2, -1), rush(2, 1))
  assert.ok(rush(8, 2) > rush(1, 2))
  assert.ok(rush(20, 3) < 1)
  const beach = {bed: 0, surface: 0, depth: 0, wetness: .9, exposure: 0, vx: 0, vz: -1, basin: 'sea'}
  assert.equal(shingle({...beach, exposure: 1}), 0)
  assert.equal(shingle({...beach, depth: 1}), 0)
  assert.ok(shingle(beach) > shingle({...beach, exposure: .5}))
  assert.ok(shingle({...beach, depth: .1}) > shingle({...beach, depth: .1, vz: 0}))
})

test('absolute source positions pan across a moving camera', () => {
  const camera = new PerspectiveCamera()
  const locate = listener({camera})
  assert.ok(locate(5, -7).pan > 0)
  assert.ok(locate(-4, -5).pan < 0)
  assert.ok(locate(0, -7).gain > locate(0, -60).gain)
  camera.rotation.y = -Math.PI / 2
  assert.ok(locate(5, -7).pan < 0)
  assert.ok(Number.isFinite(locate(0, 0).gain))
})
