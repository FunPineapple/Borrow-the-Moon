import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Ray, Vector3 } from 'three'
import { Batch } from './batch'
import { hallRoom } from './hallRoom'

for(const low of [false,true])test('the kitchen dresser and both vessels share their supports / '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  b.push(14.672,4.05,-80.68,0)
  b.scale(.9,.86,.88)
  b.push(0,0,0,-.11)
  b.push(0,0,1.92,0)
  const inverse=b.localFrame().invert()
  b.behindDoor(()=>hallRoom(b))
  b.pop();b.pop();b.pop()
  const scene=b.finish()
  try{
    const g=(scene.group.getObjectByName('Headland · home') as Mesh).geometry
    const p=g.getAttribute('position'),ix=g.index!
    assert.equal(g.drawRange.count,0,'room visible behind the closed door')
    assert.ok(ix.count/3<=(low?373:724),'dresser and rail exceeded budget')
    const local=Array.from({length:p.count},(_,i)=>new Vector3().fromBufferAttribute(p,i).applyMatrix4(inverse))
    const eps=1e-5
    assert.ok(local.some(v=>Math.abs(v.y-.25)<eps),'plinth is off the boards')
    assert.ok(local.every(v=>v.x<-.5?
      v.y>=.25-eps&&v.y<1.343&&v.z>=-3.54-eps&&v.z< -3.08&&v.x>=-1.958-eps&&v.x<=-.748+eps:
      v.y>.615&&v.y<1.431&&v.z>=-3.58-eps&&v.z< -3.42&&v.x>=-.37-eps&&v.x<=.32+eps),
    'furnishing left its recess')
    const triangles:Vector3[][]=[]
    const u=new Vector3(),v=new Vector3()
    for(let i=0;i<ix.count;i+=3){
      const a=local[ix.getX(i)],c=local[ix.getX(i+1)],d=local[ix.getX(i+2)]
      assert.ok(u.subVectors(c,a).cross(v.subVectors(d,a)).lengthSq()>1e-13,'collapsed face')
      triangles.push([a,c,d])
    }
    const ray=new Ray(),hit=new Vector3()
    // Looking around the hinge exposes the rail beyond the casing.
    // Keep the cloth in that view and off the ordinary return sight line.
    for(const eye of [new Vector3(.278,2.669,7.155),new Vector3(.119,2.634,6.285)]){
      ray.origin.copy(eye)
      ray.direction.set(-.127,1,-3.5).sub(eye).normalize()
      assert.ok(triangles.some(([a,c,d])=>ray.intersectTriangle(a,c,d,true,hit)
        &&hit.z< -3.42&&hit.z> -3.53),'missing linen')
    }
    for(const [x,y,z,r] of [[-1.118,1.195,-3.248,.053],[-.901,1.146,-3.278,.033]]){
      // The foot and oak are separate surfaces that must still touch.
      const foot=local.filter(q=>Math.abs(Math.hypot(q.x-x,q.z-z)-r)<eps&&Math.abs(q.y-1.08)<eps)
      assert.ok(foot.length>=6,'missing foot ring')
      ray.direction.set(0,-1,0)
      for(const q of foot){
        ray.origin.set(q.x,1.09,q.z)
        assert.ok(triangles.some(([a,c,d])=>ray.intersectTriangle(a,c,d,true,hit)
          &&Math.abs(hit.y-q.y)<eps&&Math.abs(a.y-1.08)<eps
          &&Math.abs(c.y-1.08)<eps&&Math.abs(d.y-1.08)<eps),'unsupported foot')
      }
      // The fixed wide and portrait greeting sight lines pass both
      // openings and meet the vessel before reaching the rear wall.
      for(const eye of [new Vector3(16.17,6.525,-72.915),new Vector3(15.85,6.495,-73.415)]){
        ray.origin.copy(eye).applyMatrix4(inverse)
        ray.direction.set(x,y,z).sub(ray.origin).normalize()
        for(const [depth,l,r,h] of [[.121,-.356,.356,1.91],[-1.52,-.82,.24,2.50]]){
          ray.at((depth-ray.origin.z)/ray.direction.z,hit)
          assert.ok(hit.x>l&&hit.x<r&&hit.y<h&&hit.y>.25,'pottery obscured by opening')
        }
        assert.ok(triangles.some(([a,c,d])=>ray.intersectTriangle(a,c,d,true,hit)
          &&hit.z>z&&hit.z<z+.11&&hit.y>1.08),'missing outer glaze')
      }
    }
  }finally{scene.dispose()}
})
