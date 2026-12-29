import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Mesh, Scene, ShaderLib, Vector4, type Material, type WebGLRenderer } from 'three'
import { STEP, type Context } from '../api'
import { opening } from '../story/state'
import { answer } from './answer'
import { Batch } from './batch'
import { hallLamp } from './hallLamp'
import { homecoming } from './homecoming'

test('the light follows both boots and the hem through the step and back',()=>{
  const ctx={scene:new Scene(),story:opening(),keeper:{home:true},quality:'high',
    sim:{time:8,moon:0},controls:{reduced:false}} as Context
  ctx.story!.callAt=ctx.story!.welcomeAt=0
  const room=new Matrix4().makeScale(.9,.86,.88).multiply(new Matrix4().makeRotationY(-.11))
  const local=room.clone().multiply(new Matrix4().makeTranslation(1.4762,-3.2,0)).invert()
  const clear=new Vector4(0,0,8,8),cast=clear.clone(),walk=homecoming(ctx)
  const watcher=answer(ctx,room,cast)
  const figure=ctx.scene.getObjectByName('Someone at the window') as InstancedMesh
  const porch=figure.getObjectByName('At the kitchen door') as Mesh
  assert.ok(porch instanceof Mesh)
  const part=new Matrix4(),lifted=new Set<number>()
  // Intersect a ray from the lamp through the rendered part with the latch
  // plane. The applied bias may move an edge within its own footprint.
  const {x:lampX,y:lampY,z:lampZ}=hallLamp
  function check(){
    // Both poses have full depth. Only the owner on the porch can
    // intercept the lamp rays that cross the opening at the sill.
    if(!figure.visible||!porch.visible){
      assert.ok(cast.equals(clear))
      assert.equal(watcher.shade,0)
      return
    }
    for(const i of [0,2,4]){
      figure.getMatrixAt(i,part)
      part.premultiply(figure.matrix).premultiply(local)
      const m=part.elements,x=m[12],y=m[13],z=m[14]
      const ray=lampX+(x-lampX)*(.176-lampZ)/(z-lampZ)
      const shadow=i===4?watcher.shade:cast.getComponent(i/2)
      assert.ok(Math.abs(ray-shadow)<1e-6,'projected center of slot '+i)
      if(i===4)continue
      const sole=y-m[5],depth=m[10],edge=cast.getComponent(2+i/2)+.176
      const ground=lampZ+(z-lampZ)*(lampY-.241)/(lampY-sole)
      assert.ok(Math.abs(edge-ground)<depth,'edge follows the projected sole')
      if(sole>.28){
        assert.ok(edge>z,'lift carries the shadow away from the lamp')
        lifted.add(i)
      }
    }
  }
  function jump(ticks:number){
    for(let i=0;i<ticks;i++){ctx.sim.time+=STEP;walk.update(STEP)}
    watcher.render(ctx.sim.time,walk)
    check()
  }
  try{
    for(const moon of [0,1]){
      ctx.sim.moon=moon
      lifted.clear()
      for(let i=0;i<165;i++)jump(1)
      assert.equal(lifted.size,2)
    }
    ctx.sim.moon=0
    jump(151)
    assert.ok(!cast.equals(clear))
    ctx.sim.moon=1
    jump(78)
    assert.ok(walk.open>0&&cast.equals(clear),'shadows leave before the door closes')
    ctx.controls.reduced=true
    ctx.sim.moon=0
    jump(1)
    const held=cast.clone()
    assert.ok(!held.equals(clear))
    jump(90)
    assert.ok(cast.equals(held))
    walk.reset()
    watcher.render(0)
    check()
    assert.ok(cast.equals(clear))
  }finally{watcher.dispose()}
})

test('stone and flags share the footprint while the landing keeps its own clock',()=>{
  const b=new Batch(true)
  b.markSash()
  for(const layer of ['stone','schist','lime','home'] as const)
    b.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],0xffffff,layer)
  const model=b.finish()
  try{
    const uniforms=(layer:string)=>{
      const mesh=model.group.getObjectByName('Headland · '+layer) as Mesh
      assert.ok(!Array.isArray(mesh.material))
      const shader={...(layer==='home'?ShaderLib.basic:ShaderLib.lambert),uniforms:{}} as Parameters<Material['onBeforeCompile']>[0]
      mesh.material.onBeforeCompile(shader,{} as WebGLRenderer)
      return shader.uniforms
    }
    const wall=uniforms('stone'),landing=uniforms('home')
    assert.equal(wall.footlight.value,model.cast)
    for(const layer of ['schist','lime'])assert.equal(uniforms(layer).footlight,wall.footlight)
    const clear=model.cast.clone()
    model.cast.set(-.08,.11,.15,.07)
    model.setReply(1,9,12,-1,0,.84,-.045,2.91)
    assert.equal(wall.doorOpen.value.z,-.045)
    assert.equal(wall.welcomeTime.value,-1)
    assert.equal(landing.welcomeTime.value,2.91)
    assert.ok(!model.cast.equals(clear))
    model.setReply(0)
    assert.ok(model.cast.equals(clear))
    assert.equal(landing.welcomeTime.value,-1)
  }finally{model.dispose()}
})
