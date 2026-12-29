import assert from 'node:assert/strict'
import test from 'node:test'
import { Quaternion, Scene, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../api'
import { callPip } from '../interaction/whistle'
import journey from '../journey'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { crown, readDash, reunion } from '../village/reunion'
import terrier from './index'
import { createReunion } from './reunion'

test('back-to-back turns keep the same heading and paw prints between ticks',()=>{
  for(const low of [false,true])for(const stride of [6.4,14.4]){
    const clock=reunion(), {dash,previous}=clock
    const walk={dash,previousDash:previous},frame={...dash}
    const dog=createReunion(low), root=new Vector3(), upAxis=new Vector3(0,1,0)
    const paw={delta:new Vector3(),angle:0}, prints=Array.from({length:4},()=>new Vector3())
    let up=true,changes=0
    for(let i=0;i<500&&changes<2;i++){
      if(dash.pivot&&dash.turn>.32)up=dash.direction<0
      else if(!dash.pivot&&dash.stride>=stride)up=false
      clock.step(STEP,up,true,false)
      if(!dash.pivot||!previous.pivot||dash.direction===previous.direction)continue
      changes++
      const yaw=dog.pose(previous,0,root,0).yaw
      for(let k=0;k<4;k++){
        dog.paw(k,paw)
        prints[k].copy(paw.delta).applyAxisAngle(upAxis,yaw).add(root)
      }
      for(const alpha of [0,.25,.5,.75,1]){
        readDash(walk,frame,alpha)
        const now=dog.pose(frame,0,root,0).yaw
        assert.ok(Math.cos(now-yaw)>.999999,'heading jumped at '+alpha)
        for(let k=0;k<4;k++){
          dog.paw(k,paw)
          const gap=paw.delta.applyAxisAngle(upAxis,now).add(root).distanceTo(prints[k])
          assert.ok(gap<.0001,'paw moved during the change of direction')
        }
      }
    }
    assert.equal(changes,2)
  }
})

test('Pip hears the keeper in flight and rests under the hand at the sill',t=>{
  const sim=createSim(), story=opening(), scene=new Scene()
  const keeper:Keeper={x:0,y:0,z:0,yaw:0,speed:0,stride:0,raise:0,
    waiting:false,home:false,lantern:new Vector3()}
  const ctx={scene,sim,story,keeper,quality:'low',controls:{reduced:false}} as unknown as Context
  const path=journey(ctx), dog=terrier(ctx)
  const head=scene.getObjectByName('Lookout')!, eyes=scene.getObjectByName('Eyes')!
  const ear=scene.getObjectByName('Port ear')!, paw=scene.getObjectByName('Paw 1')!
  const clock=reunion(), {dash,previous}=clock
  const walk={climb:4,previousClimb:4,dash,previousDash:previous,away:1,wave:0}
  const point=new Vector3(), desired=new Vector3(), actual=new Vector3()
  const last=new Quaternion(), now=new Quaternion(), frame={...dash}
  function tick(){sim.step(STEP); path.update!(STEP); dog.update!(STEP)}
  try{
    story.skiff.set(7,.17,-26)
    sim.moon=sim.gateTarget=1
    story.haul=story.hauled=1
    story.secured=true
    for(let i=0;i<5400 && !keeper.home;i++){
      if(story.stop==='signal'){
        story.lit[0]=story.lit[1]=true
        story.beacon=story.pipLine=story.bell=1
      }
      tick()
    }
    assert.ok(keeper.home)
    for(let i=0;i<210;i++)tick()
    scene.userData.entrance=walk
    scene.userData.houseClimb=4
    dog.render!(STEP,1)
    head.getWorldQuaternion(last)
    const pet=story.pet.clone(), seat=scene.userData.pipHome.clone()
    let maxAngle=0,gap=0,nose=Infinity,samples=0,stepBack=false,peak=''
    for(let i=0;i<760;i++){
      if(i===34)assert.ok(callPip(ctx))
      if(i===310)assert.ok(callPip(ctx))
      if(i===390)stepBack=true
      tick()
      clock.step(STEP,!stepBack,true,sim.time-story.callAt<3.6)
      for(const alpha of [.5,1]){
        dog.render!(STEP,alpha)
        readDash(walk,frame,alpha)
        head.getWorldQuaternion(now)
        const angle=last.angleTo(now)
        if(angle>maxAngle){
          maxAngle=angle
          peak=frame.pivot ? 'turn '+frame.turn : frame.stride ? 'stride '+frame.stride : 'launch '+frame.launch
        }
        last.copy(now)
        if(frame.stride>=15)nose=Math.min(nose,head.localToWorld(point.set(0,.042,-.205)).y)
        if(frame.pat>.99){
          crown(frame,point)
          desired.set(14.4823+.89456*point.x-.0988*point.z,4.05+.86*point.y,
            -79.0006+.09661*point.x+.87468*point.z)
          head.localToWorld(actual.set(0,.167,-.04))
          gap=Math.max(gap,desired.distanceTo(actual))
          samples++
        }
      }
      if(i===43){
        const heard=ear.rotation.z, called=story.callAt
        story.callAt=-100
        dog.render!(STEP,1)
        assert.ok(heard<ear.rotation.z-.04,'ear answers whistle while running')
        story.callAt=called
      }
      if(i===303)assert.ok(eyes.scale.y<.15,'lids soften through first stroke')
      if(i===366){
        const toe=paw.getWorldPosition(point).clone()
        scene.userData.keeperStroke=1
        dog.render!(STEP,1)
        assert.ok(head.getWorldQuaternion(now).angleTo(last)<1e-6,'no second hand')
        assert.ok(paw.getWorldPosition(point).distanceTo(toe)<1e-6)
        scene.userData.keeperStroke=0
      }
      if(stepBack && !dash.active)break
    }
    t.diagnostic(JSON.stringify({samples,crownMm:gap*1000,noseY:nose,halfTickDegrees:maxAngle*180/Math.PI,peak}))
    assert.ok(samples>120 && gap<.011,'crown under palm')
    assert.ok(Number.isFinite(nose) && nose>4.26,'muzzle above stone')
    assert.ok(maxAngle<.10,'head follows the turn')
    assert.ok(!dash.active && scene.userData.pipHome.distanceTo(seat)<.001,'back to fourth tread')
    assert.ok(story.pet.distanceTo(pet)<.001,'authoritative location unchanged')
  }finally{dog.dispose!()}
})
