import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, SkinnedMesh, Vector3 } from 'three'
import { type Context, STEP } from '../api'
import journey from '../journey'
import { createSim } from '../sim'
import { opening } from '../story/state'
import terrier from '../terrier'
import keeper from './index'

for(const quality of ['high','low'] as const)
test(`the fingers brush Pip's crown and lift clear on both greetings (${quality})`,()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const k={x:0,y:0,z:0,yaw:0,speed:0,stride:0,raise:0,waiting:false,home:false,lantern:new Vector3()}
  const controls={reduced:quality==='low'}
  const ctx={scene,sim,story,keeper:k,quality,controls} as unknown as Context
  story.skiff.set(6.65,-.03,-26)
  const route=journey(ctx), actor=keeper(ctx), dog=terrier(ctx)
  function tick(){
    sim.step(STEP)
    route.update!(STEP)
    actor.update!(STEP)
    dog.update!(STEP)
  }
  try{
    const skin=scene.getObjectByName('Oilskin, satchel and boots')
    assert.ok(skin instanceof SkinnedMesh)
    const head=scene.getObjectByName('Lookout')!
    const wrist=scene.getObjectByName('Open hand')!,palm=scene.getObjectByName('Palm')!
    const elbow=wrist.parent!.parent!
    const upper=new Vector3(),forearm=new Vector3()
    const hinge=(name:string)=>scene.getObjectByName(name)!.getObjectByName('Curl')!
    const first=hinge('Forefinger'),last=hinge('Little finger')
    const points:number[]=[]
    const ids=skin.geometry.getAttribute('skinIndex')
    for(let i=0;i<ids.count;i++){
      const bone=skin.skeleton.bones[ids.getX(i)]
      if(/finger|Thumb|Open hand/.test(bone.name))points.push(i)
    }
    assert.ok(points.length>500)
    const core=new Vector3(),p=new Vector3()
    const greeting=(duration:number,label:string)=>{
      let near=0,least=Infinity,most=0,previous:number|undefined,centred=0
      const lastWrist=new Vector3()
      for(let i=1;i<=duration;i++){
        tick()
        actor.render!(STEP,1)
        dog.render!(STEP,1)
        if(label==='skiff'){
          // Settle over the crown after the shake, then lift the hand
          // before the return to the road can whip it across the far ear.
          if(i>=42 && i<=90){
            head.worldToLocal(palm.getWorldPosition(p))
            if(Math.abs(p.x)<.036)centred++
          }
          if(i>=89){
            wrist.getWorldPosition(p)
            if(i>89)assert.ok(p.distanceTo(lastWrist)<2*STEP,'abrupt wrist release at '+i)
            lastWrist.copy(p)
          }
        }
        // After the whistle, easing into and out of reach should never snap the elbow.
        if(label==='home' && i*STEP>.9){
          elbow.updateWorldMatrix(true,false)
          upper.setFromMatrixColumn(elbow.parent!.matrixWorld,1)
          forearm.setFromMatrixColumn(elbow.matrixWorld,1)
          const bend=upper.angleTo(forearm)*180/Math.PI
          if(previous!==undefined)assert.ok(Math.abs(bend-previous)<9,`elbow step ${i}: ${previous} to ${bend} degrees`)
          previous=bend
        }
        if(scene.userData.keeperStroke<.01)continue
        scene.updateMatrixWorld(true)
        // A small sphere inside the cranium leaves room for soft ears
        // and fur. Check the actual pads during approach and departure.
        head.localToWorld(core.set(0,.079,-.045))
        let distance=Infinity
        for(const j of points){
          skin.getVertexPosition(j,p).applyMatrix4(skin.matrixWorld)
          distance=Math.min(distance,p.distanceTo(core))
        }
        assert.ok(distance>.059,`${label} hand inside crown at ${i}, radius ${distance}`)
        if(scene.userData.keeperStroke>.98){
          if(distance<.115)near++
          assert.ok(first.rotation.z>0 && last.rotation.z>first.rotation.z+.1)
          least=Math.min(least,last.rotation.z)
          most=Math.max(most,last.rotation.z)
        }
      }
      if(label==='skiff')assert.ok(centred>30,'palm over the crown for only '+centred+' steps')
      assert.ok(near>18,`${label} close for only ${near} steps`)
      assert.ok(most-least>.012,`${label} fingertip stroke ${most-least}`)
      assert.ok(first.rotation.z===0 && last.rotation.z===0)
    }
    sim.moon=sim.gateTarget=1
    story.secured=true
    story.haul=story.hauled=1
    for(let i=0;i<2300 && !story.rescued;i++)tick()
    assert.ok(story.rescued)
    greeting(130,'skiff')
    story.lit[0]=story.lit[1]=true
    story.pipLine=story.beacon=story.bell=1
    for(let i=0;i<3200 && !k.home;i++)tick()
    assert.ok(k.home)
    for(let i=0;i<210;i++)tick()
    story.callAt=sim.time
    greeting(204,'home')
  }finally{
    actor.dispose!()
    dog.dispose!()
  }
})
