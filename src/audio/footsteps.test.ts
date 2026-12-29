import assert from 'node:assert/strict'
import test from 'node:test'
import type { Context } from '../api'
import { opening } from '../story/state'
import { createFoley } from './foley'

test('the moving boot carries through the surf and eases into the quay', () => {
  const starts: { ms:number, gain:number, at:number, clip:AudioBuffer }[] = []
  const param = () => ({value:0, setTargetAtTime() {}})
  let volume = param(), gain = 1, depth = 0, wetness = 0
  function node() {
    return {
      gain:param(), pan:param(), frequency:param(), Q:param(), playbackRate:param(),
      connect(to: AudioNode) {return to}, stop() {}, disconnect() {},
      buffer:null as AudioBuffer|null,
      start(at: number) {
        starts.push({ms:Math.round(this.buffer!.duration*1000), gain:volume.value, at, clip:this.buffer!})
      },
    }
  }
  const clock = {
    currentTime:0,
    createBuffer(_channels:number, size:number, rate:number) {
      const data = new Float32Array(size)
      return {duration:size/rate, getChannelData:() => data}
    },
    createGain() {const n=node(); volume=n.gain; return n},
    createBufferSource:node, createBiquadFilter:node, createStereoPanner:node,
  }
  const ac = clock as unknown as BaseAudioContext, story = opening()
  const controls = {muted:false, reduced:false}
  const keeper = {x:0, y:1, z:0, speed:1.68, stride:.1, yaw:0, home:false, raise:0}
  const sim = {time:0, tick:0, gate:0, gateTarget:0, gateVelocity:0, flow:0, court:0, sea:0,
    sample:() => ({bed:1, depth, wetness})}
  const ctx = {sim, keeper, controls, scene:{userData:{}}, story} as unknown as Context
  const foley = createFoley(ctx, ac, node() as unknown as AudioNode,
    ac.createBuffer(1,48000,48000), () => ({gain,pan:0}), () => .43)
  function step(z: number) {
    starts.length = 0
    keeper.z = z
    keeper.stride += Math.PI
    clock.currentTime = sim.time += .44
    foley.update(1/60)
    foley.update(0)
    const boot = starts.filter(s => s.ms === 270)
    assert.equal(boot.length, controls.muted ? 0 : 1)
    if (boot.length) assert.equal(boot[0].at, clock.currentTime)
    return boot[0]?.gain
  }
  const shore = step(-3)
  const dry = starts.find(s => s.ms === 270)!.clip
  story.rescued = true
  const cord = step(-43), quay = step(-62)
  assert.ok(shore > .32 && shore < .6, 'Shore boot out of range')
  assert.ok(cord > .6*shore && cord <= shore, 'Lost the boot beside Pip')
  assert.ok(quay > .16 && quay < .8*cord, 'The quay should be quieter')
  gain = .44
  const wide = step(-43)
  assert.ok(wide > .6*cord && wide < cord, 'Preserve some distance falloff')
  controls.muted = true
  step(-43)
  controls.muted = false
  foley.update(0)
  assert.equal(starts.length,0)
  gain = 1
  depth = .075
  step(-43)
  const water = starts.filter(s => s.ms === 240)
  assert.equal(water.length,1)
  assert.ok(Math.abs(water[0].gain - .145*.65) < 1e-6)
  // The same foot plants after an ebb. The stone still has a film
  // of water, but there is no standing water to throw into the air.
  foley.reset()
  depth = 0
  wetness = 1
  story.rescued = false
  step(-3)
  assert.equal(starts.some(s => s.ms === 240), false)
  assert.notEqual(starts.find(s => s.ms === 270)!.clip, dry, 'Damp stone needs its own tread')
  // In the court, a wet surface alone stays quiet. Standing water
  // produces a single, later spray that remains audible on a wide shot.
  foley.reset()
  step(-7)
  const droplets = () => starts.filter(s => Math.abs(s.at - clock.currentTime - .018) < 1e-6)
  assert.equal(droplets().length, 0)
  depth = .011
  gain = .24
  step(-7)
  assert.equal(droplets().length, 1)
  assert.ok(droplets()[0].ms > 240)
  assert.ok(Math.abs(droplets()[0].gain - .218 * Math.sqrt(22 * depth) * .68) < 1e-6)
  foley.dispose()
})
