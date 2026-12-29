import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { opening } from '../story/state'
import { reunion, runPoint } from '../village/reunion'
import { createRescue } from './rescue'
import { pawContacts } from './paws'
import { initialFoley } from './layers'

test('late paw recordings replace only future steps and the cache stays bounded across turns', () => {
  let available = false, reads = 0, built = 0
  const ac = {createBuffer(_channels:number, size:number, sampleRate:number) {
    const data = new Float32Array(size)
    return {sampleRate,duration:size/sampleRate,getChannelData:() => data}
  }} as unknown as BaseAudioContext
  const pads = {dry:ac.createBuffer(1,3528,22050),wet:ac.createBuffer(1,3528,22050)}
  for (const pad of Object.values(pads)) {
    pad.getChannelData(0)[84] = .8
    pad.getChannelData(0)[860] = .7
  }
  const field = new Float32Array(2500)
  field[48] = 1
  field[49] = -1
  const take = pawContacts(ac,pads,clip => { built++; return clip },() => {
    reads++
    return available ? field : undefined
  })
  assert.equal(reads,0)
  const first = take(1)
  assert.equal(first,pads.dry)
  assert.equal(take(1,true),pads.wet)
  assert.equal(built,0)
  available = true
  const recorded = take(1)
  assert.notEqual(recorded,first)
  assert.ok(recorded.getChannelData(0)[48] > .6)
  assert.equal(first.getChannelData(0)[48],0)
  assert.deepEqual(recorded.getChannelData(0).subarray(0,field.length),field)
  const wet = take(1,true)
  assert.notEqual(wet,recorded)
  assert.ok(wet.getChannelData(0)[91] > .08)
  assert.equal(wet.getChannelData(0)[936],0,'the old second strike cannot play over the recording')
  assert.notEqual(take(9),recorded)
  assert.notEqual(take(9,true),wet)
  for (let i = 0; i < 64; i++) {
    const clip = take(i,i>=32)
    assert.equal(clip.duration,.16)
    assert.equal(clip.sampleRate,24000)
    assert.equal(clip,take(i+64,i>=32))
  }
  const spikes = recorded.getChannelData(0)
  assert.ok(spikes.every(x => Math.abs(x) <= 1))
  assert.equal(spikes[0],0)
  assert.equal(spikes.at(-1),0)
  assert.equal(built,16)
  const fetched = reads
  assert.equal(take(1),recorded)
  assert.equal(reads,fetched)
})

