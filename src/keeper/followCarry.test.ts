import assert from 'node:assert/strict'
import test from 'node:test'
import { Line3, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { homecoming } from '../village/homecoming'
import { runPoint } from '../village/reunion'
import keeper from './index'

test('the keeper carries clear of Pip, looks down at him and answers a whistle on the flags',t=>{
  const scene=new Scene(),sim=createSim(),story=opening(),z=-68.7
  sim.time=8
  sim.moon=story.welcomeAt=story.callAt=0
  const k={x:roadX(z),y:roadY(z),z,yaw:0,speed:0,stride:0,raise:.45,
    home:true,waiting:false,lantern:new Vector3()}
  const ctx={scene,sim,keeper:k,story,quality:'high',controls:{reduced:false}} as unknown as Context
  const walk=scene.userData.entrance=homecoming(ctx), actor=keeper(ctx)
  const find=(name:string)=>scene.getObjectByName(name)!
  const lamp=find('Hurricane lantern'), face=find('Storm hood'), hips=find('Hips')
  const tip=find('Fingertip'), lip=find('Whistle'), palm=find('Palm'), grip=find('Bail grip')
  const axis=new Line3(),p=new Vector3(),near=new Vector3(),pip=new Vector3(),last=new Vector3()
  const gap=(v:Vector3)=>axis.closestPointToPoint(v,true,near).distanceTo(v)
  let floor=Infinity,dog=Infinity,body=Infinity,other=Infinity,peak=0,samples=0
  function tick(){
    sim.time+=STEP
    walk.update(STEP)
    actor.update!(STEP)
    if(!walk.follow.active)return
    actor.render!(0,1)
    lamp.getWorldPosition(axis.start)
    lamp.localToWorld(axis.end.set(0,-.37,0))
    assert.ok(grip.getWorldPosition(p).distanceTo(axis.start)<1e-6 && axis.start.y-axis.end.y>.35)
    if(samples++)peak=Math.max(peak,axis.start.distanceTo(last))
    last.copy(axis.start)
    // Enclose the 92 mm stays in a capsule. Bound the next stone
    // across its width, including the proud noses of the worn flight.
    const tread=Math.ceil((-axis.end.z-69.013+.15)/.344)
    floor=Math.min(floor,axis.end.y-.095-Math.min(4.08,2.12+.1625*tread))
    runPoint(walk.dash.stride,pip)
    pip.y+=.5
    dog=Math.min(dog,gap(pip)-.095)
    body=Math.min(body,gap(hips.getWorldPosition(p))-.095)
    other=Math.min(other,gap(palm.getWorldPosition(p))-.095,gap(lip.getWorldPosition(p))-.095)
  }
  try{
    for(let i=0;i<1050 && walk.follow.stride<16;i++)tick()
    assert.equal(walk.follow.stride,16)
    pip.sub(face.getWorldPosition(p)).normalize()
    assert.ok(face.getWorldDirection(p).negate().dot(pip)>.95,'watching Pip')
    story.callAt=sim.time
    for(let i=0;i<18;i++)tick()
    assert.ok(tip.getWorldPosition(p).distanceTo(lip.getWorldPosition(near))<1e-5)
    sim.moon=1
    for(let i=0;i<620 && walk.follow.active;i++)tick()
    assert.ok(!walk.follow.active && samples>600)
    t.diagnostic(JSON.stringify({samples,floor,dog,body,other,peak}))
    assert.ok(floor>.12 && dog>.19 && body>.25 && other>.23)
    assert.ok(peak<.13,'bail jumped between ticks')
  }finally{actor.dispose!()}
})
