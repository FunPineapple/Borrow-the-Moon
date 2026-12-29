import assert from 'node:assert/strict'
import test from 'node:test'
import { type BufferGeometry, Euler, Quaternion, Scene, SkinnedMesh, Vector3 } from 'three'
import type { Context, Keeper } from '../api'
import { STEP } from '../api'
import { roadX } from '../layout'
import { createSim } from '../sim'
import { opening, SCRATCH_AT } from '../story/state'
import { callPip } from '../interaction/whistle'
import createKeeper from '../keeper'
import journey from '../journey'
import { berth, follow, landing } from './follow'
import terrier from './index'

function setup() {
  const scene=new Scene()
  const sim=createSim(), story=opening()
  const x=roadX(berth)
  const keeper:Keeper={
    x, y:sim.sample(x,berth).bed, z:berth, yaw:Math.PI/2, speed:0,
    stride:0, raise:0, waiting:false, home:false, lantern:new Vector3(),
  }
  const hull={
    position:new Vector3(5.35,-.28,berth),
    rotation:new Quaternion().setFromEuler(new Euler(.03,-Math.PI/2,.08,'YXZ')),
  }
  scene.userData.boats=[null,null,hull]
  const ctx={scene,sim,keeper,story,controls:{reduced:false}} as unknown as Context
  return {scene,sim,story,keeper,hull,ctx}
}

test('terrier follows heeled hull, waits for a dry berth, and springs to the first stone',()=>{
  const {sim,story,hull,keeper,ctx}=setup()
  const motion=follow(ctx,story)
  function tick(n:number) {
    for(let i=0;i<n;i++){
      sim.step(STEP)
      motion.update(STEP)
    }
  }
  story.stop='skiff'
  story.secured=true
  story.hauled=story.haul=1
  hull.position.x+=.01
  tick(120)
  assert.ok(story.pet.distanceTo(new Vector3(0,.51,-1.28).applyQuaternion(hull.rotation).add(hull.position))<1e-6)
  assert.equal(story.rescued,false)
  story.secured=false
  sim.moon=1
  tick(540)
  assert.equal(story.rescued,false)
  story.secured=true
  keeper.x+=2.15
  tick(90)
  assert.equal(story.rescued,false)
  keeper.x-=2.15
  let flight=0, peak=0
  for(let i=0;i<120 && !story.rescued;i++){
    tick(1)
    if(motion.frames.b.jump>0)flight++
    peak=Math.max(peak,story.pet.y)
  }
  assert.equal(story.rescued,true)
  assert.ok(flight>=32 && flight<47)
  assert.ok(peak>keeper.y+.26)
  assert.ok(story.pet.distanceTo(new Vector3(landing,sim.sample(landing,berth).bed,berth))<1e-6)
  tick(31)
  assert.ok(motion.frames.b.shake>.9)
  motion.reset()
  assert.equal(story.rescued,false)
  assert.equal(motion.frames.b.shake,0)
})

test('a whistle in midair carries both yaps through touchdown without turning the head',()=>{
  const {scene,sim,story,ctx}=setup()
  const dog=terrier(ctx)
  const head=scene.getObjectByName('Lookout')!,jaw=scene.getObjectByName('Jaw')!
  const step=()=>{sim.step(STEP);dog.update!(STEP)}
  sim.moon=1
  for(let i=0;i<540;i++)step()
  story.stop='skiff'
  story.secured=true
  story.hauled=story.haul=1
  for(let i=0;i<120&&scene.userData.terrier.b.jump<.5;i++)step()
  assert.ok(scene.userData.terrier.b.jump>=.5&&!story.rescued)
  assert.ok(callPip(ctx))
  const called=story.callAt
  for(let i=1;i<=99;i++){
    step()
    if(i!==29&&i!==34&&i!==48&&i!==52&&i!==99)continue
    assert.ok(story.rescued)
    story.callAt=-100
    dog.render!(STEP,1)
    const plain=jaw.rotation.x,turn=head.quaternion.clone()
    story.callAt=called
    dog.render!(STEP,1)
    assert.ok(head.quaternion.equals(turn))
    if(i===99)assert.equal(jaw.rotation.x,plain)
    else if(i===29||i===48)assert.ok(jaw.rotation.x>-.06)
    else {
      assert.ok(jaw.rotation.x<-.45,'missed yap '+i)
      ctx.controls.reduced=true
      dog.render!(STEP,1)
      assert.ok(jaw.rotation.x<-.23&&jaw.rotation.x>-.3)
      ctx.controls.reduced=false
    }
  }
  dog.dispose!()
})

