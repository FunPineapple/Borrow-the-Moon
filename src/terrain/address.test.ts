import assert from 'node:assert/strict'
import test from 'node:test'
import type { Context } from '../api'
import { createSim } from '../sim'
import { addressState, doorAnchors, IMPACT_DELAY, knockDoor, lostPlate, resetAddress } from './address'
import { answerLight } from './answerLight'

for(const first of [12,14] as const)test('The address can be found starting at '+first,()=>{
  const sim=createSim(),state=addressState(sim)
  const ctx:Pick<Context,'sim'|'controls'>={sim,controls:{
    yaw:0,pitch:0,zoom:1,muted:true,reduced:first===14,inspect:false,hidden:false,
  }}
  const other=first===12?14:12
  const knock=knockDoor(ctx,first)!
  assert.equal(knock.impactAt,14/60)
  assert.equal(knock.replyAt,null)
  assert.equal(knockDoor(ctx,other),null)
  sim.time+=1
  assert.equal(knockDoor(ctx,first)?.replyAt,null)
  sim.moon=1
  sim.time+=240
  const answer=knockDoor(ctx,other)!
  assert.equal(answer.impactAt,sim.time+IMPACT_DELAY)
  assert.equal(answer.replyAt,sim.time+.85)
  assert.equal(answer.replyAt,state.replyAt)
  sim.time+=1
  assert.equal(knockDoor(ctx,first),null)
  sim.time+=7
  assert.equal(knockDoor(ctx,other)?.replyAt,sim.time+.85)
  assert.equal(addressState(createSim()).replyAt,-Infinity)
  // A chapter jump or R can happen without advancing the clock.
  resetAddress(sim)
  assert.ok(addressState(sim)===state)
  assert.equal(Math.max(state.twelve,state.fourteen,state.replyAt),-Infinity)
  assert.equal(knockDoor(ctx,other)?.replyAt,null)
  sim.time+=38/60
  assert.equal(knockDoor(ctx,first),null)
  sim.time+=1/60
  assert.ok(knockDoor(ctx,first)?.replyAt)
  sim.time+=107/60
  assert.equal(knockDoor(ctx,other),null)
  sim.time+=1/60
  assert.ok(knockDoor(ctx,other)?.replyAt)
})

test('A return of lamplight is finite, with a steady alternative',()=>{
  for(const reduced of [true,false]){
    assert.equal(answerLight(Infinity,reduced),0)
    assert.equal(answerLight(-.1,reduced),0)
    let previous=0
    for(let i=0;i<=180;i++){
      const a=answerLight(i/60,reduced)
      assert(a>=0&&a<=1)
      if(reduced&&i<=120)assert(a>=previous)
      previous=a
    }
    assert.equal(previous,0)
  }
  assert(answerLight(.12,false)>answerLight(.29,false))
  assert(answerLight(.49,false)>answerLight(.12,false))
  const east=doorAnchors[14].pull
  assert(east.y>-.94&&east.y<1.44)
  assert(lostPlate.y>1.44&&doorAnchors[12].pull.y>1.44)
})
