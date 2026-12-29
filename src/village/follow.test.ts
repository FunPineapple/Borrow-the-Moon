import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import { STEP, type Context } from '../api'
import { beginScratch, callPip, lingerWithPip } from '../interaction/whistle'
import { opening, SCRATCH_AT } from '../story/state'
import { emptyFollow, followKeeper, readFollow } from './follow'
import { homecoming } from './homecoming'
import { reunion } from './reunion'

test('a change of tide finishes the current bootfall on every tread and flag',()=>{
  for(let stop=1;stop<=16;stop++){
    const {follow:f,previous,step}=followKeeper()
    step(STEP,true)
    assert.ok(f.active&&f.stride===0)
    for(let i=0;i<355&&f.stride<stop-.55;i++)step(STEP,true)
    assert.ok(f.stride>stop-1&&f.stride<stop)
    for(let i=0;i<24&&!f.pivot&&!f.homeTurn;i++){
      step(STEP,false)
      assert.ok(f.stride>=previous.stride&&f.stride<=stop)
    }
    assert.equal(f.stride,stop)
    assert.ok(f.direction===-1 && (stop===1?f.homeTurn&&!f.pivot:f.pivot&&!f.homeTurn))
    for(let i=0;i<470&&f.active;i++){
      step(STEP,false)
      assert.ok(f.stride<=previous.stride&&previous.stride-f.stride<.056)
      if(f.pivot)assert.ok(Number.isInteger(f.stride)&&!f.moving)
    }
    assert.ok(!f.active&&previous.homeTurn&&previous.stride===0)
  }
})

test('adjacent full turns share their plant, and the last turn commits to the backward join',()=>{
  const {follow,previous:previousFollow,step}=followKeeper()
  const walk={follow,previousFollow},sample=emptyFollow()
  step(STEP,true)
  for(let tread=1;tread<=16;tread++){
    const ticks=tread<=8?22:tread===16?18:23
    for(let i=0;i<ticks;i++){
      step(STEP,true)
      assert.ok(follow.moving&&Math.abs(follow.stride-previousFollow.stride-1/ticks)<1e-8)
    }
    assert.equal(follow.stride,tread)
  }
  step(STEP,true)
  assert.ok(!follow.moving&&follow.active)
  for(let i=0;i<84;i++){
    step(STEP,i>0)
    readFollow(walk,sample,.5)
    assert.ok(sample.pivot&&sample.stride===16&&sample.direction===(i<42?-1:1))
    assert.ok(Math.abs(sample.turn-(i%42+.5)/42)<1e-8)
  }
  let committed=false,ticks=0
  while(follow.active&&ticks<490){
    step(STEP,committed)
    ticks++
    if(follow.homeTurn){
      committed=true
      assert.equal(follow.direction,-1)
      if(follow.pivot)assert.equal(follow.stride,1)
      else assert.ok(follow.stride<1&&follow.moving)
    }
  }
  assert.ok(committed&&!follow.active&&previousFollow.stride===0)
  assert.equal(ticks,355+42*2+1)
  step(STEP,true)
  assert.ok(follow.active&&!follow.stride&&!follow.homeTurn)
})

function visit(){
  const story=opening(),ctx={story,sim:{moon:0,time:80},keeper:{home:true},controls:{reduced:false}} as Context
  story.welcomeAt=story.callAt=70
  const walk=homecoming(ctx),{follow,dash}=walk
  const original=reunion()
  function advance(moon:number,n=1){
    ctx.sim.moon=moon
    for(let i=0;i<n;i++){
      ctx.sim.time+=STEP
      const free=ctx.sim.time-story.callAt-(story.scratch??0)>=3.6-1e-8
      const ready=walk.climb===4&&free&&walk.entry===2.58
      if(ctx.controls.reduced||!ctx.keeper.home)original.reset()
      else original.step(STEP,!moon,ready,!free)
      walk.update(STEP)
      assert.ok(isDeepStrictEqual(original.dash,dash),'Pip keeps his own clock')
      if(follow.active||walk.previousFollow.active||dash.active||walk.previousDash.active){
        assert.ok(walk.climb===4&&walk.apron===1)
        assert.ok(walk.hand===0&&walk.previousHand===0)
      }
    }
  }
  return {ctx,story,walk,follow,dash,advance}
}

test('Pip can wait on four without an absent hand, even on a new whistle',()=>{
  for(const action of ['tap','hold','released']){
    const {ctx,story,walk,follow,dash,advance}=visit()
    advance(0,900)
    assert.ok(dash.pat===1&&follow.stride===16)
    const earlier=action==='released'?beginScratch(ctx):null
    for(let n=0;n<450&&dash.active;n++){
      if(earlier)assert.ok(lingerWithPip(ctx,earlier))
      advance(1)
    }
    assert.ok(!dash.active&&follow.active)
    if(action==='tap')assert.ok(callPip(ctx))
    const held=action==='hold'?beginScratch(ctx):null
    if(action==='hold')assert.ok(held)
    if(action==='released')assert.ok(earlier&&story.scratch)
    let pressure=0
    for(let n=0;n<350;n++){
      if(held)assert.ok(lingerWithPip(ctx,held))
      advance(1)
      assert.equal(walk.remoteCall,story.callAt)
      pressure=Math.max(pressure,walk.hand)
    }
    assert.equal(pressure,held?SCRATCH_AT:0)
    assert.ok(!follow.active)
    advance(1,430)
    assert.equal(walk.climb+walk.apron,0)
  }
})

test('reducing motion, restarting or leaving clears both keeper samples, even in a turn',()=>{
  for(const end of ['reduced','reset','away']){
    const {ctx,walk,follow,advance}=visit()
    advance(0,900)
    advance(1,17)
    assert.ok(follow.pivot)
    if(end==='reset')walk.reset()
    else{
      if(end==='away')ctx.keeper.home=false
      else ctx.controls.reduced=true
      advance(1)
    }
    assert.ok(isDeepStrictEqual(emptyFollow(),follow))
    assert.ok(isDeepStrictEqual(emptyFollow(),walk.previousFollow))
    assert.equal(walk.climb+walk.apron+walk.hand,0)
  }
})
