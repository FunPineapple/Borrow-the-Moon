import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { callPip } from '../interaction/whistle'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening, SCRATCH_AT } from '../story/state'
import { answer } from '../village/answer'
import { homecoming } from '../village/homecoming'
import terrier from './index'

test('Pip turns to the person outside without moving his paws or interrupting a stroke',()=>{
  const scene=new Scene(), sim=createSim(), story=opening()
  const z=-68.7, keeper={x:roadX(z),y:roadY(z),z,yaw:0,speed:0,stride:0,raise:0,
    home:true,waiting:false,lantern:new Vector3()}
  const ctx={scene,sim,story,keeper,quality:'low',controls:{reduced:false}} as unknown as Context
  const dog=terrier(ctx), walk=homecoming(ctx)
  scene.userData.entrance=walk
  const watcher=answer(ctx,new Matrix4().makeTranslation(13.143,6.802,-78.979))
  const figure=scene.getObjectByName('Someone at the window')!
  const head=scene.getObjectByName('Lookout')!, ear=scene.getObjectByName('Port ear')!
  const foot=scene.getObjectByName('Paw 1')!
  const seat=new Vector3(roadX(z+.33)-.76,roadY(z+.33),z+.33)
  const yaw=Math.atan2(seat.x-keeper.x,seat.z-keeper.z)
  const mark=new Vector3(),actual=new Vector3()
  for(const mode of ['early','late','reverse','repeat','scratch','still']){
    Object.assign(story,opening(story))
    sim.time=20
    sim.moon=1
    ctx.controls.reduced=mode==='still'
    walk.reset()
    watcher.render(0)
    dog.reset!()
    dog.update!(STEP)
    if(mode==='late'||mode==='scratch')assert.ok(callPip(ctx))
    sim.time+=mode==='late'?6:2.25
    sim.moon=0
    let previous=0,peak=0
    for(let i=1;i<=348;i++){
      if(mode==='reverse'&&i===236)sim.moon=1
      if(mode==='repeat'&&i===236)assert.ok(callPip(ctx))
      sim.time+=STEP
      if(mode==='scratch')story.scratch=sim.time-story.callAt-SCRATCH_AT
      walk.update(STEP)
      dog.update!(STEP)
      // Compare the real watcher on the step with the identical stance
      // and clock, concealing the watcher for just the second sample.
      const {a,b}=scene.userData.terrier
      for(const f of [a,b]){
        f.p.copy(seat)
        Object.assign(f,{time:sim.time,sit:1,gaze:0,lift:.48,ears:.92,wag:1,yaw})
      }
      watcher.render(sim.time-20,walk)
      dog.render!(STEP,1)
      const turn=head.rotation.y,perk=ear.rotation.z,shown=figure.visible
      foot.getWorldPosition(mark)
      figure.visible=false
      dog.render!(STEP,1)
      assert.ok(foot.getWorldPosition(actual).distanceTo(mark)<1e-9)
      const angle=turn-head.rotation.y
      figure.visible=shown
      if(i>1)assert.ok(Math.abs(angle-previous)<.18,'sudden look '+mode+' '+i)
      previous=angle
      if(walk.entry>1.30)peak=Math.max(peak,angle)
      if(mode==='scratch'||mode==='still'||(mode==='repeat'&&i>250)||
          (mode==='reverse'&&i>269)||(walk.entry>1.30&&walk.wave===0)){
        assert.ok(Math.abs(angle)<1e-7,'unexpected turn '+mode+' '+i)
      }
      if(mode==='early'&&walk.wave>.05&&walk.wave<.16){
        assert.ok(perk<ear.rotation.z-.01,'ear leads the nose')
      }
    }
    if(mode!=='scratch'&&mode!=='still')assert.ok(peak>.88,'missed hand '+mode)
  }
  watcher.dispose()
  dog.dispose!()
})
