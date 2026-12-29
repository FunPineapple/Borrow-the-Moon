import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, InstancedMesh, Mesh, Scene, ShaderMaterial, Vector3 } from 'three'
import type { Context } from '../src/api'
import { peg } from '../src/story/cord'
import { lineAtTheBend } from '../src/story/lead'
import { pilotLights } from '../src/story/pilots'
import { opening } from '../src/story/state'
import { finish } from '../src/story/workshop'

for(const quality of ['low','high'] as const)
test(`Three sealed lamps stay mounted as the line pulls, floods and resets (${quality})`,()=>{
  const story=opening(),root=new Group(),metal=finish()
  let surface=-.9
  const ctx={story,quality,scene:new Scene(),moonPosition:new Vector3(),keeper:{z:-46,lantern:new Vector3()},
    controls:{reduced:quality==='low'},sim:{time:1,sample:()=>({surface})}} as unknown as Context
  const line=lineAtTheBend(ctx,story,root,metal)
  const guides=pilotLights(story),other=pilotLights(opening())
  const shell=root.getObjectByName('The lights between the lenses') as InstancedMesh
  const mist=root.getObjectByName('Storm light across wet flags') as Mesh
  const body=root.getObjectByName('Three storm lamps and their messenger line') as Mesh
  const eye=root.getObjectByName('Red lanyard')!
  const light=(shell.material as ShaderMaterial).uniforms.uPilot.value
  const glare=(mist.material as ShaderMaterial).uniforms.brightness.value as Vector3
  assert.equal(light,guides)
  assert.equal(root.children.length,5)
  assert.equal(shell.count,3)
  let triangles=0
  for(const obj of root.children){
    const mesh=obj as Mesh, g=mesh.geometry
    triangles+=g.index!.count/3*(mesh===shell?3:1)
    for(const v of g.getAttribute('position').array)assert.ok(Number.isFinite(v))
  }
  assert.ok(triangles<(quality==='low'?8000:18000))
  story.pet.copy(peg)
  line.render()
  const point=eye.position.clone()
  const pos=body.geometry.getAttribute('position'), pin=new Vector3().fromBufferAttribute(pos,0)
  for(const [progress,count] of [[.42,0],[.60,1],[.82,2],[1,3]]){
    story.pipLine=progress
    line.render()
    const delta=eye.position.clone().sub(point)
    assert.ok(new Vector3().fromBufferAttribute(pos,0).sub(pin).distanceTo(delta)<.00001)
    for(let i=0;i<3;i++){
      assert.equal(guides[i].w,i<count?1:0)
      assert.equal(other[i].w,0)
      assert.equal(glare.getComponent(i),guides[i].w)
    }
    if(count===1)assert.ok(delta.y<-.03&&delta.z>.02)
  }
  assert.deepEqual(eye.position,point)
  surface=1.6
  line.render()
  assert.equal(glare.lengthSq(),0)
  assert.ok(guides.every(g=>g.w===1))
  Object.assign(story,opening(story))
  line.render()
  assert.ok(guides.every(g=>g.w===0))
  assert.equal(mist.visible,false)
  line.dispose()
  for(const obj of root.children)(obj as Mesh).geometry.dispose()
  for(const m of [shell.material,mist.material,metal])if(!Array.isArray(m))m.dispose()
})