function steps(road = false, distance = 1, texture = false) {
  const walk = reunion(), {dash} = walk
  const story = opening()
  story.rescued = story.secured = true
  const dog = {cycle:0, speed:0, jump:0, shake:0}
  const ctx = {story, keeper:{speed:0, stride:0}, controls:{muted:false, reduced:false},
    sim:{time:0, moon:0, sample:() => ({depth:0, wetness:dog.cycle > 6*Math.PI ? .7 : 0})},
    scene:{userData:{entrance:{climb:4, dash}, terrier:{b:dog}}}} as unknown as Context
  const heard: {time:number, point:Vector3, clip:AudioBuffer, first:number, second:number, claw:number}[] = []
  const ends = new Map<() => void, number>()
  const point = new Vector3(), expected: number[] = []
  let draws = 0, frame = 0, stops = 0
  function buffer(_channels:number, length:number, sampleRate:number) {
    const data = new Float32Array(length)
    return {sampleRate, duration:length/sampleRate, getChannelData:() => data} as unknown as AudioBuffer
  }
  const link = {connect(next:AudioNode) { return next }, disconnect() {}}
  function pressure() {
    return {value:0, second:-1, claw:-1, setTargetAtTime(v:number, start:number, decay:number) {
      assert.ok(this.second === -1 && start > frame*STEP && start + 4*decay < frame*STEP+.036)
      if (start < frame*STEP+.008) {
        assert.ok(this.claw === -1 && v > 0 && v < this.value)
        this.claw = v
        return
      }
      this.second = v
    }}
  }
  let amp = pressure()
  const ac = {
    get currentTime() { return frame * STEP },
    createBuffer:buffer,
    createGain:() => ({...link, gain:amp=pressure()}),
    createStereoPanner:() => ({...link, pan:{value:0}}),
    createBufferSource:() => ({
      ...link, buffer:undefined as AudioBuffer | undefined, playbackRate:{value:1}, onended() {},
      start(at:number) {
        assert.ok(this.buffer && at === frame * STEP)
        heard.push({time:frame, point:point.clone(), clip:this.buffer, first:amp.value, second:amp.second, claw:amp.claw})
        ends.set(this.onended, at + this.buffer.duration / this.playbackRate.value)
      },
      stop() { stops++; ends.delete(this.onended); this.onended() },
    }),
  } as unknown as BaseAudioContext
  const air = buffer(1, texture ? 22050 : 512, 22050)
  if (texture) {
    const data = air.getChannelData(0)
    let state = 17
    for (let i = 0; i < data.length; i++)
      data[i] = (state = (Math.imul(state,1664525) + 1013904223) >>> 0) / 2147483648 - 1
  }
  const bank = createRescue(ctx, ac, link as unknown as AudioNode, air,
    (x,z,y) => { assert.ok(road || y); point.set(x,y??0,z); return {pan:0,gain:distance} },
    () => { const i = draws++; return road ? i%7/7 : .5 })
  const setupDraws = draws
  draws = 0
  function tick(count:number, draw=1) {
    for (let i=1; i<=count; i++) {
      frame++
      ctx.sim.time += STEP
      for (const [end,at] of ends) if (at <= ac.currentTime) { ends.delete(end); end() }
      const before = dash.stride
      if (!road) walk.step(STEP, ctx.sim.moon === 0, true, false)
      // Both .73 of 16 ticks and .80 of 14 land on tick twelve.
      if (Number.isInteger(before) && before !== dash.stride) expected.push(frame+11)
      if (i%draw === 0 || i===count) bank.update(STEP*draw)
    }
    if (!road) assert.equal(draws,0)
  }
  function check(n:number, draw:number) {
    const feet = heard.filter(h => Math.round(h.clip.duration*1000) === 160)
    assert.equal(feet.length,n*2)
    assert.equal(heard.length - feet.length, n === 16 ? 1 : 0)
    assert.equal(expected.length,n*2)
    feet.forEach(({time, point, clip, first, second},i) => {
      const target = i < n ? i+1 : 2*n-1-i
      runPoint(target, pointTarget)
      assert.ok(point.distanceTo(pointTarget) < 1e-6, 'position on stride '+target)
      assert.ok(time >= expected[i] && time-expected[i] < draw, 'timing on stride '+target)
      assert.equal(Math.round(clip.duration*1000),160)
      if (clip.sampleRate === 24000 && i && feet[i-1].clip.sampleRate === 24000)
        assert.notEqual(clip,feet[i-1].clip,'two consecutive bounds repeat a recording')
      const weight = target === 16 ? .023 : (i < n ? .027 : .031) + .002*(target%3)
      const limit = weight * (clip.sampleRate === 24000 ? 1.82 : 1)
      assert.ok(first>0 && first<=limit && second>0 && second<=limit)
    })
    if (n===16) {
      assert.ok(feet[0].claw < 0 && feet[5].claw > 0)
      assert.ok(feet.slice(8,24).every(x => x.claw < 0))
      assert.ok(feet[11].second > feet[11].first && feet[19].first > feet[19].second)
      assert.equal(heard[16].second,-1)
    }
  }
  const pointTarget = new Vector3()
  return {ctx, dog, dash, bank, heard, tick, check, setupDraws, get stops() { return stops }, get draws() { return draws }}
}

test('even distant collar strikes keep their starts and draw order while the two diagonals trade weight', () => {
  for (const boot of [0, Math.PI/2]) {
    // Just over the original .009 admission level for a .021 tag.
    const s = steps(true, .43)
    s.dog.speed = 2.75
    s.ctx.keeper.speed = 1
    s.ctx.keeper.stride = boot
    for (let i=1; i<=12; i++) {
      s.dog.cycle = (i+.1)*Math.PI
      s.tick(12)
    }
    const tags = s.heard.filter(h => Math.round(h.clip.duration*1000) === 220)
    const feet = s.heard.filter(h => Math.round(h.clip.duration*1000) === 160)
    assert.equal(s.draws,15)
    assert.equal(feet.length,12)
    const recorded = feet.filter(h => h.clip.sampleRate === 24000)
    const fallback = feet.filter(h => h.clip.sampleRate === 22050)
    assert.equal(recorded.length + fallback.length, 12)
    if (recorded.length === 12) assert.ok(new Set(recorded.map(h => h.clip)).size >= 8)
    if (!recorded.length) assert.equal(new Set(fallback.map(h => h.clip)).size,2)
    assert.deepEqual(tags.map(h => h.time),[37,85,133])
    assert.equal(new Set(tags.map(h => h.first)).size,3)
    assert.ok(tags.every(h => h.first>0 && h.first<=.021*.43 && h.second>0 && h.second<=.021*.43))
    const initial = .028 * (feet[0].clip.sampleRate === 24000 ? 1.82 : 1) * .43
    assert.equal(feet[0].first,initial*(boot ? 1 : .63))
    assert.equal(feet[0].second,initial*.48)
  }
})

