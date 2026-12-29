import assert from 'node:assert/strict'
import test from 'node:test'
import { STEP, type Context } from '../api'
import * as timber from '../boats/hulls'
import { landingEye } from '../boats/moorings'
import { Dinghy } from '../boats/physics'
import { BOATS } from '../layout'
import { createSim } from '../sim'
import { berth, opening } from '../story/state'
import { createRescue } from './rescue'

function fixture(draw = 1, legacy = false) {
  const sim = createSim(), story = opening(), origin = BOATS[2]
  const hull = new Dinghy(origin, 2, timber, landingEye(), sim, timber.sternEye(origin.length))
  story.stop = 'skiff'
  story.afloat = true
  const controls = {muted: false, reduced: false}, keeperHaul = {grip:1}
  const ctx = {sim, story, controls, scene:{userData:{keeperHaul}}} as unknown as Context
  const heard: {ms:number, at:number, haul:number, travel:number, speed:number, level:number}[] = []
  const ends = new Map<() => void, number>()
  let draws = 0, x = 0, amp = {value: 0}
  const link = {connect(next: AudioNode) { return next }, disconnect() {}}
  function buffer(_channels: number, length: number, sampleRate: number) {
    const data = new Float32Array(length)
    return {sampleRate, duration:length / sampleRate, getChannelData:() => data} as unknown as AudioBuffer
  }
  const ac = {
    get currentTime() { return sim.time },
    createBuffer:buffer,
    createGain:() => ({...link, gain:amp = {value: 0}}),
    createStereoPanner:() => ({...link, pan:{value:0}}),
    createBufferSource:() => ({
      ...link, buffer:undefined as AudioBuffer | undefined, playbackRate:{value:1}, onended() {},
      start(at:number) {
        assert.ok(this.buffer && at === sim.time && ends.size < 7)
        const ms = Math.round(this.buffer.duration * 1000)
        assert.equal(x, ms === 230 ? berth.x : story.skiff.x)
        heard.push({ms, at, haul:story.haul, travel:story.hauled, speed:story.towSpeed, level:amp.value})
        ends.set(this.onended, at + this.buffer.duration / this.playbackRate.value)
      },
      stop() { ends.delete(this.onended); this.onended() },
    }),
  } as unknown as BaseAudioContext
  const bank = createRescue(ctx, ac, link as unknown as AudioNode, buffer(1,512,22050),
    px => { x = px; return {pan:0, gain:1} }, () => { draws++; return .5 })
  draws = 0
  function run(ticks: number, target: number | ((i: number) => number), rate = draw) {
    for (let i = 1; i <= ticks; i++) {
      story.haul = typeof target === 'number' ? target : target(i)
      sim.step(STEP)
      hull.step(sim, STEP, story)
      for (const [end, at] of ends) if (at <= sim.time) { ends.delete(end); end() }
      if (i % rate && i < ticks) continue
      if (legacy) {
        Reflect.deleteProperty(story, 'towSpeed')
        Reflect.deleteProperty(story, 'towTension')
      }
      bank.update(rate * STEP)
    }
  }
  return {run, heard, controls, story, keeperHaul, bank, get draws() { return draws }}
}

test('a full tug rasps at the hand, moves cargo on the hull and lands only once', () => {
  for (const draw of [1, 2, 3, 4, 6]) {
    const s = fixture(draw)
    s.run(240, 1)
    assert.deepEqual(s.heard.map(h => h.ms), [230, 310, 230, 230, 230, 370])
    const [hand, cargo, ...tail] = s.heard, dock = tail.pop()!
    assert.ok(hand.at <= draw * STEP + 1e-8 && hand.travel < .006)
    assert.ok(cargo.travel >= .006 && cargo.speed > 0 && cargo.at < .5)
    for (const [i,slip] of tail.entries()) {
      const after = slip.travel - (i + .727) * .94 / 3.65
      assert.ok(after >= 0 && after <= draw * STEP * .42)
      assert.ok(slip.level < hand.level)
    }
    assert.equal(dock.travel, 1)
    assert.equal(s.draws, 2)
  }
})

