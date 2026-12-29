import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshStandardMaterial, Raycaster, Scene, SkinnedMesh, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../api'
import journey from '../journey'
import createKeeper from '../keeper'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { createPavers } from '../street/pavers'
import { createRefuges } from '../street/refuges'
import { follow } from './follow'
import terrier from './index'

test('Pip takes short backward steps, keeping a planted paw through the cord pull',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const keeper:Keeper={x:0,y:0,z:0,yaw:0,stride:0,speed:0,raise:0,
    waiting:false,home:false,lantern:new Vector3()}
  const ctx={scene,sim,keeper,story,quality:'low',controls:{reduced:false}} as unknown as Context
  const route=journey(ctx), dog=terrier(ctx)
  story.skiff.set(7,.17,-26)
  story.secured=true
  story.haul=story.hauled=1
  sim.gateTarget=sim.moon=1
  const paws=[0,1,2,3].map(i=>scene.getObjectByName('Paw '+i)!)
  const last=paws.map(()=>new Vector3()), now=new Vector3()
  const moving=[false,false,false,false]
  let samples=0, worst=0
  for(let i=0;i<5400&&story.pipLine<1;i++){
    if(story.stop==='signal'){
      story.lit[0]=true
      story.pipLine=0
    }
    sim.step(STEP)
    route.update!(STEP)
    dog.update!(STEP)
    if(story.pipLine<.35||story.pipLine>.92)continue
    for(const alpha of [.5,1]){
      dog.render!(STEP,alpha)
      let best=Infinity
      for(const [j,paw] of paws.entries()){
        paw.localToWorld(now.set(0,-.034,-.017))
        const height=now.y-roadY(now.z)
        if(height>.016)moving[j]=true
        if(samples && Math.abs(height)<.003)
          best=Math.min(best,Math.hypot(now.x-last[j].x,now.z-last[j].z))
        last[j].copy(now)
      }
      if(samples++)worst=Math.max(worst,best)
    }
  }
  assert.ok(story.pipLine===1 && samples>100 && moving.every(Boolean),'incomplete steps')
  assert.ok(worst<.001,'best support slipped '+worst+' metres')
  dog.dispose!()
})

for(const quality of ['low','high'] as const)
test('seated paws settle on the individual stones of the steep bell approach ('+quality+')',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const keeper={x:roadX(-61),y:0,z:-61,home:false}
  const ctx={scene,sim,keeper,story,quality,controls:{reduced:false}} as unknown as Context
  const material=new MeshStandardMaterial()
  const stones=createPavers(ctx,material)
  const street=scene.getObjectByName('Quay causeway')!
  const rig=terrier(ctx)
  story.rescued=true
  const z=-60.46,x=roadX(z)-.54
  const frames=scene.userData.terrier
  for(const pose of [frames.a,frames.b]){
    pose.p.set(x,ctx.sim.sample(x,z).bed,z)
    pose.yaw=-.5066
    pose.sit=1
  }
  rig.render!(STEP,.5)
  // Check real pad positions against an independent raycast. The centre
  // alone may be over a deep joint while an outer toe carries the load.
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(let i=0;i<4;i++){
    const ankle=scene.getObjectByName('Paw '+i)!
    let gap=Infinity
    for(const [dx,dz] of [[0,-5],[-24,-27],[-9,-40],[9,-40],[24,-27]]){
      const p=ankle.localToWorld(new Vector3(dx*.001,-.034,dz*.001))
      ray.ray.origin.copy(p).y+=.15
      const hit=ray.intersectObject(street)[0]
      if(hit)gap=Math.min(gap,p.y-hit.point.y)
    }
    assert.ok(Math.abs(gap)<.003,'Paw '+i+' gap '+gap)
  }
  rig.dispose!()
  stones.dispose!()
  material.dispose()
})

test('Pip leaves room behind the keeper on the skew descent at the last bend',()=>{
  const sim:Context['sim']=createSim(),story=opening()
  const keeper:Keeper={x:0,y:0,z:0,yaw:0,stride:0,speed:0,raise:0,
    waiting:false,home:false,lantern:new Vector3()}
  const ctx={scene:new Scene(),sim,story,keeper} as Context
  const path=journey(ctx), dog=follow(ctx,story)
  // Supply the tied skiff and solved signals. The jump, flood response
  // and both travellers' paths still run through their fixed updates.
  story.skiff.set(7,.17,-26)
  story.secured=true
  story.haul=story.hauled=story.pipLine=story.beacon=1
  story.lit[0]=story.lit[1]=true
  sim.gateTarget=sim.moon=1
  const inside=(offset:number)=>offset>.34 && offset<1.65
  let flood=-1, sheltered=false, samples=0, clearance=Infinity
  for(let i=0;i<90/STEP;i++){
    if(flood<0 && keeper.z< -55.85)flood=i
    if(flood>=0)sim.moon=i-flood<8/STEP ? 0 : 1
    const last=keeper.x
    sim.step(STEP)
    path.update!(STEP)
    dog.update(STEP)
    if(keeper.z!==-56 || !story.rescued)continue
    const pet=story.pet
    if(keeper.y>1.68 && pet.y>1.68)sheltered=true
    if(!sheltered || keeper.x>=last)continue
    const lane=keeper.x-roadX(keeper.z)
    if(lane<=0)break
    // Exclude turns at both ends. Each lane follows the bend, but the
    // cloth needs actual separation in world space between the two.
    if(!inside(lane)||!inside(pet.x-roadX(pet.z))||Math.abs(pet.z+56)>.35)continue
    clearance=Math.min(clearance,pet.x-keeper.x)
    samples++
  }
  assert.ok(samples>=10,'interior descent samples '+samples)
  assert.ok(clearance>.60,'gap behind the coat '+clearance)
})

