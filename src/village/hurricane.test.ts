import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Camera, Color, Group, InstancedMesh, Matrix4, Mesh, PointLight, Scene,
  ShaderMaterial, Vector3, Vector4, type WebGLRenderer,
} from 'three'
import { STEP, type Context } from '../api'
import { opening } from '../story/state'
import { answer } from './answer'
import { hearth } from './hearth'
import { homecoming } from './homecoming'
import { projectDoor } from './kitchen'
import { visitorLight } from './visitorLight'

test('the watcher sees the lamp on the posed wrist only when it reaches the flags',()=>{
  for(const low of [false,true]){
    const figure=new InstancedMesh(undefined,undefined,24)
    const scene=new Scene(), hand=new Group(), camera=new Camera()
    figure.setColorAt(22,new Color(.13,.24,.09))
    const dressing=hearth(figure,low)
    scene.add(figure,hand)
    try{
      dressing.show(true)
      const mesh=figure.getObjectByName('At the kitchen door')
      assert.ok(mesh instanceof Mesh && mesh.material instanceof ShaderMaterial)
      const material=mesh.material as ShaderMaterial
      const glow=material.uniforms.hurricane.value as Vector4
      const sample=()=>{
        scene.updateMatrixWorld()
        mesh.onBeforeRender({} as WebGLRenderer,scene,camera,mesh.geometry,material,hand)
        return glow.w
      }
      assert.equal(sample(),0)
      const lamp=new PointLight(0xffa03f,2.5,4.5,2)
      lamp.position.set(.39,-.28,.15)
      hand.add(lamp)
      hand.position.set(14.696,3.71,-70.177)
      assert.equal(sample(),0)
      hand.position.set(15.42,5.04,-77.28)
      const position=new Vector3()
      for(const t of [0,.24,.65,.91,1,.43]){
        hand.rotation.y=.75*t
        lamp.intensity=2.5+.12*t
        assert.equal(sample(),lamp.intensity)
        position.setFromMatrixPosition(lamp.matrixWorld)
        assert.equal(glow.x,position.x)
        assert.equal(glow.y,position.y)
        assert.equal(glow.z,position.z)
        assert.ok(material.uniforms.hurricane.value===glow)
        assert.ok(Math.abs(material.uniforms.wick.value.y-.24)<1e-6)
      }
      hand.position.z=-12
      assert.equal(sample(),0)
    }finally{
      dressing.dispose()
      figure.geometry.dispose()
      if(!Array.isArray(figure.material))figure.material.dispose()
      figure.dispose()
    }
  }
})

test("the watcher's wick follows her turning wrist down to Pip and goes dark on reset",()=>{
  const ctx={quality:'low',keeper:{home:true},story:opening(),controls:{reduced:false},
    sim:{time:8,moon:0},scene:new Scene()} as Context
  ctx.story!.callAt=ctx.story!.welcomeAt=0
  const room=new Matrix4().makeTranslation(13.17,6.8,-79.12)
    .multiply(new Matrix4().makeScale(.90,.86,.88)).multiply(new Matrix4().makeRotationY(-.11))
  const doorOpen={value:new Vector3(0,.377,0)},footlight={value:new Vector4(0,0,8,8)}
  const spill=visitorLight({doorOpen,footlight,intoKitchen:{value:room.clone().invert()}})
  const walk=homecoming(ctx),watcher=answer(ctx,room,footlight.value,spill.palm,spill.wick)
  const actor=ctx.scene.getObjectByName('Someone at the window')
  assert.ok(actor instanceof InstancedMesh)
  const slot=new Matrix4(),point=new Vector3(),tint=new Color()
  let samples=0
  try{
    for(let i=0;i<1150&&samples<60;i++){
      ctx.sim.time+=STEP
      walk.update(STEP)
      if(walk.dash.meet<.1)continue
      for(const alpha of [.25,1,.5]){
        watcher.render(ctx.sim.time,walk,alpha)
        projectDoor(doorOpen.value,walk.open,watcher.shade)
        spill.update(walk.dash.meet)
        actor.getMatrixAt(22,slot)
        actor.getColorAt(22,tint)
        point.setFromMatrixPosition(slot).applyMatrix4(actor.matrix)
        const {x,y,z,w}=spill.wick
        assert.ok(Math.hypot(x-point.x,y-point.y,z-point.z)<1e-6)
        assert.ok(w>0 && w===tint.r)
        samples++
      }
    }
    assert.ok(samples>=60)
    // A final slice of hall remains visible after the owner withdraws.
    // Retire the hand lamp on that pose, even on an immediate reversal.
    const pose=()=>{
      ctx.sim.time+=STEP
      walk.update(STEP)
      watcher.render(ctx.sim.time,walk,1)
      projectDoor(doorOpen.value,walk.open,watcher.shade)
      spill.update(walk.dash.meet)
    }
    ctx.sim.moon=1
    for(let i=0;i<800 && walk.entry>1.30;i++)pose()
    assert.ok(walk.entry<=1.30 && walk.open>0)
    assert.equal(spill.wick.w,0)
    ctx.sim.moon=0
    for(let i=0;i<4 && walk.entry<=1.30;i++)pose()
    assert.ok(walk.entry>1.30 && spill.wick.w>0)
    spill.update(1,true)
    assert.equal(spill.wick.w,0)
    spill.wick.w=1
    doorOpen.value.x=0
    spill.update(0)
    assert.equal(spill.wick.w,0)
  }finally{watcher.dispose()}
})
