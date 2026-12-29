import test from 'node:test'
import assert from 'node:assert/strict'
import type { Mesh } from 'three'
import { Batch } from '../batch'
import { marketPlanter } from './marketPlanting'

for(const low of [true,false]){
  test('Market plants stay grounded in one draw and clear the approach on '+(low?'low':'high'),()=>{
    const sites=[
      ['cart',11.46,4.062,-75.62,1.05],['door',17.65,4.062,-76.5,.87],
      ['inn',21.77,4.055,-74.4,1.14],['yard',27.14,4.062,-76.01,.84]
    ] as const
    const batch=new Batch(low)
    const ranges=sites.map(([site,x,y,z,size])=>{
      const first=batch.cursor('joinery')
      marketPlanter(batch,site,x,y,z,size,.23)
      return {first,end:batch.cursor('joinery'),site,x,y,z,size}
    })
    assert.ok(batch.count<=(low?2250:13200),'market planting budget '+batch.count)
    const drawing=batch.finish()
    try {
      assert.equal(drawing.group.children.length,1)
      const mesh=drawing.group.getObjectByName('Headland · joinery') as Mesh
      const p=mesh.geometry.getAttribute('position')
      for(const {first,end,site,x,y,z,size} of ranges){
        let feet=0, height=0
        for(let i=first;i<end;i++) {
          const r=Math.hypot(p.getX(i)-x,p.getZ(i)-z)/size,h=(p.getY(i)-y)/size
          assert.ok(r<.63&&h>-.021&&h<1.31,'invalid plant extent at '+site)
          assert.ok(p.getX(i)<13||p.getX(i)>17,'plant in the path at '+site)
          if(h<0){
            assert.ok(r>.27&&r<.32&&h<-.01,'foot outside shadow at '+site)
            feet++
          }
          height=Math.max(height,h)
        }
        assert.ok(feet>=11,'incomplete foot at '+site)
        if(site==='door')assert.ok(height>.61&&height<.9,'keep the bowl low by No 13')
        else assert.ok(height>.82,'missing canopy at '+site)
      }
    } finally {drawing.dispose()}
  })
}
