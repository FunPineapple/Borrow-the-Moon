import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from 'three'
import { type Context, STEP } from '../api'
import journey from '../journey'
import { refugeX } from '../layout'
import { createSim } from '../sim'
import { advanceStory, opening, seek } from '../story/state'
import keeper from './index'
import { deckTurn, makeStep } from './gait'

test('a short return or diagonal escape cannot take up the skiff turn halfway through a stride',()=>{
  const last=makeStep(),now=makeStep(),top=refugeX(-26)
  now.z=last.z=-26
  now.speed=2.1
  now.yaw=-Math.PI/2
  now.x=top
  now.stride=Math.PI
  last.x=top-.035
  deckTurn(last,now,true)
  assert.equal(now.pivot,0)
  last.x=top-.36
  now.x=top-.325
  now.stride=Math.PI-2*Math.PI*.325/1.48
  last.z=-25.98
  deckTurn(last,now,true)
  assert.equal(now.pivot,0)
  last.z=-26
  deckTurn(last,now,false)
  assert.equal(now.pivot,0)
  now.stride+=Math.PI
  deckTurn(last,now,true)
  assert.equal(now.pivot,0)
})

test('the first skiff turn passes the load from one heel to the other before taking the line',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const k={x:0,y:0,z:0,speed:0,yaw:0,waiting:false,home:false,stride:0,raise:0,lantern:new Vector3()}
  const ctx={scene,sim,story,keeper:k,controls:{reduced:false}} as unknown as Context
  const path=journey(ctx), actor=keeper(ctx)
  const boots=scene.getObjectByName('Hips')!.children.filter(o=>o.name==='Thigh')
    .map(o=>o.getObjectByName('Ankle')!)
  function tick(){
    sim.step(STEP)
    advanceStory(ctx,STEP)
    path.update!(STEP)
    actor.update!(STEP)
  }
  try{
    assert.ok(seek(ctx,'skiff',tick))
    sim.moon=0
    const top=refugeX(-26)
    let t=0, firstGrip=-1
    const heels=[new Vector3(),new Vector3()], lift=[0,0]
    for(let i=0;i<360 && t<36;i++){
      if(k.x>top-1.5){story.afloat=true;story.haul=1}
      tick()
      if(k.x!==top || k.speed)continue
      actor.render!(0,1)
      for(let side=0;side<2;side++){
        const heel=boots[side].localToWorld(new Vector3(0,-.080,.032))
        lift[side]=Math.max(lift[side],heel.y-k.y)
        const first=side?0:10
        if(t===first)heels[side].copy(heel)
        if(t>=first && t<=(side?10:18)){
          assert.ok(Math.abs(heel.y-k.y)<.012,'bearing height at '+t)
          assert.ok(heel.distanceTo(heels[side])<.003,'heel moved at '+t)
        }
      }
      if(scene.userData.keeperHaul.grip===1 && firstGrip<0)firstGrip=t
      if(t>=23)assert.equal(scene.userData.keeperStep.pivot,0)
      t++
    }
    assert.equal(t,36)
    assert.ok(firstGrip>=23)
    assert.ok(lift[0]>.05 && lift[1]>.03)
  }finally{actor.dispose?.()}
})
