import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { answer } from '../village/answer'
import { homecoming } from '../village/homecoming'
import terrier from './index'

test('a small rise of the moon releases the late lantern look from its current angle',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const z=-68.7, keeper={x:roadX(z),y:roadY(z),z,yaw:0,speed:0,stride:0,raise:0,
    home:true,waiting:false,lantern:new Vector3()}
  const ctx={scene,sim,story,keeper,quality:'low',controls:{reduced:false}} as unknown as Context
  const dog=terrier(ctx),walk=homecoming(ctx)
  scene.userData.entrance=walk
  const watcher=answer(ctx,new Matrix4().makeTranslation(13.143,6.802,-78.979))
  const figure=scene.getObjectByName('Someone at the window')!
  const head=scene.getObjectByName('Lookout')!
  const seat=new Vector3(roadX(z+.33)-.76,roadY(z+.33),z+.33)
  const yaw=Math.atan2(seat.x-keeper.x,seat.z-keeper.z)
  function sample(finish:number){
    story.finish=finish
    sim.time+=STEP
    walk.update(STEP)
    dog.update!(STEP)
    // Hold the seat and isolate the look by concealing the watcher.
    const {a,b}=scene.userData.terrier
    for(const pose of [a,b]){
      pose.p.copy(seat)
      Object.assign(pose,{time:sim.time,sit:1,gaze:0,lift:.48,ears:.92,wag:1,yaw})
    }
    watcher.render(sim.time,walk)
    assert.ok(figure.visible)
    dog.render!(STEP,1)
    const turn=head.rotation.y
    figure.visible=false
    dog.render!(STEP,1)
    figure.visible=true
    return turn-head.rotation.y
  }
  sim.time=30
  sim.moon=0
  for(let i=0;i<350;i++){sim.time+=STEP;walk.update(STEP);dog.update!(STEP)}
  assert.ok(walk.open===1&&walk.wave===0)
  for(const elapsed of [7.725,9]){
    const start=sample(elapsed)
    assert.ok(elapsed===9?start>.9:start>.4&&start<.6)
    let last=start
    for(let i=1;i<=20;i++){
      sim.moon=i<=7?.08:0
      const now=sample(Math.max(0,i-7)*STEP)
      assert.ok(now<=last+1e-7&&last-now<.105,'step '+i)
      last=now
    }
    assert.ok(Math.abs(last)<1e-7&&walk.open===1)
  }
  watcher.dispose()
  dog.dispose!()
})
