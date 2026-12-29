import test from 'node:test'
import assert from 'node:assert/strict'
import { STEP, type Context } from '../api'
import { beginScratch, callPip, lingerWithPip } from '../interaction/whistle'
import { opening, SCRATCH_AT } from '../story/state'
import { homecoming } from './homecoming'

function doors(){
  const story=opening()
  const ctx={story,sim:{moon:0,time:80},keeper:{home:true},controls:{reduced:false}} as Context
  const walk=homecoming(ctx),{dash,previousDash:last}=walk
  story.welcomeAt=story.callAt=70
  function step(moon:number,count=1){
    ctx.sim.moon=moon
    for(let n=0;n<count;n++){
      ctx.sim.time+=STEP
      walk.update(STEP)
      assert.ok(Math.abs(dash.stride-last.stride)<=1/14+1e-8)
      if(dash.pivot)assert.ok(Number.isInteger(dash.stride))
      if(!dash.active)continue
      assert.ok(walk.climb===4 && walk.open===1)
      if(dash.pat>0)assert.ok(dash.sit===1 && dash.meet===1 && dash.stride===16)
      if(dash.direction!==last.direction)assert.ok(Number.isInteger(dash.stride))
    }
  }
  return {ctx,walk,dash,step}
}

test('Pip lands before turning back at every stride, and the keeper waits for him',()=>{
  for(let i=0;i<16;i++){
    const {step,dash,walk}=doors()
    for(let n=0;n<760&&dash.stride<i+.4;n++)step(0)
    assert.ok(dash.stride>=i+.4 && dash.stride<i+.5)
    for(let n=0;n<18&&!dash.pivot;n++)step(1)
    assert.ok(dash.pivot && dash.stride===i+1 && dash.direction===-1)
    step(1,760)
    assert.ok(!dash.active && !walk.climb && !walk.apron && !walk.open)
  }
})

test('rapid reversals near the door cannot bring the moving leaf across the dog',()=>{
  const {step,dash,walk}=doors()
  step(0,620)
  for(let i=0;i<30;i++){
    step(1,12+(i*19)%49)
    step(0,7+(i*11)%37)
  }
  step(0,850)
  assert.equal(dash.pat,1)
  step(1,830)
  assert.ok(!walk.climb && !walk.apron && !dash.active)
  step(0,820)
  assert.equal(dash.pat,1)
})

test('only a continuing hold lets the keeper take over the stroke after the return',()=>{
  for(const hold of [false,true]){
    const {step,walk,dash,ctx}=doors()
    step(0,730)
    assert.equal(dash.pat,1)
    const finger=hold?beginScratch(ctx):null
    if(!hold)assert.ok(callPip(ctx))
    let pressure=0
    for(let i=0;i<600;i++){
      if(finger)assert.ok(lingerWithPip(ctx,finger))
      step(1)
      if(dash.active)assert.equal(walk.hand,0)
      if(walk.hand>0)assert.ok(walk.climb===4)
      assert.ok(Math.abs(walk.hand-walk.previousHand)<.018)
      pressure=Math.max(pressure,walk.hand)
    }
    assert.equal(pressure,hold?SCRATCH_AT:0)
    step(1,430)
    assert.equal(walk.climb+walk.apron,0)
  }
})

test('reduced motion and a restart retire the run and its interpolation immediately',()=>{
  for(const tick of [475,605,770]){
    const {step,dash,walk,ctx}=doors()
    step(0,tick)
    assert.ok(dash.active)
    ctx.controls.reduced=true
    step(0)
    assert.ok(!dash.active && !walk.previousDash.active && !walk.climb)
    ctx.controls.reduced=false
    step(0,580)
    assert.ok(!dash.active)
    walk.reset()
    step(0,830)
    assert.equal(dash.pat,1)
    ctx.keeper.home=false
    step(0)
    assert.equal(dash.pat+walk.previousDash.pat+walk.open+walk.hand,0)
  }
})
