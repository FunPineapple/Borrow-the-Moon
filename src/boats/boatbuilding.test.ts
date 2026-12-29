import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { BOATS } from '../layout'
import { bowEye, createHull } from './hulls'
import { BRONZE, CORD, ENAMEL, IRON, OAK } from './wear'

// Probe the assembled surfaces, including the back face of each fitting.
// A check against the overall bounds would miss a gap behind a strap.
function inspect(ship: Mesh, index: number, length: number) {
  const p=ship.geometry.getAttribute('position'), stock=ship.geometry.getAttribute('stock')
  const ray=new Raycaster(), k=length/4.15
  const hits=(origin:Vector3, direction:Vector3, distance:number) => {
    ray.set(origin,direction)
    ray.far=distance
    return ray.intersectObject(ship,false).map(hit=>({
      kind:stock.getX(hit.face!.a), depth:hit.distance,
    }))
  }
  const end=(x:number,y:number,side:number,kind:number) =>
    hits(new Vector3(x*k,y*k,side*2.2*k),new Vector3(0,0,-side),.24*k)
      .filter(hit=>hit.kind===kind).map(hit=>2.2-hit.depth/k)
  const eye=bowEye(length), [shoe]=end(0,eye.y/k,1,IRON)
  // The largest painter, tapered to 68% at the splice, needs 33 mm
  // including the high points on the three strands.
  assert(eye.z-shoe*k>.033,'the stem shoe pinches the splice')
  const [ring]=end(0,(eye.y+.018)/k,1,BRONZE)
  assert(ring*k>eye.z,'bronze eye must stand proud of the stem')
  for(const side of [-1,1]) {
    for(const y of [.012,.081,.16,.25,.34]) {
      const [oak]=end(.034*side,y,1,OAK)
      const shoe=end(0,y,1,IRON)
      assert(oak>2.075 && oak<2.14,'plank ends must lie behind the stem')
      assert(shoe[0]>oak && shoe.at(-1)!<oak,'iron shoe must lie against the stem')
    }
    for(const [x,y] of [[.22,.066],[.265,.282],[.13,.104],[.13,.364]]) {
      const [wood]=end(side*x,y,-1,OAK)
      const plate=end(side*x,y,-1,IRON)
      assert(plate[0]>wood && plate.at(-1)!<wood,'strap or gudgeon stands off the transom')
    }

    // Recover the local rail frame from the two painted plank ends
    // bracketing the fender. This includes the changing pitch of the rail.
    const z=[.579,-.49,.66][index]*length*.5
    const a=new Vector3(0,0,-Infinity), b=new Vector3(0,0,Infinity)
    for(let i=0;i<p.count;i++) {
      if(stock.getX(i)!==ENAMEL || p.getX(i)*side<=0) continue
      const q=p.getZ(i), vertex=q<z?a:b
      if(Math.abs(q-z)<Math.abs(vertex.z-z) || (vertex.z===q && p.getY(i)>vertex.y))
        vertex.fromBufferAttribute(p,i)
    }
    const along=b.clone().sub(a).normalize(), out=new Vector3(0,1,0).cross(along).normalize()
    const up=along.clone().cross(out)
    const center=a.lerp(b,(z-a.z)/(b.z-a.z)).addScaledVector(up,.0225)
    center.x-=side*.016
    const at=(y:number,z=0)=>center.clone().addScaledVector(up,y).addScaledVector(along,z)
    assert(hits(at(-.003),out,.02).some(h=>h.kind===IRON),'cleat foot must enter the rail')
    for(const axis of [out,along]) for(const sign of [-1,1]) {
      const ring=hits(at(.011),axis.clone().multiplyScalar(sign),.039)
      const post=ring.find(h=>h.kind===IRON), rope=ring.find(h=>h.kind===CORD)
      assert(post && rope && rope.depth>post.depth,
        `hull ${index} side ${side} missed the ${axis===out?'crosswise':'lengthwise'} turn at ${sign}`)
    }
    const crown=hits(at(0,.02),up,.069)
    const horn=crown.find(h=>h.kind===BRONZE)
    assert(horn && crown.some(h=>h.kind===CORD && h.depth>horn.depth),'hitch must cross over the cleat')
  }
}

for(const low of [false,true]) {
  test('plank ends, transom hardware and fender hitches • '+(low?'low':'high'),()=>{
    for(const [i,{length}] of BOATS.entries()) {
      const ship=createHull(i,length,i===2,low).children[0]
      assert(ship instanceof Mesh)
      try { inspect(ship,i,length) }
      finally { ship.geometry.dispose(); ship.material.dispose() }
    }
  })
}
