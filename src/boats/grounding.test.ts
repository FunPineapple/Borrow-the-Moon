import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Mesh, Vector3 } from 'three'
import { STEP } from '../api'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import * as timber from './hulls'
import { tiePoint } from './moorings'
import { Dinghy } from './physics'

test('Gannet bears on both sides of her centre of mass after the ebb',()=>{
  const o=BOATS[0], sim=createSim(), boat=new Dinghy(o,0,timber,tiePoint(0,bed),sim)
  const ship=timber.createHull(0,o.length).children[0]
  assert.ok(ship instanceof Mesh)
  const points=ship.geometry.getAttribute('position'), p=new Vector3(), angles=new Euler(0,0,0,'YXZ')
  try {
    for(const delay of [0,84,172,359]){
      sim.reset()
      boat.reset(sim)
      for(let i=-delay;i<435;i++){
        sim.moon=i<0?0:1
        sim.step(STEP)
        boat.step(sim,STEP)
      }
      assert.ok(boat.grounded && !boat.tension)
      angles.setFromQuaternion(boat.rotation)
      const c=Math.cos(angles.y),s=Math.sin(angles.y)
      let port=Infinity, starboard=-Infinity, nearest=Infinity
      for(let j=0;j<points.count;j++){
        if(points.getY(j)>.08)continue
        p.fromBufferAttribute(points,j).applyQuaternion(boat.rotation)
        const across=c*p.x-s*p.z
        p.add(boat.position)
        const gap=p.y-bed(p.x,p.z)
        nearest=Math.min(nearest,gap)
        if(gap>.016)continue
        port=Math.min(port,across)
        starboard=Math.max(starboard,across)
      }
      assert.ok(nearest>-.02,'runner buried')
      assert.ok(port<0 && starboard>0,'only one side carries the load')
    }
  } finally {
    ship.geometry.dispose()
    ship.material.dispose()
  }
})
