import assert from 'node:assert/strict'
import test from 'node:test'
import { initialFoley } from './layers'
import { fieldTake } from './field'
import { petGestures } from './pet'

function buffer(_channels:number, length:number, sampleRate:number) {
  const data = new Float32Array(length)
  return {sampleRate,duration:length/sampleRate,getChannelData:() => data} as unknown as AudioBuffer
}
const ac = {createBuffer:buffer} as unknown as BaseAudioContext
const dry = {tags:buffer(1,4851,22050),fleece:buffer(1,18963,22050)}

test('a late collar recording starts at the next movement without replacing a sounding tag', () => {
  let ready = false, reads = 0, built = 0
  const pet = petGestures(ac,dry,clip => { built++; return clip },() => {
    reads++
    if (!ready) return
    const data = new Float32Array(1800)
    data[70] = .75
    return data
  })
  assert.equal(reads,0)
  const early = pet.greet()
  assert.equal(early,dry.tags)
  assert.equal(pet.shake(),dry.fleece)
  assert.equal(pet.stroke(),undefined)
  assert.equal(built,0)
  ready = true
  const loaded = pet.greet()
  assert.notEqual(early,loaded)
  assert.equal(early.getChannelData(0)[70],0)
  assert.equal(loaded.getChannelData(0)[70],.75)
  const shake = pet.shake()
  assert.notEqual(shake,dry.fleece)
  assert.equal(built,2)
  const total = reads
  assert.equal(loaded,pet.greet())
  assert.equal(shake,pet.shake())
  assert.equal(total,reads)
})

function energy(clip:AudioBuffer) {
  let sum = 0
  for (const x of clip.getChannelData(0)) sum += x*x
  return sum/clip.sampleRate
}

test('the collar keeps the three story beats distinct and the road has quieter glancing contacts', async () => {
  await initialFoley
  const pet = petGestures(ac,dry,clip => clip)
  const story = [pet.greet(),pet.leap(),pet.settle()]
  const bright = [0,4,8].map(step => pet.stride(step,.91))
  const soft = [0,4].map(step => pet.stride(step,.25))
  const tags = [...story,...bright,...soft]
  assert.equal(new Set(tags).size,8)
  assert.ok(Math.max(...soft.map(energy)) < Math.min(...story.map(energy)))
  assert.ok(Math.max(...bright.map(energy)) < Math.max(...story.map(energy)))
  for (let i = 0; i < 48; i+=4) {
    assert.equal(pet.stride(i,.91),bright[(i/4)%3])
    assert.equal(pet.stride(i,.25),soft[(i/4)%2])
  }
  const fur = pet.stroke()!
  assert.equal(fur.sampleRate,22050)
  assert.equal(Math.round(fur.duration*1000),483)
  assert.equal(pet.shake().duration,.86)
  for (const clip of [...tags,pet.shake(),fur]) {
    const data = clip.getChannelData(0)
    assert.ok(data.every(x => Math.abs(x) <= 1))
    assert.ok(Math.abs(data[0]) < .001 && Math.abs(data.at(-1)!) < .001)
    assert.ok(energy(clip) > .00001)
    if (clip !== fur) assert.equal(clip.sampleRate,24000)
    if (tags.includes(clip)) {
      assert.equal(clip.duration,.22)
      assert.ok(data.slice(24000*.18).every(x => x === 0))
    }
  }
  assert.deepEqual(pet.shake().getChannelData(0).subarray(0,fieldTake('petShake1')!.length),fieldTake('petShake1'))
})
