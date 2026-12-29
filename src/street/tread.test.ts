import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { advance, makeStep } from '../keeper/gait'
import keeper from '../keeper'
import journey from '../journey'
import { bed, roadX } from '../layout'
import { createSim } from '../sim'
import { bootTrail } from './tread'

// A level test patch, with the same stride length and deliberately
// non-integral number of ticks per step as the walk and the escape.
function crossing(speed:number) {
  const k={x:0,y:0,z:0,speed,stride:0,yaw:.63,raise:0,home:false,waiting:false,lantern:new Vector3()}
  const sim=createSim()
  const patch={bed:0,depth:0,surface:-.1,wetness:1,vx:0,vz:0,exposure:4,basin:'sea'}
  sim.sample=()=>patch
  const trail=bootTrail()
  let a=makeStep(), b=makeStep()
  function tick() {
    k.x-=k.speed*STEP*Math.sin(k.yaw)
    k.z-=k.speed*STEP*Math.cos(k.yaw)
    k.stride+=k.speed*STEP*2*Math.PI/1.48
    advance(b,a,k,sim,STEP)
    trail.update(b,sim,STEP)
    const c=a; a=b; b=c
    return Math.floor(k.stride/Math.PI)
  }
  return { k, sim, patch, trail, tick, pose:()=>a }
}

test('wet impressions match both turned-out soles on the landing tick at a walk and a run',()=>{
  for(const speed of [1.68,4.5]) {
    const {k,trail,tick,pose}=crossing(speed)
    let last=0, checks=0, late=0
    for(let frame=0;frame<200;frame++) {
      const step=tick()
      const b=pose()
      const mark=trail.prints[step%8]
      if(step!==last && mark.w>0 && b.soles[step%2].planted) {
        const foot=b.soles[step%2], yaw=foot.yaw+(step%2 ? -.055 : .055)
        assert.ok(Math.abs(mark.z-yaw)<1e-8)
        const offset=Math.hypot(mark.x+.057*Math.sin(yaw)-foot.p.x,mark.y+.057*Math.cos(yaw)-foot.p.z)
        assert.ok(offset<.001,`boot and track differ by ${offset} m`)
        late=Math.max(late,(k.stride/Math.PI-step)*.74)
        checks++
      }
      last=step
    }
    assert.ok(checks>=6 && late>speed*STEP*.8)
  }
})

test('heel loads before the ball and refills first, then both disappear without taking another step',()=>{
  const {k,trail,tick}=crossing(1.68)
  for(let i=0;i<27;i++)tick()
  const mark=trail.prints[1], roll=trail.roll
  assert.ok(mark.w>.99 && roll[4]>0 && roll[5]===0)
  const x=mark.x, z=mark.y
  for(let i=0;i<6;i++)tick()
  assert.ok(roll[4]>.99 && roll[5]>.99)
  for(let i=0;i<24;i++)tick()
  assert.ok(roll[4]<roll[5]-.04 && roll[5]>.95,'heel fills while the ball is still pressing')
  for(let i=0;i<5;i++)tick()
  assert.ok(roll[4]<roll[5]-.1 && roll[5]<.99 && roll[4]>.55)
  assert.ok(Math.abs(roll[6]-35*STEP)<1e-6 && Math.abs(roll[7]-32*STEP)<1e-6,
    'age is measured separately from the heel strike and the first loaded toe tick')
  assert.ok(mark.x===x && mark.y===z,'mark must stay fixed in world space')
  k.speed=0
  for(let i=0;i<200;i++)tick()
  assert.ok(trail.prints.every(p=>p.w===0))
})