test('a whistle yields to the landing, then brings a paw and a second greeting at home',()=>{
  const {ctx,sim,scene,story,keeper}=setup()
  const route=journey(ctx)
  const handler=createKeeper(ctx), dog=terrier(ctx)
  const world=(name:string)=>scene.getObjectByName(name)!.getWorldPosition(new Vector3())
  function tick(draw=false){
    sim.step(STEP)
    route.update!(STEP)
    handler.update!(STEP)
    dog.update!(STEP)
    if(draw){
      handler.render!(STEP,1)
      dog.render!(STEP,1)
    }
  }
  sim.moon=sim.gateTarget=1
  story.secured=true
  story.haul=story.hauled=1
  for(let i=0;i<2300&&!story.rescued;i++)tick()
  assert.ok(story.rescued)
  story.callAt=sim.time
  for(let i=0;i<56;i++){
    tick(true)
    assert.ok(world('Fingertip').distanceTo(world('Whistle'))>.3)
  }
  assert.ok(scene.userData.keeperStroke>.98)
  story.lit[0]=story.lit[1]=true
  story.pipLine=story.beacon=story.bell=1
  for(let i=0;i<3200&&!keeper.home;i++)tick()
  assert.ok(keeper.home)
  // Cover the road again, then draw the tide out while Pip offers a paw.
  sim.moon=.5
  for(let i=0;i<210;i++)tick(true)
  const feet=scene.getObjectsByProperty('name','Ankle').filter(o=>o.type==='Group')
  assert.equal(feet.length,2)
  const boots=feet.map(o=>o.getWorldPosition(new Vector3()))
  const position=story.pet.clone(), paw=world('Paw 1')
  const handle=scene.getObjectByName('Hurricane lantern')!
  const grip=scene.getObjectByName('Bail grip')!
  let contact=0
  story.callAt=sim.time
  for(let i=1;i<=210;i++){
    tick(true)
    assert.ok(story.pet.distanceTo(position)<.002,'Pip moved during the greeting')
    feet.forEach((o,j)=>assert.ok(o.getWorldPosition(new Vector3()).distanceTo(boots[j])<.002))
    // The wire must turn with his fingers and the base of his palm must
    // stay inside the knitted cuff as he bends to stroke the dog.
    const wire=new Vector3(1,0,0).applyQuaternion(handle.quaternion)
    assert.ok(wire.distanceTo(new Vector3(1,0,0).applyQuaternion(grip.quaternion))<1e-6)
    const wrist=new Vector3(0,.068,-.002).applyQuaternion(grip.quaternion)
    assert.ok(Math.hypot(wrist.x,wrist.z)<.035)
    if(i>=11&&i<=28)assert.ok(world('Fingertip').distanceTo(world('Whistle'))<.001)
    if(i===34||i===52)assert.ok(scene.getObjectByName('Jaw')!.rotation.x<-.4)
    if(i===90||i===112)assert.ok(world('Paw 1').y>paw.y+.08)
    if(i===90)sim.moon=1
    const crown=scene.getObjectByName('Lookout')!.localToWorld(new Vector3(0,.167,-.04))
    const gap=world('Palm').distanceTo(crown)
    if(gap<.05)contact++
    if(i===112)assert.ok(gap<.08,'The keeper lost contact with Pip')
  }
  assert.ok(contact>20)
  assert.ok(world('Paw 1').distanceTo(paw)<.01)
  assert.equal(scene.userData.keeperStroke,0)
  handler.dispose!()
  dog.dispose!()
})

