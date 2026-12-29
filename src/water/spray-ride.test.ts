import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, MathUtils, Points, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { hullFrames } from '../boats/footprint'
import * as hull from '../boats/hulls'
import { landingEye, tiePoint } from '../boats/moorings'
import { Dinghy } from '../boats/physics'
import { ride } from '../boats/ride'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { coupleGravity, releaseGravity } from './gravity'
import { boatWake, brine } from './wake'

test('stern spray launches at the rising or falling shoulder between draws',()=>{
  const scene=new Scene(), group=new Group(), sim=createSim(), cells=brine()
  const fleet=BOATS.map((o,i)=>new Dinghy(o,i,hull,i===2?landingEye():tiePoint(i,bed),sim,
    i===2?hull.sternEye(o.length):undefined))
  scene.userData.boats=fleet
  const frames=hullFrames(scene), tide=coupleGravity(sim,frames), b=fleet[2]
  const ctx:Partial<Context>={scene,sim,quality:'high',canvas:{height:720} as HTMLCanvasElement}
  const wake=boatWake(ctx as Context,group,cells)
  const spray=group.getObjectByName('Stern spray')
  assert.ok(spray instanceof Points)
  const points=spray.geometry.getAttribute('position'), unit=new Vector3(1,1,1)
  const p=new Vector3(), q=b.rotation.clone()
  b.rotation.setFromAxisAngle(new Vector3(0,1,0),-Math.PI/2)
  b.previousRotation.copy(b.rotation)
  let peak=0, worst=0, samples=0
  try {
    for(let tick=0;tick<240;tick++){
      sim.moon=tick<120?1:0
      sim.step(STEP)
      tide.update(STEP)
      if(tick%4)continue
      b.position.set(2.2,sim.sample(2.2,-26.6).surface-.012,-26.6)
      b.previous.copy(b.position).x-=3.15*STEP
      const burst=(alpha:number)=>{
        tide.render(alpha)
        wake.reset()
        wake.update(STEP)
        wake.render(sim.time,1)
        assert.equal(spray.geometry.drawRange.count,4)
        return Array.from({length:4},(_,i)=>new Vector3().fromBufferAttribute(points,i))
      }
      // Poison the previous draw. Neither that plane nor the frame's
      // interpolation weight may affect a fresh fixed-step launch.
      tide.rides[2].set(.04,.14,.03)
      const drops=burst(.12)
      assert.equal(tide.rides[2].y,.14)
      tide.rides[2].set(0,0,0)
      const again=burst(.86)
      assert.ok(drops.every((point,i)=>point.equals(again[i])))
      tide.render(1)
      ride(b,p.copy(b.position),q.copy(b.rotation),tide.wave,tide.rides[2])
      frames[2].compose(p,q,unit).invert()
      for(const {x,y,z} of drops){
        const w=sim.sample(x,z), surge=tide.towHeight(x,z)
        const phase=z*2.6+x*.88+Math.sin(x*1.18+z*.25)*.68-sim.time*2.55
        const gust=Math.sin(z*1.84-x*.44-sim.time*1.9)
        const chop=.028*(Math.sin(phase)+.55*gust+.29*Math.sin(phase*1.77+gust))
        const water=w.surface+surge+chop*MathUtils.smoothstep(w.depth,-.06,.59)
        peak=Math.max(peak,Math.abs(surge))
        worst=Math.max(worst,Math.abs(y-water-.022))
        samples++
      }
    }
    assert.ok(samples===240 && peak>.07,'missing a substantial surge')
    assert.ok(worst<.02,'spray missed its launch height by '+worst+' m')
  } finally {
    wake.dispose()
    cells.dispose()
    releaseGravity(sim)
  }
})
