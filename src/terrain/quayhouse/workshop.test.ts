import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Group, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { loft } from './loft'

test('No. 12 keeps the work behind all twelve panes and the light above the rail',()=>{
  const root=new Group(),grit=new DataTexture()
  let seed=623
  loft(root,grit,()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  try{
    const room=root.getObjectByName('The net loft | lit workshop')
    const shell=root.getObjectByName('The net loft | slate roof, pulley and gable')
    assert.ok(room instanceof Mesh && shell instanceof Mesh)
    const p=room.geometry.getAttribute('position'),i=room.geometry.index!
    assert.ok(p.count<=288&&i.count<=144*3,'exceeded the former pane budget')
    const a=new Vector3(),b=new Vector3(),c=new Vector3()
    for(let j=0;j<p.count;j++){
      const x=p.getX(j),y=p.getY(j),z=p.getZ(j)
      assert.ok(x>.933&&x<1.052,'room crossed the backing or putty')
      assert.ok(Math.abs(y-4.15)<.63&&Math.min(Math.abs(z+1.354),Math.abs(z+3.548))<.43,
        'fitting outside the casing')
    }
    for(let j=0;j<i.count;j+=3){
      a.fromBufferAttribute(p,i.getX(j))
      b.fromBufferAttribute(p,i.getX(j+1)).sub(a)
      c.fromBufferAttribute(p,i.getX(j+2)).sub(a)
      assert.ok(b.cross(c).x>1e-7,'turned or collapsed workshop panel')
    }
    const ray=new Raycaster()
    const through=(from:Vector3,to:Vector3)=>{
      ray.set(from,to.clone().sub(from).normalize())
      const seen=ray.intersectObject(room,false)[0],edge=ray.intersectObject(shell,false)[0]
      assert.ok(seen&&(!edge||seen.distance<edge.distance),'timber blocked an open light')
      return seen.point
    }
    for(const z of [-1.354,-3.548]){
      const eye=new Vector3(2.6,4.15,z)
      for(const u of [-.196,.196])for(const v of [-.405,0,.401])
        through(eye,new Vector3(1.06,4.15+v,z+u))
    }
    // The view down the gable from the pulley foreshortens the shelves.
    // The burner and the wick should each clear both an upright and a rail.
    const inverse=new Matrix4().makeRotationY(1.55).setPosition(-3.55,0,4).invert()
    const eye=new Vector3(-2.82,4.26,1.19).applyMatrix4(inverse)
    for(const light of [new Vector3(.98,4.43,-1.579),new Vector3(.999,4.083,-3.439)]){
      assert.ok(through(eye,light).distanceTo(light)<.001,'the bulb is occluded')
    }
  }finally{
    root.traverse(child=>{
      if(child instanceof Mesh){child.geometry.dispose();child.material.dispose()}
    })
    grit.dispose()
  }
})
