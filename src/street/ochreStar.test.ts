import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, Mesh, MeshStandardMaterial, Ray, Scene, Vector3 } from 'three'
import type { Context } from '../api'
import { ochreStar } from './ochreStar'
import { createPavers } from './pavers'

function crosses(a:Vector3[],b:Vector3[]) {
  const ray=new Ray(), hit=new Vector3()
  return a.some((start,i)=>{
    ray.origin.copy(start)
    const length=ray.direction.subVectors(a[(i+1)%3],start).length()
    if(!length)return false
    ray.direction.multiplyScalar(1/length)
    return ray.intersectTriangle(b[0],b[1],b[2],false,hit)!==null &&
      hit.distanceToSquared(start)<=length*length
  })
}

for (const quality of ['low','high'] as const) {
  const low=quality==='low'
  test(`The ochre star leaves the strand seed unchanged on ${quality}`,()=>{
    let draws=0, count=0
    const positions=new Float64Array(3*300)
    ochreStar({positions,vertex(x,y,z) {
      positions.set([x,y,z],3*count)
      return count++
    },face(){}},0,0,()=>0,low,()=>{draws++;return .5})
    assert.equal(draws,50)
  })

  test(`Five bent arms grip the rendered west curb on ${quality}`,()=>{
    const scene=new Scene(), material=new MeshStandardMaterial()
    const pavers=createPavers({scene,quality} as Context,material)
    try {
      const road=scene.getObjectByName('Harbor setts')
      assert(road instanceof Mesh && road.castShadow && road.receiveShadow)
      const g=road.geometry, p=g.attributes.position, surface=g.attributes.masonry
      // Find the centre of the first left curb south of the joint at 5 m.
      let stone=-1
      for(let i=0;i<p.count;i++) {
        if(p.getZ(i)>4.25 && p.getZ(i)<5.1 && p.getX(i)<0 &&
          surface.getX(i)===1 && Math.abs(surface.getZ(i)-.3)<.01) {
          stone=i
          break
        }
      }
      assert(stone>=0)
      const curbX=p.getX(stone), curbZ=p.getZ(stone)
      const point=(i:number)=>new Vector3().fromBufferAttribute(p,i)
      const curb:Vector3[][]=[], local:number[][]=[]
      const fans=new Map<number,number>()
      const indices=g.index!.array
      for(let i=0;i<indices.length;i+=3) {
        const a=indices[i]
        if(Math.abs(p.getZ(a)-curbZ)>.45 || Math.abs(p.getX(a)-curbX)>.35)continue
        const tri=[a,indices[i+1],indices[i+2]]
        if(surface.getZ(a)<.4)curb.push(tri.map(point))
        if(surface.getZ(a)<.8)continue
        local.push(tri)
        for(const v of tri)fans.set(v,(fans.get(v)??0)+1)
      }
      // The disc has a broad fan of faces. Shell caps have much smaller
      // fans, so the star can sit anywhere near the crown of this stone.
      const discs=[...fans].filter(([i,n])=>n>=15 &&
        Math.hypot(p.getX(i)-curbX,p.getZ(i)-curbZ)<.075)
      assert.equal(discs.length,1,'Missing or ambiguous central disc')
      const center=discs[0][0], x=p.getX(center), z=p.getZ(center)
      const radius=(i:number)=>Math.hypot(p.getX(i)-x,p.getZ(i)-z)
      // Walk the welded component to exclude nearby shells and wrack.
      const body=new Set([center])
      let before
      do {
        before=body.size
        for(const tri of local)if(tri.some(i=>body.has(i)))for(const i of tri)body.add(i)
      }while(before<body.size)
      const faces=local.filter(t=>body.has(t[0]))
      assert(faces.length<=(low?260:460))
      // Check edges in both directions. A limpet can pierce the skin
      // between two ridges without touching an arm's outer outline.
      const patch=(t:number[])=>{
        const pts=t.map(point)
        return {pts,box:new Box3().setFromPoints(pts)}
      }
      const nearby=local.filter(t=>!body.has(t[0])).map(patch)
      assert(nearby.length>0)
      for(const a of faces.map(patch))for(const b of nearby) {
        if(a.box.intersectsBox(b.box))
          assert(!crosses(a.pts,b.pts)&&!crosses(b.pts,a.pts),'Arm crosses shell or wrack')
      }
      const edges=new Map<string,[number,number]>()
      for(const [a,b,c] of faces) {
        const u=point(b).sub(point(a)),v=point(c).sub(point(a))
        assert(u.cross(v).y>1e-10,'Folded or inverted skin')
        for(const [i,j] of [[a,b],[b,c],[c,a]]) {
          if(!edges.delete(j+','+i)) {
            assert(!edges.has(i+','+j))
            edges.set(i+','+j,[i,j])
          }
        }
      }
      const border=new Map(edges.values())
      assert.equal(border.size,edges.size)
      const ray=new Ray(new Vector3(),new Vector3(0,-1,0)), hit=new Vector3()
      function clearance(at:Vector3) {
        ray.origin.set(at.x,4,at.z)
        let y=-Infinity
        for(const [a,b,c] of curb)if(ray.intersectTriangle(a,b,c,true,hit))y=Math.max(y,hit.y)
        assert(Number.isFinite(y),'Missed the curb')
        return at.y-y
      }
      const belly=clearance(point(center))
      assert(belly>.019 && belly<.028,'Disc above the wrong surface')
      for(const [a,b] of border) {
        const start=point(a),end=point(b)
        const seat=clearance(start)
        assert(seat<0 && seat>-.0035,'Floating or buried foot')
        for(let j=1;j<8;j++) {
          const gap=clearance(start.clone().lerp(end,j/8))
          assert(gap<=0,'Daylight between the arm and the curb')
        }
      }
      const roots=[...border.keys()].filter(v=>radius(v)<.032)
      assert.equal(roots.length,5)
      const lengths:number[]=[], bends:number[]=[]
      for(const start of roots) {
        const arm=[start]
        let id=start
        do {
          assert(border.has(id) && arm.length<border.size,'Broken outline')
          id=border.get(id)!
          arm.push(id)
        }while(!roots.includes(id))
        const end=arm[(arm.length-1)/2],length=radius(end)
        assert(length>.075 && length<.112)
        const j=Math.floor(arm.length/4)
        const mid=point(arm[j]).lerp(point(arm[arm.length-1-j]),.5)
        lengths.push(length)
        bends.push(((mid.x-x)*(p.getZ(end)-z)-(mid.z-z)*(p.getX(end)-x))/length)
      }
      assert(Math.max(...lengths)-Math.min(...lengths)>.011,'Uniform reach')
      assert(Math.max(...bends)>.008 && Math.min(...bends)<-.008,'Lost opposing curls')
      assert([...body].filter(i=>g.attributes.color.getY(i)>.35).length>=5,'Lost the small spines')
    } finally {
      pavers.dispose?.()
      material.dispose()
    }
  })
}
