import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, Scene, Vector3, type Object3D } from 'three'
import { type Context, STEP } from '../api'
import { stationEvents } from '../audio/stations'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { warningBell } from '../story/bell'
import { advanceStory, opening } from '../story/state'
import { finish } from '../story/workshop'
import keeper from './index'

function landing(reduced:boolean) {
  const scene=new Scene(), sim=createSim(), story=opening()
  const k={x:roadX(-61),y:roadY(-61),z:-61,yaw:1.15,speed:0,stride:0,raise:.62,
    home:false,waiting:false,lantern:new Vector3()}
  story.stop='bell'
  story.pet.set(k.x-.34,k.y,k.z+.52)
  const ctx={scene,sim,story,keeper:k,controls:{reduced}} as unknown as Context
  // Production order matters. The actor renders before the instruments.
  const actor=keeper(ctx), root=new Group(), metal=finish()
  scene.add(root)
  const bell=warningBell(root,metal,reduced,story)
  const wrist=scene.getObjectByName('Open hand')!, rope=root.getObjectByName('Braided bell rope')!
  const stock=root.getObjectByName('Verdigris and burnished lip')!, clapper=root.getObjectByName('Bell clapper')!
  const elbow=scene.getObjectByName('Elbow')!, shoulder=scene.getObjectByName('Shoulder')!
  const tip=scene.getObjectByName('Fingertip')!, lip=scene.getObjectByName('Whistle')!
  const feet:Object3D[]=[]
  scene.traverse(o=>{if(o instanceof Group && o.name==='Ankle')feet.push(o)})
  assert.equal(feet.length,2)
  const soles=feet.map(o=>o.getWorldPosition(new Vector3()))
  const palm=new Vector3(), handle=new Vector3(), axis=new Vector3(), upright=new Vector3()
  const a=new Vector3(), b=new Vector3()
  function tick(){
    sim.step(STEP)
    advanceStory(ctx,STEP)
    if(story.bell)story.stop=null
    actor.update!(STEP)
    bell.update!(STEP)
  }
  function pose(alpha=1){
    actor.render!(STEP,alpha)
    bell.render!(STEP,alpha)
    // Independently measure the forged handle and the channel through
    // the curled fingers. A cached target could agree with itself.
    rope.localToWorld(handle.set(.095*Math.cos(.21),-1.25,-.095*Math.sin(.21)))
    wrist.localToWorld(palm.set(.0265,-.0298,0))
    upright.setFromMatrixColumn(rope.matrixWorld,1).normalize()
    axis.setFromMatrixColumn(wrist.matrixWorld,2).normalize()
    return {
      gap:palm.distanceTo(handle),alignment:-axis.dot(upright),
      angle:stock.rotation.x,tongue:clapper.rotation.x,
      y:palm.y,shoulder:shoulder.getWorldPosition(a).y,
      lip:tip.getWorldPosition(a).distanceTo(lip.getWorldPosition(b)),
      arm:elbow.getWorldPosition(a).distanceTo(shoulder.getWorldPosition(b)),
      feet:Math.max(...feet.map((o,i)=>o.getWorldPosition(a).distanceTo(soles[i]))),
    }
  }
  function dispose(){
    actor.dispose!()
    root.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose()})
    metal.dispose()
  }
  return {story,sim,k,actor,bell,tick,pose,dispose}
}

test('the free hand follows the brass through both directions of a partial bell pull',()=>{
  for(const reduced of [false,true]) {
    const {story,tick,pose,dispose}=landing(reduced)
    try{
      for(let i=0;i<65;i++)tick()
      const ready=pose()
      let fall=0,weight=0
      for(let i=0;i<119;i++){
        story.pull=i<26 ? .77*i/26 : i<42 ? .77 : i<60 ? (60-i)*.77/18 : i===83 ? .39 : 0
        tick()
        for(const alpha of [.25,.75,1]){
          const frame=pose(alpha)
          assert.ok(frame.gap<.001,'ring gap '+frame.gap+' at '+i)
          assert.ok(frame.alignment>.999 && Math.abs(frame.arm-.31)<1e-6)
          assert.ok(frame.feet<1e-6,'stance drift '+frame.feet)
          fall=Math.max(fall,ready.y-frame.y)
          weight=Math.max(weight,ready.shoulder-frame.shoulder)
        }
      }
      assert.ok(fall>.28 && weight>.04)
      assert.equal(story.bell,0)
    }finally{dispose()}
  }
})

test('a whistle releases the hand, then a finished stroke leaves the rope swinging alone',()=>{
  const {story,sim,tick,pose,actor,bell,dispose}=landing(false)
  try{
    for(let i=0;i<60;i++)tick()
    story.pull=.51
    for(let i=0;i<16;i++)tick()
    assert.ok(pose().gap<.001)
    story.callAt=sim.time
    for(let i=0;i<20;i++)tick()
    const call=pose()
    assert.ok(call.gap>.24 && call.lip<1e-5)
    for(let i=0;i<72;i++)tick()
    assert.ok(pose().gap<.001)
    story.pull=.85
    tick()
    assert.equal(story.bell,1)
    assert.ok(pose().gap<.001)
    for(let i=0;i<39;i++)tick()
    assert.ok(pose().gap>.32)
    Object.assign(story,opening(story))
    story.stop='bell'
    actor.reset!()
    bell.reset!()
    assert.ok(pose().gap>.32)
    for(let i=0;i<60;i++)tick()
    assert.ok(pose().gap<.001)
  }finally{dispose()}
})

test('the bell sounds on first clapper contact, independently of render phase and checkpoint replay',()=>{
  const {story,actor,bell,tick,pose,dispose}=landing(false)
  const heard:string[]=[]
  const sounds=stationEvents(story,false,event=>heard.push(event))
  try{
    for(let run=0;run<2;run++){
      Object.assign(story,opening(story))
      story.stop='bell'
      actor.reset!()
      bell.reset!()
      sounds.reset(false)
      assert.equal(story.bellStruck,false)
      let last=pose(),hit=false
      story.pull=1
      for(let i=1;i<=24;i++){
        tick()
        assert.equal(story.bell,1)
        const end=pose(),mid=pose(.5)
        assert.ok(Math.abs(mid.angle-(end.angle+last.angle)/2)<1e-10)
        assert.ok(Math.abs(mid.tongue-(end.tongue+last.tongue)/2)<1e-10)
        assert.equal(pose(0).angle,last.angle)
        const contact=Math.abs(end.angle-end.tongue)>=.4325-1e-10
        if(i===1)assert.ok(!contact)
        hit||=contact
        sounds.update(i*STEP,false)
        assert.equal(story.bellStruck,hit)
        assert.equal(heard.length,run+Number(hit))
        last=end
      }
      assert.equal(heard[run],'bell')
      // The Return bookmark advances the mechanism, then rebases sound.
      sounds.reset(true)
      sounds.update(3,true)
      assert.equal(heard.length,run+1)
    }
  }finally{dispose()}
})
