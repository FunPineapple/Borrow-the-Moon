import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Scene } from 'three'
import type { Context } from '../api'
import { roadWidth, roadX, roadY } from '../layout'
import { createPavers } from './pavers'

for(const quality of ['high','low'] as const)test('Hewn wall shoulders stop under the coping / '+quality,t=>{
  const scene=new Scene(), material=new MeshStandardMaterial()
  const pavers=createPavers({scene,quality} as Context,material)
  try {
    const road=scene.getObjectByName('Harbor setts')
    assert.ok(road instanceof Mesh)
    const {position:p,masonry:m,normal}=road.geometry.attributes
    const rim=(i:number)=>Math.round(m.getX(i)*255)
    const dressed=(i:number)=>Math.round(m.getZ(i)*255)===115 && rim(i)===120
    let stones=0, varied=0, triangles=0, vertices=0
    const approaches=new Set<string>()
    for(let i=0;i<p.count;i++){
      if(!dressed(i))continue
      const start=i
      let near=Infinity, far=-Infinity
      do {
        const z=p.getZ(i), x=p.getX(i)-roadX(z), depth=Math.abs(x)-roadWidth(z)/2
        near=Math.min(near,depth)
        far=Math.max(far,depth)
        assert.ok(normal.getX(i)*x>0 && p.getY(i)<roadY(z)-.115,'inverted shoulder or open coping')
        assert.ok(depth>-.051 && depth<.03,'bad bearing at '+z+' m')
        approaches.add((x>0?'east':'west')+(z>-10?'near':'far'))
        i++
      }while(dressed(i))
      if(far-near>.005)varied++
      const width=i-start, rings=rim(i+width)===219?4:3
      // Compare with the original two octagonal rings and centre.
      triangles+=(2*rings-1)*width-24
      vertices+=rings*width-16
      stones++
    }
    assert.equal(approaches.size,4)
    assert.ok(varied>.7*stones,'lost the broken arrises')
    t.diagnostic(JSON.stringify({stones,varied,triangles,vertices,total:p.count,indexBytes:road.geometry.index!.array.BYTES_PER_ELEMENT}))
  }finally{
    pavers.dispose?.()
    material.dispose()
  }
})
