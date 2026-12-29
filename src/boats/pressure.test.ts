import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Scene, Vector3 } from 'three'
import { STEP } from '../api'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as hull from './hulls'
import { landingEye, tiePoint } from './moorings'
import { Dinghy } from './physics'
import { Pressure, pressureField } from './pressure'

test('only a bearing hull presses sand, a neighbouring station joins gradually',()=>{
  const field=new Float32Array(16), p=new Vector3(), q=new Quaternion()
  const mark=new Pressure(field,[new Vector3(),new Vector3(0,0,-.332),new Vector3(.39,0,0)])
  function press(gap:number, aft:number, rail:number, ticks:number) {
    mark.limits.set([-gap,-aft,-rail])
    for(let i=0;i<ticks;i++)mark.step(p,q,Math.min(gap,aft,rail)<.013,0,STEP)
  }
  press(.014,.015,.05,60)
  assert(field.every(v=>v===0),'a passing hull must not stamp sand')
  press(.003,.025,.05,1)
  assert(field[6]>0 && field[6]<.3)
  press(.003,.025,.05,45)
  const start=field[1]
  press(.003,.014,.05,1)
  assert(field[1]<start && field[1]>=start-.018,'abrupt change of length')
  press(.003,.014,.05,60)
  assert(field[1]<start-.32 && field[5]>.01 && field[5]<.1 && field[6]>.99)
  press(.04,.06,.003,4)
  assert.equal(field[0],0,'old keel mark followed the newly loaded runner')
  assert(Math.abs(field[8]-.39)<1e-5 && field[14]>0)
  const axes=field.slice(0,5), strength=field[6]
  p.set(2,1,3)
  mark.step(p,q,false,1,STEP)
  assert.deepEqual(field.slice(0,5),axes,'released print moved')
  assert(field[6]>0 && field[6]<strength)
  for(let i=0;i<120;i++)mark.step(p,q,false,1,STEP)
  assert(field.every(v=>v===0))
})

test('the middle berth bears at two ends, leaving a clear gap over the hollow',()=>{
  const sim=createSim(), scene=new Scene(), field=pressureField(scene)
  const boat=new Dinghy(BOATS[1],1,hull,tiePoint(1,bed),sim,undefined,field)
  sim.moon=1
  for(let i=0;i<478;i++) { sim.step(STEP); boat.step(sim,STEP) }
  assert(boat.grounded && field[22]>.9 && field[30]>.9)
  const v=new Vector3()
  const distances=[16,24].map(i=>{
    assert(Math.abs(Math.hypot(field[i+2],field[i+3])-1)<.001)
    const z=new Vector3(0,0,1).applyQuaternion(boat.rotation)
    const start=v.set(field[i]-boat.position.x,0,field[i+1]-boat.position.z).dot(z)
    return [start,start+field[i+4]]
  }).sort((a,b)=>a[0]-b[0])
  assert(distances[0][1]<-.1 && distances[1][0]>1,'bridged unloaded keel')
  assert.equal(pressureField(scene),field)
  assert(pressureField(new Scene()).every(v=>v===0))
  boat.reset(sim)
  assert(field.every(v=>v===0))
})

test('a stranded skiff loads the port runner without altering motion or surveying again',()=>{
  const sim=createSim(), story=opening(), control=opening(), field=new Float32Array(48)
  const build=(data?:Float32Array)=>new Dinghy(BOATS[2],2,hull,landingEye(),sim,hull.sternEye(4),data)
  const skiff=build(field), bare=build()
  const sample=sim.sample.bind(sim)
  let calls=0
  sim.sample=(x,z)=>{calls++; return sample(x,z)}
  story.haul=control.haul=.42
  for(let i=0;i<660;i++) {
    if(i===150)sim.moon=1
    sim.step(STEP)
    calls=0
    skiff.step(sim,STEP,story)
    const recorded=calls
    calls=0
    bare.step(sim,STEP,control)
    assert.equal(recorded,calls)
    assert(skiff.position.equals(bare.position) && skiff.rotation.equals(bare.rotation))
    assert.equal(story.hauled,control.hauled)
    assert.equal(skiff.clearance,bare.clearance)
  }
  assert(skiff.grounded)
  assert(Math.abs(story.hauled-.42)<1e-6)
  const rail=new Vector3(-.26*hull.beam(4)-.032,hull.hullBed(-.26*hull.beam(4),.23,4),.23)
    .applyQuaternion(skiff.rotation).add(skiff.position)
  const i=field[38]>field[46]?32:40
  assert(field[i+6]>.95)
  const dx=rail.x-field[i], dz=rail.z-field[i+1]
  assert(Math.abs(dx*field[i+3]-dz*field[i+2])<.025)
  const along=dx*field[i+2]+dz*field[i+3]
  assert(along>0 && along<field[i+4])
})
