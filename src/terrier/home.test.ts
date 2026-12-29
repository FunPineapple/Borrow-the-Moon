import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Scene, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../api'
import { callPip } from '../interaction/whistle'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening, SCRATCH_AT } from '../story/state'
import { answer } from '../village/answer'
import terrier from './index'

test('Pip listens for the downstairs arrival once, unless the hand, whistle or tide intervenes',()=>{
  const scene=new Scene(), sim=createSim(), story=opening()
  const z=-68.7
  const keeper:Keeper={x:roadX(z),y:roadY(z),z,yaw:0,speed:0,stride:0,raise:0,
    home:true,waiting:false,lantern:new Vector3()}
  const ctx={scene,sim,story,keeper,quality:'low',controls:{reduced:false}} as unknown as Context
  const dog=terrier(ctx)
  const watcher=answer(ctx,new Matrix4().setPosition(13.143,6.802,-78.979))
  const head=scene.getObjectByName('Lookout')!, jaw=scene.getObjectByName('Jaw')!
  const ear=scene.getObjectByName('Port ear')!, paw=scene.getObjectByName('Paw 1')!
  const seat=new Vector3(roadX(z+.33)-.76,roadY(z+.33),z+.33)
  const yaw=Math.atan2(seat.x-keeper.x,seat.z-keeper.z)
  const neck=new Vector3(), foot=new Vector3(), p=new Vector3()
  function trial(mode:'normal'|'scratch'|'reduced'|'tide'|'knock',repeat=Infinity){
    Object.assign(story,opening(story))
    sim.time=20
    sim.moon=1
    ctx.controls.reduced=mode==='reduced'
    watcher.render(0)
    dog.reset!()
    story.rescued=true
    dog.update!(STEP)
    if(mode==='knock')story.welcomeAt=sim.time
    else assert.ok(callPip(ctx))
    let previous=0
    for(let i=1;i<=432;i++){
      const age=i*STEP
      sim.time=story.welcomeAt+age
      if(mode==='scratch' && i<=177)story.scratch=Math.max(0,age-SCRATCH_AT)
      if(mode==='tide' && i===326)sim.moon=0
      dog.update!(STEP)
      if(i<210)continue
      // Hold the seated motion frames fixed and vary only the watcher.
      const {a,b}=scene.userData.terrier
      for(const f of [a,b]){
        f.p.copy(seat)
        Object.assign(f,{time:sim.time,sit:1,gaze:0,lift:.48,ears:.92,wag:1,yaw})
      }
      watcher.render(3+age)
      dog.render!(STEP,1)
      const turn=head.rotation.y, lift=head.rotation.x, mouth=jaw.rotation.x, perk=ear.rotation.z
      head.getWorldPosition(neck)
      paw.getWorldPosition(foot)
      if(i===repeat){
        assert.ok(callPip(ctx))
        dog.render!(STEP,1)
        assert.ok(Math.abs(head.rotation.y-turn)<1e-9,'snap at repeat '+age)
      }
      watcher.render(0)
      dog.render!(STEP,1)
      assert.ok(head.getWorldPosition(p).distanceTo(neck)<1e-9)
      assert.ok(paw.getWorldPosition(p).distanceTo(foot)<1e-9)
      const delta=turn-head.rotation.y
      assert.ok(Math.abs(delta-previous)<.15,'abrupt turn at '+age)
      previous=delta
      if(mode==='knock'||mode==='scratch'||mode==='reduced'||age<=4.48||age>=7.1||i>=repeat+12||
        (mode==='tide'&&i>=338)){
        assert.ok(Math.abs(delta)+Math.abs(mouth-jaw.rotation.x)+Math.abs(perk-ear.rotation.z)<1e-8)
      }else if(i===276 && i<repeat){
        assert.ok(perk<ear.rotation.z-.04 && delta===0,'ears lead the turn')
      }else if(i===324 && i<repeat){
        assert.ok(delta>1 && delta<=1.15+1e-8,'turn toward the sash')
        assert.ok(lift<head.rotation.x-.08 && mouth>-.06,'lowered gaze and closed jaw')
      }
    }
  }
  trial('scratch',285) // The next whistle clears the recorded 1.13 s hold.
  trial('reduced')
  trial('tide')
  for(const repeat of [226,279,312,367,403,Infinity])trial('knock',repeat)
  for(const repeat of [216,285,306,338,409,Infinity])trial('normal',repeat)
  watcher.dispose()
  dog.dispose!()
})
