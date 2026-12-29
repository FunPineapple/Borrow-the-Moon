import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix3, Matrix4, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { opening } from '../story/state'
import { answer } from './answer'
import { homecoming } from './homecoming'

test('outside the door the waving arm keeps its reach, including when it takes the lamp',()=>{
  const ctx={keeper:{home:true},story:opening(),scene:new Scene(),controls:{reduced:false},
    sim:{time:8,moon:0},quality:'high'} as Context
  ctx.story!.callAt=ctx.story!.welcomeAt=0
  const room=new Matrix4().makeScale(.9,.86,.88).multiply(new Matrix4().makeRotationY(-.11))
  const walk=homecoming(ctx), watcher=answer(ctx,room)
  const figure=ctx.scene.getObjectByName('Someone at the window') as InstancedMesh
  const world=new Matrix3().setFromMatrix4(room),part=new Matrix4(),v=new Vector3()
  function length(i:number,r:number){
    figure.getMatrixAt(i,part)
    v.setFromMatrixColumn(part,1)
    // The rounded ends overlap the neighbouring joints.
    v.setLength(2*(v.length()-.58*r))
    return v.applyMatrix3(world).length()
  }
  let upper=0,lower=0,waved=false,lit=false
  for(let i=1;i<=540;i++){
    ctx.sim.time+=STEP
    if(i===300)ctx.story!.callAt=ctx.sim.time
    walk.update(STEP)
    watcher.render(ctx.sim.time,walk)
    if(walk.entry<2.19)continue
    const a=length(16,.059),b=length(17,.043)
    upper||=a
    lower||=b
    assert.ok(Math.abs(a-upper)<.000001&&Math.abs(b-lower)<.000001)
    waved||=walk.wave===1
    lit||=figure.count===24
  }
  assert.ok(upper>.245&&lower>.22&&waved&&lit)
  watcher.dispose()
})
