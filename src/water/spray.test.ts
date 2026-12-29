import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Euler, Group, Mesh, Points, Raycaster, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import * as hull from '../boats/hulls'
import { landingEye, tiePoint } from '../boats/moorings'
import { Dinghy } from '../boats/physics'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { boatWake, brine } from './wake'

// One burst, followed by an immediate check on the line. Keep the particles
// in birth order for two ticks to measure their independent free flight.
for(const low of [false,true]) test('the leading wet planks shed spray in both directions • '+(low?'low':'high'),()=>{
  const scene=new Scene(), group=new Group(), sim=createSim(), cells=brine()
  const berth=BOATS[2], eye=hull.sternEye(berth.length)
  const skiff=new Dinghy(berth,2,hull,landingEye(),sim,eye)
  const ship=hull.createHull(2,berth.length,true,low).children[0]
  assert(ship instanceof Mesh)
  const boats=BOATS.map((o,i)=>i===2?skiff:new Dinghy(o,i,hull,tiePoint(i,bed),sim))
  scene.userData.boats=boats
  const ctx: Partial<Context>={scene,sim,quality:low?'low':'high',canvas:{height:720} as HTMLCanvasElement}
  const wake=boatWake(ctx as Context,group,cells)
  const spray=group.getObjectByName('Stern spray')
  assert(spray instanceof Points)
  const panel=group.getObjectByName('Clinker wake')
  assert(panel instanceof Mesh)
  const motion=panel.geometry.getAttribute('motion')
  const points=spray.geometry.getAttribute('position'), range=spray.geometry.drawRange
  const ray=new Raycaster(), p=new Vector3()
  const count=low?2:4
  try {
    for(const speed of [3.15,-1.61]) for(const heel of [-.042,.042]) {
      wake.reset()
      sim.step(STEP)
      skiff.position.set(2.2,sim.sea-.012,-26.6)
      skiff.previous.copy(skiff.position).addScaledVector(new Vector3(-.98,0,-.199),speed*STEP)
      skiff.rotation.setFromEuler(new Euler(-.024,-1.42,heel,'YXZ'))
      skiff.previousRotation.setFromEuler(new Euler(-.024,-1.417,heel,'YXZ'))
      const inverse=skiff.rotation.clone().invert()
      wake.update(STEP)
      wake.render(sim.time,1)
      assert.equal(range.count,count)
      const start=Array.from({length:count},(_,i)=>new Vector3().fromBufferAttribute(points,i))
      for(const {x,y,z} of start) {
        const phase=z*2.6+x*.88+Math.sin(x*1.18+z*.25)*.68-sim.time*2.55
        const gust=Math.sin(z*1.84-x*.44-sim.time*1.9)
        const level=sim.sea+.028*(Math.sin(phase)+.55*gust+.29*Math.sin(phase*1.77+gust))
        assert(y>level && y<level+.05,'buried spray or a detached emitter')
        p.set(x,level,z).sub(skiff.position).applyQuaternion(inverse)
        assert(Math.sign(speed)*p.z< -1.3,'spray on the trailing end')
        const side=Math.sign(p.x)
        ray.ray.origin.set(side,p.y,p.z)
        ray.ray.direction.set(-side,0,0)
        const hit=ray.intersectObject(ship,false)[0]
        assert(hit,'no wet plank behind spray')
        const distance=side*(p.x-hit.point.x)
        assert(distance>.009 && distance<.11,'drop misses the wet plank by '+distance)
      }
      // A newly grounded hull stops emitting, even on the last moving tick.
      skiff.grounded=true
      const first:number[]=[]
      for(let i=1;i<=24;i++) {
        wake.update(STEP)
        wake.render(sim.time+i*STEP,1)
        if(i<=2) {
          assert.equal(range.count,count)
          for(let j=0;j<count;j++) {
            const y=points.getY(j)
            if(i===1) {
              assert(y>start[j].y)
              first.push(y)
            } else assert(Math.abs((y-2*first[j]+start[j].y)/(STEP*STEP)+9.81)<.003)
          }
        }
      }
      assert(!spray.visible,'spray must dissipate after release')
      assert.equal(range.count,0)
      skiff.grounded=false
    }
    // Flotation magnitude survives repacking. Its sign follows the
    // traveler, even if this same berth holds an ordinary moored boat.
    boats[0].flotation=0
    boats[1].flotation=.625
    skiff.flotation=.875
    wake.update(STEP)
    wake.render(sim.time,1)
    assert(panel.visible && spray.visible && range.count>0)
    assert.equal(panel.geometry.instanceCount,2)
    assert.deepEqual([motion.getX(0),motion.getX(1)],[.625,-.875])
    wake.reset()
    assert(!panel.visible && !spray.visible)
    assert.equal(panel.geometry.instanceCount,0)
    assert.equal(range.count,0)
    boats[0].flotation=1
    boats[2]=new Dinghy(berth,2,hull,tiePoint(2,bed),sim)
    wake.render(sim.time,1)
    assert.equal(panel.geometry.instanceCount,3)
    assert.deepEqual([0,1,2].map(j=>motion.getX(j)),[1,.625,1])
  } finally {
    wake.dispose()
    cells.dispose()
    ship.geometry.dispose()
    ship.material.dispose()
  }
})
