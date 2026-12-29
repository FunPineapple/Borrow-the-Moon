import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, ShaderLib, Vector3, type Material, type WebGLRenderer } from 'three'
import { Batch } from './batch'
import { hallLamp } from './hallLamp'
import { FIRST_LIGHT, LATCH_END, kitchenLight } from './kitchen'

test('the opening casts a widening pool without triggering the kitchen or changing its clock',()=>{
  const b=new Batch()
  b.markSash()
  b.box(0,0,0,1,1,1,0x897e77)
  const panel=(x:number)=>b.quad([x,0,0],[x+1,0,0],[x+1,1,0],[x,1,0],0xffd196,'home')
  panel(-2)
  b.behindDoor(()=>panel(0))
  panel(2)
  b.glow(0,1,0,1,0xffb663,true)
  const model=b.finish()
  try {
    const compile=(layer:string,source:typeof ShaderLib.basic)=>{
      const mesh=model.group.getObjectByName('Headland · '+layer) as Mesh
      assert.ok(!Array.isArray(mesh.material))
      const shader={...source,uniforms:{}} as Parameters<Material['onBeforeCompile']>[0]
      mesh.material.onBeforeCompile(shader,{} as WebGLRenderer)
      return shader
    }
    const wall=compile('stone',ShaderLib.lambert)
    const glow=compile('reply',ShaderLib.basic)
    const sash=compile('home',ShaderLib.basic)
    assert.ok(wall.fragmentShader.includes(kitchenLight))
    assert.equal(wall.uniforms.doorOpen,glow.uniforms.doorOpen)
    const door=wall.uniforms.doorOpen.value
    assert.ok(door instanceof Vector3)
    const home=(model.group.getObjectByName('Headland · home') as Mesh).geometry
    const indices=home.index!
    assert.equal(home.drawRange.count,12)
    for(let i=0;i<indices.count;i++){
      const v=indices.getX(i)
      assert.equal(v>=4 && v<8,i>=12,'only the interior belongs after the closed range')
    }
    const reply=model.group.getObjectByName('Headland · reply') as Mesh
    const g=reply.geometry
    const initial=g.drawRange.count
    assert.ok(initial>0 && initial<g.index!.count)
    const p=g.getAttribute('position'), uv=g.getAttribute('uv')
    let seams=0
    for(let i=0;i<p.count;i++){
      const gap=uv.getX(i)<0 && uv.getX(i)>-LATCH_END
      assert.equal(gap,Math.abs(p.getZ(i)-.196)<1e-5)
      if(gap)seams++
    }
    assert.ok(seams>0)
    const project=(x:number,z:number)=>x+(.176-z)*(x-hallLamp.x)/(z-hallLamp.z)
    const stop=project(-.356,.121)
    let edge=door.y
    for(const open of [.16,.4,.75,1]){
      model.setReply(1,9,35,-1,0,open,0,2.91)
      assert.ok(door.x===open && door.y<edge && door.z===0)
      const angle=1.4*open,c=Math.cos(angle),s=Math.sin(angle)
      const latch=project(-.387+.764*c+.061*s,.176+.764*s-.061*c)
      assert.ok(Math.abs(door.y-Math.max(stop,latch))<1e-6,'the projected latch clears the jamb')
      edge=door.y
      assert.ok(home.drawRange.count>=indices.count)
      assert.equal(g.drawRange.count,initial)
      assert.equal(sash.uniforms.welcomeTime.value,2.91)
      assert.equal(glow.uniforms.welcomeTime.value,-1)
      assert.equal(wall.uniforms.welcomeTime.value,-1)
    }
    assert.ok(Math.abs(edge-stop)<1e-6,'the fixed stop still shades a fully open door')
    model.setReply(1,12,38,FIRST_LIGHT+.01,.22,1,1)
    assert.equal(door.z,1)
    assert.equal(door.y,edge)
    assert.equal(glow.uniforms.kitchenLantern.value,.22)
    assert.equal(sash.uniforms.welcomeTime.value,FIRST_LIGHT+.01)
    assert.ok(g.drawRange.count>=g.index!.count)
    model.setReply(1,15,41,6,.22)
    assert.equal(home.drawRange.count,12)
    assert.ok(g.drawRange.count>=g.index!.count)
    assert.equal(indices.version,0)
    g.index!.onUploadCallback()
    model.setReply(0)
    assert.equal(door.x,0)
    assert.equal(door.z,0)
    assert.equal(sash.uniforms.welcomeTime.value,-1)
    assert.equal(g.drawRange.count,initial)
    assert.ok(!Array.isArray(reply.material) && !reply.material.visible)
  } finally {model.dispose()}
})