test('fresh regrips override nearby return slides, even if the hull is already moving', () => {
  const s = fixture()
  s.run(27, .35)
  s.run(33, .57)
  s.run(180, 1)
  const grips = s.heard.filter(h => h.ms === 230)
  const ticks = grips.map(h => Math.round(h.at / STEP))
  assert.ok([1, 28, 61].every(t => ticks.includes(t)))
  for (let i = 1; i < ticks.length; i++) {
    const gap = ticks[i] - ticks[i-1]
    assert.ok(gap >= 13 || gap >= 8 && ticks[i] === 61 && grips[i-1].level < grips[i].level)
  }
  assert.equal(s.heard.filter(h => h.ms === 310).length, 1)
  assert.equal(s.draws, 4)
})

test('partial travel can settle once, with no extra draw for the return hit', () => {
  for (const draw of [1, 3, 6]) {
    const s = fixture(draw)
    s.run(180, .245)
    const cargo = s.heard.filter(h => h.ms === 310)
    assert.equal(cargo.length, 2)
    assert.equal(s.heard.filter(h => h.ms === 230).length, 2)
    assert.ok(cargo[1].level < cargo[0].level && Math.abs(cargo[1].speed) <= .045)
    assert.ok(cargo[1].at - cargo[0].at > .53)
    assert.equal(s.draws, 2)
  }
})

test('held Space keeps separate grips and an abrupt stop or rapid regrip cannot stack them', () => {
  for (const draw of [1, 3, 6]) {
    const held = fixture(draw), jerk = fixture(draw)
    held.run(270, i => Math.min(1, i * STEP * .46))
    const grips = held.heard.filter(h => h.ms === 230)
    assert.ok(grips.length === 4 && grips[0].haul >= .036)
    assert.ok(held.draws >= grips.length + 1)
    assert.equal(held.heard.filter(h => h.ms === 370).length, 1)
    jerk.run(12, .7)
    jerk.run(60, jerk.story.hauled)
    assert.deepEqual(jerk.heard.map(h => h.ms), [230])
    jerk.run(180, i => Math.floor(i / 3) % 2 ? .4 : .05)
    const taps = jerk.heard.filter(h => h.ms === 230)
    for (let i = 1; i < taps.length; i++) assert.ok(taps[i].at - taps[i-1].at >= .205)
    assert.ok(jerk.heard.every(h => h.ms !== 370))
  }
})

test('a parked frame skip keeps the next new tug live, a moving seek has no late knock', () => {
  const still = fixture(), moving = fixture()
  still.run(28, 0, 28)
  still.run(24, .35)
  assert.deepEqual(still.heard.map(h => h.ms), [230, 310])
  moving.run(28, .35, 28)
  moving.run(24, .35)
  assert.ok(moving.heard.every(h => h.ms !== 310))
})

test('interruption, mute and reset discard a pending shift, older traces keep the original onset', () => {
  for (const action of ['interrupt', 'mute', 'reset']) {
    const s = fixture()
    s.run(9, .245)
    if (action === 'mute') s.controls.muted = true
    else if (action === 'interrupt') s.bank.interrupt()
    else s.bank.reset()
    s.run(6, .245)
    s.controls.muted = false
    s.run(120, .245)
    assert.ok(s.heard.every(h => h.ms === 230))
    assert.ok(s.heard.filter(h => h.travel < .18).length === 1)
  }
  for (const mode of ['reduced','open']) {
    const s = fixture()
    if (mode === 'reduced') s.controls.reduced = true
    else s.keeperHaul.grip = .3
    s.run(120, .245)
    assert.deepEqual(s.heard.filter(h => h.ms === 230).map(h => h.ms), [230])
  }
  const old = fixture(1, true)
  old.run(240, 1)
  assert.deepEqual(old.heard.map(h => h.ms), [230, 310, 370])
  assert.ok(old.heard[1].travel < .006)
  assert.equal(old.draws, 2)
})