test('a muted stretch of causeway cannot queue or shift the next planted pair', () => {
  const s = steps(true,1,true)
  s.dog.speed = 1.4
  s.dog.cycle = Math.PI * 7.1
  s.tick(12)
  assert.equal(s.heard.length,1)
  s.ctx.controls.muted = true
  s.dog.cycle = Math.PI * 14.1
  s.tick(60)
  s.ctx.controls.muted = false
  s.tick(12)
  assert.equal(s.heard.length,1)
  assert.equal(s.draws,1)
  s.dog.cycle = Math.PI * 15.1
  s.tick(12)
  assert.equal(s.heard.length,2)
  assert.equal(s.draws,2)
  const reference = steps(true,1,true)
  reference.dog.speed = 1.4
  reference.dog.cycle = Math.PI * 15.1
  reference.tick(12)
  assert.deepEqual(s.heard[1].clip.getChannelData(0),reference.heard[0].clip.getChannelData(0))
})

test('the boat greeting, jump, landing and shake keep their original envelopes', () => {
  const s = steps(true), story = s.ctx.story!
  story.secured = story.rescued = false
  s.bank.reset()
  story.stop = 'skiff'
  s.tick(60)
  story.secured = true
  s.tick(60)
  s.dog.jump = .5
  s.tick(40)
  story.rescued = true
  s.tick(20)
  s.dog.shake = .5
  s.tick(1)
  assert.deepEqual(s.heard.map(h => Math.round(h.clip.duration*1000)),[220,460,370,220,160,220,860])
  assert.ok(s.heard.every(h => h.second === -1))
  assert.equal(s.draws,1)
})

function rms(clip:AudioBuffer, start:number, end:number, edge=false) {
  const data = clip.getChannelData(0)
  const a = Math.floor(clip.sampleRate * start), b = Math.floor(clip.sampleRate * end)
  let sum = 0
  for (let i=a; i<b; i++) sum += (data[i] - (edge ? data[i-1] : 0)) ** 2
  return Math.sqrt(sum/(b-a))
}

test('each recorded bound has a single early landing at the moving dog, with no second beat', async () => {
  await initialFoley
  const s = steps(true,1,true)
  const pet = s.ctx.story!.pet
  s.dog.speed = 2.3
  const visits = new Set<AudioBuffer>()
  for (let i=1; i<=30; i++) {
    pet.x = i*.11
    pet.z = -32-i*.31
    s.dog.cycle = (i+.1)*Math.PI
    s.tick(11)
    const contacts = s.heard.filter(h => h.clip.duration === .16)
    assert.equal(contacts.length,i)
    const hit = contacts[i-1]
    assert.equal(hit.time,1+(i-1)*11)
    assert.equal(hit.point.x,pet.x)
    assert.equal(hit.point.z,pet.z)
    const pad = hit.clip
    visits.add(pad)
    assert.equal(pad.sampleRate,24000)
    const start = rms(pad,0,.032)
    assert.ok(start>.05 && start<.4)
    // A claw can slip briefly after contact, never another full pad
    // strike half way to the following foot.
    for (let ms=72; ms<160; ms+=8)
      assert.ok(rms(pad,ms/1000,(ms+8)/1000)<start*.25,'late impact at '+ms+' ms')
    assert.ok(pad.getChannelData(0).every(x=>Math.abs(x)<=1))
  }
  assert.ok(visits.size>=8)
})

