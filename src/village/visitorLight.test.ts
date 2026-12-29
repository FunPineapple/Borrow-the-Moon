import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Group, type Material, Matrix4, MeshStandardMaterial, ShaderLib, SkinnedMesh,
  Vector3, Vector4, type WebGLRenderer,
} from 'three'
import { dressPelt } from '../terrier/skin'
import { hallLamp } from './hallLamp'
import { projectDoor } from './kitchen'
import { visitorLight } from './visitorLight'

test('the open latch reaches both coats and releases their light when it closes',()=>{
  const room=new Matrix4().makeTranslation(13.17,6.8,-79.12)
    .multiply(new Matrix4().makeScale(.90,.86,.88)).multiply(new Matrix4().makeRotationY(-.11))
  const intoKitchen={value:room.clone().invert()}
  const doorOpen={value:new Vector3(0,.377,0)}, footlight={value:new Vector4(0,0,8,8)}
  const spill=visitorLight({intoKitchen,doorOpen,footlight})
  const keeper=new Group(),pip=new Group()
  const shell=new MeshStandardMaterial(), fur=new MeshStandardMaterial(), head=new MeshStandardMaterial()
  dressPelt(fur,{value:.24})
  dressPelt(head)
  const outfit=new SkinnedMesh(undefined,shell), body=new SkinnedMesh(undefined,fur), face=new SkinnedMesh(undefined,head)
  keeper.add(outfit)
  pip.add(body,face)
  spill.dress(keeper,'keeper')
  spill.dress(pip,'pip')
  function compile(mat:Material){
    const shader={...ShaderLib.standard,uniforms:{}} as Parameters<Material['onBeforeCompile']>[0]
    mat.onBeforeCompile(shader,{} as WebGLRenderer)
    assert.ok(shader.fragmentShader.includes('arrivalDoor.x>0.'))
    assert.ok(!shader.fragmentShader.includes('OTHER_'))
    assert.ok(!shader.fragmentShader.includes('PELT_TRANSMISSION'))
    assert.equal(shader.fragmentShader.includes('fur*backlight'),mat!==shell)
    return shader.uniforms
  }
  try{
    const a=compile(shell),b=compile(fur),c=compile(head)
    assert.equal(fur.customProgramCacheKey(),head.customProgramCacheKey())
    assert.equal(b.peltHead.value,false)
    assert.equal(c.peltHead.value,true)
    assert.ok(a.arrivalOther.value===pip.position && b.arrivalOther.value===keeper.position)
    assert.ok(a.arrivalRoom===intoKitchen && c.arrivalRoom===intoKitchen)
    assert.ok(!a.arrivalPalm && b.arrivalPalm===c.arrivalPalm)
    spill.palm.set(.20,.596,.891)
    assert.ok(c.arrivalPalm.value===spill.palm)
    const lamp=(a.arrivalLamp.value as Vector3).clone().applyMatrix4(intoKitchen.value)
    assert.ok(lamp.distanceTo(new Vector3(1.4762+hallLamp.x,-3.2+hallLamp.y,hallLamp.z))<1e-6)
    const pose=a.arrivalDoor.value as Vector4
    assert.ok(pose===c.arrivalDoor.value && pose===b.arrivalDoor.value)
    assert.equal(pose.x,0)
    projectDoor(doorOpen.value,.62,.09)
    spill.update(.50)
    assert.equal(pose.y,doorOpen.value.y)
    assert.equal(pose.w,-1)
    footlight.value.z=.12
    projectDoor(doorOpen.value,1,.093)
    spill.update(.86)
    assert.equal(pose.z,.093)
    assert.equal(pose.w,.86)
    spill.update(.86,true)
    assert.equal(pose.x,0)
    spill.update(.86,false)
    assert.equal(pose.x,1)
    projectDoor(doorOpen.value,0,0)
    spill.update(0)
    assert.equal(pose.x,0)
  }finally{
    for(const mesh of [outfit,body,face]){mesh.geometry.dispose();mesh.material.dispose()}
  }
})
