import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { STEP } from '../api'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as hull from './hulls'
import { landingEye, mooringLines, tiePoint } from './moorings'
import { Dinghy } from './physics'

for (const low of [false,true]) {
  const sides=low?10:13, span=low?36:56
  test('suspended rings match a full bed survey through haul and reflood • '+(low?'low':'high'),()=>{
    const sim=createSim(), story=opening()
    const fleet=BOATS.map((o,i)=>new Dinghy(o,i,hull,i===2?landingEye():tiePoint(i,bed),
      sim,i===2?hull.sternEye(o.length):undefined))
    const rig=mooringLines(fleet,bed,low)
    const reference=mooringLines(fleet,(x,z)=>bed(x,z),low)
    try {
      for(let j=0;j<1150;j++) {
        sim.moon=j<480?1:0
        story.haul=j<706?0:j<784?.44:j<878?.16:1
        sim.step(STEP)
        for(const b of fleet)b.step(sim,STEP,story)
        if(j%11)continue
        for(const b of fleet) {
          const h=sim.sample(b.position.x,b.position.z).surface
          for(const lines of [rig,reference])lines.update(b.index,b.position,b.rotation,h,sim.time)
        }
        for(const key of ['position','normal','stock','uv']) {
          const a=rig.mesh.geometry.attributes[key].array,b=reference.mesh.geometry.attributes[key].array
          assert.ok(a.length===b.length && a.every((x,i)=>Object.is(x,b[i])),key+' at tick '+j)
        }
      }
    }finally{
      for(const lines of [rig,reference]) {
        lines.mesh.geometry.dispose()
        lines.mesh.material.dispose()
      }
    }
  })

  test('the running line threads the traveller without opening at the joint • '+(low?'low':'high'), t=>{
    const sim=createSim(), story=opening(), origin=BOATS[2]
    const boat=new Dinghy(origin,2,hull,landingEye(),sim,hull.sternEye(origin.length))
    const rig=mooringLines([boat],bed,low)
    const p=rig.mesh.geometry.getAttribute('position')
    const mouth=(7+span-4)*sides, keeper=(span+15)*sides
    const palm=new Vector3(10.87,2.62,-25.64), axis=new Vector3(.96,-.23,.16).normalize()
    const a=new Vector3(), b=new Vector3(), centre=new Vector3()
    const normal=new Vector3(.047,0,.020).normalize()
    let gap=0, worstContact=0, samples=0
    try {
      for(let frame=0;frame<1150;frame++) {
        sim.moon=frame<480?1:0
        story.haul=frame<706?0:frame<784?.44:frame<878?.16:1
        sim.step(STEP)
        boat.step(sim,STEP,story)
        if(frame%7)continue
        const wet=sim.sample(boat.position.x,boat.position.z)
        rig.update(0,boat.position,boat.rotation,wet.surface,sim.time)
        const grip=story.haul && !story.secured ? 1 : 0
        rig.belay!(palm,axis,grip,grip,grip,grip)
        centre.set(.026,.025,.010).add(rig.guide)
        let reach=0
        for(let k=0;k<sides-1;k++) {
          a.fromBufferAttribute(p,mouth+k)
          b.fromBufferAttribute(p,keeper+k)
          gap=Math.max(gap,a.distanceTo(b))
          // Intersect each edge of the tube with the plane of the
          // upright eye. The lowest fibre should bear on the bronze.
          a.sub(centre)
          for(let j=1;j<=5;j++) {
            b.fromBufferAttribute(p,mouth+k-j*sides).sub(centre)
            const start=a.dot(normal), end=b.dot(normal)
            if(start>=0 && end<0) {
              reach=Math.max(reach,a.lerp(b,start/(start-end)).length())
              break
            }
            a.copy(b)
          }
        }
        worstContact=Math.max(worstContact,Math.abs(.0335-reach))
        samples++
      }
      t.diagnostic(JSON.stringify({samples,gap,worstContact}))
      assert.ok(story.secured)
      assert.ok(gap<.000003,'daylight through the working line')
      assert.ok(worstContact<.004,'poor contact at the bearing')
    } finally {
      rig.mesh.geometry.dispose()
      rig.mesh.material.dispose()
    }
  })

  test('the twist follows material distance around both ends of each painter • '+(low?'low':'high'),()=>{
    const sim=createSim(), boats=BOATS.map((o,i)=>new Dinghy(o,i,hull,tiePoint(i,bed),sim))
    const rig=mooringLines(boats,bed,low)
    const {position,uv}=rig.mesh.geometry.attributes
    const p=new Vector3(), a=new Vector3(), b=new Vector3()
    try {
      for(const boat of boats) {
        rig.update(boat.index,boat.position,boat.rotation)
        const offset=boat.index*(span+15)*sides
        for(let j=0;j<span+15;j++) {
          const start=offset+j*sides
          b.set(0,0,0)
          for(let k=0;k<sides-1;k++) b.add(p.fromBufferAttribute(position,start+k))
          b.multiplyScalar(1/(sides-1))
          const turn=uv.getX(start)
          if(j)assert.ok(Math.abs(.201*(turn-uv.getX(start-sides))-a.distanceTo(b))<.000004,
            'twist stretched or reversed at ring '+j)
          a.copy(b)
        }
      }
    } finally {
      rig.mesh.geometry.dispose()
      rig.mesh.material.dispose()
    }
  })
}
