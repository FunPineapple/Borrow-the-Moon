import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DoubleSide, Mesh, Raycaster } from 'three'
import { Batch } from './batch'
import { cottage } from './shed'
import { cutShop } from './stall'

const awnings=[
  [3,4.53,3.12,3.58,.77,1.04],
  [13,2.72,3.17,2.88,.518,.932]
]
type Face=[number,number,number,number]
const area=([a,r,b,t]:Face)=>Math.max(0,r-a)*Math.max(0,t-b)
const overlap=([a,r,b,t]:Face,[k,p,m,n]:Face)=>
  area([Math.max(a,k),Math.min(p,r),Math.max(b,m),Math.min(t,n)])

for(const [seed,w,d,h,width,height] of awnings)for(const low of [false,true]){
  const desc=seed+' '+(low?'low':'high')
  const centres=seed===3?[-.305*w]:[-.34*w,.34*w]
  test('Each shop course meets its returns once '+desc,()=>{
    const step=low?.425:.22,rows=Math.ceil(h/step),cols=Math.ceil(w/step)
    const spans:Face[]=centres.map(x=>[x-width/2+.009,x+width/2-.009,1.218-height/2,1.202+height/2])
    const tile=(p:Face)=>{
      const faces:Face[]=[]
      cutShop(seed,...p,(...q)=>faces.push(q))
      for(let j=0;j<faces.length;j++){
        const q=faces[j]
        assert.ok(area(q)>0)
        for(const r of spans)assert.ok(overlap(r,q)<1e-8)
        for(let k=0;k<j;k++)assert.ok(overlap(q,faces[k])<1e-8)
      }
      const left=area(p)-spans.reduce((n,s)=>n+overlap(s,p),0)
      assert.ok(Math.abs(left-faces.reduce((n,q)=>n+area(q),0))<1e-8)
    }
    tile([-w/2,w/2,-.4,h])
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)
      tile([w*(i/cols-.5),w*((i+1)/cols-.5),h*j/rows,h*(j+1)/rows])
  })
  test('The stall is continuous through the jamb on both obliques '+desc,()=>{
    const b=new Batch(low)
    cottage(b,0,w,d,h,seed,true)
    const model=b.finish()
    try{
      const body=model.group.children.filter((m):m is Mesh=>m instanceof Mesh&&
        / · (stone|lime|lit|roof|schist|joinery)$/.test(m.name))
      for(const part of body){
        assert.ok(!Array.isArray(part.material))
        part.material.side=DoubleSide
      }
      const ray=new Raycaster()
      for(const x of centres){
        let rear=0,display=0
        for(const u of [-.387,-.219,-.1,.029,.195,.331])for(const v of [-.362,-.167,.064,.297,.396]){
          for(const drift of [-1.1,-.33,0,.35]){
            ray.ray.origin.set(x+width*u,1.21+height*v,d*.5+.024)
            ray.ray.direction.set(drift,-.197,-1).normalize()
            const hit=ray.intersectObjects(body,false)[0]
            assert.ok(hit,'open back at '+[u,v,drift])
            const z=hit.point.z-d*.5
            assert.ok(z<.022 && z>-.875,'unsealed at '+[u,v,drift,z])
            assert.ok(hit.object.name.endsWith(' · lit'),'wall obstruction at '+[x,u,v,drift,z])
            if(z<-(seed===3?.82:.34))rear++
            if(z<-.028&&z>-(seed===3?.37:.16))display++
          }
        }
        assert.ok(rear>0&&display>0,'flat at '+[x,rear,display])
      }
    }finally{model.dispose()}
  })
}