test('a long scratch keeps the palm and crown together, then returns the paw to the same stone',()=>{
  const {ctx,keeper,sim,story,scene}=setup()
  const route=journey(ctx)
  const handler=createKeeper(ctx), dog=terrier(ctx)
  function tick(){
    sim.step(STEP)
    route.update!(STEP)
    handler.update!(STEP)
    dog.update!(STEP)
  }
  function draw(alpha:number){
    handler.render!(STEP,alpha)
    dog.render!(STEP,alpha)
  }
  sim.moon=sim.gateTarget=1
  story.secured=true
  story.lit[0]=story.lit[1]=true
  story.haul=story.hauled=story.pipLine=story.beacon=story.bell=1
  for(let i=0;i<6000&&!keeper.home;i++)tick()
  assert.ok(keeper.home)
  for(let i=0;i<180;i++)tick()
  draw(1)
  const paw=scene.getObjectByName('Paw 1')!, foot=paw.getWorldPosition(new Vector3())
  const palm=scene.getObjectByName('Palm')!, head=scene.getObjectByName('Lookout')!
  const eyes=scene.getObjectByName('Eyes')!, seat=story.pet.clone()
  const v=new Vector3(),crown=new Vector3()
  for(const reduced of [false,true]){
    ctx.controls.reduced=reduced
    const at=story.callAt=sim.time
    let closest=Infinity,widest=0,left=Infinity,right=-Infinity, high=0,rest=0,nudge=0
    for(let i=1;i<=600;i++){
      if(i===180)sim.moon=0
      if(i===390)sim.moon=1
      tick()
      story.scratch=Math.max(0,sim.time-at-SCRATCH_AT)
      if(i<130)continue
      draw(i%2?.5:1)
      assert.equal(scene.userData.keeperStroke,1)
      assert.ok(story.pet.distanceTo(seat)<.002)
      const lift=paw.getWorldPosition(v).y-foot.y
      if(i===138)high=lift
      if(i===215)rest=lift
      if(i===252)nudge=lift
      if(i>=380)assert.ok(v.distanceTo(foot)<.01)
      if(i>=150)assert.ok(eyes.scale.y<.03)
      const gap=palm.getWorldPosition(v).distanceTo(head.localToWorld(crown.set(0,.167,-.04)))
      closest=Math.min(closest,gap)
      widest=Math.max(widest,gap)
      left=Math.min(left,v.x)
      right=Math.max(right,v.x)
    }
    assert.ok(widest<.06,'palm to crown '+closest+'–'+widest)
    assert.ok(right-left>.025,'hand stopped moving')
    assert.ok(high>nudge+.015 && nudge>rest+.006 && rest>.02,'Pip should reach, relax and ask once more')
    for(let i=0;i<115;i++)tick()
    draw(1)
    assert.equal(scene.userData.keeperStroke,0)
    assert.ok(paw.getWorldPosition(v).distanceTo(foot)<.01)
  }
  handler.dispose!()
  dog.dispose!()
})

for(const quality of ['low','high'] as const)
test(`${quality} rig fits the combined keeper budget and preserves fixed-step coordinates`,()=>{
  const {ctx,story,sim,scene}=setup()
  ctx.quality=quality
  const rig=terrier(ctx)
  const handler=createKeeper(ctx)
  const dog=scene.getObjectByName('The terrier')!
  let tris=0, calls=0
  dog.traverse(node=>{
    if(!(node instanceof SkinnedMesh))return
    calls++
    const g:BufferGeometry=node.geometry
    tris+=(g.index?.count??g.getAttribute('position').count)/3
    // The coat shader fetches only skinIndex.x. Guard that contract for
    // every vertex of the merged head and body on both quality tiers.
    const joints=g.getAttribute('skinIndex'), weights=g.getAttribute('skinWeight')
      const normal=g.getAttribute('normal')
      assert.ok(normal.array instanceof Int16Array && normal.normalized && normal.itemSize===3)
    const count=g.getAttribute('position').count
    assert.ok(joints.count===count && weights.count===count)
    assert.ok(joints.itemSize===4 && weights.itemSize===4)
    for(let i=0;i<count;i++){
      const joint=joints.getX(i)
      if(!Number.isInteger(joint)||joint<0||joint>=node.skeleton.bones.length||
         weights.getX(i)!==1||weights.getY(i)!==0||weights.getZ(i)!==0||weights.getW(i)!==0)
        assert.fail('expected one joint at vertex '+i+' of '+node.name)
    }
    for(const attr of Object.values(g.attributes)){
      for (const v of attr.array)if(!Number.isFinite(v))assert.fail('non-finite vertex')
    }
  })
  assert.ok(tris>5000)
  assert.equal(calls,2)
  let all=0
  scene.traverse(node=>{
    if(!('geometry' in node))return
    const g=node.geometry as BufferGeometry
    all+=(g.index?.count??g.getAttribute('position').count)/3
  })
  // Includes the original keeper and lantern (24,988), pet and contact
  // shadow (59,310), side-view details, lined oilskin and continuous
  // ankles. The last two run in the existing skinned draw on both tiers.
  assert.ok(all<84298+(quality==='low'?21000:50000),String(all))
  handler.dispose!()
  sim.moon=1
  story.stop='skiff'
  story.secured=true
  story.hauled=1
  for(let i=0;i<620;i++) {
    sim.step(STEP)
    rig.update!(STEP)
    const probe=story.pet.clone()
    rig.render!(STEP,.25)
    rig.render!(STEP,.67)
    assert.ok(story.pet.equals(probe))
    assert.ok(Number.isFinite(dog.position.y))
  }
  assert.ok(story.rescued)
  rig.reset!()
  assert.equal(story.rescued,false)
  rig.dispose!()
  assert.equal(scene.children.length,0)
})
