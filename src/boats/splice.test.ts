import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Scene, Triangle, Vector3, type BufferGeometry } from 'three'
import { STEP } from '../api'
import { createSim } from '../sim'
import { opening } from '../story/state'
import boats from './index'
import type { Dinghy } from './physics'
import { BRONZE, IRON } from './wear'

// Every cable ends in a splice around a fitting. Look for the actual
// metal surface, including the small hoop on the skiff's wooden knee.
function fittingDistance(g: BufferGeometry, eye: Vector3) {
  const {position:p,stock}=g.attributes
  const index=g.index
  const id=(i:number)=>index?index.getX(i):i
  const tri=new Triangle(), point=new Vector3()
  let closest=Infinity
  for(let i=0;i<(index?.count??p.count);i+=3){
    const type=stock.getX(id(i))
    if(type!==IRON && type!==BRONZE)continue
    tri.a.fromBufferAttribute(p,id(i))
    tri.b.fromBufferAttribute(p,id(i+1))
    tri.c.fromBufferAttribute(p,id(i+2))
    if(tri.getArea()<1e-10)continue
    closest=Math.min(closest,tri.closestPointToPoint(eye,point).distanceTo(eye))
  }
  return closest
}

for(const quality of ['low','high'] as const) {
  test('cable splices stay on their metal fittings through the ebb and flood ('+quality+')',()=>{
    for(const rescue of [false,true]) {
      const scene=new Scene(), sim=createSim(), story=rescue?opening():undefined
      const fleet=boats({scene,sim,story,quality})
      try {
        const bodies:Dinghy[]=scene.userData.boats
        const posts=scene.getObjectByName('Mooring irons')
        const lines=scene.getObjectByName('Hemp moorings')
        assert.ok(posts instanceof Mesh && lines instanceof Mesh)
        for(const boat of bodies){
          assert.ok(fittingDistance(posts.geometry,boat.anchor)<.024,'missing eye '+boat.index)
        }
        const {position:p,uv}=lines.geometry.attributes
        const pt=new Vector3(),centre=new Vector3()
        sim.moon=1
        for(let tick=0;tick<850;tick++){
          if(tick===420)sim.moon=0
          if(story&&tick===625)story.haul=1
          sim.step(STEP)
          fleet.update!(STEP)
          if(tick%59)continue
          fleet.render!(STEP,.37)
          const anchors=bodies.map(b=>b.anchor)
          const eyes=bodies.map(b=>{
            const hull=scene.getObjectByName('Ferry '+(b.index+1))!
            return b.eye.clone().applyQuaternion(hull.quaternion).add(hull.position)
          })
          const gaps=new Float64Array(6).fill(Infinity),ends=anchors.concat(eyes)
          // The rope tubes duplicate a vertex at the texture seam. Discard
          // the duplicate to recover each ring's true centre from its braid.
          for(let i=0;i<p.count;i++){
            if(uv.getY(i)!==0)continue
            centre.set(0,0,0)
            let j=i
            while(j<p.count && uv.getY(j)<1)centre.add(pt.fromBufferAttribute(p,j++))
            if(j-i<3 || j===p.count)continue
            centre.divideScalar(j-i)
            for(let k=0;k<ends.length;k++)gaps[k]=Math.min(gaps[k],centre.distanceTo(ends[k]))
            i=j
          }
          assert.ok(gaps.every(gap=>gap<.000003),'loose splice at tick '+tick)
        }
        if(story)assert.ok(story.secured)
      } finally { fleet.dispose!() }
    }
  })
}
