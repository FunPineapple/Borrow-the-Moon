import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Raycaster, Scene } from 'three'
import type { Context } from '../api'
import { COURT, roadX } from '../layout'
import { createPosts } from './posts'

for (const quality of ['high','low'] as const) {
  test('Court headers bridge the joints below and leave solid beds on '+quality, () => {
    const scene=new Scene(), film=new MeshStandardMaterial()
    const posts=createPosts({scene,quality} as unknown as Context,film)
    try {
      const landing=scene.children[0]
      assert(landing instanceof Mesh)
      const {position:p,masonry:m}=landing.geometry.attributes
      const ray=new Raycaster()
      for (const z of [COURT.near,COURT.far]) {
        const sign=z===COURT.near ? 1 : -1
        // Survey each dressed header in road coordinates. The backing
        // and undressed core separate consecutive runs of dressed stone.
        type Header={a:number,b:number,lo:number,hi:number}
        const stones:Header[]=[]
        let current: Header|undefined
        for(let i=0;i<p.count;i++) {
          const at=p.getZ(i)
          if(Math.abs(at-z)>.6 || m.getW(i)<.1 || Math.abs(m.getZ(i)-.51)>.001 || m.getX(i)>.32){
            current=undefined
            continue
          }
          const x=p.getX(i)-roadX(at), y=p.getY(i)
          if(!current){
            current={a:x,b:x,lo:y,hi:y}
            stones.push(current)
          }
          current.a=Math.min(current.a,x)
          current.b=Math.max(current.b,x)
          current.lo=Math.min(current.lo,y)
          current.hi=Math.max(current.hi,y)
        }
        // Sight inward from the clean face, following the skew of the
        // road so a side of the joint cannot hide a missing mortar bed.
        let backed=0
        function probe(x:number,y:number) {
          const at=z-sign*.44
          const slope=(roadX(at+.06)-roadX(at-.06))/.12
          ray.ray.direction.set(slope*sign,0,sign).normalize()
          ray.ray.origin.set(roadX(at)+x,y,at).addScaledVector(ray.ray.direction,-.26)
          ray.far=.42
          const hit=ray.intersectObject(landing,false)[0]
          assert(hit?.face,'open joint at '+[x,y,z])
          if(Math.abs(m.getZ(hit.face.a)-.65)<.001)backed++
        }
        const rows:Header[][]=[]
        for(const stone of stones.sort((a,b)=>b.hi-a.hi)){
          const latest=rows[rows.length-1]
          if(!latest || latest[0].hi-stone.hi>.08)rows.push([stone])
          else latest.push(stone)
        }
        assert(rows.length>=6,'missing foundations at '+z)
        let previous:number[]=[]
        for(let i=0;i<6;i++){
          const course=rows[i].sort((a,b)=>a.a-b.a)
          const joints:number[]=[]
          assert(course.length>=2,'unbroken facing on course '+i)
          for(let j=1;j<course.length;j++){
            const left=course[j-1],right=course[j]
            const head=.5*(left.b+right.a)
            assert(right.a>left.b-.002 && right.a-left.b<.06,'open or overlapping header '+[z,i,j])
            assert(previous.every(x=>Math.abs(x-head)>.03),'stacked joints on course '+i)
            probe(head,(left.lo+left.hi)/2)
            joints.push(head)
          }
          const y=i===0 ? 1.30 : .5*(rows[i-1][0].lo+course[0].hi)
          probe(2.125,y)
          previous=joints
        }
        assert(backed>=9,'exposed core behind '+z+' landing')
      }
    } finally {
      posts.dispose?.()
      film.dispose()
    }
  })
}
