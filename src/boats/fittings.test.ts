import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, Vector3 } from 'three'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { fittings } from './fittings'
import * as clinker from './hulls'
import { tiePoint, mooringLines } from './moorings'
import { Dinghy } from './physics'

// A rope can still have its end in the right place while the hardware
// turns the wrong way. Follow the end splice in the plane of the line.
for (const low of [false,true]) {
  test('the moving eye stays around the clevis pin through a tide • '+(low?'low':'high'), () => {
    const sim=createSim()
    const boats=BOATS.map((origin,i)=>new Dinghy(origin,i,clinker,tiePoint(i,bed),sim))
    const rig=mooringLines(boats,bed,low)
    const points=rig.mesh.geometry.getAttribute('position')
    const sides=low?10:13
    const count=points.count/(sides*boats.length)
    const up=new Vector3(0,1,0), v=new Vector3()
    const eye=Array.from({length:10},()=>new Vector3())
    const pins=boats.map(({index})=>{
      const bounds=new Box3()
      fittings(g=>{
        g.computeBoundingBox()
        const box=g.boundingBox!
        if(box.min.z<0 && box.min.x<-.05 && box.max.x>.05)bounds.copy(box)
        g.dispose()
      },index,low,.242)
      assert.ok(!bounds.isEmpty(),'missing cross pin')
      return bounds.getCenter(new Vector3())
    })
    try {
      for(let tick=0;tick<1440;tick++) {
        sim.moon=tick<720?1:0
        sim.step(1/60)
        for(const b of boats) {
          b.step(sim,1/60)
          if(tick%12)continue
          rig.update(b.index,b.position,b.rotation)
          // Seven tucked rings, the anchor and two standing-part rings.
          // Omit the repeated seam vertex of each ring from its centre.
          for(let j=0;j<eye.length;j++) {
            const centre=eye[j].set(0,0,0)
            const start=((b.index+1)*count-eye.length+j)*sides
            for(let k=0;k<sides-1;k++)centre.add(v.fromBufferAttribute(points,start+k))
            centre.multiplyScalar(1/(sides-1)).sub(b.anchor)
              .applyAxisAngle(up,-[.15,-1.1,-1.26][b.index]).sub(pins[b.index])
          }
          let inside=false
          for(let j=0;j<eye.length;j++) {
            const a=eye[j], b=eye[(j+1)%eye.length]
            if ((a.z>0)!==(b.z>0) && a.y-a.z*(b.y-a.y)/(b.z-a.z)>0)inside=!inside
          }
          assert.ok(inside,'eye missed the pin at berth '+b.index+' on tick '+tick)
        }
      }
    } finally {
      rig.mesh.geometry.dispose()
      rig.mesh.material.dispose()
    }
  })
}
