import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedMesh, Mesh, Scene, ShaderMaterial, Vector3 } from 'three'
import type { Context } from '../api'
import { lineAtTheBend } from './lead'
import { pilotLights } from './pilots'
import { opening } from './state'
import { finish } from './workshop'

for(const quality of ['low','high'] as const)
test(`Storm jets stay on their feeds through a pull, replay and reduced motion (${quality})`,()=>{
  const story=opening(),root=new Group(),lights=pilotLights(story),metal=finish(lights)
  const ctx={story,quality,scene:new Scene(),moonPosition:new Vector3(),controls:{reduced:false},
    keeper:{z:-46,lantern:new Vector3()},sim:{time:0,sample:()=>({surface:-.9})}} as unknown as Context
  const line=lineAtTheBend(ctx,story,root,metal)
  try{
    const glass=root.getObjectByName('The lights between the lenses')
    assert.ok(glass instanceof InstancedMesh && glass.material instanceof ShaderMaterial)
    const uniforms=glass.material.uniforms
    const tilt=uniforms.uDraught.value as Vector3
    assert.ok(uniforms.uPilot.value===lights && uniforms.uOil.value===ctx.keeper.lantern)
    assert.ok(glass.material.depthWrite && !glass.material.transparent)
    const at=(time:number,progress:number)=>{
      ctx.sim.time=time
      story.pipLine=progress
      line.render()
      assert.ok(uniforms.uDraught.value===tilt)
      for(let i=0;i<3;i++){
        const mm=tilt.getComponent(i)
        if(lights[i].w===0)assert.equal(mm,0)
        // The maximum excursion remains inside the 11 mm nozzle radius.
        assert.ok(Math.abs(mm)<11)
      }
      return tilt.clone()
    }
    assert.ok(at(.2,.6).x!==0)
    assert.ok(at(.2,.82).y!==0)
    const open=at(.2,1)
    assert.ok(open.z!==0 && open.x!==open.y && open.y!==open.z)
    for(let i=0;i<90;i++)at(i/30,1)
    assert.ok(!tilt.equals(open))
    assert.ok(at(.2,1).equals(open))
    ctx.controls.reduced=true
    assert.ok(at(2,1).equals(at(13,1)))
    ctx.controls.reduced=false
    assert.ok(at(.2,1).equals(open))
    assert.equal(at(.2,0).lengthSq(),0)
  }finally{
    line.dispose()
    for(const part of root.children)if(part instanceof Mesh){
      part.geometry.dispose()
      if(!Array.isArray(part.material) && part.material!==metal)part.material.dispose()
    }
    metal.dispose()
  }
})
