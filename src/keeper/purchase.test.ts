import assert from 'node:assert/strict'
import test from 'node:test'
import { Quaternion, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { createSim } from '../sim'
import { opening } from '../story/state'
import keeper from './index'

test('the keeper sits into the first pull and shifts over his heel ahead of each draw',()=>{
  const scene=new Scene(),sim=createSim(),story={...opening(),towTension:0,towSpeed:0}
  story.stop='skiff'
  story.afloat=true
  const k={x:11.4,y:1.69,z:-26,yaw:1.46,speed:0,stride:0,raise:.79,
    home:false,waiting:false,lantern:new Vector3()}
  const actor=keeper({scene,sim,keeper:k,story,controls:{reduced:false}} as unknown as Context)
  const hips=scene.getObjectByName('Hips')!,hand=scene.userData.keeperHaul
  const feet=hips.children.filter(o=>o.name==='Thigh').map(o=>o.getObjectByName('Ankle')!)
  const anchors=feet.map(o=>o.getWorldPosition(new Vector3())),v=new Vector3()
  const start=hips.position.y
  function tick(){
    sim.step(STEP)
    actor.update!(STEP)
    actor.render!(STEP,1)
    for(let i=0;i<2;i++)assert.ok(feet[i].getWorldPosition(v).distanceTo(anchors[i])<1e-6)
  }
  try{
    // Progress stays zero through the first fifth of a second.
    story.haul=1
    for(let i=1;i<=13;i++){
      story.towTension=i/13
      tick()
      if(i===2)assert.ok(hips.position.y<start-.003)
      if(i===5)assert.ok(hips.position.y<start-.03 && hips.position.y>start-.055)
      if(i===11)assert.ok(hips.position.z>.013 && hips.position.y<start-.09)
    }
    assert.equal(hand.grip,1)
    // Compare the hip at the same hand position on both halves of
    // successive strokes. A rigid arm/body cycle would give no lead.
    story.towSpeed=.36
    let draws=0,returns=0,back=0,forward=0
    for(let i=1;i<=136;i++){
      const x=hand.palm.x,z=hips.position.z
      story.hauled=i*STEP*story.towSpeed
      tick()
      if(i<14)continue
      const dx=hand.palm.x-x,t=(10.975-x)/dx
      if(!(t>0 && t<=1))continue
      const atMidpoint=z+t*(hips.position.z-z)
      if(dx>0){draws++; back+=atMidpoint}
      else {returns++; forward+=atMidpoint}
    }
    assert.ok(draws>=2 && returns>=2)
    assert.ok(back/draws-forward/returns>.025)
    story.haul=story.hauled
    story.towTension=story.towSpeed=0
    for(let i=0;i<42;i++)tick()
    assert.equal(hand.reach,0)
    assert.ok(Math.abs(hips.position.y-start)<.01 && Math.abs(hips.position.z)<.002)
  }finally{actor.dispose!()}
})

test('tracking the skiff leaves both boots planted until the keeper releases the line',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  story.stop='skiff'
  story.afloat=true
  story.haul=story.towTension=1
  const k={x:11.4,y:1.69,z:-26,yaw:1.42,speed:0,stride:0,raise:.79,
    home:false,waiting:false,lantern:new Vector3()}
  const actor=keeper({scene,sim,keeper:k,story,controls:{reduced:false}} as unknown as Context)
  const boots=scene.getObjectByName('Hips')!.children
    .filter(node=>node.name==='Thigh').map(node=>node.getObjectByName('Ankle')!)
  assert.equal(boots.length,2)
  function tick(){
    sim.step(STEP)
    actor.update!(STEP)
    actor.render!(STEP,.5)
  }
  try{
    for(let i=0;i<15;i++)tick()
    const positions=boots.map(o=>o.getWorldPosition(new Vector3()))
    const angles=boots.map(o=>o.getWorldQuaternion(new Quaternion()))
    const p=new Vector3(),q=new Quaternion()
    story.towSpeed=.37
    for(let i=1;i<=126;i++){
      story.hauled=i*STEP*story.towSpeed
      k.yaw=1.42+.26*Math.sin(.015*i)
      tick()
      for(let j=0;j<2;j++){
        assert.ok(boots[j].getWorldPosition(p).distanceTo(positions[j])<1e-6)
        assert.ok(boots[j].getWorldQuaternion(q).angleTo(angles[j])<1e-6)
      }
    }
    story.haul=story.hauled
    story.towSpeed=story.towTension=0
    for(let i=0;i<42;i++)tick()
    assert.ok(boots[0].getWorldPosition(p).distanceTo(positions[0])>.02)
  }finally{actor.dispose!()}
})