test('an uphill step or shortened reach down the skiff landing cannot print the road below',()=>{
  for(const direction of [-1,1]) {
    const {k,sim,trail,tick,patch}=crossing(1.68)
    for(let i=0;i<26;i++)tick()
    k.yaw=direction*Math.PI/2
    k.z=-26
    k.x=roadX(k.z)+.48
    k.y=bed(k.x,k.z)
    sim.sample=(x,z)=>({...patch, bed:bed(x,z)})
    assert.ok(Math.abs(bed(k.x-direction*.365,k.z)-k.y)>.204)
    assert.equal(tick(),1)
    for(let i=0;i<6;i++)tick()
    assert.equal(trail.prints[1].w,0)
  }
})

test('a pivot after a heel strike cannot print the ball at its former position',()=>{
  const {k,trail,tick,pose}=crossing(1.68)
  for(let i=0;i<27;i++)tick()
  const mark=trail.prints[1], x=mark.x, z=mark.y
  k.yaw+=.65
  for(let i=0;i<6;i++)tick()
  const f=pose().soles[1]
  assert.ok(f.planted && Math.hypot(f.p.x-x,f.p.z-z)>.16)
  assert.ok(mark.x===x && mark.y===z && trail.roll[4]>.99)
  assert.equal(trail.roll[5],0)
})

test('only the toe crosses the old tide line, and raised boots leave no mark under the stone stairs',()=>{
  const sim=createSim(), trail=bootTrail()
  const k={x:0,y:0,z:0,speed:0,stride:0,yaw:0,raise:0,home:false,waiting:false,lantern:new Vector3()}
  const scene=new Scene()
  const ctx={keeper:k,sim,scene,controls:{reduced:false},quality:'high'} as unknown as Context
  const path=journey(ctx), model=keeper(ctx)
  try {
    for(const reduced of [false,true]) {
      ctx.controls.reduced=reduced
      sim.moon=1
      // The ebb determines when he can start. Check each loaded sole a
      // quarter step after heel strike, using the gait tick read by the trail.
      let crossed=false, onStair=false
      for(let tick=1;tick<=480;tick++){
        sim.step(STEP)
        path.update!(STEP)
        const gait=scene.userData.keeperStep
        trail.update(gait,sim,STEP)
        model.update!(STEP)
        if(!crossed && gait.stride>=2.25*Math.PI){
          crossed=true
          assert.ok(gait.soles[0].planted)
          assert.ok(k.stride>2*Math.PI && k.stride<3*Math.PI)
          assert.equal(trail.roll[8],0)
          assert.ok(trail.roll[9]>.75)
          const pose=scene.userData.keeperStep
          model.render!(0,.25)
          model.render!(0,.85)
          assert.ok(scene.userData.keeperStep===pose && pose.time===sim.time)
        }
        if(gait.stride>=9.25*Math.PI){
          onStair=true
          assert.ok(gait.soles[1].planted)
          assert.ok(trail.prints[1].y< -6,'the ninth strike replaced the first print')
          break
        }
      }
      assert.ok(crossed && onStair,'the walk must reach both contacts')
      assert.ok(k.stride>9*Math.PI && k.stride<10*Math.PI)
      assert.equal(trail.prints[1].w,0)
      sim.reset()
      path.reset!()
      trail.reset()
      model.reset!()
      assert.equal(scene.userData.keeperStep.time,0)
    }
  } finally { model.dispose!() }
  assert.equal(scene.userData.keeperStep,undefined)
})

test('a flooded step wets only the contacting boot, and reset clears the carried water',()=>{
  const {trail,patch,tick}=crossing(1.68)
  patch.depth=.06
  for(let i=0;i<32;i++)tick()
  assert.ok(trail.prints.every(p=>p.w===0))
  patch.depth=patch.wetness=0
  for(let i=0;i<103;i++)tick()
  const m=trail.prints
  assert.ok(!m[2].w && !m[4].w && m[3].w>.9 && m[5].w>.5 && m[5].w<m[3].w)
  trail.reset()
  assert.ok(m.every(p=>!p.w) && trail.roll.every(v=>!v))
  for(let i=0;i<80;i++)tick()
  assert.ok(m.every(p=>!p.w))
})
