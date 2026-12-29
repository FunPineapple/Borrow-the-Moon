import assert from 'node:assert/strict'
import test from 'node:test'
import { Line3, Matrix4, Scene, SkinnedMesh, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../api'
import { callPip } from '../interaction/whistle'
import journey from '../journey'
import { setShelter } from '../journey/safety'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { bellPoint, opening } from '../story/state'
import terrier from './index'

function rig(quality:'low'|'high'){
  const scene=new Scene(), sim=createSim(), story=opening()
  const keeper:Keeper={x:roadX(-46),y:roadY(-46),z:-46,yaw:0,speed:0,
    stride:0,raise:0,home:false,waiting:false,lantern:new Vector3()}
  const ctx={scene,sim,story,keeper,quality,controls:{reduced:false}} as unknown as Context
  const dog=terrier(ctx)
  return {scene,sim,story,keeper,ctx,dog}
}

test('the brush trails a whistle, steadies under load and resumes when the line goes slack',()=>{
  const {scene,sim,story,keeper,ctx,dog}=rig('low')
  const tail=scene.getObjectByName('Plume')!, tip=scene.getObjectByName('Plume tip')!
  const {a,b}=scene.userData.terrier
  story.rescued=true
  story.pipLine=.5 // The pawl remembers a half pull even when the rope goes slack.
  for(const pose of [a,b]){
    pose.p.set(keeper.x-.8,keeper.y,-45.5)
    pose.sit=0
    pose.wag=.84
  }
  function sample(time:number,from=0,to=from){
    sim.time=a.time=b.time=time
    a.pull=from
    b.pull=to
    dog.render!(STEP,.5)
    return tail.parent!.worldToLocal(tip.localToWorld(new Vector3(0,.0425,-.013)))
  }
  sim.time=20
  assert.ok(callPip(ctx))
  let full=0, quiet=0, left=Infinity, right=-Infinity, lag=0, high=0, low=0
  for(let i=0;i<=96;i++){
    const now=20+i*STEP
    const free=sample(now)
    const turn=tail.rotation.z
    if(free.x*tail.rotation.z>0)lag++
    full=Math.max(full,Math.abs(free.x))
    high+=free.y
    const pull=sample(now,.5)
    left=Math.min(left,pull.x)
    right=Math.max(right,pull.x)
    low+=pull.y
    // Between the last loaded tick and the reset the line stays free.
    assert.ok(sample(now,1,0).distanceTo(free)<1e-8)
    ctx.controls.reduced=true
    quiet=Math.max(quiet,Math.abs(sample(now).x))
    assert.ok(Math.abs(turn*.45-tail.rotation.z)<1e-8,'changed phase on a motion toggle')
    ctx.controls.reduced=false
    assert.ok(sample(now).distanceTo(free)<1e-8)
  }
  assert.ok(full>.068 && quiet<.6*full,'tip sweep '+[full,quiet])
  const center=(left+right)*.5
  assert.ok(center>.035 && center<.048,'loaded offset '+center)
  assert.ok(right-left>.004 && right-left<.016,'loaded sweep '+(right-left))
  assert.ok((high-low)/97>.045,'height change '+(high-low)/97)
  assert.ok(lag>=5,'tip lag '+lag)
  const end=sample(21.6)
  assert.ok(callPip(ctx))
  assert.ok(sample(21.6).distanceTo(end)<.002,'jump on the earliest repeat whistle')
  keeper.home=true
  dog.update!(STEP)
  scene.userData.keeperStroke=1
  let settled=0
  for(let i=0;i<60;i++){
    const p=sample(story.callAt+6.1+i*STEP)
    settled=Math.max(settled,Math.abs(p.x))
  }
  assert.ok(settled>.006 && settled<.026,'extended scratch sweep '+settled)
  dog.dispose!()
})

test('a retreat releases the current tug once, even below a previous notch',()=>{
  const {scene,sim,story,keeper,ctx,dog}=rig('low')
  const route=journey(ctx)
  story.skiff.set(7,.17,-26)
  story.secured=true
  story.haul=story.hauled=1
  sim.gateTarget=sim.moon=1
  const frames=scene.userData.terrier
  const tail=scene.getObjectByName('Plume')!
  for(let i=0;i<5400 && keeper.z> -46;i++){
    if(story.stop==='signal'){
      story.lit[0]=true
      story.pipLine=0
    }
    sim.step(STEP)
    route.update!(STEP)
    dog.update!(STEP)
  }
  assert.equal(keeper.z,-46)
  function tick(){sim.step(STEP); dog.update!(STEP)}
  function tensionRoll(alpha:number){
    // Isolate the low off-centre carriage from the free wag.
    const {a,b}=frames, start=a.wag, end=b.wag
    a.wag=b.wag=0
    dog.render!(STEP,alpha)
    a.wag=start
    b.wag=end
    return Math.abs(tail.rotation.z)
  }
  for(const mark of [.85,.53,.18,.96]){
    for(let i=0;i<360 && frames.b.pull<mark;i++)tick()
    assert.ok(frames.b.pull>=mark && frames.b.pull<1)
    const notch=story.pipLine
    let previous=tensionRoll(1)
    if(mark===.53)assert.ok(previous>.18)
    // Trigger the same shelter order as a rising tide at precise
    // points on both sides of the grip, without moving the keeper.
    setShelter(keeper,-46)
    for(let i=0;i<25;i++){
      tick()
      for(const alpha of [0,.5,1]){
        const now=tensionRoll(alpha)
        assert.ok(now<=previous+1e-7,'second brace on release from '+mark)
        previous=now
      }
    }
    assert.equal(story.pipLine,notch)
    assert.equal(frames.b.pull,0)
    assert.ok(previous<1e-7)
    setShelter(keeper,null)
  }
  dog.dispose!()
})

for(const quality of ['high','low'] as const)
test('all three parts of the plume stay intact and clear the bell stay ('+quality+')',()=>{
  const {scene,sim,story,keeper,ctx,dog}=rig(quality)
  const route=journey(ctx)
  story.skiff.set(7,.17,-26)
  story.secured=true
  story.haul=story.hauled=story.pipLine=story.beacon=1
  story.lit[0]=story.lit[1]=true
  sim.gateTarget=sim.moon=1
  // The inner stay in story/bell.ts lands on the downhill stone.
  const toe=roadY(bellPoint.z+.382*Math.cos(.07)+.505*Math.sin(.07))-bellPoint.y
  const stay=new Line3(new Vector3(.505,toe+.026,.382),new Vector3(.505,roadY(-61)-bellPoint.y+.87,0))
  const inverse=new Matrix4().makeRotationY(-.07).setPosition(bellPoint).invert()
  const coat=scene.getObjectByName('Shaggy terrier • Wheaten coat and cherry collar') as SkinnedMesh
  const joints=coat.geometry.getAttribute('skinIndex')
  const verts:number[]=[], counts=new Set<number>()
  for(let i=0;i<joints.count;i++){
    const joint=joints.getX(i)
    if(coat.skeleton.bones[joint].name.startsWith('Plume ')){
      counts.add(joint)
      verts.push(i)
    }
  }
  assert.equal(counts.size,3)
  // The short guard hairs use the left side of the atlas. A bend may
  // span two rings of hide, but never stretch a fine strand between them.
  const {uv}=coat.geometry.attributes, index=coat.geometry.index!
  let hairTriangles=0
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i), joint=joints.getX(a)
    if(!counts.has(joint)||uv.getX(a)>=.5)continue
    hairTriangles++
    if(joints.getX(index.getX(i+1))!==joint || joints.getX(index.getX(i+2))!==joint)
      assert.fail('split guard hair at vertex '+a)
  }
  assert.ok(hairTriangles>100)
  const v=new Vector3(), nearest=new Vector3()
  let hold=0, frames=0, gap=Infinity
  for(let i=0;i<5400 && story.pet.z> -61.6;i++){
    if(story.stop==='bell' && ++hold===120)story.bell=1
    sim.step(STEP)
    route.update!(STEP)
    dog.update!(STEP)
    if(story.pet.z> -60.1)continue
    frames++
    dog.render!(STEP,1)
    scene.updateMatrixWorld(true)
    for(const i of verts){
      coat.getVertexPosition(i,v).applyMatrix4(coat.matrixWorld).applyMatrix4(inverse)
      gap=Math.min(gap,stay.closestPointToPoint(v,true,nearest).distanceTo(v)-.049)
    }
  }
  assert.ok(story.pet.z<=-61.6 && keeper.z< -61 && frames>140)
  assert.ok(gap>.05,'tail clearance '+gap)
  dog.dispose!()
})
