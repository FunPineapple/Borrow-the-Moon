import assert from 'node:assert/strict'
import test from 'node:test'
import type { Context } from '../api'
import { opening } from '../story/state'
import { doorSounds } from './doors'
import { fieldTake } from './field'
import { homeTake, sashLift } from './homeSound'
import { initialFoley } from './layers'
import { recorder } from './materials'

function bench() {
  const ac = {currentTime:0,createBuffer(_:number, length:number, sampleRate:number) {
    const data = new Float32Array(length)
    return {duration:length/sampleRate,sampleRate,getChannelData:()=>data}
  }} as unknown as BaseAudioContext
  const noise = ac.createBuffer(1,512,22050)
  const entrance = {entry:0,open:0}
  const ctx = {camera:{position:{x:14,y:5,z:-70},quaternion:{x:0,y:0,z:0,w:1}},
    sim:{time:0},controls:{muted:false,reduced:false},keeper:{home:true},story:opening(),
    scene:{userData:{entrance}}} as unknown as Context
  const heard: {clip:AudioBuffer,stop?:number,gain:number,pan:number}[] = []
  const bank = doorSounds(ctx,ac,noise,{left:noise,sole:noise},(clip,x,z,level)=>{
    const e:typeof heard[number] = {clip,gain:level,pan:0}
    heard.push(e)
    const source = new EventTarget() as AudioBufferSourceNode
    source.stop = t => { e.stop=t ?? ac.currentTime }
    const envelope = {gain:{value:level,setTargetAtTime(v:number){e.gain=v}}} as unknown as GainNode
    const panner = {pan:{setTargetAtTime(v:number){e.pan=v}}} as unknown as StereoPannerNode
    return {source,envelope,panner}
  })
  function move(target:number) {
    const steps=Math.max(1,Math.ceil(Math.abs(target-entrance.entry)*60))
    const start=entrance.entry
    for (let i=1;i<=steps;i++) {
      entrance.entry=start+(target-start)*i/steps
      entrance.open=Math.max(0,Math.min(1,(entrance.entry-.85)/1.25))
      ctx.sim.time+=1/60
      Object.assign(ac,{currentTime:ctx.sim.time})
      bank.update()
    }
  }
  return {ac,ctx,noise,bank,move,heard,rooms:()=>heard.filter(e=>e.clip.duration>3)}
}

test('the glass, brass and two directions of travel keep distinct physical contacts', async () => {
  await initialFoley
  const {ac,noise} = bench()
  let draws=0
  const record = recorder(ac,noise,()=>{ draws++;return .4 })
  const dry = record(1.18).finish()
  const answer = sashLift(record,dry)
  assert.ok(fieldTake('homeSash'))
  assert.notEqual(answer(),dry)
  assert.equal(answer(),answer())
  assert.equal(answer().duration,dry.duration)
  assert.equal(draws,0)
  for(const [key,ms] of [['homeBolt',557],['homeHinge',676],['homeReturn',676],['homeClose',512]] as const) {
    const clip=homeTake(ac,key)
    assert.ok(clip)
    assert.equal(Math.round(1000*clip.duration),ms)
    const x=clip.getChannelData(0)
    assert.equal(x[0],0)
    assert.equal(x[x.length-1],0)
    assert.ok(x.some(v=>Math.abs(v)>.1))
  }
  assert.notDeepEqual(fieldTake('homeHinge'),fieldTake('homeReturn'))
})

test('the short room sound follows the door gap and listener, once per full opening',async()=>{
  await initialFoley
  const {ctx,bank,move,rooms}=bench()
  move(.9)
  assert.equal(rooms().length,0)
  move(1.95)
  assert.equal(rooms().length,0)
  move(1.97)
  assert.equal(rooms().length,1)
  move(2.1)
  assert.equal(rooms().length,1)
  const room=rooms()[0]
  assert.ok(bank.owns(room.clip))
  const close=room.gain
  assert.ok(room.pan>0 && close>0)
  Object.assign(ctx.camera.position,{x:25,z:-45})
  move(1.9)
  assert.ok(room.pan<0 && room.gain<close*.4)
  move(.91)
  move(2)
  assert.equal(rooms().length,1)
  move(.8)
  assert.ok(room.stop!==undefined)
  move(2.1)
  assert.equal(rooms().length,2)
  assert.equal(rooms()[1].clip,room.clip)
})

test('turning back early arrests the moving leaf before any room sound escapes', async () => {
  await initialFoley
  const {ac,move,heard,rooms}=bench()
  move(1.25)
  assert.equal(heard.length,1)
  const hinge=heard[0]
  move(1.24)
  assert.equal(hinge.gain,0)
  assert.ok(hinge.stop && hinge.stop>ac.currentTime && hinge.stop<ac.currentTime+.06)
  move(.84)
  assert.equal(rooms().length,0)
  assert.equal(Math.round(heard[1].clip.duration*1000),512)
})

test('mute, slow frame, rewind and tab suspension drop a room without restarting it',async()=>{
  await initialFoley
  for (const mode of ['mute','reduced','gap','rewind','suspend']) {
    const {ctx,bank,move,rooms}=bench()
    move(2.1)
    const room=rooms()[0]
    if(mode==='suspend') bank.interrupt()
    else {
      if(mode==='gap') ctx.sim.time+=.31
      if(mode==='rewind') ctx.sim.time-=.18
      if(mode==='mute') ctx.controls.muted=true
      if(mode==='reduced') ctx.controls.reduced=true
      bank.update()
      ctx.controls.muted=ctx.controls.reduced=false
    }
    assert.ok(room.stop!==undefined,mode)
    move(.91)
    move(2.1)
    assert.equal(rooms().length,1,mode)
  }
})
