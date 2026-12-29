import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { STEP } from '../api'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as hull from './hulls'
import { landingEye, mooringLines } from './moorings'
import { Dinghy } from './physics'

for(const low of [false,true])test('the whipping follows a signed run across sparsely sampled spans • '+(low?'low':'high'),t=>{
  const sim=createSim(), story=opening(), origin=BOATS[2]
  const boat=new Dinghy(origin,2,hull,landingEye(),sim,hull.sternEye(origin.length))
  const lines=mooringLines([boat],bed,low)
  const {stock,uv}=lines.mesh.geometry.attributes
  const sides=low?10:13, span=low?36:56
  const mouth=7+span-4, keeper=span+15, end=keeper+(low?30:40)
  const palm=new Vector3(10.87,2.62,-25.64), axis=new Vector3(.96,-.23,.16).normalize()
  // The same interpolant is used both sides of the fairlead. An unsigned
  // distance would miss a mark that falls between two widely spaced rings.
  const run=(j:number)=>uv.getX(j*sides)*(stock.getY(j*sides)<0?.238:.173)
  let sparse=0, gap=0, samples=0
  try {
    for(let frame=0;frame<1150;frame++) {
      sim.moon=frame<480?1:0
      story.haul=frame<706?0:frame<784?.44:frame<878?.16:1
      sim.step(STEP)
      boat.step(sim,STEP,story)
      if(frame%9)continue
      const water=sim.sample(boat.position.x,boat.position.z).surface
      lines.soak(story,water,sim.time,frame===0)
      lines.update(0,boat.position,boat.rotation,water,sim.time)
      const grip=story.haul && !story.secured ? 1 : 0
      lines.belay!(palm,axis,grip,grip,grip,grip)
      gap=Math.max(gap,Math.abs(run(mouth)-run(keeper)))
      for(let j=0;j<=end;j++){
        const id=stock.getY(j*sides)
        if(j<=mouth)assert.ok(id<0)
        else if(j<keeper){assert.ok(id>=8);continue}
        else assert.ok(id>0 && id<8)
        if(!j || j===keeper)continue
        const a=run(j-1), b=run(j)
        assert.ok(b>=a,'twist reversed at ring '+j)
        if(a<1.233 && b>1.267)sparse++
      }
      samples++
    }
    t.diagnostic(JSON.stringify({gap,sparse,samples}))
    assert.ok(story.secured)
    assert.ok(sparse>0)
    assert.ok(gap<.000003)
  } finally {
    lines.mesh.geometry.dispose()
    lines.mesh.material.dispose()
  }
})
