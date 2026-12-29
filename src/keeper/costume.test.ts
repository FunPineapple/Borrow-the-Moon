import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute, Mesh, Ray, Sprite, Vector3} from 'three'
import type {Context} from '../api'
import {createFigure} from './figure'
import {createLantern} from './lantern'

function checkFaces(part:Mesh){
  const a=new Vector3(), b=new Vector3(), c=new Vector3()
  const {index,attributes:{position}}=part.geometry
  assert.ok(index && index.count>0 && index.count%3===0)
  const edges=new Set<number>()
  for(let i=0;i<index.count;i+=3){
    for(let j=0;j<3;j++){
      // A seam can be open. If two triangles share a side they must
      // traverse it in opposite directions, including the hood cap.
      const from=index.getX(i+j),to=index.getX(i+(j+1)%3)
      assert.ok(from>=0 && from<position.count)
      const key=from*position.count+to
      assert.ok(!edges.has(key),part.parent?.name+' flipped seam at '+from)
      edges.add(key)
    }
    a.fromBufferAttribute(position,index.getX(i))
    b.fromBufferAttribute(position,index.getX(i+1)).sub(a)
    c.fromBufferAttribute(position,index.getX(i+2)).sub(a)
    assert.ok(b.cross(c).lengthSq()>1e-24,part.parent?.name+' collapsed face at '+i)
  }
}

test('oilskin panels share consistent winding and leave a recess between heel and toe',()=>{
  const {root,legs}=createFigure()
  root.traverse(part=>{
    if(!(part instanceof Mesh))return
    checkFaces(part)
    // The binder merges these three contiguous float channels directly.
    const attrs=part.geometry.attributes
    assert.equal(Object.keys(attrs).length,3)
    for(const name of ['position','normal','color']){
      const attr=attrs[name]
      assert.ok(attr instanceof BufferAttribute && attr.array instanceof Float32Array)
      assert.ok(attr.itemSize===3 && attr.count===attrs.position.count && !attr.normalized)
    }
  })
  const a=new Vector3(), b=new Vector3(), c=new Vector3()
  const ray=new Ray(new Vector3(),new Vector3(0,1,0)), hit=new Vector3()
  for(const {end} of legs){
    const boot=end.children.find(o=>o instanceof Mesh)
    assert.ok(boot instanceof Mesh)
    const {index,attributes:{position}}=boot.geometry
    function underside(z:number){
      ray.origin.set(0,-.1,z)
      let y=Infinity
      for(let i=0;i<index!.count;i+=3){
        a.fromBufferAttribute(position,index!.getX(i))
        b.fromBufferAttribute(position,index!.getX(i+1))
        c.fromBufferAttribute(position,index!.getX(i+2))
        if(ray.intersectTriangle(a,b,c,true,hit))y=Math.min(y,hit.y)
      }
      return y
    }
    const heel=underside(.032),toe=underside(-.127),arch=underside(-.037)
    assert.ok(Math.abs(heel+.08)<.003 && Math.abs(toe+.08)<.004)
    assert.ok(arch>Math.max(heel,toe)+.009 && arch<-.05)
  }
})

test('lathe poles have no collapsed faces and lantern glow saturates at its centre',()=>{
  const lamp=createLantern({} as Context)
  let halos=0
  lamp.root.traverse(o=>{
    if(o instanceof Mesh)checkFaces(o)
    if(!(o instanceof Sprite))return
    const {data,width,height}=o.material.map!.image
    for(const x of [width/2-1,width/2])for(const y of [height/2-1,height/2]){
      assert.equal(data[4*(y*width+x)+3],255)
    }
    halos++
  })
  assert.equal(halos,1)
})
