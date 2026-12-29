import { Box3, BufferAttribute, MathUtils, type Group, type Matrix4, type Mesh, Vector3 } from 'three'
import type { Batch, Point } from './batch'
import { shutterFinish } from './shutterFinish'

const { smoothstep } = MathUtils
const pivot=.394, depth=.27, width=.387, end=3.88

// Unbolt the near leaf, catch it against the wall, then reach for its
// partner. The two catches stop at slightly different angles.
function swing(age:number,side:number) {
  const t=age-(side<0?.62:1.95)
  const crack=smoothstep(t,0,.32)*.24
  const push=smoothstep(t,.43,1.43)
  const check=smoothstep(t,1.38,1.65)-smoothstep(t,1.65,1.93)
  return crack+(side<0?2.566:2.475)*push-.077*check
}

/** Blue boards in the same opaque interior pass as the other unlit
 * windows. The two faces have separate paint, nailed ledgers and a thin
 * cut edge. The light inside the house still waits for the keeper. */
export function stormShutters(b:Batch,room:Matrix4) {
  const coordinates:number[]=[], pt=new Vector3()
  // The folded lead hood covers the full swing of the leaves.
  const hood=(side:number,y:number,z:number):Point=>pt.set(.865*side,y,z).applyMatrix4(room).toArray()
  b.panel(hood(-1,.682,.045),hood(1,.682,.045),hood(1,.592,.68),hood(-1,.592,.68),
    0x4a5c70,[.084,.092,.145,.128])
  b.panel(hood(-1,.592,.68),hood(1,.592,.68),hood(1,.561,.68),hood(-1,.561,.68),
    0x748293,[.11,.124,.068,.061])
  for(const side of [-1,1]){
    b.panel(hood(side,.682,.045),hood(side,.592,.68),hood(side,.561,.68),hood(side,.55,.045),
      0x485669,[.091,.117,.08,.061])
  }
  for(const side of [-1,1]){
    function point(u:number,v:number,z:number):Point {
      if(side<0)coordinates.push(u,z)
      return pt.set(side*(pivot-u),v,depth+z).applyMatrix4(room).toArray()
    }
    // The weathered boards meet in a recessed slant. Each joint and its
    // broad face share an edge, so no dark strip floats over the timber.
    for(const s of [-1,1]) {
      const inner=s<0
      for(let i=0;i<3;i++){
        const l=i*width/3,r=(i+1)*width/3
        const edge=l+.011,z=.019*s,groove=.014*s
        const wood=inner?0x5e8791:0x436783
        const e=(inner?.105:.088)*(i===1?.87:1)
        b.panel(point(l,-.497,z),point(edge,-.497,groove),point(edge,.497,groove),point(l,.497,z),
          wood,[.38*e,.29*e,.16*e,.31*e])
        b.panel(point(edge,-.497,groove),point(r,-.497,z),point(r,.497,z),point(edge,.497,groove),
          wood,[.74*e,1.13*e,.77*e,.47*e])
      }
      for(const y of [-.321,.312]){
        const z=.026*s,far=width-.009,top=y+.029,cut=top+.012
        b.panel(point(0,y-.037,z),point(far,y-.037,z),point(far,top,z),point(0,top,z),
          inner?0x507781:0x344357,[.049,.072,.098,.091])
        b.panel(point(0,top,z),point(far,top,z),point(far,cut,.019*s),point(0,cut,.019*s),
          inner?0x8eacaf:0x748899,[.143,.117,.071,.094])
        b.panel(point(0,y-.019,.028*s),point(.137,y-.008,.028*s),
          point(.137,y+.008,.028*s),point(0,y+.019,.028*s),0x554333,[.074,.093,.18,.12])
      }
    }
    for(const u of [0,width]){
      b.panel(point(u,-.497,-.019),point(u,-.497,.019),point(u,.497,.019),point(u,.497,-.019),
        0x627176,[.116,.059,.068,.139])
    }
    for(const v of [-.497,.497]){
      b.panel(point(0,v,-.019),point(0,v,.019),point(width,v,.019),point(width,v,-.019),
        0x524f53,[.053,.11,.081,.061])
    }
  }
  // Only these last two leaves move. The wall, lamp bakes and every
  // other room retain their original order and attributes.
  return (group:Group)=>{
    const lit=group.getObjectByName('Headland · lit') as Mesh
    const p=lit.geometry.getAttribute('position') as BufferAttribute
    // Each (u,z) pair describes the same vertex on both shutters.
    // Enclose every hinge angle even when other windows split this
    // pair across several clipping spans.
    let radius=0
    for(let i=0;i<coordinates.length;i+=2)
      radius=Math.max(radius,Math.hypot(coordinates[i],coordinates[i+1]))
    const bounds=new Box3(new Vector3(-pivot-radius,-.5,depth-radius),
      new Vector3(pivot+radius,.5,depth+radius)).applyMatrix4(room).expandByScalar(.02)
    lit.geometry.userData.swing={first:p.count-coordinates.length,end:p.count,bounds}
    const axes=shutterFinish(group,lit,room,p.count-coordinates.length,pivot,depth)
    return hinge(p,lit.geometry.getAttribute('color') as BufferAttribute,room,coordinates,axes)
  }
}

function hinge(p:BufferAttribute,color:BufferAttribute,room:Matrix4,coordinates:number[],axes:Float32Array) {
  const leaf=coordinates.length/2, first=p.count-leaf*2
  const m=room.elements
  const start=first*3, middle=(first+leaf)*3
  const pigment=new BufferAttribute(color.array.slice(start,middle),3,color.normalized)
  const spill=new Float32Array(leaf)
  // The edge beside the hinge catches the light from the room. Keep the
  // grade of each board so the shadow between the boards stays dark.
  for(let i=0;i<leaf;i++){
    const u=coordinates[i*2],dark=pigment.getY(i)
    spill[i]=(.004+1.52*dark)*(.086+.914/(1+55*u*u))
  }
  let near=0, far=0, last=0, previous=0
  function warm(light:number){
    previous=light
    for(let i=0;i<leaf;i++){
      const a=light*spill[i]
      const r=pigment.getX(i)+a,g=pigment.getY(i)+.27*a,b=pigment.getZ(i)+.053*a
      color.setXYZ(first+i,r,g,b)
    }
    // Identical boards share their grade. Pack it once for the pair.
    color.array.copyWithin(middle,start,middle)
    if(!color.updateRanges.length)color.addUpdateRange(start,leaf*6)
    color.needsUpdate=true
  }
  function turn(side:number,angle:number){
    const base=side<0?0:leaf
    const c=Math.cos(angle),s=Math.sin(angle)
    axes[side<0?0:2]=c
    axes[side<0?1:3]=s
    for(let j=0;j<leaf;j++){
      const u=coordinates[j*2], d=coordinates[j*2+1]
      const x=side*(pivot-u*c+d*s), z=depth+u*s+d*c
      p.setX(first+base+j,m[12]+m[0]*x+m[8]*z)
      p.setZ(first+base+j,m[14]+m[2]*x+m[10]*z)
    }
    p.needsUpdate=true
    // A culled batch can go many frames before Three consumes the ranges.
    const start=(first+base)*3
    for(const range of p.updateRanges)if(range.start===start)return
    p.addUpdateRange(start,leaf*3)
  }
  return (age:number,light=0)=>{
    if(light!==previous)warm(light)
    age=Math.min(age,end)
    if(age===last)return
    last=age
    const left=swing(age,-1), right=swing(age,1)
    if(left!==near)turn(-1,near=left)
    if(right!==far)turn(1,far=right)
  }
}
