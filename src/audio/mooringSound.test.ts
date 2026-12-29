import assert from 'node:assert/strict'
import test from 'node:test'
import type { Context } from '../api'
import { opening } from '../story/state'
import { fieldTake } from './field'
import { createFoley } from './foley'
import { initialFoley } from './layers'

// Only the pose fields in a recorded crossing. Velocity, a previous
// transform and the live solver's clearance are deliberately absent.
function replay() {
  const boats = [0,1,2].map(x => ({
    position:{x, y:1, z:-6}, tension:0, grounded:false, flotation:1
  }))
  const controls = {muted:false, reduced:false}
  const sim = {time:0, tick:0, gate:0, gateTarget:0, gateVelocity:0, flow:0, court:0, sea:1,
    sample:() => ({bed:0, depth:1, wetness:1})}
  const ctx = {sim, story:opening(), controls, scene:{userData:{boats}},
    keeper:{x:0,y:0,z:0,speed:0,stride:0,yaw:0,home:false,raise:0}} as unknown as Context
  const heard: {clip:AudioBuffer, level:number, x:number}[] = []
  let amp = {value:0}, x = 0, stops = 0
  const link = {connect(next:AudioNode) {return next}, disconnect() {}}
  const clock = {
    get currentTime() {return sim.time},
    createBuffer(_channels:number, length:number, rate:number) {
      const data = new Float32Array(length)
      return {duration:length/rate, sampleRate:rate, getChannelData:() => data}
    },
    createGain:() => ({...link, gain:amp={value:0}}),
    createStereoPanner:() => ({...link, pan:{value:0}}),
    createBufferSource:() => ({
      ...link, playbackRate:{value:1}, buffer:null as AudioBuffer | null, onended() {},
      start(at:number) {
        assert.ok(this.buffer && at === sim.time && amp.value > 0)
        heard.push({clip:this.buffer, level:amp.value, x})
      },
      stop() {stops++; this.onended()},
    }),
  }
  const ac = clock as unknown as BaseAudioContext
  const noise = ac.createBuffer(1, 4096, 22050)
  const data = noise.getChannelData(0)
  for (let i=0; i<data.length; i++) data[i] = Math.sin(i*i)
  const foley = createFoley(ctx,ac,link as unknown as AudioNode,noise,
    px => {x=px; return {gain:1,pan:0}}, () => .5)
  function run(ticks:number, hz=60) {
    for (let i=0; i<ticks; i++) {
      sim.time += 1/hz
      sim.tick++
      foley.update(1/hz)
    }
  }
  return {boats, controls, foley, run, heard, get stops() {return stops}}
}

test('only a fresh pull loads a chock, and the hand-hauled skiff has its own sounds', async () => {
  await initialFoley
  const s = replay(), [a,b,c] = s.boats
  c.tension = 1
  s.run(120)
  assert.equal(s.heard.length,0)
  a.tension = .45
  s.run(13)
  b.tension = .81
  s.run(240)
  // A held line oscillating around the onset cannot repeat the sound.
  a.tension = .31
  s.run(12)
  a.tension = .93
  s.run(120)
  assert.equal(s.heard.length,1)
  a.tension = 0
  s.run(2)
  a.tension = .69
  s.run(1)
  assert.equal(s.heard.length,2)
  assert.ok(s.heard[1].level > s.heard[0].level)
  if (fieldTake('craftFlexC')) assert.notEqual(s.heard[0].clip,s.heard[1].clip)
  s.foley.interrupt()
  assert.equal(s.stops,2)
  s.foley.reset()
  s.run(60)
  assert.equal(s.heard.length,2)
})

test('the keel seats once per hull and only lifts under sustained support', async () => {
  await initialFoley
  for (const hz of [15,30,60]) {
    const s = replay()
    for (const boat of s.boats) {
      boat.position.y -= .27/hz
      boat.grounded = true
      boat.flotation = .91
    }
    s.run(hz,hz)
    assert.deepEqual(s.heard.map(v=>v.x),[0,1,2])
    if (fieldTake('craftHullA')) assert.equal(new Set(s.heard.map(v=>v.clip)).size,3)
    const a = s.boats[0]
    a.grounded = false
    s.run(hz,hz)
    a.flotation = 1
    s.run(1,hz)
    a.grounded = true
    s.run(1,hz)
    assert.equal(s.heard.length,3)
    a.grounded = false
    s.run(hz,hz)
    assert.equal(s.heard.length,4)
    assert.ok(s.heard[3].level < s.heard[0].level)
    s.foley.dispose()
  }
})

test('a mute or interruption during a rising load cannot replay a delayed pull', () => {
  for (const action of ['mute','interrupt']) {
    const s = replay()
    s.boats[0].tension = .44
    s.run(2)
    if (action === 'mute') s.controls.muted = true
    else s.foley.interrupt()
    s.run(2)
    s.controls.muted = false
    s.run(60)
    assert.equal(s.heard.length,0)
    s.foley.dispose()
  }
})
