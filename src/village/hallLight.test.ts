import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BufferAttribute, Group, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PointLight, Scene,
  ShaderLib, Vector3, Vector4, type Material, type WebGLRenderer,
} from 'three'
import { Batch } from './batch'
import { cottage } from './shed'
import { threshold } from './threshold'
import { entryLights, insideColor, insideFragment, insideVertex } from './hallLight'

test('both hand lamps use the current room coordinates through reopening and withdrawal',()=>{
  const forward=new Matrix4().makeTranslation(13.17,6.8,-79.12)
    .multiply(new Matrix4().makeScale(.9,.86,.88)).multiply(new Matrix4().makeRotationY(-.11))
  const door=new Vector3(),feet=new Vector4(0,0,8,8)
  const glow=entryLights(forward.clone().invert(),door,feet)
  const scene=new Scene(),keeper=new Group(),flame=new PointLight(0xffa03f,2.5,4.5,2)
  const hand=new Vector4()
  scene.userData.entrance={spill:{wick:hand}}
  keeper.add(flame)
  scene.add(keeper)
  const {entryOil:oil,entryWick:wick,entryLeaf:leaf}=glow.uniforms
  for(const a of [0,.22,.84,1,.17,0,.98]){
    door.set(a,-.15,.08)
    feet.z=a>.57?.31:8
    hand.set(1.61,-2.46,.72+a,1).applyMatrix4(forward)
    hand.w=1.7
    flame.position.set(.27,.07*a,-.11)
    keeper.position.set(1.9+a,-2.24,1.20).applyMatrix4(forward)
    keeper.rotation.y=.81*a
    scene.updateMatrixWorld()
    glow.update(scene)
    if(!a) {
      assert.equal(oil.value.w,0)
      assert.equal(wick.value.w,0)
      assert.equal(leaf.value.w,0)
      continue
    }
    const actual=new Vector3().setFromMatrixPosition(flame.matrixWorld)
    const projected=new Vector3(oil.value.x+1.4762,oil.value.y-3.2,oil.value.z).applyMatrix4(forward)
    assert.ok(projected.distanceTo(actual)<1e-6)
    assert.ok(Math.abs(wick.value.z-.72-a)<1e-6)
    assert.ok(oil.value.w>0 && wick.value.w>0)
    assert.equal(leaf.value.w,a>.57?a:-a)
  }
  keeper.position.z=-10
  hand.w=0
  scene.updateMatrixWorld()
  glow.update(scene)
  assert.equal(oil.value.w,0)
  assert.equal(wick.value.w,0)
})

test('only the home draw shares the village grain for the real hall',()=>{
  const b=new Batch(true)
  b.markSash()
  b.tri([0,0,0],[1,0,0],[0,1,0],0x8899aa,'stone')
  b.tri([0,0,1],[1,0,1],[0,1,1],0xaabbcc,'lit')
  b.behindDoor(()=>b.tri([0,0,-2],[1,0,-2],[0,1,-2],0xc0b7a5,'home'))
  const build=b.finish()
  try{
    const wall=build.group.getObjectByName('Headland · stone')
    assert.ok(wall instanceof Mesh && wall.material instanceof MeshLambertMaterial)
    for(const name of ['home','lit']){
      const room=build.group.getObjectByName('Headland · '+name)
      assert.ok(room instanceof Mesh && room.material instanceof MeshBasicMaterial)
      const shader={...ShaderLib.basic,uniforms:{}} as Parameters<Material['onBeforeCompile']>[0]
      room.material.onBeforeCompile(shader,{} as WebGLRenderer)
      const hall=name==='home'
      assert.equal(shader.vertexShader.includes(insideVertex),hall)
      assert.equal(shader.fragmentShader.includes(insideFragment),hall)
      assert.equal(shader.fragmentShader.includes(insideColor),hall)
      if(hall){
        assert.ok(shader.uniforms.hallTimber.value===wall.material.map)
        assert.ok(shader.uniforms.entryLeaf.value instanceof Vector4)
      }
      else assert.ok(!shader.uniforms.hallTimber && !shader.uniforms.entryOil)
    }
  }finally{build.dispose()}
})

test('only the fanlight and oak rail turn out of the answering hall',()=>{
  for(const low of [true,false]){
    const b=new Batch(low)
    b.push(14.672,4.05,-80.68,0)
    b.scale(.9,.86,.88)
    cottage(b,-.11,4.84,3.84,4.11,11,true,true)
    b.pop()
    const house=b.finish()
    try{
      const turn=threshold(b,house.group),q=new Vector3()
      const layer=house.group.getObjectByName('Headland · home')
      assert.ok(layer instanceof Mesh)
      const {position:p,homeBand:room}=layer.geometry.attributes
      assert.ok(p instanceof BufferAttribute)
      const inverse=house.aperture.intoKitchen.value,r=inverse.elements
      const rest=p.clone(),closed=new Vector3()
      const det=r[0]*r[10]-r[8]*r[2],scale=r[0]**2+r[8]**2,shear=r[0]*r[2]+r[8]*r[10]
      for(const angle of [.01,.25,.54,.88,1,.4,0]){
        turn(angle)
        const {start,count}:{start:number,count:number}=p.updateRanges[0]
        for(let i=0;i<p.count;i++){
          const moving:boolean=i*3>=start && i*3<start+count
          if(!moving && room.getX(i)!==3)continue
          q.fromBufferAttribute(p,i).applyMatrix4(inverse)
          assert.equal(room.getX(i),3)
          assert.equal(q.z>.1215,moving)
          if(moving){
            assert.ok(q.y+3.2<=1.1461 || q.y+3.2>=1.2834)
            closed.fromBufferAttribute(rest,i).applyMatrix4(inverse)
            const arm=q.x-1.4762+.387,across=(scale*(q.z-.176)-shear*arm)/det
            const reed=Math.cos(1.4*angle)*arm+Math.sin(1.4*angle)*across
            assert.ok(Math.abs(reed-(closed.x-1.4762+.387))<.00002,'reed left its frame')
          }
        }
      }
    }finally{house.dispose()}
  }
})
