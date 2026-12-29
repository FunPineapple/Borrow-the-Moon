import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Ray, Scene, Vector3 } from 'three'
import type { Context } from '../../api'
import { refugeHalf, roadX, roadY } from '../../layout'
import { createSim } from '../../sim'
import { createRefuges } from '../refuges'

for(const quality of ['high','low']){
  test('tread nails and washers bear on the cupped boards / '+quality,()=>{
    const scene=new Scene(),stone=new MeshStandardMaterial()
    const system=createRefuges({scene,quality,sim:createSim()} as unknown as Context,stone)
    try{
      const mesh=scene.children[0] as Mesh
      const g=mesh.geometry,p=g.getAttribute('position'),tag=g.getAttribute('alloy'),idx=g.index!.array
      const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
      for(const z of [-21,-26,-31,-36,-41,-51,-56]){
        const cleated=z===-26||z===-41||z===-51
        const rise=1.69-roadY(z),n=Math.ceil(rise/([-21,-41,-56].includes(z)?.153:.18))
        const face=refugeHalf(z)-.0065,seat=refugeHalf(z)-.083
        const x0=roadX(z-face),slope=(roadX(z+face)-x0)/(2*face)
        const normal=cleated?new Vector3(-rise/1.8,1,slope*rise/1.8).normalize():new Vector3(0,1,0)
        // Cast through the fitting along its axis, retaining both surfaces
        // of the metal. Downward-only rays miss the underside on steep ramps.
        const probes=[]
        for(let i=0;i<n;i+=quality==='low'?2:1)for(const side of [-seat,seat]){
          const x=x0+slope*(side+face)+.1+1.8*(i+.5)/n
          const y=roadY(z)+rise*(i+.5)/n+(cleated?.046:0)
          const at=new Vector3(x,y,z+side).addScaledVector(normal,.04)
          probes.push({ray:new Ray(at,normal.clone().negate()),label:[z,i,side].join('/'),
            wood:-Infinity,foot:Infinity,head:-Infinity,base:Infinity,rim:-Infinity})
        }
        for(let j=0;j<idx.length;j+=3){
          if(Math.abs(p.getZ(idx[j])-z)>.6)continue
          const finish=Math.round(tag.getX(idx[j])*100)
          if(finish!==0&&finish!==93&&finish!==82)continue
          a.fromBufferAttribute(p,idx[j])
          b.fromBufferAttribute(p,idx[j+1])
          c.fromBufferAttribute(p,idx[j+2])
          for(const q of probes){
            if(!q.ray.intersectTriangle(a,b,c,false,hit))continue
            const h=.04-hit.distanceTo(q.ray.origin)
            if(Math.abs(h)>.02)continue
            if(finish===0)q.wood=Math.max(q.wood,h)
            else if(finish===93){q.foot=Math.min(q.foot,h); q.head=Math.max(q.head,h)}
            else {q.base=Math.min(q.base,h); q.rim=Math.max(q.rim,h)}
          }
        }
        for(const q of probes){
          const detail=q.label+' heights (mm) '+[q.foot,q.base,q.wood,q.rim,q.head].map(v=>(v*1000).toFixed(2)).join('/')
          assert.ok(q.foot<q.wood-.002&&q.head>q.wood+.003&&q.head<q.wood+.014,'nail at '+detail)
          if(quality==='high'||z===-26)
            assert.ok(q.base<q.wood-.001&&q.rim>q.wood&&q.head>q.rim,'washer at '+detail)
        }
      }
    }finally{
      system.dispose?.()
      stone.dispose()
    }
  })
}
