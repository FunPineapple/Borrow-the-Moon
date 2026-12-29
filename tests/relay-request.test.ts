import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Group,Mesh,MeshBasicMaterial,Scene,ShaderMaterial,type Vector3} from 'three'
import {STEP,type Context} from '../src/api'
import {setShelter} from '../src/journey/safety'
import {signal} from '../src/story/signal'
import {advanceStory,invitation,opening,pilot,pressLamp,releaseLamp} from '../src/story/state'
import {finish} from '../src/story/workshop'
import {Batch} from '../src/village/batch'
import {landmarks} from '../src/village/landmarks'
import {optic} from '../src/village/lighthouse/phase'

function approach(){
  const s=opening()
  s.lit[0]=true
  const ctx={story:s,keeper:{z:-48.84},scene:new Scene(),quality:'low',
    sim:{time:0},controls:{reduced:false}} as unknown as Context
  function tick(){ctx.sim.time+=STEP;advanceStory(ctx,STEP)}
  return {s,ctx,tick}
}

test('the pilot asks twice short and once long without opening either beam',()=>{
  const {ctx,s,tick}=approach()
  const relay=new Group(),lamp=signal(ctx,s,relay,finish(),1),tower=landmarks(ctx,new Batch(true))
  const shaft=relay.getObjectByName('Signal in sea mist'),lid=relay.getObjectByName('Signal shutter • counterweighted lever')
  const glass=ctx.scene.getObjectByName('Headland · beacon')
  assert(shaft instanceof Mesh&&shaft.material instanceof ShaderMaterial&&lid)
  assert(glass instanceof Mesh&&glass.material instanceof ShaderMaterial)
  const jewel=lid.parent!.children.find(m=>m instanceof Mesh&&m.material instanceof MeshBasicMaterial)
  assert(jewel instanceof Mesh&&jewel.material instanceof MeshBasicMaterial)
  tick()
  assert.equal(s.shutter.requestAt,undefined)
  s.pipLine=1
  ctx.keeper.z=-48.82
  tick()
  assert.equal(s.shutter.requestAt,undefined)
  lamp.render()
  const idle=jewel.material.color.r
  let previous=idle
  const edges:number[]=[]
  let lit=false
  for(let i=0;i<=130;i++){
    ctx.keeper.z-=.8*STEP
    tick()
    lamp.render()
    const level:number=jewel.material.color.r
    if(i<8)assert(level>=previous)
    if(i>=120)assert(level<=previous)
    if(i===8)assert(level>idle)
    if(i===0||i>=126)assert.equal(level,idle)
    previous=level
    tower(ctx.sim.time)
    const fixed:Vector3=glass.material.uniforms.lamp.value
    if(lit!==(fixed.x>1e-8)){lit=!lit;edges.push(i)}
    assert.equal(fixed.z,0)
    assert.equal(optic(ctx.scene).value.z,0)
    assert.equal(pilot(s,false),0)
    assert.equal(lid.rotation.x,0)
    assert.equal(shaft.material.uniforms.power.value,0)
  }
  assert.deepEqual(edges,[1,15,41,56,81,126])
  assert.equal(s.shutter.requestAt,null)
  assert.equal(s.shutter.ordered,0)
  tower.dispose()
})

test('shelter, still mode and a cancelled press retire the request until a fresh crossing',()=>{
  for(const stop of ['shelter','still','press']){
    const {ctx,s,tick}=approach()
    s.pipLine=1
    for(let i=0;i<8;i++)tick()
    assert.equal(invitation(ctx),1)
    if(stop==='shelter')setShelter(ctx.keeper,-46)
    if(stop==='still')ctx.controls.reduced=true
    if(stop==='press'){s.stop='beacon';pressLamp(s,true);releaseLamp(s,false);s.stop=null}
    tick()
    setShelter(ctx.keeper,null)
    ctx.controls.reduced=false
    tick()
    assert.equal(invitation(ctx),0)
    assert.equal(s.shutter.ordered,0)
    assert.equal(s.shutter.requestAt,null)
    Object.assign(s,opening(s))
    assert.equal(s.shutter.requestAt,undefined)
  }
})
