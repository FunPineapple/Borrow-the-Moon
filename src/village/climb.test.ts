import assert from 'node:assert/strict'
import test from 'node:test'
import { STEP, type Context } from '../api'
import { beginScratch, lingerWithPip } from '../interaction/whistle'
import { opening } from '../story/state'
import { homecoming } from './homecoming'

function arrive(){
  const story=opening()
  const ctx={keeper:{home:true},story,sim:{time:80,moon:0},controls:{reduced:false}} as Context
  const door=homecoming(ctx)
  function tick(n=1){
    for(let i=0;i<n;i++){
      ctx.sim.time+=STEP
      const c=door.climb,a=door.apron
      door.update(STEP)
      if(ctx.controls.reduced)continue
      assert.equal(door.previousClimb,c)
      assert.equal(door.previousApron,a)
      assert.ok(Math.abs(door.climb-c)<.033)
      assert.ok(Math.abs(door.apron-a)<.033)
      assert.ok(door.climb>=0 && door.climb<=4)
      if(door.climb)assert.equal(door.apron,1)
    }
  }
  return {ctx,door,tick}
}

test('the invitation carries on up three more treads and can be reversed from each',()=>{
  for(const stop of [280,307,320,338,363,394,411,433,470]){
    const {ctx,door,tick}=arrive()
    tick(stop)
    assert.ok(door.climb>0)
    if(stop===470)assert.equal(door.climb,4)
    ctx.sim.moon=1
    tick(270)
    assert.equal(door.climb,0)
    assert.equal(door.apron,0)
    ctx.sim.moon=0
    tick(470)
    assert.equal(door.climb,4)
    door.reset()
    assert.equal(door.previousClimb+door.climb+door.apron+door.previousApron,0)
  }
})

test('a call partway up or down lands both feet before the bow, even on a long hold',()=>{
  for(const down of [false,true])for(let stop=2;stop<=168;stop+=6){
    const {ctx,door,tick}=arrive()
    tick(down ? 470 : 278)
    if(down)ctx.sim.moon=1
    tick(stop)
    if(!door.climb)continue
    const hand=beginScratch(ctx)
    assert.ok(hand)
    tick(41)
    const where=door.climb
    assert.ok(Number.isInteger(where),'settling at '+where)
    ctx.sim.moon=down?0:1
    for(let n=0;n<290;n++){
      assert.ok(lingerWithPip(ctx,hand))
      tick()
      assert.equal(door.climb,where)
    }
    tick(390)
    assert.equal(door.climb,down?4:0)
    assert.equal(door.apron,down?1:0)
  }
})

test('reduced motion clears both interpolants and leaves the pair together',()=>{
  const {ctx,door,tick}=arrive()
  tick(366)
  assert.ok(door.climb>1 && door.climb<4)
  ctx.controls.reduced=true
  tick()
  assert.equal(door.previousClimb+door.climb+door.apron+door.previousApron,0)
  ctx.controls.reduced=false
  tick(180)
  assert.equal(door.climb,0)
})
