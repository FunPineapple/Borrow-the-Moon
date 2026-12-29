import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { Batch } from '../village/batch'
import { stair } from '../village/cliffs/stair'
import terrier from './index'

for(const quality of ['low','high'] as const)
test('the four paws rest on each worn kitchen step ('+quality+')',()=>{
  const scene=new Scene(),sim=createSim(),story=opening(),z=-68.7
  const keeper={x:roadX(z),y:roadY(z),z,home:true}
  const ctx={scene,sim,keeper,story,quality,controls:{reduced:false}} as unknown as Context
  const batch=new Batch(quality==='low')
  stair(batch)
  const stone=batch.finish(), dog=terrier(ctx)
  stone.group.updateMatrixWorld(true)
  const seat=new Vector3(roadX(z+.33)-.76,roadY(z+.33),z+.33)
  const yaw=Math.atan2(seat.x-keeper.x,seat.z-keeper.z)
  story.pet.copy(seat)
  story.rescued=true
  const {a,b}=scene.userData.terrier
  for(const f of [a,b]){
    f.p.copy(seat)
    Object.assign(f,{yaw,sit:1,speed:0,ears:.92,wag:1,lift:.48})
  }
  const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0)),v=new Vector3()
  const paws=[0,1,2,3].map(i=>scene.getObjectByName('Paw '+i)!)
  try{
    for(const step of [1,2,3,4]){
      scene.userData.houseClimb=step
      dog.render!(STEP,1)
      assert.ok(story.pet.equals(seat))
      assert.ok(Math.abs(scene.userData.pipHome.z+69.155+.344*(step-1))<1e-6)
      for(const [i,paw] of paws.entries()){
        let nearest=Infinity
        for(const [x,z] of [[0,-5],[-24,-27],[-9,-40],[9,-40],[24,-27]]){
          paw.localToWorld(v.set(x*.001,-.034,z*.001))
          ray.ray.origin.copy(v).y+=.1
          const hit=ray.intersectObject(stone.group,true)[0]
          if(hit)nearest=Math.min(nearest,v.y-hit.point.y)
        }
        assert.ok(Math.abs(nearest)<.004,'paw '+i+' on step '+step+' gap '+nearest)
      }
    }
    ctx.controls.reduced=true
    dog.render!(STEP,1)
    assert.ok(scene.userData.pipHome.equals(seat))
  }finally{
    dog.dispose!()
    stone.dispose()
  }
  assert.equal(scene.userData.pipHome,undefined)
})
