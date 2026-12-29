import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scene, Vector3 } from 'three'
import { type Context, STEP } from '../api'
import journey from '../journey'
import { createSim } from '../sim'
import { advanceStory, opening, seek, stations, train } from '../story/state'
import keeper from './index'

test('the left forefoot bears weight through the signal bend and rolls into the next stride',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const k={x:0,y:0,z:0,yaw:0,speed:0,stride:0,raise:0,home:false,waiting:false,lantern:new Vector3()}
  const ctx={scene,sim,story,keeper:k,quality:'high',controls:{reduced:false}} as unknown as Context
  const path=journey(ctx), model=keeper(ctx)
  function tick(){
    sim.step(STEP)
    advanceStory(ctx,STEP)
    path.update!(STEP)
    model.update!(STEP)
  }
  try{
    // The fixture omits the boat and dog. Complete their landing at the skiff.
    assert.ok(seek(ctx,'skiff',tick))
    story.secured=story.rescued=true
    assert.ok(seek(ctx,'signal',tick))
    for(let i=0;i<342;i++){
      if(i===22)sim.moon=.64
      tick()
    }
    train(story,0,stations[1])
    const left=scene.getObjectByName('Hips')!.children.find(n=>n.name==='Thigh'&&n.position.x<0)!
    const ankle=left.getObjectByName('Ankle')!, knee=ankle.parent!
    const ball=new Vector3(),last=new Vector3()
    let bearing=0,release=0
    for(let i=0;i<210&&k.z> -38.45;i++){
      tick()
      if(k.z> -37.4)continue
      model.render!(STEP,1)
      ankle.localToWorld(ball.set(0,-.078,-.172))
      if(k.z>=-37.8){
        if(bearing)assert.ok(Math.hypot(ball.x-last.x,ball.z-last.z)<.012,'forefoot slip')
        assert.ok(Math.abs(ball.y-sim.sample(ball.x,ball.z).bed)<.032,'sole lost the road')
        bearing++
        last.copy(ball)
      }else if(k.z>=-38.25){
        assert.ok(Math.abs(knee.rotation.x)>.035,'knee locked on toe-off')
        release++
      }
    }
    assert.ok(bearing>10&&release>10)
  }finally{model.dispose?.()}
})
