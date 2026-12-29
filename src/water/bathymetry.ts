import {
  BufferGeometry, DataTexture, Float32BufferAttribute, LinearFilter,
  LinearMipmapLinearFilter, Matrix4, RGFormat, RepeatWrapping,
  type Camera, type Mesh, type ShaderMaterial,
} from 'three'
import { COURT, roadWidth, roadX } from '../layout'
import { elevations, capillaryField, coastWidth, coastHeight, waveSize } from './fields'

function axis(start:number,sections:[number,number][]) {
  const r=[start]
  for(const [end,n] of sections) {
    for (let i=1;i<=n;i++)r.push(start+(end-start)*i/n)
    start=end
  }
  return r
}

// Only rows before the first court seam have a constant index stride.
const seaRows=new WeakMap<BufferGeometry,{z:number[],stride:number}>()
export function tideMesh(low:boolean) {
  const k=low?1:2
  const xs=axis(-370,[[-70,12],[-28,12],[-9,14*k],[12,43*k],[26,20*k],[70,12],[370,10]])
  const zs=axis(-370,[[-74,16],[-28,42*k],[-14,14*k],[10,42*k],[80,10],[370,8]])
  const xyz:number[]=[], indices:number[]=[], a:number[]=[]
  // The coping extends .240–.263 m either side of its centre. Bracket
  // each face with a pair of stations so a wave can turn at the stone.
  // Keep the two heads joined inside the core, or inside the thin gate.
  const rim=.060, blade=.016, shoulder=.206, toe=.294, margin=toe+.016
  function courtAxis(start:number,end:number) {
    const middle=axis(start,[[end,18*k]]).slice(k+1,-k-1)
    return [start-toe,start-shoulder,start-rim,start+rim,start+shoulder,start+toe,
      ...middle,end-toe,end-shoulder,end-rim,end+rim,end+shoulder,end+toe]
  }
  // Keep the original sea outside both windows. The last complete row
  // at the court doubles as the first one around the dip in the road.
  function frame(left:number,right:number,far:number,near:number){
    return {
      x0:xs.findIndex(x=>x>left)-1, x1:xs.findIndex(x=>x>=right),
      z0:zs.findIndex(z=>z>far)-1, z1:zs.findIndex(z=>z>=near),
    }
  }
  const court=frame(COURT.left-margin,COURT.right+margin,COURT.far-margin,COURT.near+margin)
  const apron=frame(-1.5,3.5,-6.5,-3.125)
  const rows:number[]=[]
  function at(i:number,j:number){
    const {x0,x1,z0,z1}=j<=court.z1?court:apron
    return rows[j]+i-(j>z0 && j<z1 && i>=x1 ? x1-x0-1 : 0)
  }
  for(let j=0;j<zs.length;++j){
    const {x0,x1,z0,z1}=j<=court.z1?court:apron
    rows.push(a.length)
    for(let i=0;i<xs.length;++i){
      if(i>x0 && i<x1 && j>z0 && j<z1)continue
      const ix=a.length
      xyz.push(xs[i],0,zs[j])
      a.push(0)
      if(!i || !j || (i>x0 && i<=x1 && j>z0 && j<=z1))continue
      const up=at(i,j-1)
      indices.push(up-1,ix-1,up,up,ix-1,ix)
    }
  }
  // Clockwise in the x,z plane.
  function border({x0,x1,z0,z1}:typeof court,at:(i:number,j:number)=>number){
    const nx=x1-x0+1,nz=z1-z0+1
    return [
      Array.from({length:nx},(_,i)=>at(x0+i,z0)),
      Array.from({length:nz},(_,j)=>at(x1,z0+j)),
      Array.from({length:nx},(_,i)=>at(x1-i,z1)),
      Array.from({length:nz},(_,j)=>at(x0,z1-j)),
    ]
  }
  function inset(box:typeof court,zz:number[],columns:(z:number)=>number[]){
    const start=a.length
    for(let j=0;j<zz.length;++j){
      const xx=columns(zz[j])
      for(let i=0;i<xx.length;++i){
        const x=xx[i]
        let z=zz[j]
        // Narrow the band beneath the first jamb, before the open slot.
        if(box===court && x>=COURT.right-2 && Math.abs(z-COURT.near)<.1)
          z=COURT.near+(z>COURT.near?blade:-blade)
        const ix=a.length, up=ix-xx.length
        xyz.push(x,0,z)
        a.push(x>COURT.left && x<COURT.right && z>COURT.far && z<COURT.near ? 1:0)
        if(i && j)indices.push(up-1,ix-1,up,up,ix-1,ix)
      }
    }
    const nx=(a.length-start)/zz.length
    const sea=border(box,at)
    const patch=border({x0:0,x1:nx-1,z0:0,z1:zz.length-1},(i,j)=>start+j*nx+i)
    // Join the parallel edges in midpoint order. The shorter diagonal keeps
    // the dense corner stations from spreading into the open water.
    for(let side=0;side<4;side++){
      const outer=sea[side],inner=patch[side]
      const m=outer.length-1,n=inner.length-1
      const axis=side%2?2:0, sign=side<2?1:-1
      function span(edge:number[],i:number){
        return sign*(xyz[3*edge[i]+axis]+xyz[3*edge[i+1]+axis])
      }
      let i=0,j=0
      while(i<m || j<n){
        const advance=j===n || i<m && span(outer,i)<=span(inner,j)
        indices.push(outer[i],inner[j],advance?outer[++i]:inner[++j])
      }
    }
  }
  const courtX=courtAxis(COURT.left,COURT.right)
  inset(court,courtAxis(COURT.far,COURT.near),()=>courtX)
  // Follow the backing at 125 mm intervals, including the open joint at
  // z = -5. Sample the 20 cell centres between the curbs directly and
  // keep the transition to free water under each 265 mm curb.
  inset(apron,axis(-6.5,[[-3.125,27]]),z=>{
    const x=roadX(z),h=roadWidth(z)*.5,left=x-h,right=x+h
    const first=.265+(h-.265)/20
    return axis(-1.5,[[left-.02,3],[left+.08,1],[left+.16,1],[left+.26,1],
      [left+first,1],[right-first,19],[right-.26,1],[right-.16,1],
      [right-.08,1],[right+.02,1],[3.5,3]])
  })
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('pool',new Float32BufferAttribute(a,1))
  g.setIndex(indices)
  seaRows.set(g,{z:zs.slice(0,court.z0+1).map(Math.fround),stride:(xs.length-1)*6})
  return g
}

