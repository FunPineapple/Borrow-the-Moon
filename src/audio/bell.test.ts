import assert from 'node:assert/strict'
import test from 'node:test'
import type { Context } from '../api'
import { opening } from '../story/state'
import { createFoley } from './foley'
import { recorder } from './materials'
import { clapper, landingBell } from './stations'
import { initialFoley } from './layers'

test('the contact begins on time and leaves the long bronze tail intact', async () => {
  await initialFoley
  const samples = new Float32Array(7.2*22050)
  samples.fill(.2,8820)
  clapper({getChannelData:()=>samples} as unknown as AudioBuffer)
  assert.ok(samples.subarray(0,221).some(x=>Math.abs(x)>.1))
  assert.ok(samples.every(x=>Math.abs(x)<1))
  assert.ok(samples.subarray(8820).every(x=>x === Math.fround(.2)))
})

test('bronze stays audible over the hum after the clapper falls away', () => {
  const hz = 22050
  const ac = {
    createBuffer(_channels:number, length:number, rate:number) {
      assert.equal(rate,hz)
      const data = new Float32Array(length)
      return {getChannelData:()=>data}
    },
  } as unknown as BaseAudioContext
  // Silence just the noise excitation to isolate the freely ringing modes.
  let draws = 0
  const pcm = landingBell(recorder(ac,ac.createBuffer(1,128,hz),
    () => (++draws*.137)%1)).getChannelData(0)
  assert.equal(draws,17)
  assert.equal(pcm.length,7.2*hz)
  assert.ok(pcm.every(x=>Math.abs(x)<=1))
  // A first difference weights high modes in proportion to frequency.
  // Average over several beats so the test tolerates changes of tuning.
  let power = 0, slope = 0
  for (let i=.25*hz|0; i<1.75*hz; i++) {
    power += pcm[i]**2
    slope += (pcm[i]-pcm[i-1])**2
  }
  const frequency = hz*Math.sqrt(slope/power)/(2*Math.PI)
  assert.ok(frequency>370 && frequency<700, 'Ringing body frequency '+frequency)
  assert.ok(pcm.subarray(3*hz,4*hz).some(x=>Math.abs(x)>.01))
})

test('the landing bell stays by its yoke, follows the listener and clears on reset', () => {
  const starts: number[] = [], pan: number[] = [], gains: number[] = []
  function param(values?: number[]) {
    return {value:0, setTargetAtTime(v: number) { values?.push(v) }}
  }
  function node() {
    return {
      gain:param(gains), pan:param(pan), frequency:param(), playbackRate:param(), Q:param(),
      connect(to: AudioNode) {return to}, start(at: number) {starts.push(at)}, stop() {},
    }
  }
  const clock = {
    currentTime: 1,
    createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length)
      return {getChannelData: () => data}
    },
    createBufferSource:node, createGain:node, createStereoPanner:node, createBiquadFilter:node,
  }
  const ac = clock as unknown as BaseAudioContext, s = opening()
  const ctx = {
    sim:{gate:0, gateTarget:0, gateVelocity:0, time:0},
    scene:{userData:{}}, keeper:{stride:0, speed:0, raise:0, home:false},
    story:s, controls:{muted:false},
  } as Context
  let listener = {pan:-.2, gain:1.1}
  const foley = createFoley(ctx, ac, node() as unknown as AudioNode,
    ac.createBuffer(1, 48000, 48000), () => listener, () => .43)
  s.bell = 1
  foley.update(1/60)
  listener = {pan:-.72, gain:.5}
  clock.currentTime = 2
  foley.update(1/60)
  clock.currentTime = 3
  foley.update(1/60)
  foley.reset()
  listener = {pan:.21, gain:1}
  clock.currentTime = 4
  foley.update(1/60)
  assert.deepEqual(starts, [1.018])
  assert.deepEqual(pan, [-.72])
  assert.deepEqual(gains, [.316 * .77])
})
