import assert from 'node:assert/strict'
import test from 'node:test'
import { STEP, type Context } from '../api'
import { opening } from '../story/state'
import { callPip } from '../interaction/whistle'
import { homecoming } from './homecoming'

function visit(called=true){
  const story=opening()
  const ctx={keeper:{home:true},story,sim:{time:80,moon:0},controls:{reduced:false}} as Context
  if(called)story.callAt=story.welcomeAt=70
  const door=homecoming(ctx)
  function tick(n=1){
    for(let i=0;i<n;i++){
      ctx.sim.time+=STEP
      const last=door.keeperStep
      door.update(STEP)
      if(!ctx.controls.reduced)assert.equal(door.previousKeeperStep,last)
      assert.ok(door.keeperStep>=0 && door.keeperStep<=1)
    }
  }
  return {ctx,door,story,tick}
}

test('the answer follows the raised hand once, taking the same time from either floor',()=>{
  for(const called of [true,false]){
    const {ctx,door,story,tick}=visit(called)
    let began=0,planted=0
    for(let i=1;i<=500;i++){
      tick()
      if(door.keeperStep>0&&!began){
        began=i
        assert.ok(door.wave>.89&&door.open===1&&door.step===1)
      }
      if(door.keeperStep===1&&!planted)planted=i
      assert.ok(door.keeperStep>=door.previousKeeperStep)
    }
    assert.ok(Math.abs(began-(called?161:228))<=1)
    assert.equal(planted-began,50)
    assert.equal(ctx.sim.moon,0)
    assert.equal(story.callAt,called?70:-100)
    ctx.sim.moon=1
    tick(49)
    assert.equal(door.keeperStep,0)
    tick(200)
    ctx.sim.moon=0
    tick(290)
    assert.equal(door.keeperStep,1)
    door.reset()
    assert.equal(door.keeperStep,0)
    assert.equal(door.previousKeeperStep,0)
  }
})

test('a whistle interrupts each phase, with both feet down for the bow, then resumes the invitation',()=>{
  for(let i=158;i<=219;i++){
    const {ctx,door,story,tick}=visit()
    tick(i)
    const at=ctx.sim.time
    assert.ok(callPip(ctx))
    assert.equal(story.callAt,at)
    for(let j=0;j<37;j++){
      tick()
      assert.ok(Math.abs(door.keeperStep-door.previousKeeperStep)<.033)
    }
    assert.equal(door.keeperStep,0)
    tick(168)
    assert.equal(door.keeperStep,0)
    tick(112)
    assert.equal(door.keeperStep,1)
    assert.ok(door.climb>0)
    assert.equal(door.open,1)
  }
})

test('wait for the held paw, but never queue movement after switching to reduced motion',()=>{
  for(const reduced of [false,true]){
    const {ctx,door,story,tick}=visit()
    if(reduced){
      tick(184)
      assert.ok(door.keeperStep>0)
      ctx.controls.reduced=true
    }else assert.ok(callPip(ctx))
    for(let i=0;i<280;i++){
      if(!reduced)story.scratch=Math.max(0,ctx.sim.time-story.callAt-1.82)
      tick()
      assert.equal(door.keeperStep,0)
      assert.equal(door.previousKeeperStep,0)
    }
    ctx.controls.reduced=false
    tick(250)
    assert.equal(door.keeperStep,reduced?0:1)
    assert.equal(door.open,1)
    tick(500)
    assert.equal(door.dash.active,!reduced)
    if(!reduced)assert.equal(door.dash.pat,1)
  }
})

test('raising the moon during a held paw cancels the invitation',()=>{
  const {ctx,door,story,tick}=visit()
  tick(164)
  assert.ok(callPip(ctx))
  for(let i=0;i<300;i++){
    story.scratch=Math.max(0,ctx.sim.time-story.callAt-1.82)
    tick()
  }
  ctx.sim.moon=1
  tick(860)
  assert.equal(door.climb+door.apron+door.open+door.keeperStep,0)
  assert.ok(!door.dash.active)
})
