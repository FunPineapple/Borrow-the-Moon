import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { answerKnock } from '../interaction/knock'
import { callPip } from '../interaction/whistle'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { IMPACT_DELAY, knockDoor, resetAddress } from '../terrain/address'
import { answer } from '../village/answer'
import terrier from './index'

test('Pip hears the first strike at No. 13, yielding the look to a call, a hand or the tide',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const z=-68.7,keeper={x:roadX(z),y:roadY(z),z,home:true}
  const ctx={scene,sim,story,keeper,quality:'low',controls:{reduced:false}} as unknown as Context
  const dog=terrier(ctx),watcher=answer(ctx,new Matrix4().makeTranslation(13.143,6.802,-78.979))
  const head=scene.getObjectByName('Lookout')!,ear=scene.getObjectByName('Port ear')!
  const jaw=scene.getObjectByName('Jaw')!,paws=[0,1,2,3].map(i=>scene.getObjectByName('Paw '+i)!)
  const marks=paws.map(()=>new Vector3()),point=new Vector3()
  const seat=new Vector3(roadX(z+.33)-.76,roadY(z+.33),z+.33)
  const yaw=Math.atan2(seat.x-keeper.x,seat.z-keeper.z)
  const impact=Math.round(IMPACT_DELAY/STEP)
  type Mode='listen'|'repeat'|'before'|'approach'|'held'|'reduced'|'whistle'|'pet'|'tide'
  function trial(wait:number,mode:Mode,ring:boolean){
    Object.assign(story,opening(story))
    sim.time=20
    sim.moon=1
    resetAddress(sim)
    ctx.controls.reduced=false
    scene.userData.keeperStroke=0
    watcher.render(0)
    dog.reset!()
    story.rescued=true
    if(mode==='approach'){
      keeper.home=false
      sim.time-=.05
      assert.ok(callPip(ctx))
      keeper.home=true
      sim.time=20
    }
    dog.update!(STEP)
    const poses=[]
    for(let i=0;i<=impact+105;i++){
      const tick=i-impact
      sim.time=20+wait+i*STEP
      if((ring && i===0)||(mode==='repeat' && tick===27))assert.ok(knockDoor(ctx,13))
      if((mode==='before' && tick===-1)||(mode==='whistle' && tick===24))assert.ok(callPip(ctx))
      ctx.controls.reduced=mode==='reduced' && tick<15
      sim.moon=mode==='tide' && tick>=24 && tick<32 ? 0 : 1
      story.scratch=mode==='pet' && tick>=24 && tick<32 ? .1 : 0
      scene.userData.keeperStroke=mode==='held' && tick<15 ? 1 : 0
      // The game updates Pip before interaction resolves the impact.
      dog.update!(STEP)
      answerKnock(ctx)
      // Start the same window departure in the control, without any ring.
      if(!ring && tick===0 && story.welcomeAt<0)story.welcomeAt=sim.time
      if(tick===0)assert.equal(story.welcomeAt,mode==='before'?story.callAt:sim.time)
      const {a,b}=scene.userData.terrier
      for(const f of [a,b]){
        f.p.copy(seat)
        Object.assign(f,{time:sim.time,sit:1,gaze:0,lift:.48,ears:.92,wag:1,yaw})
      }
      watcher.render(sim.time-20)
      dog.render!(STEP,1)
      if(mode==='listen')paws.forEach((paw,j)=>{
        if(!i)paw.getWorldPosition(marks[j])
        else assert.ok(paw.getWorldPosition(point).distanceTo(marks[j])<.003,'paw drift '+j)
      })
      const {x,y,z}=head.rotation
      poses.push({x,y,z,ear:ear.rotation.z,jaw:jaw.rotation.x})
    }
    return poses
  }
  for(const wait of [.35,3.2,7]){
    const hit=trial(wait,'listen',true),control=trial(wait,'listen',false)
    assert.ok(wait===3.2 ? hit[impact].y>.8 : Math.abs(hit[impact].y)<.1,'initial window look')
    const lead=impact+7,hold=impact+30
    assert.ok(hit[lead].ear<control[lead].ear-.035 && Math.abs(hit[lead].x-hit[impact].x)<.05,'ear first')
    assert.ok(hit[hold].y>.65 && hit[hold].x<control[hold].x-.08,'look down to the ring')
    assert.ok(Math.abs(hit[hold].z-control[hold].z)>.05,'head cock')
    for(let i=1;i<hit.length;i++){
      assert.ok(Math.abs(hit[i].y-hit[i-1].y)<.21,'yaw step '+i)
      assert.ok(hit[i].jaw>-.36,'unexpected bark')
    }
  }
  for(const mode of ['listen','repeat','before','approach','held','reduced','whistle','pet','tide'] as const){
    const wait=mode==='approach' ? .35 : 7
    const control=mode==='repeat'?trial(wait,'listen',true):trial(wait,mode,false)
    const hit=trial(wait,mode,true)
    const interrupt=mode==='whistle'||mode==='pet'||mode==='tide'
    for(let i=0;i<hit.length;i++){
      const a=hit[i],b=control[i],tick=i-impact
      const gap=Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z,a.ear-b.ear,a.jaw-b.jaw)
      if(interrupt && tick===24)assert.ok(gap>.5,'snap at '+mode)
      if(interrupt && tick>24)assert.ok(Math.abs(a.y-hit[i-1].y)<.23,'abrupt release '+mode)
      if(tick>0 && ((interrupt && tick<42)||(mode==='listen' && tick<90)))continue
      assert.ok(gap<1e-7,mode+' at tick '+tick+' gap '+gap)
    }
  }
  watcher.dispose()
  dog.dispose!()
})