test('the downhill turn clears the upper board and lands on the next tread',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const keeper={x:19.846,y:1.03024,z:-56,home:false}
  const ctx={scene,sim,keeper,story,quality:'high',controls:{reduced:false}} as unknown as Context
  const material=new MeshStandardMaterial(), stairs=createRefuges(ctx,material)
  const boards=scene.getObjectByName('Storm refuges • side stairs')!
  const rig=terrier(ctx)
  story.rescued=true
  // Consecutive fixed steps on the descent after a flood at the last bend.
  // The forepaw used to cut 93 mm into the next board between these poses.
  const {a,b}=scene.userData.terrier
  a.p.set(20.33333,1.49858,-55.78465)
  b.p.set(20.30830,1.48110,-55.78104)
  Object.assign(a,{time:180+34*STEP,yaw:-35.95454,speed:1.52961,cycle:649.31155,sit:.03020})
  Object.assign(b,{time:180+35*STEP,yaw:-35.96130,speed:1.51728,cycle:649.54183,sit:.02778})
  const paw=scene.getObjectByName('Paw 0')!
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
  for(const alpha of [.25,.5,.75,1]){
    rig.render!(STEP,alpha)
    let gap=Infinity
    // The outer ankle fringe clears the riser as the inner toes touch down.
    for(const [x,y,z] of [[-37,-32,8],[32,-32,-46],[24,-34,-27],[9,-34,-40]]){
      const p=paw.localToWorld(new Vector3(.001*x,.001*y,.001*z))
      ray.ray.origin.copy(p).y+=.15
      const hit=ray.intersectObject(boards)[0]
      if(hit)gap=Math.min(gap,p.y-hit.point.y)
    }
    assert.ok(gap>-.012 && gap<.024,'forepaw gap '+gap+' at '+alpha)
  }
  rig.dispose!()
  stairs.dispose!()
  material.dispose()
})

test('Pip can answer a whistle under the oilskin on the cord landing',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const keeper={x:10.05,y:1.69,z:-46,yaw:18.64724,stride:436.33086,speed:0,
    raise:.28318,home:false,waiting:false,lantern:new Vector3()}
  const ctx={scene,sim,keeper,story,quality:'high',controls:{reduced:false}} as unknown as Context
  const handler=createKeeper(ctx), rig=terrier(ctx)
  const face=scene.getObjectByName('Shaggy terrier • Cream and cinnamon') as SkinnedMesh
  const cloth=scene.getObjectByName('Oilskin, satchel and boots') as SkinnedMesh
  const jaw=scene.getObjectByName('Jaw')!, ear=scene.getObjectByName('Port ear')!
  const frames=scene.userData.terrier
  story.rescued=true
  story.pet.set(10.29043,1.69,-45.83999)
  story.callAt=140.65
  for(const pose of [frames.a,frames.b]){
    pose.p.copy(story.pet)
    Object.assign(pose,{yaw:-22.90999,sit:1,ears:.92,wag:.84,gaze:-.8004,lift:.48})
  }
  const v=new Vector3()
  const column=()=>Math.floor(v.x*50)+Math.floor(v.z*50)*1024
  // Compare the lowest skinned hem and highest hairs in shared 2 cm
  // columns. Breathing and the ear springs continue through both barks.
  for(const tick of [0,9,34,41,53,59]){
    frames.a.time=frames.b.time=sim.time=story.callAt+tick*STEP
    handler.update!(STEP)
    handler.render!(STEP,1)
    rig.render!(STEP,1)
    scene.updateMatrixWorld(true)
    const hem=new Map<number,number>()
    const joints=cloth.geometry.getAttribute('skinIndex')
    for(let i=0;i<joints.count;i++){
      if(cloth.skeleton.bones[joints.getX(i)].name!=='Coattails')continue
      cloth.getVertexPosition(i,v).applyMatrix4(cloth.matrixWorld)
      const key=column()
      hem.set(key,Math.min(v.y,hem.get(key)??Infinity))
    }
    let gap=Infinity
    const n=face.geometry.getAttribute('position').count
    for(let i=0;i<n;i++){
      face.getVertexPosition(i,v).applyMatrix4(face.matrixWorld)
      gap=Math.min(gap,(hem.get(column())??Infinity)-v.y)
    }
    assert.ok(gap>0 && gap<.10,'hem gap '+gap+' at '+tick)
    if(tick===9)assert.ok(ear.rotation.y<-.05)
    if(tick===34||tick===53)assert.ok(jaw.rotation.x<-.4)
  }
  rig.dispose!()
  handler.dispose!()
})
