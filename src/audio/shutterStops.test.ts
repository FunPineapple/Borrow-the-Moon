import assert from 'node:assert/strict'
import test from 'node:test'
import type { Context } from '../api'
import { opening } from '../story/state'
import { doorSounds } from './doors'

function street(rung = false) {
  const story = opening(), position = {x:13,y:4,z:-53}
  story.bell = +rung
  const ctx = {story, sim:{time:0}, controls:{muted:false,reduced:false},
    camera:{position}, scene:{userData:{}}} as unknown as Context
  let buffers = 0, stops = 0
  function createBuffer(_n:number, length:number, hz:number) {
    buffers++
    const data = new Float32Array(length)
    return {duration:length/hz,getChannelData:()=>data} as unknown as AudioBuffer
  }
  const ac = {createBuffer} as unknown as BaseAudioContext
  const noise = createBuffer(1,512,22050)
  const heard:{x:number,time:number,at:number,clip:AudioBuffer}[] = []
  const bank = doorSounds(ctx,ac,noise,{left:noise,sole:noise},(clip,x,z,v,rate,delay,floor,y)=>{
    assert(y && y>6 && v>0 && floor===0 && delay!==undefined && delay>=0)
    const distance = Math.hypot(x-position.x,y-position.y,z-position.z)
    const time = ctx.sim.time
    heard.push({x, time, at:time+delay+.04/rate-distance/343, clip})
    return {source:{stop(){stops++}} as unknown as AudioBufferSourceNode}
  })
  function tick(count:number, stride=1) {
    for (let i=1;i<=count;i++) {
      ctx.sim.time += 1/60
      if (i%stride===0 || i===count) bank.update()
    }
  }
  function pull() { story.bell=1; bank.update() }
  return {ctx,bank,heard,pull,tick,get buffers(){return buffers-1},get stops(){return stops}}
}

test('each shutter meets the wall once, with distance measured from the upstairs window',()=>{
  for (const stride of [1,2,3,6]) {
    const s = street()
    s.pull()
    s.tick(120,stride)
    assert.equal(s.buffers,0)
    s.tick(180,stride)
    s.pull()
    s.tick(300,stride)
    assert.equal(s.buffers,1)
    assert.equal(s.heard.length,2)
    const [left,right] = s.heard
    assert(left.x < 13 && right.x > 13 && left.clip===right.clip)
    assert.equal(Math.round(1000*left.clip.duration),263)
    assert(s.bank.owns(left.clip))
    s.heard.forEach(({time,at},i)=>{
      const target = i ? 3.366 : 2.036
      assert.equal(Math.round(60*time),Math.ceil(target*60/stride)*stride)
      assert(Math.abs(at-target)<(stride===1 ? 1e-6 : stride/60))
    })
  }
})

test('no catch survives a muted or reduced draw, an interruption, a time jump or a restored chapter',()=>{
  for (const mode of ['muted','reduced','suspend','gap'] as const) for (const tick of [0,123]) {
    const s = street()
    s.pull()
    s.tick(tick)
    if (mode==='suspend') s.bank.interrupt()
    else if (mode==='gap') s.tick(14,14)
    else {
      s.ctx.controls[mode]=true
      s.tick(1)
      s.ctx.controls[mode]=false
    }
    s.tick(300)
    assert.equal(s.heard.length,tick ? 1 : 0)
    if (mode!=='suspend') assert.equal(s.stops,tick ? 1 : 0)
  }
  const s = street(true)
  s.tick(300)
  assert.equal(s.buffers,0)
  s.ctx.story!.bell=0
  s.ctx.sim.time=0
  s.bank.interrupt()
  s.pull()
  s.tick(300)
  assert.equal(s.heard.length,2)
})
