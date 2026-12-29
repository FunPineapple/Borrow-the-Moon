import test from 'node:test'
import assert from 'node:assert/strict'
import { STEP, type Context } from '../api'
import { opening } from '../story/state'
import { createFoley } from './foley'

function landing(world:'live'|'capture'|'noAir'='live') {
  const stamp={strike:-1}
  const air={name:'Harbor air',children:[{name:'Quay gulls',userData:stamp}]}
  const s=opening()
  s.bellStruck=false
  const ctx={
    scene:{userData:{},children:world==='capture'?undefined:world==='live'?[air]:[]},
    sim:{tick:60,time:1,gate:0,gateTarget:0,gateVelocity:0},
    controls:{muted:false,reduced:false}, story:s,
    keeper:{stride:0,speed:0,raise:0,home:false},
    camera:{position:{x:21.5,y:4.21,z:-53.66}},
  } as unknown as Context
  const starts:{ms:number,at:number,stopped:boolean}[]=[]
  let controls=0,samples=0,random=0
  function param() { return {value:0,setTargetAtTime(){controls++}} }
  function node() {
    const event={ms:0,at:0,stopped:false}
    return {
      buffer:null as AudioBuffer|null, gain:param(), pan:param(), frequency:param(), Q:param(),
      playbackRate:param(), connect(to:AudioNode){return to}, disconnect(){},
      start(at:number) {
        event.ms=Math.round(this.buffer!.duration*1000)
        event.at=at
        starts.push(event)
      },
      stop(){event.stopped=true},
    }
  }
  const clock={
    currentTime:1,
    createBuffer(_channels:number,n:number,rate:number) {
      const data=new Float32Array(n)
      samples+=n
      return {duration:n/rate,getChannelData:()=>data}
    },
    createBufferSource:node,createGain:node,createStereoPanner:node,createBiquadFilter:node,
  }
  const ac=clock as unknown as BaseAudioContext
  const foley=createFoley(ctx,ac,node() as unknown as AudioNode,ac.createBuffer(1,48000,48000),
    ()=>({pan:.34,gain:1}),()=>{random++;return .43})
  function step(n=1) {
    ctx.sim.tick+=n
    clock.currentTime=ctx.sim.time=ctx.sim.tick*STEP
    foley.update(n*STEP)
  }
  function ring(lag=0) {
    s.bell=1
    s.bellStruck=true
    stamp.strike=ctx.sim.tick-lag
    step(0)
  }
  return {s,ctx,foley,step,ring,starts,clock,cost:()=>({controls,samples,random}),
    birds:()=>starts.filter(e=>e.ms===758||e.ms===996)}
}

test('only clapper contact starts the two departing gulls, once, after the bronze',()=>{
  const p=landing()
  for(const pull of [.13,.47,.12,0]){p.s.pull=pull;p.step()}
  p.s.bell=1
  p.step()
  assert.equal(p.birds().length,0)
  const before=p.cost()
  p.ring(4)
  const after=p.cost()
  assert.equal(before.random,after.random)
  assert.ok(after.samples-before.samples<60000)
  const at=p.clock.currentTime
  assert.equal(p.starts.filter(e=>e.ms===7200&&e.at===at+.018).length,1)
  assert.equal(p.birds().length,2)
  for(const [i,e] of p.birds().entries()) {
    assert.ok(Math.abs(e.at-at+4*STEP-.03-(i?.401:.172))<.00001)
  }
  for(let i=0;i<90;i++) p.step()
  assert.equal(p.birds().length,2)
  assert.ok(p.cost().controls>after.controls)
  p.foley.reset()
  p.step()
  assert.equal(p.birds().length,2)
  p.s.bellStruck=false
  p.s.bell=0
  p.foley.reset()
  p.ring()
  assert.equal(p.birds().length,4)
  assert.equal(p.cost().samples,after.samples)
})

test('a suppressed or stale departure never plays later',()=>{
  const missing=landing('noAir'),late=landing(),capture=landing('capture')
  missing.ring()
  late.ring(13)
  capture.ring()
  assert.equal(missing.birds().length+late.birds().length,0)
  assert.equal(capture.birds().length,2)
  for(const key of ['muted','reduced'] as const) {
    const p=landing(),before=p.cost()
    p.ctx.controls[key]=true
    p.ring()
    p.ctx.controls[key]=false
    p.step()
    assert.equal(p.cost().samples,before.samples)
    assert.equal(p.birds().length,0)
  }
})

test('both scheduled and sounding gulls stop on mute, reduced motion, rewind or interruption',()=>{
  for(const action of ['muted','reduced','rewind','interrupt','reset'] as const) {
    const p=landing()
    p.ring()
    for(let i=0;i<17;i++) p.step()
    assert.equal(p.birds().length,2)
    assert.ok(p.birds().every(e=>!e.stopped))
    if(action==='rewind') p.step(-8)
    else if(action==='interrupt'||action==='reset') p.foley[action]()
    else {p.ctx.controls[action]=true;p.step();p.ctx.controls[action]=false}
    p.step()
    assert.equal(p.birds().length,2)
    assert.ok(p.birds().every(e=>e.stopped))
  }
})
