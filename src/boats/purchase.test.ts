import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scene, Vector3 } from 'three'
import { STEP } from '../api'
import { refugeX, roadX } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import boats from './index'

test('the first tug takes up slack while the keeper turns, then loads the line from either station',()=>{
  const sim=createSim(), story=opening(), scene=new Scene()
  const keeper={x:roadX(-26),y:0,z:-26,speed:0,yaw:1.46,stride:0,raise:0,
    home:false,waiting:false,lantern:new Vector3()}
  const rig=boats({scene,sim,story,keeper})
  function start(x:number) {
    sim.reset()
    Object.assign(story,opening(story))
    rig.reset!()
    keeper.x=x
    keeper.yaw=1.46
    keeper.speed=0
    story.stop='skiff'
    story.haul=1
  }
  function step() {
    sim.step(STEP)
    rig.update!(STEP)
  }
  try {
    start(roadX(-26))
    for(let i=0;i<79;i++) {
      if(i<58){
        keeper.speed=2.1
        keeper.x=refugeX(-26)-(57-i)*keeper.speed*STEP
        keeper.yaw=-Math.PI/2
      } else {
        keeper.speed=0
        keeper.yaw+=(1.46-keeper.yaw)*(1-Math.exp(-6*STEP))
      }
      step()
      if(!i)assert.ok(story.hauled>0 && story.towTension>0)
    }
    const distance=5.44*story.hauled/.94
    assert.ok(distance>.2 && distance<.5,'full pull while crossing the ramp')
    for(let i=0;i<200 && !story.secured;i++)step()
    assert.ok(story.secured && story.towSpeed===0)

    function braced(x:number){
      start(x)
      for(let i=0;i<79;i++)step()
      assert.ok(story.hauled>.35)
      return [story.hauled,story.towSpeed,story.towTension]
    }
    assert.deepEqual(braced(roadX(-26)),braced(refugeX(-26)))
  } finally {
    rig.dispose!()
  }
})
