import assert from 'node:assert/strict'
import test from 'node:test'
import { fieldTake } from './field'
import { gateImpulses } from './impacts'
import { initialFoley, readCut } from './layers'
import { recorder } from './materials'
import { rackSounds } from './rack'

function fixture() {
  let buffers = 0, word = 0x48617262
  const random = () => ((word = (Math.imul(word, 1664525) + 1013904223) >>> 0) / 4294967296)
  const clock = {
    currentTime: 0,
    createBuffer(channels: number, length: number, rate: number) {
      buffers++
      assert.equal(channels, 1)
      assert.equal(rate, 22050)
      const pcm = new Float32Array(length)
      return {getChannelData: () => pcm}
    },
  }
  const white = Float32Array.from({length: 8191}, () => random() * 2 - 1)
  const noise = {getChannelData: () => white} as unknown as AudioBuffer
  return {clock, ac: clock as unknown as BaseAudioContext, noise, random, buffers: () => buffers}
}

function contacts(bank: ReturnType<typeof gateImpulses>) {
  return [bank.bite, ...bank.tooth, bank.stop]
}

function checkContact(pcm: Float32Array) {
  assert.ok(pcm.every(x => Math.abs(x) < .971))
  assert.ok(pcm.some(x => Math.abs(x) > .96))
  assert.ok(pcm[0] === 0 && pcm.at(-1) === 0)
  assert.ok(pcm.subarray(0, 661).some(x => Math.abs(x) > .07), 'No contact in the first 30 ms')
}

// First differences weight the brittle high frequencies much more than
// the damped body. Include the guide loop's seam in that measurement.
function brightness(p: Float32Array) {
  let energy = 0, edge = 0, last = p[p.length - 1]
  for (const x of p) {
    energy += x * x
    edge += (x - last) ** 2
    last = x
  }
  return edge / energy
}

test('the unrecorded iron contacts keep their attack without broadband crackle', () => {
  const {ac, noise, random} = fixture()
  for (const clip of contacts(gateImpulses(recorder(ac, noise, random)))) {
    const p = clip.getChannelData(0)
    checkContact(p)
    assert.ok(brightness(p) < .48)
  }
})

test('the sliding timber keeps bearing across the loop seam', () => {
  const {ac, noise, random} = fixture()
  const p = rackSounds(ac, noise, random).slide.getChannelData(0)
  assert.ok(brightness(p) < .09)
  assert.ok(Math.abs(p[0] - p[p.length - 1]) < .18)
  for (const span of [p.subarray(0, 110), p.subarray(-110)]) {
    assert.ok(span.some(x => Math.abs(x) > .035))
  }
})

test('late recordings leave active contacts alone and reuse every interruptible buffer', async () => {
  const {ac, clock, noise, random, buffers} = fixture()
  const rack = rackSounds(ac, noise, random)
  const early = !readCut
  const first = contacts(rack)
  const original = first.map(c => c.getChannelData(0).slice())
  await initialFoley
  clock.currentTime = .67
  contacts(rack).forEach((clip, i) => assert.deepEqual(clip.getChannelData(0), original[i]))
  clock.currentTime = 1.44
  const keys = ['craftBite', 'craftA', 'craftB', 'craftC', 'craftStop']
  contacts(rack).forEach((clip, i) => {
    assert.equal(clip, first[i])
    const pcm = clip.getChannelData(0)
    checkContact(pcm)
    if (early && readCut && fieldTake(keys[i])) {
      assert.ok(pcm.some((x, j) => Math.abs(x - original[i][j]) > .1))
    } else assert.deepEqual(pcm, original[i])
  })
  assert.equal(buffers(), 6)
})