const world=new Matrix4()

/** Express world Z - cut in homogeneous clip coordinates. Its maximum
 * over [-w,w]³ must stay negative, with room for GPU rounding. */
export function southOfView(c:Camera,cut:number) {
  const a=world.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse).invert().elements
  const support=a[14]-cut*a[15]+Math.abs(a[2]-cut*a[3])+
    Math.abs(a[6]-cut*a[7])+Math.abs(a[10]-cut*a[11])
  return support<-.02
}

/** Tidal optics displaces Y only. If the whole current frustum is north
 * of a sea row, everything from there through the court and seams can go. */
export function trimTide(mesh:Mesh<BufferGeometry,ShaderMaterial>,eye:Camera) {
  const g=mesh.geometry, material=mesh.material, vertex=material.vertexShader
  const index=g.index, position=g.attributes.position, sea=seaRows.get(g)
  if(!sea)return
  const {z,stride}=sea
  const before=mesh.onBeforeRender, after=mesh.onAfterRender
  let count=0
  function restore(){
    if(count && !g.drawRange.start && g.drawRange.count===count)g.setDrawRange(0,Infinity)
    count=0
  }
  mesh.onBeforeRender=function(r,s,c,geometry,m,group){
    restore()
    before.call(this,r,s,c,geometry,m,group)
    if(c!==eye || geometry!==g || group || m!==material || material.vertexShader!==vertex ||
       g.index!==index || g.attributes.position!==position ||
       g.drawRange.start!==0 || g.drawRange.count!==Infinity)return
    const cut=c.matrixWorld.elements[14]+.5
    if(!(cut>z[0] && cut<=z[z.length-1] && southOfView(c,cut)))return
    let lo=1,hi=z.length-1
    while(lo<hi){
      const mid=(lo+hi)>>1
      if(z[mid]<cut)lo=mid+1
      else hi=mid
    }
    count=lo*stride
    g.setDrawRange(0,count)
  }
  mesh.onAfterRender=function(...args){
    restore()
    after.apply(this,args)
  }
  g.addEventListener('dispose',restore)
}

export function shoreMap(data:Uint8Array=elevations()) {
  const t=new DataTexture(data,coastWidth,coastHeight,RGFormat)
  // Keep full precision for contact and use a footprint-sized average for
  // light reaching the floor through depth and a fan of tilted normals.
  t.magFilter=LinearFilter
  t.minFilter=LinearMipmapLinearFilter
  t.generateMipmaps=true
  t.needsUpdate=true
  return t
}

export function capillaries(data:Uint8Array=capillaryField()) {
  const t=new DataTexture(data,waveSize,waveSize)
  t.minFilter=LinearMipmapLinearFilter;t.magFilter=LinearFilter
  t.wrapS=t.wrapT=RepeatWrapping;t.generateMipmaps=true;t.needsUpdate=true
  return t
}
