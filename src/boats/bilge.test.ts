import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  Mesh, ShaderLib, Vector3, Vector4, type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from 'three'
import { STEP } from '../api'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import * as clinker from './hulls'
import { tiePoint } from './moorings'
import { Dinghy } from './physics'
import { Watermark } from './watermark'

test('the bilge plane rolls and lifts with the hull without resampling or losing its wet line',()=>{
  const sim=createSim(), origin=BOATS[0], length=origin.length, width=clinker.beam(length)
  const boat=new Dinghy(origin,0,clinker,tiePoint(0,bed),sim)
  const hull=clinker.createHull(0,length), ship=hull.children[0]
  assert(ship instanceof Mesh)
  const mark=new Watermark(width,length)
  try {
    mark.apply(hull)
    // Keep the same uniform bound across both tides, as the renderer does.
    const shader={...ShaderLib.standard,uniforms:{}} as WebGLProgramParametersWithUniforms
    ship.material.onBeforeCompile(shader,{} as WebGLRenderer)
    const plane=shader.uniforms.uBedPlane.value
    assert(plane instanceof Vector4)
    const sample=sim.sample.bind(sim)
    let calls=0
    sim.sample=(x,z)=>{ ++calls; return sample(x,z) }
    const local=new Vector3(.31,-.25,-.91), world=new Vector3()
    mark.soak(boat,sim,0)
    for(let tick=0;tick<2880;tick++) {
      const phase=tick%1440
      sim.moon=phase<720?1:0
      sim.step(STEP)
      boat.step(sim,STEP)
      const before=calls
      mark.soak(boat,sim,STEP)
      assert.equal(calls-before,1)
      const {position:p,rotation}=boat
      world.copy(local).applyQuaternion(rotation).add(p)
      const gap=local.x*plane.x+local.y*plane.y+local.z*plane.z+plane.w
      assert(Math.abs(gap-(world.y-sample(p.x,p.z).bed))<1e-8,'plane drifts during roll')
      if(phase===719) {
        assert(boat.grounded && Math.abs(plane.x)>.04 && plane.w<.73)
        const water=(mark.surface-p.y-.5*(width*plane.x+length*plane.z))/plane.y
        assert(mark.film.w>water+.04,'exposed timber should remain wet above the receding tide')
      }
      if(phase===1439) assert(!boat.grounded && plane.w>.73,'bed shading should clear on refloat')
    }
  } finally {
    mark.dispose()
    ship.geometry.dispose()
    ship.material.dispose()
  }
})
