import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import keeper from './index'

test('the keeper checks the descending flight, clears the turn and looks again on a second ebb',()=>{
  const scene=new Scene(),sim=createSim(),story=opening(),z=-68.7
  const k={x:roadX(z),y:roadY(z),z,yaw:0,speed:0,stride:1.54*Math.PI,raise:.45,
    home:true,waiting:false,lantern:new Vector3()}
  const controls={reduced:false}
  const ctx={scene,keeper:k,sim,story,controls,quality:'low'} as unknown as Context
  const man=keeper(ctx)
  const walk=scene.userData.entrance={previousClimb:4,climb:4,apron:1,previousApron:1}
  const hood=scene.getObjectByName('Storm hood')!
  const gaze=new Vector3()
  function tick(n:number,change:number){
    for(let i=0;i<n;i++){
      sim.time+=STEP
      walk.previousClimb=walk.climb
      walk.climb+=change
      man.update!(STEP)
      man.render!(STEP,1)
    }
    hood.getWorldDirection(gaze).negate()
  }
  try{
    tick(400,0)
    for(let i=0;i<2;i++){
      assert.ok(gaze.x>-.45)
      tick(45,-1/45)
      assert.ok(gaze.x<-.6 && gaze.y<-.35)
      tick(45,1/45)
    }
    tick(30,-1/45)
    assert.ok(gaze.x<-.6)
    controls.reduced=true
    tick(1,0)
    assert.ok(gaze.x>-.45)
  }finally{
    man.dispose!()
  }
})
