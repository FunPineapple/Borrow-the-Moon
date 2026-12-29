import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshStandardMaterial, Ray, Scene, Vector3 } from 'three'
import type { Context } from '../api'
import { COURT, roadX, roadY } from '../layout'
import { ashlar } from './ashlar'
import { createPosts } from './posts'

for(const low of [false,true]){
  test('Each tread carries the width of a planted boot on '+(low?'low':'high'),()=>{
    const scene=new Scene(), material=new MeshStandardMaterial()
    const posts=createPosts({scene,quality:low?'low':'high'} as unknown as Context,material)
    try {
      const mesh=scene.children[0]
      assert(mesh instanceof Mesh)
      const p=mesh.geometry.getAttribute('position'),index=mesh.geometry.index!.array
      const sites:{x:number,z:number,top:number,y:number}[]=[]
      for(const z of [COURT.near,COURT.far])for(let i=0;i<5;i++){
        const top=i===4?1.69:roadY(z)+(1.69-roadY(z))*(i+.5)/4
        for(const dz of [-.29,0,.29])for(const dx of [-.133,0,.133]){
          sites.push({x:roadX(z+dz)+.325+.45*i+dx,z:z+dz,top,y:-Infinity})
        }
      }
      // Sweep the triangles once. Only test the samples within each
      // footprint, keeping the joint and both bevels in the comparison.
      const ray=new Ray(),a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3()
      ray.direction.set(0,-1,0)
      for(let i=0;i<index.length;i+=3){
        a.fromBufferAttribute(p,index[i])
        b.fromBufferAttribute(p,index[i+1])
        c.fromBufferAttribute(p,index[i+2])
        if(Math.max(a.y,b.y,c.y)<1.1||a.z<COURT.far-.6)continue
        const left=Math.min(a.x,b.x,c.x),right=Math.max(a.x,b.x,c.x)
        const far=Math.min(a.z,b.z,c.z),near=Math.max(a.z,b.z,c.z)
        for(const site of sites){
          if(site.x<left||site.x>right||site.z<far||site.z>near)continue
          ray.origin.set(site.x,2.3,site.z)
          if(ray.intersectTriangle(a,b,c,true,hit))site.y=Math.max(site.y,hit.y)
        }
      }
      for(const {x,z,y,top} of sites)assert(Math.abs(y-top)<.015,'unsupported boot at '+[x,z,y,top])
    } finally {posts.dispose?.();material.dispose()}
  })

  test('Chipped headers and treads stay closed across the bend on '+(low?'low':'high'),()=>{
    const a=new Vector3(),b=new Vector3(),c=new Vector3()
    for(const z of [-7,-13])for(const cap of [false,true])for(let seed=1;seed<=9;seed++){
      const x=roadX(z), drift=(at:number)=>roadX(at)-x
      const width=cap?.437:.28+.047*seed, height=cap?.296:.33
      const positions:number[]=[],indices:number[]=[],colors:number[]=[],wear:number[]=[]
      ashlar({positions,indices,colors,wear},low,x,1,z,width,height,.93,
        0x7f8889,seed*1539231,cap,drift)
      assert.equal(positions.length,colors.length)
      assert.equal(positions.length,wear.length)
      const count=positions.length/3
      const edges=new Set<number>()
      for(let i=0;i<indices.length;i+=3){
        a.fromArray(positions,3*indices[i])
        b.fromArray(positions,3*indices[i+1]).sub(a)
        c.fromArray(positions,3*indices[i+2]).sub(a)
        assert.ok(b.cross(c).lengthSq()>1e-18,'degenerate fracture triangle')
        for(let k=0;k<3;k++){
          const j=indices[i+k],m=indices[i+(k+1)%3]
          const edge=j*count+m
          assert(!edges.has(edge),'duplicated edge')
          if(!edges.delete(m*count+j))edges.add(edge)
        }
      }
      assert.equal(edges.size,0,'open fracture')
      assert.equal(indices.length/3,2*count-4)
      for(let j=0;j<positions.length;j+=3){
        const y=positions[j+1],at=positions[j+2]
        assert(Math.abs(y-1)<height/2+.014,'cut overshoots its stone bed')
        assert(Math.abs(positions[j]-roadX(at))<=width/2+.0031,'overlap into next stone')
        assert(Math.abs(at-z)<=.472)
        assert.equal(wear[j],wear[0])
        assert(wear[j+1]>=0&&wear[j+1]<=255)
      }
    }
  })

  test('The broken shell leaves a bright facet below the bearing on '+(low?'low':'high'),()=>{
    for(const z of [-7,-13])for(const cap of [false,true]){
      const axis=roadX(z), drift=(at:number)=>roadX(at)-axis
      const centre=cap?1.4985:.45, height=cap?.383:.284
      const x=axis+2.275, w=.737, d=.932
      const positions:number[]=[],indices:number[]=[],colors:number[]=[],wear:number[]=[]
      ashlar({positions,indices,colors,wear},low,x,centre,z,w,height,d,
        0xffffff,952654,cap,drift)
      const crown=centre+height/2
      assert(Math.abs(positions[4]-crown)<.003)
      let chips=0
      for(let i=0;i<positions.length;i+=3){
        const at=positions[i+2]
        const end=x+drift(at)+w/2-positions[i]
        const side=d/2-(at-z)*(z===-7?1:-1)
        if(end+side<.19 && wear[i+1]===255 && crown-positions[i+1]>.02 &&
          colors[i]>1.1)chips++
      }
      assert(chips>0,'missing cut at exposed corner')
    }
  })
}
