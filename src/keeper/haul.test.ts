import assert from 'node:assert/strict'
import test from 'node:test'
import { Object3D, Scene, SkinnedMesh, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { createSim } from '../sim'
import { opening } from '../story/state'
import keeper from './index'

function rig() {
  const scene=new Scene(), sim=createSim(), story=opening()
  story.stop='skiff'
  story.afloat=true
  story.pet.set(1,1,-27)
  const k={x:11.4,y:1.69,z:-26,yaw:1.46,speed:0,stride:0,raise:.79,
    home:false,waiting:false,lantern:new Vector3()}
  const actor=keeper({scene,sim,keeper:k,story,controls:{reduced:false}} as unknown as Context)
  const hand=scene.userData.keeperHaul
  function tick(travel:number){
    story.hauled=travel
    sim.step(STEP)
    actor.update!(STEP)
    actor.render!(STEP,1)
  }
  return {scene,sim,story,actor,hand,k,tick}
}

test('hauling tracks the moving hull and yields to a whistle or a retreat',()=>{
  const {scene,sim,story,actor,hand,k,tick}=rig()
  const feet:Object3D[]=[]
  scene.traverse(node=>{if(node.name==='Ankle' && node.type==='Group')feet.push(node)})
  assert.equal(feet.length,2)
  const soles=feet.map(o=>o.getWorldPosition(new Vector3()))
  const wrist=scene.getObjectByName('Open hand')!
  const lamp=scene.getObjectByName('Hurricane lantern')!
  const bail=scene.getObjectByName('Bail grip')!
  const pos=new Vector3(),v=new Vector3()
  const start=new Vector3(11.22,2.38,-25.627)
  let low=Infinity, high=-Infinity
  story.haul=1
  for(let i=0;i<105;i++){
    tick(i<67 ? i*.008 : .536-(i-67)*.004)
    for(let j=0;j<2;j++)assert.ok(feet[j].getWorldPosition(pos).distanceTo(soles[j])<1e-6)
    assert.ok(lamp.getWorldPosition(pos).distanceTo(bail.getWorldPosition(v))<1e-6)
    assert.ok(Math.abs(hand.axis.length()-1)<1e-6)
    if(hand.grip>0 && hand.grip<1)assert.ok(hand.palm.distanceTo(start)<1e-5)
    if(hand.grip<1)continue
    low=Math.min(low,hand.palm.x)
    high=Math.max(high,hand.palm.x)
    assert.ok(hand.palm.distanceTo(wrist.localToWorld(pos.set(.0265,-.0298,0)))<1e-7)
    assert.ok(pos.set(0,1,0).applyQuaternion(wrist.quaternion).y>.72)
  }
  assert.ok(high-low>.37)
  story.callAt=sim.time
  for(let i=0;i<18;i++)tick(.4+i*.006)
  assert.equal(hand.grip,0)
  const lip=scene.getObjectByName('Whistle')!,tip=scene.getObjectByName('Fingertip')!
  assert.ok(lip.getWorldPosition(pos).distanceTo(tip.getWorldPosition(v))<1e-5)
  for(let i=0;i<36;i++)tick(.51+i*.006)
  assert.equal(hand.grip,1)
  k.speed=1
  story.afloat=false
  for(let i=0;i<25;i++)tick(.73)
  assert.equal(hand.grip,0)
  assert.equal(hand.reach,0)
  actor.dispose!()
  assert.equal(scene.userData.keeperHaul,undefined)
})

test('curled fingers surround a 20 mm line on the existing oilskin mesh',()=>{
  const {scene,story,actor,hand,tick}=rig()
  story.haul=1
  for(let i=0;i<30;i++)tick(i*.005)
  assert.equal(hand.grip,1)
  scene.updateMatrixWorld(true)
  const mesh=scene.getObjectByName('Oilskin, satchel and boots') as SkinnedMesh
  const index=mesh.geometry.getAttribute('skinIndex')
  const gap=new Map<string,number>(),points=new Map<number,Vector3>()
  let cuff=Infinity
  for(let j=0;j<index.count;j++){
    const name=mesh.skeleton.bones[index.getX(j)].name
    if(name==='Shoulder'){
      const p=mesh.getVertexPosition(j,new Vector3()).applyMatrix4(mesh.matrixWorld).sub(hand.palm)
      const t=Math.max(-.072,Math.min(.068,p.dot(hand.axis)))
      cuff=Math.min(cuff,p.addScaledVector(hand.axis,-t).length())
    }
    if(!/finger|Thumb|Open hand/.test(name))continue
    const p=mesh.getVertexPosition(j,new Vector3()).applyMatrix4(mesh.matrixWorld).sub(hand.palm)
    points.set(j,p.addScaledVector(hand.axis,-p.dot(hand.axis)))
  }
  // Project each triangle edge onto the rope cross-section. A long
  // finger can touch midway between its two rings of vertices.
  const faces=mesh.geometry.index!,v=new Vector3()
  for(let j=0;j<faces.count;j+=3)for(let i=0;i<3;i++){
    const from=faces.getX(j+i),to=faces.getX(j+(i+1)%3)
    const a=points.get(from),b=points.get(to)
    if(!a||!b)continue
    const name=mesh.skeleton.bones[index.getX(from)].name
    v.subVectors(b,a)
    const t=Math.max(0,Math.min(1,-a.dot(v)/(v.lengthSq()||1)))
    const d=v.multiplyScalar(t).add(a).length()
    gap.set(name,Math.min(d,gap.get(name)??Infinity))
  }
  assert.equal(gap.size,6)
  assert.ok(cuff>.016,'cuff distance '+cuff)
  for(const [name,d] of gap)assert.ok(d>.010 && d<.016,name+' distance '+d)
  actor.dispose!()
})

test('the line stays seated until the thumb opens to whistle, then returns before the fingers curl',()=>{
  for(const delay of [9,38,52]){
    const {scene,sim,story,actor,hand,tick}=rig()
    story.haul=1
    for(let i=1;i<=delay;i++)tick(.007*i)
    story.callAt=sim.time
    let opening=false,released=false,closing=false
    scene.userData.belay=(palm:Vector3,axis:Vector3,reach:number,seated:number)=>{
      if(hand.grip>0){
        assert.equal(seated,1)
        assert.equal(reach,1)
        assert.ok(palm.distanceTo(hand.palm)<1e-6 && axis.distanceTo(hand.axis)<1e-6)
        if(hand.grip<1){
          if(released)closing=true
          else opening=true
        }
      }else if(reach===0 && seated===0)released=true
    }
    for(let i=1;i<=51;i++){
      story.hauled=(delay+i)*.007
      sim.step(STEP)
      actor.update!(STEP)
      for(const alpha of [.25,.5,.75,1])actor.render!(STEP,alpha)
    }
    assert.ok(opening && released && closing)
    assert.equal(hand.grip,1)
    actor.dispose!()
  }
})
