import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { opening } from '../story/state'
import { answer, answeringWindow } from './answer'
import { homecoming } from './homecoming'

test('the watcher turns from the hinge toward the pair before raising a hand',()=>{
  const ctx={keeper:{home:true},story:opening(),scene:new Scene(),controls:{reduced:false},
    sim:{time:8,moon:0},quality:'high'} as Context
  ctx.story!.callAt=ctx.story!.welcomeAt=0
  const walk=homecoming(ctx), person=answer(ctx,new Matrix4())
  const figure=ctx.scene.getObjectByName('Someone at the window') as InstancedMesh
  const face=new Matrix4(), nose=new Matrix4()
  const forward=new Vector3(),previous=new Vector3()
  let left=false, greeted=false, resting=false
  let target:Matrix4|undefined
  for(let tick=1;tick<=280;tick++){
    ctx.sim.time+=STEP
    walk.update(STEP)
    person.render(ctx.sim.time,walk)
    if(walk.entry<=1.30)continue
    target??=figure.matrix.clone()
    assert.ok(answeringWindow(ctx)?.equals(target))
    figure.getMatrixAt(9,face)
    figure.getMatrixAt(12,nose)
    forward.set(0,0,1).transformDirection(face)
    if(previous.lengthSq()>0)assert.ok(previous.angleTo(forward)<.05)
    previous.copy(forward)
    if(walk.entry>1.9 && forward.x<-.45)left=true
    if(walk.wave>.94 && forward.x>0 && forward.y<-.12)greeted=true
    if(walk.entry===2.58 && walk.wave===0 && tick>246){
      resting=true
      assert.ok(new Vector3().setFromMatrixPosition(nose).applyMatrix4(face.invert()).z>.8)
    }
  }
  assert.ok(left&&greeted&&resting)
  person.dispose()
})
