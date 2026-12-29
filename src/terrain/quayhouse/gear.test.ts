import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Group, Mesh, Ray, Vector3 } from 'three'
import { createSim } from '../../sim'
import { addDoor } from '../door'
import { cork, hemp } from './gear-build'

for(const quality of ['high','low'] as const) {
  test(`The creel tether bears on both shoulders and the stone (${quality})`,()=>{
    const root=new Group(), grit=new DataTexture()
    addDoor({quality,sim:createSim()},root,grit)
    const net=root.getObjectByName('Bent ash creel, plaited hemp and cork')
    assert(net instanceof Mesh)
    const p=net.geometry.getAttribute('position'), yarn=net.geometry.getAttribute('yarn')
    const index=net.geometry.index!
    const marker=(x:number,z:number,r:number)=>({
      centre:new Vector3(x,1.92+.963*r,z),r,gap:Infinity,skin:[] as [Vector3,Vector3,Vector3][],
    })
    const markers=[marker(1.226,.794,.113),marker(1.461,.755,.083)]
    const vertex=(i:number)=>new Vector3().fromBufferAttribute(p,index.getX(i))
    for(let i=0;i<index.count;i+=3){
      if(yarn.getZ(index.getX(i))!==cork)continue
      const a=vertex(i)
      markers[a.x<1.35?0:1].skin.push([a,vertex(i+1),vertex(i+2)])
    }
    const ray=new Ray(), sample=new Vector3(), hit=new Vector3()
    let low=Infinity, left=Infinity, right=-Infinity
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(yarn.getZ(i)!==hemp || z<.67 || y>2.18)continue
      // Trace from inside each irregular float to the nearby line. A
      // negative clearance means the cord penetrates the actual surface.
      sample.set(x,y,z)
      for(const m of markers){
        const r=sample.distanceTo(m.centre)
        if(r>m.r+.018)continue
        ray.origin.copy(m.centre)
        ray.direction.subVectors(sample,m.centre).normalize()
        for(const [a,b,c] of m.skin)if(ray.intersectTriangle(a,b,c,false,hit)){
          m.gap=Math.min(m.gap,r-hit.distanceTo(m.centre))
          break
        }
      }
      if(y<1.925 && x>1.31 && x<1.40){
        low=Math.min(low,y)
        left=Math.min(left,x)
        right=Math.max(right,x)
        assert.ok(z>.83 && z<.91,'Tether missed the landing')
      }
    }
    for(const {centre,gap} of markers){
      assert.ok(gap>-.003 && gap<.007,`Cork at ${centre.x} has ${gap} m clearance`)
    }
    assert.ok(low>1.918 && low<1.923 && right-left>.009,`Stone contact at ${low} m over ${right-left} m`)

    // Intersect actual mesh edges with the plane of each iron eye.
    // Both parts must cross the larger opening, one on either side.
    const passes=(x:number,y:number,z:number,r:number)=>{
      for(let i=0;i<index.count;i++){
        const a=index.getX(i), b=index.getX(i%3===2?i-2:i+1)
        if(yarn.getZ(a)!==hemp || p.getZ(a)>=z || p.getZ(b)<z)continue
        const t=(z-p.getZ(a))/(p.getZ(b)-p.getZ(a))
        const dx=p.getX(a)*(1-t)+p.getX(b)*t-x
        const dy=p.getY(a)*(1-t)+p.getY(b)*t-y
        if(Math.hypot(dx,dy)<r)return true
      }
      return false
    }
    assert.ok(passes(1.201,2.171,.794,.011),'Main line missed the lead eye')
    assert.ok(passes(1.233,2.171,.794,.008),'Tether missed the lead eye')
    assert.ok(passes(1.45,2.113,.755,.011),'Tether missed the trailing eye')
    grit.dispose()
  })
}
