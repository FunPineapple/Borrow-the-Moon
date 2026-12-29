import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Euler, Mesh, Vector3 } from 'three'
import { STEP } from '../api'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as hull from './hulls'
import { landingEye } from './moorings'
import { Dinghy } from './physics'

const berth=BOATS[2]

// Use the actual runner corners and plank ends as well as the contact probes.
function lowerTimbers() {
  const ship=hull.createHull(2,berth.length,true).children[0]
  assert(ship instanceof Mesh)
  const p=ship.geometry.getAttribute('position'), v=new Vector3()
  const points=new Map<string,Vector3>()
  for(let i=0;i<p.count;i++) {
    if(p.getY(i)>.08)continue
    v.fromBufferAttribute(p,i)
    const key=v.x+','+v.y+','+v.z
    if(!points.has(key))points.set(key,v.clone())
  }
  ship.geometry.dispose()
  ship.material.dispose()
  return Array.from(points.values())
}

function rig() {
  const sim=createSim(), story=opening(), reference=opening()
  const build=(eye:Vector3)=>new Dinghy(berth,2,hull,landingEye(),sim,eye)
  // Towing through the centre gives zero moment on the same crossing.
  const boat=build(hull.sternEye(berth.length)), control=build(new Vector3())
  const a=new Euler(0,0,0,'YXZ'), b=a.clone(), v=new Vector3()
  const state={trim:0,roll:0,down:0,left:0,right:0,step:0}
  function run(ticks:number,moon:number,target:number,timbers?:Vector3[]) {
    sim.moon=moon
    story.haul=reference.haul=target
    for(let tick=0;tick<ticks;tick++) {
      sim.step(STEP)
      boat.step(sim,STEP,story)
      control.step(sim,STEP,reference)
      assert(boat.position.equals(control.position),'tow path changed')
      assert.equal(boat.clearance,control.clearance)
      assert.equal(boat.flotation,control.flotation)
      assert.equal(boat.tension,control.tension)
      assert.equal(story.hauled,reference.hauled)
      assert.equal(story.afloat,reference.afloat)
      assert.equal(story.secured,reference.secured)
      a.setFromQuaternion(boat.rotation)
      b.setFromQuaternion(control.rotation)
      assert(Math.abs(a.y-b.y)<1e-8,'changed the landing bearing')
      const trim=a.x-b.x, roll=a.z-b.z
      state.step=Math.max(state.step,Math.hypot(trim-state.trim,roll-state.roll))
      state.trim=trim
      state.roll=roll
      state.left=Math.min(state.left,roll)
      state.right=Math.max(state.right,roll)
      state.down=Math.min(state.down,trim)
      assert(Math.abs(trim)<.032 && Math.abs(roll)<.056,'excessive load response')
      if (boat.clearance<=.07) assert(boat.rotation.equals(control.rotation),'load at contact')
      if (timbers && !boat.rotation.equals(control.rotation)) {
        let min=Infinity
        for (const point of timbers) {
          v.copy(point).applyQuaternion(boat.rotation).add(boat.position)
          min=Math.min(min,v.y-bed(v.x,v.z))
        }
        assert(min>.025 && Math.abs(boat.clearance-min)<.09,'timber gap '+min+' vs '+boat.clearance)
      }
    }
  }
  return {sim,boat,control,story,run,state}
}

test('the stern settles under the pull and changes heel as the eye passes abeam',()=>{
  const {run,boat,control,state,story}=rig()
  for(let i=0;i<186 && !story.secured;i++)run(1,0,1)
  assert(story.secured)
  assert(state.down<-.012 && state.left<-.005 && state.right>.003,'missed the oblique pull')
  assert(Math.hypot(state.trim,state.roll)>.001,'stopped dead at the catch')
  run(250,0,0)
  assert(boat.rotation.equals(control.rotation),'residual list at rest')
  assert(state.step<.005,'hard check at the cleat')
})

test('short grabs, a sudden hold, payout and restarting under strain leave no kick',()=>{
  const {sim,boat,control,story,run,state}=rig()
  for(let i=0;i<6;i++) {run(6,0,.65);run(7,0,0)}
  run(40,0,.85)
  const held=story.hauled
  run(3,0,held)
  assert(story.hauled>held && story.hauled-held<.021 && Math.abs(state.trim)>.006,'no follow-through on a stop')
  run(240,0,held)
  assert.equal(story.hauled,held)
  assert(boat.rotation.equals(control.rotation))
  run(60,0,0)
  assert(story.hauled<held && boat.rotation.equals(control.rotation),'payout drives a pull')
  run(35,0,.87)
  assert(Math.abs(state.trim)>.006 && state.step<.005)
  sim.reset()
  boat.reset(sim)
  const fresh=rig()
  assert(boat.rotation.equals(boat.previousRotation) && boat.rotation.equals(fresh.boat.rotation))
  for(let i=0;i<40;i++) {
    sim.step(STEP)
    boat.step(sim,STEP)
    fresh.sim.step(STEP)
    fresh.boat.step(fresh.sim,STEP)
    assert(boat.rotation.equals(fresh.boat.rotation),'stale torque after restart')
  }
})

test('during a falling tide the moving bilge clears the bed until the support solve takes over',()=>{
  const {boat,story,state,run}=rig(), timbers=lowerTimbers()
  run(350,.53,0)
  run(55,.53,.45,timbers)
  assert(story.afloat && state.down<-.005)
  for(let i=0;i<300;i++) run(1,1,boat.clearance<.35?.93:.45,timbers)
  assert(boat.grounded && !story.afloat && !story.secured)
  const held=story.hauled
  run(70,1,1)
  assert.equal(story.hauled,held)
  run(290,.53,1,timbers)
  assert(story.secured && story.afloat)
  assert(state.step<.005,'sudden rotation on the sandbar')
})
