import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshStandardMaterial, Ray, Scene, Vector3 } from 'three'
import type { Context } from '../api'
import { roadX, roadY } from '../layout'
import { createPosts } from './posts'

for(const quality of ['high','low']){
  test('Offshore steps, grip plates and mooring flange have stone beneath them on '+quality,()=>{
    const scene=new Scene(),film=new MeshStandardMaterial()
    const posts=createPosts({scene,quality} as unknown as Context,film)
    try {
      const mesh=scene.children[0]
      assert(mesh instanceof Mesh)
      const p=mesh.geometry.getAttribute('position'),m=mesh.geometry.getAttribute('masonry')
      const index=mesh.geometry.index!.array
      const sites:{x:number,z:number,level:number,step:boolean,hits:Map<number,number[]>}[]=[]
      for(const z of [-16,-46]){
        const n=z===-16?8:11
        for(let i=0;i<n;i++)for(const d of [-.226,0,.226]){
          sites.push({x:roadX(z+d)+.1+1.8*(i+.5)/n,z:z+d,step:true,
            level:roadY(z)+(1.69-roadY(z))*(i+.5)/n,hits:new Map()})
        }
        const at=z-(z===-16?.282:.27), r=z===-16?.056:.099
        for(const u of z===-16?[1.99,2.52]:[2.21])for(let k=0;k<12;k++){
          const angle=k*Math.PI/6
          sites.push({x:roadX(at)+u+r*Math.cos(angle),z:at+r*Math.sin(angle),
            level:1.69,step:false,hits:new Map()})
        }
      }
      const ray=new Ray(),a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
      ray.direction.set(0,-1,0)
      const edges=new Set<number>(),keys=new Set<number>()
      let hubs=0
      for(let i=0;i<index.length;i+=3){
        const j=index[i], key=m.getY(j)
        if(p.getZ(j)>-15.5||Math.abs(key-.5)<.00001)continue
        keys.add(key)
        a.fromBufferAttribute(p,j)
        b.fromBufferAttribute(p,index[i+1])
        c.fromBufferAttribute(p,index[i+2])
        for(let k=0;k<3;k++){
          const x=index[i+k],y=index[i+(k+1)%3]
          assert.equal(m.getY(x),key,'grain must not stretch across stones')
          assert(Math.abs(m.getW(x)-.137)<.00001,'unmarked pier stone')
          const edge=x*p.count+y
          assert(!edges.has(edge),'duplicate edge on pier')
          if(!edges.delete(y*p.count+x))edges.add(edge)
        }
        if(m.getX(j)>.9){
          const up=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z)
          assert(up>0,'reversed chip at '+[a.x,a.z,b.x,b.z,c.x,c.z])
          hubs++
        }
        if(Math.max(a.y,b.y,c.y)<-.21)continue
        const left=Math.min(a.x,b.x,c.x),right=Math.max(a.x,b.x,c.x)
        const far=Math.min(a.z,b.z,c.z),near=Math.max(a.z,b.z,c.z)
        for(const site of sites){
          if(site.x<left||site.x>right||site.z<far||site.z>near)continue
          ray.origin.set(site.x,2.3,site.z)
          if(!ray.intersectTriangle(a,b,c,false,hit))continue
          const heights=site.hits.get(key)??[]
          heights.push(hit.y)
          site.hits.set(key,heights)
        }
      }
      assert.equal(edges.size,0,'open stone shell')
      assert(keys.size>=56&&hubs>300,'missing carved courses')
      let treads=0
      for(let i=0;i<p.count;i++)if(m.getX(i)>.9&&m.getZ(i)<.19&&p.getZ(i)<-15.5)treads++
      assert.equal(treads,22,'expected 19 wet treads and 3 pier heads')
      for(const {x,z,level,step,hits} of sites){
        const stack=[...hits.values()].sort((a,b)=>Math.max(...b)-Math.max(...a))
        const y=Math.max(...(stack[0]??[]))
        assert(Math.abs(level-y)<.014,'unsupported plate or tread at '+[x,z,y,level])
        if(step){
          const overlap=Math.max(...(stack[1]??[]))-Math.min(...stack[0])
          assert(overlap>.008,'tread clear of bed at '+[x,z,overlap])
        }
      }
    }finally { posts.dispose?.(); film.dispose() }
  })
}
