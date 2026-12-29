import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InstancedBufferAttribute, Mesh, Scene, ShaderMaterial, Vector4 } from 'three'
import { STEP, type Context } from '../api'
import { createSim } from '../sim'
import { coastHeight, coastWidth } from './fields'
import { makeSurf } from './surf'

test('wash keeps its packed flecks between ticks while the waves advance',()=>{
  const sim=createSim()
  const ctx={scene:new Scene(),sim,quality:'high',canvas:{height:720},
    keeper:{stride:0,speed:0}} as unknown as Context
  const surf=makeSurf(ctx,new Uint8Array(2*coastWidth*coastHeight))
  try{
    const mesh=surf.group.getObjectByName('Wash')
    assert.ok(mesh instanceof Mesh && mesh.material instanceof ShaderMaterial)
    const origin=mesh.geometry.getAttribute('origin')
    assert.ok(origin instanceof InstancedBufferAttribute)
    surf.render!(0,1)
    const start=origin.version
    sim.step(STEP)
    surf.update!(STEP)
    surf.render!(STEP/2,.25)
    assert.equal(origin.version,start+1)
    const clock=mesh.material.uniforms.clock
    const phase=clock.value
    surf.render!(STEP/2,.75)
    assert.ok(clock.value>phase)
    assert.equal(origin.version,start+1)
    sim.reset()
    surf.reset!()
    surf.render!(0,1)
    assert.equal(clock.value,0)
    assert.equal(origin.version,start+2)
  }finally{surf.dispose!()}
})

test('court wash takes the swell only across two submerged sills',()=>{
  const levels=new Vector4()
  const ctx={scene:new Scene(),sim:createSim(),quality:'low',canvas:{height:720},
    keeper:{stride:0,speed:0}} as unknown as Context
  const surf=makeSurf(ctx,new Uint8Array(2*coastWidth*coastHeight),undefined,levels)
  try{
    const wash=surf.group.getObjectByName('Wash')
    assert.ok(wash instanceof Mesh && wash.material instanceof ShaderMaterial)
    const shelter=wash.material.uniforms.separate
    function at(stage:number,mid=stage){
      levels.set(mid,mid,stage,stage)
      surf.reset!()
      surf.render!(0,1)
      return shelter.value
    }
    assert.equal(at(.6),1)
    assert.equal(at(1.46),0)
    assert.ok(Math.abs(at(1.22)-.5)<1e-6)
    assert.ok(at(1.34,1.29)>0)
  }finally{surf.dispose!()}
})
