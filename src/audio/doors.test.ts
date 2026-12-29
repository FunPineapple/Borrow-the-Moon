import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import type { Context } from '../api'
import { createFollow } from '../keeper/follow'
import { homecoming } from '../village/homecoming'
import { knockDoor, resetAddress } from '../terrain/address'
import { opening } from '../story/state'
import { doorSounds, stairContact } from './doors'

function street(low=false) {
  function clip(_channels: number, n: number, rate: number) {
    const data = new Float32Array(n)
    return {duration:n/rate,getChannelData:()=>data} as unknown as AudioBuffer
  }
  const ac = {createBuffer:clip} as unknown as BaseAudioContext
  const ctx = {sim:{time:0,moon:1},keeper:{x:14,z:-69,home:false},story:opening(),quality:low?'low':'high',
    controls:{muted:false},scene:{userData:{}}} as unknown as Context
  const walk = ctx.scene.userData.entrance = homecoming(ctx)
  const events: number[][] = []
  const treads: number[] = []
  const steps = {left:clip(1,270,1000),sole:clip(1,270,1000)}
  const boots: {left:boolean,time:number,at:Vector3,volume:number}[] = []
  const expected: {left:boolean,time:number,at:Vector3}[] = []
  const pose = createFollow(low), point = new Vector3()
  const live = new Map<AudioBufferSourceNode,number>()
  let stops = 0
  const bank = doorSounds(ctx,ac,clip(1,512,22050),steps,(b,x,z,v,pitch,delay,floor,height)=>{
      assert(Number.isFinite(v*pitch*x*z) && v>0)
      events.push([Math.round(b.duration*1e3),Math.round(ctx.sim.time*60)])
      if(height === undefined || b.duration !== .27) return
      treads.push(Math.round((height - 2.09) / .1625))
      assert.ok(delay === 0 && floor === 0)
      boots.push({left:b===steps.left,time:ctx.sim.time,at:new Vector3(x,height,z),volume:v})
      const source = new EventTarget() as AudioBufferSourceNode
      live.set(source,ctx.sim.time+b.duration/pitch)
      source.stop = () => { if (live.delete(source)) stops++ }
      return {source}
    })
  function tick(n:number,stride=1) {
    for(let j=1;j<=n;j++) {
      ctx.sim.time+=1/60
      for (const [source,end] of live) if (end <= ctx.sim.time) {
        live.delete(source)
        source.dispatchEvent(new Event('ended'))
      }
      walk.update(1/60)
      const {follow:f, previousFollow:a} = walk
      const target = Math.round(f.stride)
      const planted = f.moving && Math.abs(target-f.stride)<.09 && Math.abs(target-a.stride)>=.09
      // Halfway and at the end of a turn the previous support foot
      // has just relinquished the weight. Use the now planted shoe.
      const turn = f.pivot ? Math.round(f.turn*42) : 0
      if (planted || turn===21 || turn===42) {
        const left = pose.pose(f.pivot ? a : f,point).support > 0
        const at = pose.pose(f,point).shoes[left ? 0 : 1].clone()
        at.y -= .080
        expected.push({left,time:ctx.sim.time,at})
      }
      if(j%stride===0 || j===n) bank.update()
    }
  }
  function knock(n:12|13|14){knockDoor(ctx,n);bank.update()}
  function checkUpper(stride:number) {
    const heard = boots.slice(8,-8)
    assert.equal(heard.length,expected.length)
    heard.forEach(({left,time,at,volume},i) => {
      const hit = expected[i]
      assert.equal(left,hit.left)
      assert.ok(time >= hit.time && time-hit.time < stride/60, 'late boot '+i)
      assert.ok(at.distanceTo(hit.at)<1e-6, 'wrong stone '+i)
      assert.ok(volume<=.075)
    })
    return heard
  }
  function reach(n:number) {
    ctx.keeper.home = true
    ctx.sim.moon = 0
    for (let i=0; i<990 && walk.follow.stride<n; i++) tick(1)
    assert.ok(walk.follow.stride>=n)
  }
  return {ctx,tick,knock,bank,events,treads,walk,checkUpper,reach,get stops(){return stops}}
}

