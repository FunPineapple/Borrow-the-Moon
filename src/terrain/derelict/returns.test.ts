import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, DataTexture, Group, Mesh, Ray, Vector3 } from 'three'
import { seabed } from '../../layout'
import { createSim } from '../../sim'
import { addRuins } from '../ruins'
import { board, iron } from './blocks'

type Face = { box: Box3, a: Vector3, b: Vector3, c: Vector3 }
type Piece = { box: Box3, faces: Face[], rooted: boolean }
const ray=new Ray(),hit=new Vector3()
function pierces(a:Vector3,b:Vector3,f:Face) {
  ray.origin.copy(a)
  const size=ray.direction.subVectors(b,a).length()
  ray.direction.normalize()
  return !!ray.intersectTriangle(f.a,f.b,f.c,false,hit)&&hit.distanceTo(a)<=size+.000001
}
function contact(m:Piece,n:Piece) {
  if(!m.box.intersectsBox(n.box))return false
  for(const f of m.faces) {
    if(!f.box.intersectsBox(n.box))continue
    for(const t of n.faces) {
      if(!t.box.intersectsBox(f.box))continue
      if(pierces(f.a,f.b,t)||pierces(f.b,f.c,t)||pierces(f.c,f.a,t)||
         pierces(t.a,t.b,f)||pierces(t.b,t.c,f)||pierces(t.c,t.a,f))return true
    }
  }
  return false
}

// Cluster independent index islands first. A return can look grounded in
// the front view while a low orbit reveals a sliver of sky under it.
test('each piece of the drowned houses is seated on the bed or attached to a rooted piece',()=>{
  const sim=createSim(),grit=new DataTexture()
  for(const quality of ['high','low'] as const) {
    const parent=new Group()
    addRuins({sim,quality},parent,grit)
    const mesh=parent.children[0]
    assert(mesh instanceof Mesh && parent.children.length===1)
    const g=mesh.geometry,p=g.getAttribute('position'),ix=g.index!.array
    assert(ix instanceof Uint16Array,'the entire lane should fit in a 16-bit index')
    const root=Array.from({length:p.count},(_,i)=>i)
    function find(a:number) {
      let u=a
      while(root[u]!==u)u=root[u]
      return root[a]=u
    }
    for(let i=0;i<ix.length;i+=3){
      const id=find(ix[i])
      root[find(ix[i+1])]=id
      root[find(ix[i+2])]=id
    }
    const points=root.map((_,i)=>new Vector3().fromBufferAttribute(p,i))
    const surface=g.getAttribute('ruin')
    const pieces=new Map<number,Piece>()
    for(let i=0;i<points.length;i++){
      const id=find(i),v=points[i]
      assert.equal(surface.getX(i),surface.getX(id),'Mixed material on one piece')
      let piece=pieces.get(id)
      if(!piece) {
        piece={box:new Box3(),faces:[],rooted:false}
        pieces.set(id,piece)
      }
      piece.box.expandByPoint(v)
      if(!piece.rooted&&v.y<seabed(v.x,v.z)+.001)piece.rooted=true
    }
    for(let i=0;i<ix.length;i+=3) {
      const a=points[ix[i]],b=points[ix[i+1]],c=points[ix[i+2]]
      const box=new Box3().expandByPoint(a).expandByPoint(b).expandByPoint(c)
      pieces.get(find(ix[i]))!.faces.push({box,a,b,c})
    }
    // A closed triangular mesh with one handle has F = 2V. Unlike a
    // chain of capped rods, each door pull should be one such island.
    const material=(kind:number)=>[...pieces].filter(([id])=>surface.getX(id)===kind).map(([,m])=>m)
    const metal=material(iron),timber=material(board)
    const vertices=(m:Piece)=>new Set(m.faces.flatMap(({a,b,c})=>[a,b,c]))
    const pulls=metal.filter(m=>m.faces.length===2*vertices(m).size)
    assert.equal(pulls.length,2,quality+' continuous pull rings')
    for(const pull of pulls){
      const ids=new Map([...vertices(pull)].map((v,i)=>[v,i] as const))
      const edges=new Set<number>(),n=ids.size
      for(const {a,b,c} of pull.faces){
        for(const [u,v] of [[a,b],[b,c],[c,a]]){
          const edge=ids.get(u)!*n+ids.get(v)!
          assert(u!==v&&!edges.has(edge),'Repeated or collapsed ring edge')
          edges.add(edge)
        }
      }
      for(const edge of edges){
        const reverse=(edge%n)*n+Math.floor(edge/n)
        assert(edges.has(reverse),'Open or reversed ring edge')
      }
      assert(metal.some(pin=>pin!==pull&&contact(pin,pull)&&timber.some(plank=>contact(pin,plank))),
        'Pull spindle must reach the timber')
    }
    const all=[...pieces.values()]
    const queue=all.filter(v=>v.rooted)
    while(queue.length) {
      const m=queue.pop()!
      for(const n of all)if(!n.rooted&&contact(m,n)){
        n.rooted=true
        queue.push(n)
      }
    }
    const free=all.filter(v=>!v.rooted)
    assert.ok(!free.length,quality+' unseated piece at '+free[0]?.box.getCenter(new Vector3()).toArray().join(', '))
    g.dispose()
    mesh.material.dispose()
  }
  grit.dispose()
})
