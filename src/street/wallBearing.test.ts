import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Scene } from 'three'
import type { Context } from '../api'
import { roadWidth, roadX } from '../layout'
import { createPavers } from './pavers'

for(const quality of ['high','low'] as const)test('Wall bearings follow the route and spare the stair channel / '+quality,t=>{
  const scene=new Scene(), material=new MeshStandardMaterial()
  const road=createPavers({scene,quality} as Context,material)
  try {
    let west=0,east=0,ends=0,worst=0
    for(const name of ['Harbor setts','Quay causeway']) {
      const mesh=scene.getObjectByName(name)
      assert.ok(mesh instanceof Mesh)
      const {position:p,masonry:m}=mesh.geometry.attributes
      let last=0
      for(let i=0;i<p.count;i++) {
        if(Math.round(255*m.getZ(i))!==115)continue
        const z=p.getZ(i), w=m.getW(i)
        if(!w){
          assert.ok(z>9.78,'missing bearing at '+z)
          ends++
          continue
        }
        assert.ok(w<.12 || (w>.2 && w<.44),'header or stair overlap at '+z)
        assert.ok(!last || last===w,'bearing changes on one stone at '+z)
        last=w
        if(Math.round(255*m.getX(i))!==235)continue
        last=0
        const side=p.getX(i)>roadX(z)?1:-1
        assert.ok((w>.2)===(side>0),'wrong wall face at '+z)
        const edge=(s:number)=>roadX(s)+side*roadWidth(s)/2
        const slope=(edge(z-.08)-edge(z+.08))/.16
        const span=side>0?.095:.0525
        const decoded=1.6*(w-(side>0?.32:.0625))/span
        const error=Math.abs(slope-decoded)
        assert.ok(error<=1.6/(510*span)+.0001,'bearing quantization at '+z)
        worst=Math.max(worst,error)
        if(side>0)east++
        else west++
      }
      assert.equal(last,0)
    }
    assert.ok(ends>0 && east>0 && west>0)
    t.diagnostic(JSON.stringify({east,west,ends,worst}))
  } finally {
    road.dispose?.()
    material.dispose()
  }
})
