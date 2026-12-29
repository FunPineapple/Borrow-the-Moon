import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, Raycaster, Scene } from 'three'
import type { Context } from '../api'
import { COURT } from '../layout'
import { createSim } from '../sim'
import { courtCaps } from './courtCaps'
import { createGate } from './gate'

for(const quality of ['high','low'] as const){
  test('The water profiles match the actual coping on '+quality,()=>{
    const scene=new Scene()
    const ctx={scene,quality,sim:createSim(),keeper:{waiting:false},controls:{reduced:false}} as unknown as Context
    const gate=createGate(ctx)
    try{
      scene.updateMatrixWorld(true)
      const stone=scene.getObjectByName('Tide-worn court'),caps=courtCaps.get(ctx)
      assert(stone instanceof Mesh && caps)
      assert.equal(caps.length,14)
      const ray=new Raycaster()
      ray.ray.direction.set(0,-1,0)
      for(const [i,cap] of caps.entries()){
        assert.equal(cap.x,i<7?COURT.left:COURT.right)
        assert(cap.halfWidth>=.24&&cap.halfWidth<=.263)
        if(i%7){
          const previous=caps[i-1]
          assert(Math.abs(cap.z-cap.halfLength-previous.z-previous.halfLength-.009)<1e-6)
        }
        const offset=cap.halfLength-.04
        for(const [dz,y] of [[-offset,cap.farY],[0,cap.y],[offset,cap.nearY]]){
          ray.ray.origin.set(cap.x,2.5,cap.z+dz)
          // The nearest jamb bears on the last cap. The underlying face
          // is still present where the two geometries intersect.
          assert(ray.intersectObject(stone,false).some(hit=>Math.abs(hit.point.y-y)<.00001),
            'missing cap profile at '+[i,cap.x,cap.z+dz,y])
        }
      }
    }finally{gate.dispose?.()}
    assert(!courtCaps.has(ctx))
  })
}
