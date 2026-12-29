import {test} from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { type Context, STEP } from '../api'
import { createSim } from '../sim'
import journey from '../journey'
import { advance, makeStep } from './gait'

test('weight-bearing boots follow the pavers and keep their stance on the walk to the gate', () => {
  const sim = createSim()
  const k = {x:0,y:0,z:0,yaw:0,home:false,waiting:false,speed:0,raise:0,stride:0,lantern:new Vector3()}
  const state: Pick<Context,'sim'|'keeper'>={sim,keeper:k}
  const path=journey(state as Context)
  sim.moon=1
  let a=makeStep(), b=makeStep(), anchors=0, plants=0, swing=0
  for(let i=0;i<600;i++){
    sim.step(STEP)
    path.update!(STEP)
    advance(b,a,k,sim,STEP)
    for (let j=0;j<2;j++){
      const f=b.soles[j], prev=a.soles[j]
      if (f.planted) {
        const bed=sim.sample(f.p.x,f.p.z).bed
        assert.ok(Math.abs(f.p.y - f.air - bed - .083)<1e-6)
        if (prev.planted) {
          plants++
          if (f.p.x===prev.p.x && f.p.z===prev.p.z) anchors++
        }
      } else swing=Math.max(swing,f.air)
    }
    const c=a; a=b; b=c
  }
  assert.ok(plants>120)
  assert.ok(anchors/plants>.86)
  assert.ok(swing>.09)
  assert.ok(k.waiting)
  assert.ok(Math.abs(a.swing)<.05)
  assert.ok(a.look<-.5)
})
