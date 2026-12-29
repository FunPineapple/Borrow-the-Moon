import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { STEP } from '../api'
import { refugeX, roadX, roadY } from '../layout'
import { opening } from '../story/state'
import { haulPose } from './haul'

function rig(){
  const s=opening(), hand=haulPose()
  const k={x:11.4,y:1.69,z:-26,yaw:1.46,speed:0,stride:0,raise:.79,
    home:false,waiting:false,lantern:new Vector3()}
  s.stop='skiff'
  s.afloat=true
  let time=0
  function tick(n=1){
    for(let i=0;i<n;i++){
      time+=STEP
      hand.update(k,s,STEP,time)
    }
    return hand.sample(1,1,1)
  }
  return {s,hand,k,tick}
}

test('a drag sets the hand before launch without cycling against a stationary boat',()=>{
  const {s,hand,tick}=rig()
  s.towTension=.08
  assert.equal(tick().gather,0,'residual line tension alone started a reach')
  s.haul=.245
  const first=tick()
  assert.ok(first.contact.reach>0 && first.load>0 && first.contact.grip===0)
  assert.equal(tick(7).seated,1)
  assert.equal(tick(3).contact.grip,1)
  const start=tick(13).target.clone()
  const held=tick(30)
  assert.equal(held.target.distanceTo(start),0)
  assert.equal(held.lead,0)
  assert.equal(held.slip,0)
  assert.ok(held.load>.8)
  hand.reset()
  const reset=hand.sample(.4,1,1)
  assert.equal(reset.contact.reach+reset.slip+reset.load+reset.cast,0)
})

test('the hand slides only on the return and settles after a reversal or tie',()=>{
  const {s,hand,tick}=rig()
  s.haul=1
  tick(24)
  function run(n:number,speed:number){
    s.towSpeed=speed
    for(let i=0;i<n;i++){
      s.hauled+=speed*STEP
      const p=tick()
      assert.equal(p.seated,1)
      assert.equal(p.contact.grip,1)
      if(p.lead>=0)assert.equal(p.slip,0)
    }
    return hand.sample(1,1,1)
  }
  assert.ok(run(17,.3).lead>.9)
  assert.ok(run(25,.3).slip>.16)
  const quiet=hand.sample(1,1,.2)
  assert.ok(quiet.slip<.01)
  s.haul=0
  assert.ok(run(4,-.3).lead>.35)
  assert.ok(run(21,-.3).slip>.16)
  s.towSpeed=0
  s.hauled=s.haul=1
  s.secured=true
  assert.ok(tick().pull>.99)
  assert.equal(tick(30).gather,0)
  assert.equal(tick().load,0)
})

test('a floating skiff can be drawn from the road before the flood alarm',()=>{
  const {s,k,tick}=rig()
  k.x=roadX(-26)
  k.y=roadY(-26)
  s.haul=1
  k.yaw=.72
  const turning=tick(12)
  assert.ok(turning.contact.reach>0 && turning.seated===0 && turning.contact.grip===0)
  k.yaw=1.45
  k.speed=.2
  assert.equal(tick(8).seated,0)
  k.speed=0
  const first=tick(4)
  const station=first.roadPickup
  assert.ok(station && station.distanceTo(new Vector3(k.x-.18,k.y+.69,-25.627))<1e-6)
  assert.ok(first.contact.grip>0 && first.target.distanceTo(station)<1e-6)
  const draw=tick(20)
  assert.ok(draw.target.x<k.x-.55 && draw.contact.grip===1)
  // A retreat releases the road station before the arm takes a fresh
  // hold at the top of the ramp.
  k.x+=.3
  k.speed=2.1
  assert.ok(tick(9).roadPickup===station)
  assert.equal(tick(12).gather,0)
  k.x=refugeX(-26)
  k.y=1.69
  k.speed=0
  const high=tick(16)
  assert.ok(!high.roadPickup && high.target.x>10.7 && high.contact.grip===1)
})

test('a pull while climbing gets a look before the keeper can turn and catch the line',()=>{
  const {s,k,hand,tick}=rig()
  k.x=10
  k.speed=2.1
  k.yaw=-Math.PI/2
  s.haul=.7
  assert.ok(tick().check>0)
  const running=tick(45)
  assert.ok(running.check>.96 && !running.gather && !running.contact.grip)
  assert.equal(hand.sample(1,1,0).check,0)
  k.x=refugeX(-26)
  k.yaw=1.46-2*Math.PI
  k.speed=0
  const catching=tick(13)
  assert.ok(catching.contact.grip===1 && catching.check<.08 && !catching.roadPickup)
  hand.reset()
  assert.equal(hand.sample(1,1,1).check,0)
})
