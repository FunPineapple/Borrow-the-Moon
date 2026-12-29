import assert from 'node:assert/strict'
import test from 'node:test'
import { fieldTake } from './field'
import { initialFoley } from './layers'
import { recorder } from './materials'
import { instruments } from './stations'

function fixture() {
  let draws = 0, allocated = 0
  function seed() { return (++draws * .173) % 1 }
  const ac = {
    createBuffer(_channels:number, n:number, rate:number) {
      allocated++
      const data = new Float32Array(n)
      return {duration:n/rate, sampleRate:rate, getChannelData:() => data}
    },
  } as unknown as BaseAudioContext
  const noise = ac.createBuffer(1,3072,22050)
  const white = noise.getChannelData(0)
  for (let i=0;i<white.length;i++) white[i] = Math.cos(i*i)
  const bell = ac.createBuffer(1,7.2 * 22050,22050)
  bell.getChannelData(0).fill(.237)
  const heard: {clip:AudioBuffer, ms:number, gain:number, delay:number, pitch:number}[] = []
  const fire = instruments(recorder(ac,noise,seed),bell,(clip,_x,_z,gain,pitch,delay=0) => {
    heard.push({clip,ms:Math.round(clip.duration*1000),gain,delay,pitch})
  },seed)
  return {fire,heard,bell,get draws() {return draws},get allocated() {return allocated}}
}

test('red messenger and belfry each take up once, with separate release and slip', async () => {
  await initialFoley
  const s = fixture()
  s.fire('lanyard',0)
  s.fire('catch',0)
  s.fire('pull',0,false)
  s.fire('pull',0,true)
  s.fire('pull',0,false)
  s.fire('bell',0)
  assert.deepEqual(s.heard.map(h=>h.ms),[250,94,94,250,250,250,7200])
  assert.deepEqual(s.heard.map(h=>h.delay),[0,0,.045,0,0,0,.018])
  assert.ok(s.heard[4].gain < .5*s.heard[3].gain)
  assert.equal(s.heard[6].clip,s.bell)
  assert.equal(s.heard[6].pitch,1)
  assert.equal(s.heard[6].gain,.316)
  assert.ok(s.bell.getChannelData(0).every(x=>x===Math.fround(.237)))
  if (fieldTake('handRed')) assert.equal(new Set(s.heard.slice(0,6).map(h=>h.clip)).size,6)
})

test('a long lens turn reuses its bearings and leaves the next voice on its original random draw', async () => {
  await initialFoley
  const s = fixture()
  assert.equal(s.draws,80)
  for (let i=0;i<30;i++) s.fire('detent',0)
  const buffers = s.allocated
  for (let i=0;i<30;i++) s.fire('detent',0)
  assert.equal(s.allocated,buffers)
  assert.equal(s.draws,140)
  if (fieldTake('handTickA')) {
    assert.equal(new Set(s.heard.map(h=>h.clip)).size,4)
    for (let i=1;i<s.heard.length;i++) assert.notEqual(s.heard[i].clip,s.heard[i-1].clip)
  }
  s.fire('lock',0)
  s.fire('detent',1,true)
  s.fire('detent',1,false)
  s.fire('pilot',2)
  s.fire('lock',1)
  assert.deepEqual(s.heard.slice(-5).map(h=>h.ms),[470,94,94,307,470])
  assert.equal(s.heard.at(-2)!.delay,.18)
  if (fieldTake('handOpen')) assert.equal(new Set(s.heard.slice(-5).map(h=>h.clip)).size,5)
  assert.equal(s.draws,142)
})

test('a hand contact keeps a clean start and tail across recording delivery', async () => {
  const s = fixture()
  s.fire('lanyard',0)
  const before = s.heard[0].clip.getChannelData(0).slice()
  await initialFoley
  s.fire('lanyard',0)
  s.fire('pull',0,true)
  s.fire('lock',0)
  s.fire('pilot',2)
  assert.deepEqual(s.heard[0].clip.getChannelData(0),before)
  for (const {clip} of s.heard) {
    const p=clip.getChannelData(0)
    assert.ok(p.every(v=>Math.abs(v)<=1))
    assert.ok(p.subarray(0,2205).some(v=>Math.abs(v)>.025))
    assert.ok(Math.abs(p[0])<.001 && Math.abs(p[p.length-1])<.001)
  }
})