test('the shake settles to light spray by the time the torso stops', () => {
  const s = steps(true,1,true)
  assert.equal(s.setupDraws,107, 'keep the same noise sequence for the next voice')
  s.ctx.story!.rescued = false
  s.bank.reset()
  s.ctx.story!.rescued = true
  s.tick(12)
  s.dog.shake = .05
  s.tick(1)
  const shake = s.heard.at(-1)!.clip
  assert.equal(Math.round(shake.duration*1000),860)
  const turn = rms(shake,.1,.32), drops = rms(shake,.49,.64)
  assert.ok(drops > .035*turn && drops < .36*turn)
  assert.ok(rms(shake,.75,.84) < .04*turn)
})

test('the dry pad lands without a bright synthetic click and the greeting ends with a softer breath', () => {
  const s = steps(false,1,true)
  s.tick(390)
  const pad = s.heard[0].clip, pat = s.heard[16].clip
  if (pad.sampleRate === 22050) {
    assert.ok(rms(pad,.006,.010,true) < 1.5*rms(pad,.002,.006,true))
    assert.ok(rms(pad,0,.065) > 4*rms(pad,.13,.16))
  } else {
    assert.ok(rms(pad,0,.06) > .03)
    assert.equal(rms(pad,.159,.16),0)
  }
  const coat = rms(pat,0,.09), breath = rms(pat,.21,.32)
  const tail = rms(pat,.45,.48)
  assert.ok(breath > .28*coat && breath < .88*coat && tail < .18*coat,
    'breath '+breath/coat+' and tail '+tail/coat+' relative to first contact')
})

test('one pair per stride both ways, including the landing before a requested turn', () => {
  for (const draw of [1,2,3,4,6]) for (const n of [6,12,16]) {
    const s = steps()
    if (n === 16) s.tick(390,draw)
    else for (let i=0; i<300 && s.dash.stride<n-.6; i+=draw) s.tick(draw,draw)
    s.ctx.sim.moon = 1
    s.tick(390,draw)
    s.check(n,draw)
  }
})

test('one soft contact after a full arrival, with no catch-up after cuts or a call', () => {
  for (const mode of ['arrive','mute','reduced','interrupt','reset','turn','call','gap'] as const) {
    const s = steps()
    for (let i=0; i<340 && !s.dash.touch; i++) s.tick(1)
    assert.ok(s.dash.touch > 0 && s.dash.pat < .2)
    assert.equal(s.heard.length,16)
    if (mode === 'reset' || mode === 'interrupt') s.bank[mode]()
    if (mode === 'call') s.ctx.story!.callAt = s.ctx.sim.time
    if (mode === 'turn') s.ctx.sim.moon = 1
    if (mode === 'mute') s.ctx.controls.muted = true
    if (mode === 'reduced') s.ctx.controls.reduced = true
    if (mode === 'gap') s.tick(16,16)
    else s.tick(2)
    s.ctx.controls.muted = s.ctx.controls.reduced = false
    s.tick(11)
    if (mode === 'arrive') {
      assert.equal(s.heard.length,17)
      const last = s.heard[16]
      assert.equal(Math.round(last.clip.duration*1000),483)
      assert.ok(last.point.z < -77.7 && last.point.y > 4.45 && last.point.y < 4.57)
      assert.equal(s.dash.pat,1)
      const stops = s.stops
      s.bank.interrupt()
      assert.equal(s.stops,stops+1)
    }
    if (mode !== 'turn') s.tick(160)
    assert.equal(s.heard.length,mode === 'arrive' ? 17 : 16,mode)
  }
})

test('a cancelled bound stays quiet, then the next stride can sound', () => {
  for (const mode of ['interrupt','reset','mute','reduced','gap','rewind'] as const) {
    const s = steps()
    for (let i=0; i<60 && s.dash.stride<.55; i++) s.tick(1)
    if (mode === 'gap') s.tick(14,14)
    else if (mode === 'reset' || mode === 'interrupt') s.bank[mode]()
    else {
      s.ctx.controls.muted = mode === 'mute'
      s.ctx.controls.reduced = mode === 'reduced'
      if (mode === 'rewind') s.ctx.sim.time -= .2
      s.bank.update(0)
      s.ctx.controls.muted = s.ctx.controls.reduced = false
    }
    for (let i=0; i<30 && s.dash.stride<1.95; i++) s.tick(1)
    assert.equal(s.heard.length,1,mode)
    const target = new Vector3()
    runPoint(2,target)
    assert.ok(s.heard[0].point.distanceTo(target) < 1e-6)
    s.bank.interrupt()
    assert.equal(s.stops,1)
    s.tick(4)
    assert.equal(s.heard.length,1)
  }
})
