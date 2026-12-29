import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Group, type Material, Matrix4, Mesh, MeshStandardMaterial, Scene, ShaderLib,
  SkinnedMesh, Vector3, Vector4, type WebGLRenderer,
} from 'three'
import type { Context } from '../api'
import { lineAtTheBend } from '../story/lead'
import { pilotLights, pilotState } from '../story/pilots'
import { opening } from '../story/state'
import { visitorLight } from './visitorLight'

test('both coats reuse the pilot waterlines, from the first click to submersion and reset',()=>{
  const story=opening(),root=new Group(),metal=new MeshStandardMaterial()
  let tide=-.5,samples=0
  const ctx={story,scene:new Scene(),quality:'low',controls:{reduced:false},
    keeper:{z:-46,lantern:new Vector3()},moonPosition:new Vector3(0,50,0),
    sim:{time:0,sample(){samples++;return {surface:tide}}}} as unknown as Context
  const lights=pilotLights(story),{water}=pilotState(story)
  // With a two-metre radius the farther outer fixture is always dark.
  assert.ok(lights[0].z-lights[1].z>2 && lights[1].z-lights[2].z>2)
  const coats=visitorLight({intoKitchen:{value:new Matrix4()},doorOpen:{value:new Vector3()},
    footlight:{value:new Vector4()}},ctx)
  const line=lineAtTheBend(ctx,story,root,metal)
  const bind=(who:'keeper'|'pip')=>{
    const mat=new MeshStandardMaterial(),mesh=new SkinnedMesh(undefined,mat)
    const shader={...ShaderLib.standard,uniforms:{}} as Parameters<Material['onBeforeCompile']>[0]
    coats.dress(new Group().add(mesh),who)
    mat.onBeforeCompile(shader,{} as WebGLRenderer)
    assert.ok(shader.uniforms.uPilot.value===lights)
    mesh.geometry.dispose()
    mat.dispose()
    return shader.uniforms.pilotWater
  }
  try{
    const a=bind('keeper'),b=bind('pip')
    assert.ok(a===b && pilotLights(story)===lights)
    assert.ok(pilotState(opening()).water!==water)
    const step=(p:number,count:number)=>{
      samples=0
      story.pipLine=p
      // The village sets the binding before the crossing populates it.
      coats.update(0)
      line.render()
      assert.equal(samples,count)
    }
    step(.46,0)
    assert.ok(a.value.x===8)
    step(.58,1)
    assert.ok(a.value===water && water.x===tide && water.y===8 && water.z===8)
    step(.80,2)
    assert.ok(water.y===tide && water.z===8)
    step(1,3)
    assert.equal(water.z,tide)
    ctx.keeper.z=-67
    story.pet.z=-67
    step(1,3)
    assert.ok(a.value!==water && a.value.x===8)
    story.pet.z=-50
    tide=2
    step(1,3)
    assert.ok(a.value===water && water.x===8 && lights.every(l=>l.w>0))
    tide=-.7
    step(1,3)
    assert.equal(water.x,tide)
    step(-1,0)
    assert.ok(a.value!==water && water.x===8 && lights.every(l=>l.w===0))
  }finally{
    line.dispose()
    root.traverse(o=>{
      if(o instanceof Mesh){
        o.geometry.dispose()
        if(!Array.isArray(o.material) && o.material!==metal)o.material.dispose()
      }
    })
    metal.dispose()
  }
})
