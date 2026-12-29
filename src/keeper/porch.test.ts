import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Scene, SkinnedMesh, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import terrier from '../terrier'
import { Batch } from '../village/batch'
import { stair } from '../village/cliffs/stair'
import keeper from './index'

for(const quality of ['high','low'] as const)
test('both boots and the hand find their marks on all four steps ('+quality+')',()=>{
  const scene=new Scene(),sim=createSim(),story=opening(),z=-68.7
  const k={x:roadX(z),y:roadY(z),z,yaw:0,speed:0,stride:1.54*Math.PI,raise:.45,
    home:true,waiting:false,lantern:new Vector3()}
  const ctx={scene,sim,keeper:k,story,quality,controls:{reduced:false}} as unknown as Context
  const actor=keeper(ctx),dog=terrier(ctx),batch=new Batch(quality==='low')
  stair(batch)
  const stone=batch.finish()
  stone.group.updateMatrixWorld(true)
  const seat=new Vector3(roadX(z+.33)-.76,roadY(z+.33),z+.33)
  story.pet.copy(seat)
  story.rescued=true
  const {a,b}=scene.userData.terrier
  const yaw=Math.atan2(seat.x-k.x,seat.z-k.z)
  const cue=scene.userData.entrance={apron:1,previousApron:1,climb:0,previousClimb:0}
  function render(alpha=1){
    actor.render!(STEP,alpha)
    dog.render!(STEP,alpha)
    scene.updateMatrixWorld(true)
  }
  function step(t:number){
    sim.time=t
    for(const f of [a,b]){
      f.p.copy(seat)
      Object.assign(f,{yaw,sit:1,speed:0,ears:.92,wag:1,lift:.48,time:t})
    }
    actor.update!(STEP)
  }
  try{
    for(let n=0;n<400;n++)step(n*STEP)
    render()
    const skin=scene.getObjectByName('Oilskin, satchel and boots')
    assert.ok(skin instanceof SkinnedMesh)
    const {bones,boneInverses}=skin.skeleton
    const {position,skinIndex}=skin.geometry.attributes
    const boots=bones.map((b,i)=>b.name==='Ankle'?i:-1).filter(i=>i>=0)
    const v=new Vector3(),p=new Vector3()
    const ray=new Raycaster(p,new Vector3(0,-1,0))
    const soles=boots.map(id=>{
      const pads:number[]=[]
      for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===id){
        v.fromBufferAttribute(position,i).applyMatrix4(skin.bindMatrix).applyMatrix4(boneInverses[id])
        if(v.y<-.079)pads.push(i)
      }
      return pads
    })
    const crown=scene.getObjectByName('Lookout')!,palm=scene.getObjectByName('Palm')!
    const first=boots.map(i=>bones[i].getWorldPosition(new Vector3()))
    cue.climb=1
    render(.0001)
    for(const [j,id] of boots.entries())assert.ok(first[j].distanceTo(bones[id].getWorldPosition(v))<.001)
    for(let n=1;n<=4;n++){
      cue.climb=cue.previousClimb=n
      story.callAt=story.welcomeAt=10+n*6
      for(let i=0;i<=111;i++)step(story.callAt+i*STEP)
      render()
      assert.ok(story.pet.equals(seat))
      assert.ok(scene.userData.keeperStroke>.98)
      crown.localToWorld(p.set(0,.167,-.04))
      assert.ok(palm.getWorldPosition(v).distanceTo(p)<.054,'hand missed head on step '+n)
      assert.ok(Math.abs(scene.userData.keeperHome.z+69.145+.344*(n-1))<1e-6)
      for(const [j,pads] of soles.entries()){
        let gap=Infinity
        for(const i of pads){
          skin.getVertexPosition(i,v).applyMatrix4(skin.matrixWorld)
          ray.ray.origin.set(v.x,v.y+.12,v.z)
          const hit=ray.intersectObject(stone.group,true)[0]
          if(hit)gap=Math.min(gap,v.y-hit.point.y)
        }
        assert.ok(gap>-.001 && gap<.007,'boot '+j+' on step '+n+' gap '+gap)
      }
    }
  }finally{
    actor.dispose!()
    dog.dispose!()
    stone.dispose()
  }
  assert.equal(scene.userData.keeperHome,undefined)
})
