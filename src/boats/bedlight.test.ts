import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MathUtils, Mesh, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from 'three'
import { STEP } from '../api'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import * as timber from './hulls'
import { tiePoint } from './moorings'
import { Dinghy } from './physics'
import { Watermark } from './watermark'

test('ground light follows eight rolled keel stations and fades clear on the flood',()=>{
  const sim=createSim(), o=BOATS[0], mark=new Watermark(timber.beam(o.length),o.length)
  const hull=timber.createHull(0,o.length), ship=hull.children[0]
  assert(ship instanceof Mesh)
  const boat=new Dinghy(o,0,timber,tiePoint(0,bed),sim)
  const sample=sim.sample.bind(sim)
  let calls=0
  sim.sample=(x,z)=>{ ++calls; return sample(x,z) }
  try {
    mark.apply(hull)
    const shader={...ShaderLib.standard,uniforms:{}} as WebGLProgramParametersWithUniforms
    ship.material.onBeforeCompile(shader,{} as WebGLRenderer)
    const survey=shader.uniforms.uBedSurvey.value, plane=shader.uniforms.uBedPlane.value
    assert(survey instanceof Float32Array && survey.length===8)
    assert(survey.every(v=>v===0))
    const bow=boat.contacts.findIndex(c=>c.x===0 && c.z===.4*o.length)
    let blend=false
    const step=()=>{
      sim.step(STEP)
      boat.step(sim,STEP)
      calls=0
      mark.soak(boat,sim,STEP)
      assert.equal(calls,1)
      assert(survey.every(Number.isFinite))
      const gain=1-MathUtils.smoothstep(boat.clearance,.03,.15)
      if(gain>0 && gain<1) {
        const delta=bed(boat.position.x,boat.position.z)-boat.bedSamples[bow]
        assert(Math.abs(survey[3]-gain*delta)<1e-6)
        blend=true
      }
    }
    sim.moon=1
    for(let i=0;i<540;i++)step()
    assert(boat.grounded && blend)
    const zs=[0,.165,.32,.4,-.165,-.32,-.4]
    const local=new Vector3(), world=new Vector3()
    for(let i=0;i<7;i++) {
      const z=zs[i]*o.length
      local.set(0,timber.hullBed(0,z,o.length),z)
      world.copy(local).applyQuaternion(boat.rotation).add(boat.position)
      const flat=plane.w+local.x*plane.x+local.y*plane.y+local.z*plane.z
      const measured=world.y-bed(world.x,world.z)
      assert(Math.abs(flat+survey[i]-measured)<.002,'wrong support or sign at '+z)
    }
    const corners=[-.034,.034].map(x=>{
      const z=-.5*o.length
      world.set(x,timber.hullBed(x,z,o.length),z).applyQuaternion(boat.rotation).add(boat.position)
      return bed(world.x,world.z)
    })
    assert(Math.abs(survey[7]+.5*(corners[0]+corners[1])-bed(boat.position.x,boat.position.z))<.002)
    assert(survey[3]>.05,'raised forefoot left in shadow')
    sim.moon=0
    for(let i=0;i<540;i++)step()
    assert(!boat.grounded && survey.every(v=>v===0))
    sim.moon=1
    for(let i=0;i<540;i++)step()
    assert(survey[3]>.05)
    sim.reset()
    boat.reset(sim)
    mark.soak(boat,sim,0)
    assert(survey.every(v=>v===0),'stale survey on reset')
  } finally {
    mark.dispose()
    ship.geometry.dispose()
    ship.material.dispose()
  }
})
