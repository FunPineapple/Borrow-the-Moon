import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, Raycaster, Vector3, type Intersection } from 'three'
import { BOATS } from '../layout'
import { createHull } from './hulls'
import { IRON, OAK } from './wear'

for(const low of [false,true]) test('the stem heel covers the rising keel cut • '+(low?'low':'high'),()=>{
  for(const [i,{length}] of BOATS.entries()) {
    const ship=createHull(i,length,i===2,low).children[0]
    assert(ship instanceof Mesh)
    try {
      const k=length/4.15
      const stock=ship.geometry.getAttribute('stock')
      // At the waterline the exposed surfaces should follow the rake of
      // the stem, including the timber either side of the narrower shoe.
      const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1),0,.2*k)
      for(const y of [-.032,-.025,-.018,-.011]) for(const x of [-.026,0,.026]) {
        ray.ray.origin.set(x,y*k,2.2*k)
        const hit: Intersection | undefined=ray.intersectObject(ship,false)[0]
        assert(hit?.face,'open joint at the stem heel')
        assert.equal(stock.getX(hit.face.a),x===0?IRON:OAK)
        assert(Math.abs(hit.face.normal.y)<.1,'exposed sloping endgrain')
      }
      // Measure the actual end cut in the stem frame. Its lower corners
      // must also stay above the foot when seen from below on a dry beach.
      const pos=ship.geometry.getAttribute('position')
      const normal=ship.geometry.getAttribute('normal')
      const heel=new Vector3(0,-.038,2.041).multiplyScalar(k)
      const axis=new Vector3(0,.764,.058).normalize()
      const front=new Vector3(0,-axis.z,axis.y), p=new Vector3()
      let corners=0
      for(let j=0;j<pos.count;j++) {
        if(stock.getX(j)!==OAK || pos.getZ(j)<1.99*k || pos.getY(j)>.05*k)continue
        if(normal.getY(j)<.45 || normal.getZ(j)<.7 || Math.abs(normal.getX(j))>.001)continue
        p.fromBufferAttribute(pos,j).sub(heel)
        assert(p.dot(axis)>.0005,'endgrain projects below the foot')
        assert(Math.abs(p.dot(front))<.04*k-.001,'endgrain projects through the post')
        assert(Math.abs(p.x)<.044,'endgrain reaches the bevel')
        corners++
      }
      assert.equal(corners,6,'expected both triangles of the keel cut')
    } finally {
      ship.geometry.dispose()
      ship.material.dispose()
    }
  }
})
