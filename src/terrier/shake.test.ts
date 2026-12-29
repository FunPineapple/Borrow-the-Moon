import assert from 'node:assert/strict'
import test from 'node:test'
import { MathUtils, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { routeWater, setShelter } from '../journey/safety'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { berth, follow } from './follow'

test('the first escaping stride releases a shiver already underway without delaying the run',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const keeper={x:roadX(berth),y:roadY(berth),z:berth,yaw:Math.PI/2,speed:0,
    stride:0,raise:0,home:false,waiting:false,lantern:new Vector3()}
  const ctx={scene,sim,keeper,story} as unknown as Context
  const dog=follow(ctx,story),{smoothstep}=MathUtils
  for(const cut of [9,11,14,16,20,24,29,34,37,Infinity]){
    sim.reset()
    sim.moon=.60
    setShelter(keeper,null)
    Object.assign(story,opening(story))
    story.stop='skiff'
    story.skiff.set(7,.17,berth)
    story.haul=story.hauled=1
    story.secured=true
    dog.reset()
    function step(){sim.step(STEP);dog.update(STEP)}
    for(let i=0;i<800&&!story.rescued;i++)step()
    assert.ok(story.rescued)
    const landed=sim.time
    for(let i=1;i<=60;i++){
      if(i===cut+1){
        sim.moon=0
        assert.ok(routeWater(sim).alarm)
        setShelter(keeper,berth)
      }
      step()
      const age=sim.time-landed
      const {a,b}=dog.frames
      const ordinary=smoothstep(age,.18,.29)*(1-smoothstep(age,.52,.65))
      if(i<=cut)assert.equal(b.shake,ordinary)
      else{
        if(i===cut+1){
          assert.ok(b.speed>0,'the alarm must move Pip immediately')
          if(a.shake>.25)assert.ok(b.shake>0,'shake cut off at '+cut)
        }
        assert.ok(b.shake>=0 && b.shake<=Math.min(ordinary,a.shake))
        assert.ok(a.shake-b.shake<.20,'abrupt release at '+cut)
        if(i>=cut+8)assert.equal(b.shake,0)
      }
    }
  }
})
