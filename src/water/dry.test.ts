import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, Scene, Vector4 } from 'three'
import { STEP, type Context } from '../api'
import { inCourt } from '../layout'
import { surfaceAt } from '../sim/history'
import { coastHeight, coastWidth } from './fields'
import { makeSurf } from './surf'

test('stranded wash returns on the first wet tick, including between velocity refreshes',()=>{
  const h={outer:-.94,mid:-.94,near:-.94,court:-.57}, levels=new Vector4()
  let calls=0
  const sim={
    tick:0,time:0,flow:0,gate:0,
    get sea(){return h.near},get court(){return h.court},
    sample(x:number,z:number){
      calls++
      const pool=inCourt(x,z), surface=pool?h.court:surfaceAt(h,z)
      return {surface,bed:.28,depth:Math.max(0,surface-.28),vx:0,vz:0,basin:pool?'court':'sea'}
    },
  }
  const ctx={scene:new Scene(),sim,quality:'low',canvas:{height:720},
    keeper:{stride:0,speed:0}} as unknown as Context
  const chart=new Uint8Array(2*coastWidth*coastHeight)
  const full=makeSurf(ctx,chart), fast=makeSurf(ctx,chart,undefined,levels)
  function draw(s:typeof full){
    calls=0
    s.update!(STEP)
    s.render!(STEP,1)
    const wash=s.group.getObjectByName('Wash')
    assert.ok(wash instanceof Mesh)
    return {calls,count:wash.geometry.instanceCount,origin:wash.geometry.attributes.origin.array}
  }
  function tick(){
    sim.tick++;sim.time+=STEP
    levels.set(h.outer,h.mid,h.near,h.court)
    const a=draw(full), b=draw(fast)
    assert.equal(a.count,b.count)
    assert.ok(a.origin.every((v:number,i:number)=>v===b.origin[i]))
    return a.calls-b.calls
  }
  try{
    for(let i=0;i<10;i++)tick()
    assert.ok(tick()>0)
    h.court=1.46
    assert.ok(tick()>0)
    h.outer=1.46
    assert.equal(tick(),0)
    h.mid=h.near=1.46
    assert.equal(tick(),0)
  }finally{full.dispose!();fast.dispose!()}
})
