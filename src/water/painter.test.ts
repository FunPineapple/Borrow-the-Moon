import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, MathUtils, Mesh, Quaternion, Scene, Vector3, Vector4 } from 'three'
import { STEP, type Context } from '../api'
import * as hull from '../boats/hulls'
import { landingEye, mooringLines, painterContact, tiePoint } from '../boats/moorings'
import { Dinghy } from '../boats/physics'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { boatWake, brine } from './wake'

for (const low of [false,true]) test('a moving wave cuts the actual painter • '+(low?'low':'high'),()=>{
  const sim=createSim(), scene=new Scene(), group=new Group(), cells=brine()
  const boats=BOATS.map((o,i)=>new Dinghy(o,i,hull,i===2?landingEye():tiePoint(i,bed),sim,
    i===2?hull.sternEye(o.length):undefined))
  scene.userData.boats=boats
  const lines=mooringLines(boats,bed,low)
  const ctx: Partial<Context>={scene,sim,quality:low?'low':'high',canvas:{height:720} as HTMLCanvasElement}
  const wake=boatWake(ctx as Context,group,cells)
  const panel=group.getObjectByName('Clinker wake')
  assert(panel instanceof Mesh)
  const geometry=panel.geometry, marker=geometry.getAttribute('painter')
  const points=lines.mesh.geometry.getAttribute('position'), sides=low?10:13, span=low?36:56
  const v=new Vector3(), a=new Vector3(), b=new Vector3(), q=new Quaternion()
  // Recover each ring's centre by omitting the duplicated seam. Intersect
  // the actual segments with the local crest independently of the cache.
  function ring(i:number,j:number,time:number) {
    const start=((span+15)*i+j+7)*sides
    b.set(0,0,0)
    for(let n=0;n<sides-1;n++)b.add(v.fromBufferAttribute(points,start+n))
    const {x,y,z}=b.divideScalar(sides-1)
    const phase=z*2.6+x*.88+Math.sin(x*1.18+z*.25)*.68-time*2.55
    const gust=Math.sin(z*1.84-x*.44-time*1.9)
    const w=sim.sample(x,z), swell=.028*(Math.sin(phase)+.55*gust+.29*Math.sin(phase*1.77+gust))
    return y-w.surface-swell*MathUtils.smoothstep(w.depth,-.06,.59)
  }
  function verifyCut(i:number,time:number,x:number,z:number,tolerance:number) {
    let before=ring(i,0,time)
    for(let j=1;j<=span;j++) {
      a.copy(b)
      const gap=ring(i,j,time)
      if(before>0 && gap<=0) {
        a.lerp(b,before/(before-gap))
        assert(Math.hypot(x-a.x,z-a.z)<tolerance,'detached crease')
        return
      }
      before=gap
    }
    assert.fail('crease without a submerged line')
  }
  function frame(time:number,visible=true,alpha=1) {
    boats.forEach((boat,i)=>{
      v.lerpVectors(boat.previous,boat.position,alpha)
      q.slerpQuaternions(boat.previousRotation,boat.rotation,alpha)
      lines.update(i,v,q,sim.sea,time,visible)
    })
    wake.render(time,alpha)
    assert.equal(geometry.instanceCount,3)
    for(let i=0;i<3;i++) {
      const weight=Math.hypot(marker.getZ(i),marker.getW(i))
      if(!visible || i===2) { assert.equal(weight,0); continue }
      assert(weight>.95)
      verifyCut(i,time,marker.getX(i),marker.getY(i),.002)
    }
    return marker.getY(0)
  }
  try {
    const first=frame(0)
    frame(0,false)
    assert.equal(frame(0),first)
    assert(Math.max(...[.43,.81,1.37].map(t=>Math.abs(frame(t)-first)))>.002,
      'a fixed eye must not freeze the crossing')
    for(let i=0;i<70;i++) {
      sim.step(STEP)
      for(const boat of boats) boat.step(sim,STEP)
      if(i%5===0)frame(sim.time-.7*STEP,true,.3)
    }
    // Drop the tide under the unchanged line and check the exact-eye path.
    sim.moon=1
    for(let i=0;i<600;i++) sim.step(STEP)
    const cut=new Vector4()
    for(const boat of boats) {
      painterContact(boat,sim,sim.sea,sim.time,cut)
      assert.equal(cut.lengthSq(),0,'stale contact above a dry beach')
    }
    sim.reset()
    wake.reset()
    for(const boat of boats)boat.reset(sim)
    assert.equal(frame(0),first)

    // The keel finds the bank while the painter still enters a pool.
    // Follow the ebb and reversal one physics tick at a time.
    const gannet=boats[0]
    let last=1, touched=false, faded=false
    for(let tick=0;tick<500;tick++) {
      if(tick===110)sim.moon=1
      if(tick===378)sim.moon=0
      sim.step(STEP)
      gannet.step(sim,STEP)
      lines.update(0,gannet.position,gannet.rotation,sim.sea,sim.time)
      painterContact(gannet,sim,sim.sea,sim.time,cut)
      const weight=Math.hypot(cut.z,cut.w)
      assert(Math.abs(weight-last)<.2,'contact jumped on the sandbar')
      if(weight>0)verifyCut(0,sim.time,cut.x,cut.y,.008)
      if(gannet.grounded) {
        if(!touched)assert(weight>.9,'still immersed when the keel lands')
        touched=true
        if(weight===0)faded=true
      }
      last=weight
    }
    assert(touched && faded && !gannet.grounded && last>.95,'missing grounding, fade or refloat')
  } finally {
    wake.dispose()
    cells.dispose()
    lines.mesh.geometry.dispose()
    lines.mesh.material.dispose()
  }
})
