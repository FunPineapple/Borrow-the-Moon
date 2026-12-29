import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Vector3 } from 'three'
import { backshore } from './backshore'

for(const low of [true,false])test('fallen stones above the ledge keep continuous faces and buried feet on '+(low?'Low':'High'),()=>{
  const mesh=backshore(low), g=mesh.geometry
  try {
    // Triangles are sorted into camera strips. Recover the individual
    // rocks and the continuous hillside from their shared vertices.
    const p=g.getAttribute('position'), ix=g.index!.array
    const parent=Uint32Array.from({length:p.count},(_,i)=>i)
    function root(i:number) {
      while(parent[i]!==i)i=parent[i]=parent[parent[i]]
      return i
    }
    for(let i=0;i<ix.length;i+=3){
      const a=root(ix[i])
      parent[root(ix[i+1])]=a
      parent[root(ix[i+2])]=a
    }
    const sizes=new Uint32Array(p.count)
    let hill=0
    for(let i=0;i<p.count;i++)if(++sizes[root(i)]>sizes[hill])hill=root(i)
    const point=(i:number)=>new Vector3().fromBufferAttribute(p,i)
    const ray=new Raycaster(), down=new Vector3(0,-1,0)
    for(const [x,z] of [[1.92,6.42],[3.49,6.83]]) {
      let centre=-1
      for(let i=0;i<p.count;i++)if(Math.hypot(p.getX(i)-x,p.getZ(i)-z)<.012)centre=i
      assert.ok(centre>=0,'missing cap near '+x)
      const id=root(centre)
      assert.ok(id!==hill && sizes[id]<=80,'unexpected stone size')
      const rim=new Set<number>()
      let cap=0
      for(let i=0;i<ix.length;i+=3)if(root(ix[i])===id){
        const a=ix[i], b=ix[i+1], c=ix[i+2]
        const cross=point(b).sub(point(a)).cross(point(c).sub(point(a)))
        assert.ok(cross.lengthSq()>1e-15,'collapsed edge')
        if(a===centre||b===centre||c===centre) {
          assert.ok(cross.y>0,'inverted crown')
          ++cap
        }
        for(const [u,v] of [[a,b],[b,c],[c,a]])if(!rim.delete(v*p.count+u)){
          assert.ok(!rim.has(u*p.count+v),'reversed side')
          rim.add(u*p.count+v)
        }
      }
      assert.ok(cap>8,'unbroken octagonal crown')
      assert.equal(rim.size,8,'only the original buried perimeter may be open')
      for(const edge of rim){
        const toe=point(edge%p.count)
        ray.set(new Vector3(toe.x,5,toe.z),down)
        assert.ok(ray.intersectObject(mesh).some(hit=>hit.face&&root(hit.face.a)===hill&&hit.point.y>toe.y+.1),
          'exposed foot near '+x)
      }
    }
  } finally {g.dispose();mesh.material.dispose()}
})
