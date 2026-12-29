import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { STEP } from '../api'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as hull from './hulls'
import { landingEye, mooringLines, towPath } from './moorings'
import { Dinghy } from './physics'

for(const low of [false,true])test('the cork keeps both turned shoulders when the line shortens • '+(low?'low':'high'),t=>{
  const sim=createSim(), story=opening(), origin=BOATS[2]
  const boat=new Dinghy(origin,2,hull,landingEye(),sim,hull.sternEye(origin.length))
  const lines=mooringLines([boat],bed,low)
  const {position,normal}=lines.mesh.geometry.attributes
  const sides=low?10:13, middle=low?25:35, neck=low?5:7
  const centre=new Vector3(), vertex=new Vector3(), a=new Vector3(), b=new Vector3(), axis=new Vector3()
  const pick=towPath(lines.mesh)[4]
  function sample(j:number,out:Vector3) {
    out.setScalar(0)
    for(let k=0;k<sides-1;k++)out.add(vertex.fromBufferAttribute(position,(middle+j)*sides+k))
    return out.divideScalar(sides-1)
  }
  let error=0, short=Infinity, long=0, bevel=1
  try {
    for(let frame=0;frame<1000;frame++) {
      sim.moon=frame<200 || frame>535 ? 1 : 0
      if(frame>390)story.haul=1
      sim.step(STEP)
      boat.step(sim,STEP,story)
      if(frame%4)continue
      lines.update(0,boat.position,boat.rotation,sim.sample(boat.position.x,boat.position.z).surface,sim.time)
      sample(0,centre)
      error=Math.max(error,centre.distanceTo(pick))
      sample(-neck,a)
      sample(neck,b)
      axis.subVectors(b,a)
      short=Math.min(short,axis.length())
      long=Math.max(long,axis.length())
      axis.normalize()
      for(const sign of [-1,1]) {
        const face=(middle+sign*(low?3:4))*sides
        bevel=Math.min(bevel,sign*axis.dot(vertex.fromBufferAttribute(normal,face)))
      }
    }
    t.diagnostic(JSON.stringify({error,short,long,bevel}))
    assert.ok(story.secured)
    assert.ok(error<.000004,'sleeve left the pickup')
    assert.ok(short>.311 && long<.323,'float stretched')
    assert.ok(bevel>.70,'missing curved shoulder')
  } finally {
    lines.mesh.geometry.dispose()
    lines.mesh.material.dispose()
  }
})
