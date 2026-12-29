import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Ray, Scene, Vector3 } from 'three'
import type { Context } from '../../api'
import { roadX } from '../../layout'
import { createSim } from '../../sim'
import { createRefuges } from '../refuges'

test('the skiff lifebuoy rests on its hook and its grab line clears the deck',()=>{
  for(const quality of ['high','low']) {
    const scene=new Scene(), stone=new MeshStandardMaterial()
    const ctx={scene,quality,sim:createSim()} as unknown as Context
    const system=createRefuges(ctx,stone)
    try {
      const g=(scene.children[0] as Mesh).geometry
      const pos=g.getAttribute('position'), metal=g.getAttribute('alloy'), idx=g.index!.array
      const x=roadX(-26.308)+2.278, z=-26.478
      const ray=new Ray(new Vector3(x,2,z),new Vector3(0,1,0))
      const a=new Vector3(), b=new Vector3(), c=new Vector3(), hit=new Vector3()
      let hook=-Infinity, canvas=Infinity, line=Infinity
      for(let i=0;i<idx.length;i+=3) {
        a.fromBufferAttribute(pos,idx[i])
        const tag=metal.getX(idx[i])
        if(tag===3 && Math.abs(a.z-z)<.085 && Math.abs(a.x-x)<.15)line=Math.min(line,a.y)
        if(tag!==2 && Math.abs(tag-.69)>.00001)continue
        b.fromBufferAttribute(pos,idx[i+1])
        c.fromBufferAttribute(pos,idx[i+2])
        if(!ray.intersectTriangle(a,b,c,false,hit))continue
        if(tag===2)canvas=Math.min(canvas,hit.y)
        else hook=Math.max(hook,hit.y)
      }
      assert(hook-canvas>=.001 && hook-canvas<=.011, 'the hook should press lightly into the canvas')
      assert(line>1.69 && line<1.72, 'the line should hang just above deck level')
    } finally {
      system.dispose?.()
      stone.dispose()
    }
  }
})