test('the two rings and the distant answer stay in time across sparse renders and replay',()=>{
  for(const stride of [1,2,3,6]) {
    const {ctx,knock,tick,bank,events}=street()
    knock(12)
    tick(78,stride)
    knock(14)
    tick(120,stride)
    assert.deepEqual(events.map(([n])=>n),[191,481,191,481,403,403])
    events.forEach(([,t],i)=>assert(Math.abs(t-[0,14,78,92,129,147][i])<stride))
    resetAddress(ctx.sim)
    ctx.sim.time=0
    bank.interrupt()
    events.length=0
    knock(14)
    tick(120,stride)
    assert.deepEqual(events.map(([n])=>n),[191,481])
  }
})
test('the home pull strikes once per lift without calling back across the bay', () => {
  for (const stride of [1, 3, 6]) {
    const {ctx, knock, tick, events, bank} = street()
    ctx.keeper.home = true
    knock(13)
    tick(38, stride)
    knock(13)
    tick(1)
    knock(13)
    tick(120, stride)
    assert.deepEqual(events.map(([n]) => n), [191,481,191,481])
    events.forEach(([,t], i) => assert(Math.abs(t - [0,14,39,53][i]) < stride))
    knock(13)
    tick(5)
    bank.interrupt()
    tick(120)
    assert.equal(events.length, 5)
    resetAddress(ctx.sim)
    ctx.sim.time = 0
    bank.interrupt()
    knock(13)
    tick(90)
    assert.deepEqual(events.slice(5), [[191,0],[481,14]])
  }
})
test('mute and interruption cancel the rest of an exchange',()=>{
  for(const mute of [false,true]) {
    const {knock,tick,ctx,events,bank}=street()
    knock(14)
    tick(44)
    knock(12)
    tick(24)
    if(mute)ctx.controls.muted=true
    else bank.interrupt()
    tick(2)
    ctx.controls.muted=false
    tick(100)
    assert.deepEqual(events.map(([n])=>n),[191,481,191,481])
    events.length=0
    knock(12)
    tick(90)
    assert.deepEqual(events.map(([n])=>n),[191,481,403,403])
  }
})
test('a moving door, the two steps outside and the answering boot have distinct contacts',()=>{
  const {ctx,tick,events}=street()
  ctx.keeper.home=true
  ctx.sim.moon=0
  tick(284,4)
  assert.deepEqual(events.map(([n])=>n),[676,270,270,270])
  ctx.sim.moon=1
  tick(315,4)
  assert.deepEqual(events.slice(4).map(([n])=>n),[676,270,512])
  events.length=0
  ctx.controls.reduced=true
  ctx.sim.moon=0
  tick(315)
  assert.equal(events.length,0)
})

test('both boots follow the planted shoes and wait quietly at the door', () => {
  for (const low of [false,true]) for (const stride of [1, 2, 3, 4, 6]) {
    const {ctx, tick, treads, events, walk, checkUpper} = street(low)
    ctx.keeper.home = true
    ctx.sim.moon = 0
    tick(970, stride)
    assert.equal(walk.climb, 4)
    assert.equal(walk.follow.stride,16)
    assert.equal(treads.length,24)
    assert.deepEqual(treads.slice(0,8), [1,1,2,2,3,3,4,4])
    const count = events.length
    tick(200, stride)
    assert.equal(events.length, count)
    ctx.sim.moon = 1
    tick(180, stride)
    assert.ok(walk.dash.active && walk.dash.stride > 0 && walk.dash.stride < 16)
    assert.equal(walk.climb, 4)
    tick(660, stride)
    assert.deepEqual(treads.slice(-8), [3,3,2,2,1,1,0,0])
    assert.equal(walk.apron, 0)
    const contacts = checkUpper(stride)
    assert.equal(contacts.length,36)
    assert.ok(contacts.slice(0,16).some(c=>c.volume<.031),'make room for the stroke')
    assert.ok(contacts.slice(0,10).some(c=>c.volume<.05),'make room for claws')
  }
})

test('turns include the short first retreat and a change of mind during the pivot', () => {
  for (const n of [.28,4.38,10.38,15.38]) {
    const {ctx,reach,tick,checkUpper,walk} = street()
    reach(n)
    ctx.sim.moon = 1
    if (n===4.38) {
      tick(30,6)
      assert.ok(walk.follow.pivot)
      ctx.sim.moon = 0
      tick(520,6)
      ctx.sim.moon = 1
    }
    tick(900,6)
    assert.equal(walk.apron,0)
    const contacts = checkUpper(6)
    if (n<1) assert.equal(contacts.length,2)
  }
})

test('a cut drops the suspended swing and silences only the active upper boot', () => {
  for (const mode of ['mute','interrupt','rewind','gap'] as const) {
    const s = street()
    s.reach(.55)
    if (mode==='mute') { s.ctx.controls.muted=true; s.tick(1); s.ctx.controls.muted=false }
    if (mode==='interrupt') s.bank.interrupt()
    if (mode==='rewind') { s.ctx.sim.time-=.5; s.bank.update() }
    if (mode==='gap') s.tick(14,14)
    s.reach(1.5)
    assert.equal(s.treads.length,8,mode)
    s.reach(1.95)
    assert.equal(s.treads.length,9,mode)
    if (mode==='mute') s.ctx.controls.muted=true
    if (mode==='interrupt') s.bank.interrupt()
    if (mode==='rewind') s.ctx.keeper.home=false
    if (mode==='gap') s.ctx.controls.reduced=true
    s.tick(2)
    assert.equal(s.stops,1,mode)
    assert.equal(s.treads.length,9,mode)
  }
})

test('mute and a mid-stair greeting do not queue steps on the quay', () => {
  const {ctx, tick, treads, walk, bank} = street()
  ctx.keeper.home = true
  ctx.sim.moon = 0
  ctx.controls.muted = true
  tick(348, 2)
  assert.ok(walk.climb > 1 && walk.climb < 3)
  bank.interrupt()
  ctx.controls.muted = false
  ctx.story!.callAt = ctx.sim.time
  tick(120)
  assert.equal(walk.apron, 1)
  assert.ok(!treads.includes(0))
  const before = treads.length
  tick(60)
  assert.equal(treads.length, before)
  ctx.sim.moon = 1
  tick(420)
  assert.equal(treads.filter(n => n === 0).length, 2)
})

test('a bounding pair of paws lands once per tread in each direction', () => {
  const bound = stairContact('paw')
  const landings: number[] = []
  for (let i = 1; i <= 80; i++) {
    const v = (k: number) => 4 - Math.abs(k - 40) / 10
    const at = bound(v(i - 1), v(i))
    if (at) landings.push(at.level)
  }
  assert.deepEqual(landings, [1,2,3,4,3,2,1,0])
})
