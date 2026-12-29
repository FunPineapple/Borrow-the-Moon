import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Group, Mesh, Raycaster, Vector3, type Intersection } from 'three'
import { loft } from './loft'

test('The net loft sheds rain over the slate below on both slopes',()=>{
  const parent=new Group(), grit=new DataTexture()
  let seed=623
  loft(parent,grit,()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const shell=parent.getObjectByName('The net loft | slate roof, pulley and gable')
  assert(shell instanceof Mesh)
  try {
    const {sin,cos}=Math, ray=new Raycaster()
    for(const side of [-1,1]){
      const up=new Vector3(0,cos(.633),side*sin(.633))
      const run=new Vector3(0,-sin(.633),side*cos(.633))
      // Cut the roof normal to the deck. Stay a quarter of a slate away
      // from both staggered sets of vertical joints, over all nine laps.
      for(let i=0;i<9;i++)for(let j=0;j<13;j++) {
        const x=-3.664+(j+.25)*4.84/13
        const origin=new Vector3(x,8.07,-2.435).addScaledVector(up,.19).addScaledVector(run,i*.328+.278)
        ray.set(origin,up.clone().negate())
        const surfaces:Intersection[]=ray.intersectObject(shell,false).filter(hit=>
          hit.face&&hit.face.normal.dot(up)>.98&&hit.distance>.032&&hit.distance<.103)
        assert.equal(surfaces.length,2,'Open lap over course '+(i+1))
        const [tail,head]=surfaces
        const step=head.distance-tail.distance
        assert.ok(step>.004&&step<.046,'Loose tail or unseated head')
        for(const face of [tail.face!,head.face!]){
          assert.ok(face.normal.dot(run)<-.04,'Lap faces uphill')
          assert.ok(face.normal.y>.826&&face.normal.y<.858,'Outside the split slate finish')
        }
      }
    }
  } finally {
    parent.traverse(child=>{
      if(child instanceof Mesh){child.geometry.dispose();child.material.dispose()}
    })
    grit.dispose()
  }
})
