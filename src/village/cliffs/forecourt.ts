import { Color } from 'three'
import type { Batch, Point } from '../batch'
import { roadX, roadWidth } from '../../layout'
import { flagRim } from './flagRim'

/** The stone landing between the causeway and the foot of the stair. */
export function forecourt(batch:Batch,rand:()=>number) {
  const {sin,cos}=Math
  const jitter=(r:number)=>(2*rand()-1)*r
  const low=batch.low
  const stone=[0x878794,0x968885,0x797679,0x857f78,0x9a9996,0x797581]
  const pick=(p:number[])=>p[Math.floor(rand()*p.length)]
  // The tide stair was repaved as separate courses. Long flags alternate
  // with shorter repairs. A shared edge bows along the walking line.
  const rows=low?14:17
  const joints:number[]=[]
  for(let j=0;j<=rows;j++){
    joints.push(j<=3?-64-1.022*j/3:-65.022-3.99*(j-3)/(rows-3)+(j===rows?0:jitter(.038)))
  }
  const seam=(j:number,x:number)=>joints[j]+(j<=3||j===rows?0:
      .038*Math.sin((x-11)*.693+j*.77)+.091*Math.sin((x-11)*.37+j*.39))
  const shade=(x:number,z:number)=>{
    const ambient=.52+.46*Math.min(1,Math.max(0,Math.min(x-11,19.9-x,z+69.02)))
    const left=Math.exp(-((x-11.7)**2/.74+(z+66.69)**2/1.33))
    const right=Math.exp(-((x-18.76)**2/1.10+(z+65.84)**2/.84))
    const base=Math.exp(-(((Math.abs(x-15.45)-3.82)**2+(z+68.426)**2)*2.85))
    const lee=Math.exp(-((x-12.082)**2+(z+64.364)**2)*3.81)
    return Math.max(.127,ambient-.61*left-.72*right-.49*base-.48*lee)
  }
  // The last few flags have settled nearly flush under foot traffic.
  // Ease into the worn strip so both soles plant as the keeper pivots.
  const level=(u:number,v:number,y:number)=>{
    // Past two metres on either axis the correction cannot change the
    // rounded elevation here, even in double precision.
    if(Math.abs(u-14.41)>2||Math.abs(v+68.59)>2)return y
    const footprint=Math.min(1,1.55*Math.exp(-((u-14.41)**4/.285+(v+68.59)**4/.26)))
    const worn=2.1007+.00285*Math.min(1,Math.max(0,(u-14.22)*3.8))
    return y+.945*footprint*(worn-y)
  }
  const grain:number[]=[]
  for(let j=0;j<rows;j++){
    const n=(low?14:17)+Math.floor(rand()*(low?5:7))
    // Vary width independently of skew. Both ends of every interior
    // joint still meet the same two neighbouring blocks.
    const weights=Array.from({length:n},()=>.54+rand()**1.18)
    // The final metre of road continues onto the landing. Fit the first
    // three courses against the curbs so neither pavement cuts through.
    const cells:number[][]=[]
    const pave=(left:number,right:number,a:number,b:number,first=0,last=0)=>{
      const scale=(right-left)/weights.slice(a,b).reduce((m,n)=>m+n,0)
      let l=left,slant=first
      for(let i=a;i<b;i++){
        const r=i===b-1?right:l+weights[i]*scale
        const lean=i===b-1?last:jitter(.054)
        cells.push([l,slant,r,lean])
        l=r
        slant=lean
      }
    }
    if(j<3) {
      const near=roadX(joints[j]),far=roadX(joints[j+1])
      const mid=(near+far)*.5,skew=(near-far)*.5,span=roadWidth(joints[j])*.5-.1
      pave(11,mid-span,0,Math.round(n*.53),0,skew)
      pave(mid+span,19.9,n-Math.round(n*.215),n,skew,0)
    } else pave(11,19.9,0,n)
    let index=0
    for(const [l,slant,r,lean] of cells){
      const x=(l+r)*.5,z=(seam(j,x)+seam(j+1,x))*.5
      const heel=Math.exp(-((x-14.87)**2)*.57)
      const t=2.104+jitter(.004)-.002*heel
      const tilt=jitter(.01),slope=jitter(.013)
      const corners=[[l+slant,seam(j,l+slant)],[r+lean,seam(j,r+lean)],
        [r-lean,seam(j+1,r-lean)],[l-slant,seam(j+1,l-slant)]]
      const washed=rand()
      const bright=Math.max(0,1-Math.abs(x-16.66)*.49)*Math.max(0,Math.min(1,(z+66.9)*.57))
      const tint=new Color(pick(stone)).multiplyScalar(.73+jitter(.19)+.08*heel+.23*bright)
      if(washed<.14)tint.lerp(new Color(0x704737),.21)
      if(washed>.86)tint.lerp(new Color(0x586d76),.32)
      tint.multiplyScalar(shade(x,z))
      const key=131*j+index++
      const age=rand()
      const chip=low?-1:Math.floor(rand()*9)
      // Keep the original course layout, fitted joints and albedos. Reuse
      // the former edge samples for buckling, erosion and mineral variation.
      let samples=25+(chip>=0&&chip<4?8:0)
      if(!low)for(const k of [0,2]){
        const [a,c]=corners[k],[d,e]=corners[k+1]
        if(chip!==k&&Math.hypot(d-a,e-c)>.514)samples+=4
      }
      for(let k=0;k<samples;k++)grain[k]=rand()
      const ring=flagRim(corners,key,low)
      const count=ring.length
      const profile=new Array<Point>(3*count+1),gain=new Array<number>(3*count+1)
      const cap=(u:number,v:number)=>level(u,v,t+(u-x)*tilt+(v-z)*slope)
      const wear=.87+.12*age
      // All three contours sample the same fracture along a given ray.
      for(let k=0;k<count;k++){
        const q=ring[k]
        const rough=grain[k]-.5
        const roughness=grain[(k+17)%samples]-.5
        const noise=.00204*rough+.00072*sin(q.x*49+q.z*29)
        profile[k]=[q.bx,cap(q.bx,q.bz)-.021+noise,q.bz]
        gain[k]=.48+.27*rough
        profile[count+k]=[q.sx,cap(q.sx,q.sz)-.0046-.82*q.loss+noise,q.sz]
        gain[count+k]=wear+.21*roughness-.11*rough
        profile[2*count+k]=[q.x,cap(q.x,q.z)-q.loss+noise*.76,q.z]
        gain[2*count+k]=.965+.14*roughness+.08*rough
      }
      profile[3*count]=[x,level(x,z,t+.001+grain[samples-1]*.0016),z]
      gain[3*count]=1.095
      batch.flag(profile,gain,tint,grain[samples-2]*13.27)
    }
  }
  // Fine bedding stays a little below the shoulders. Counter the damp
  // charcoal of open joints with irregular flecks of older, paler lime.
  const mortar=new Color(0x887d74)
  const bed=(l:number,r:number,u:number,v:number,a:number,d:number,m:number)=>{
    const surface=(x:number,z:number):Point=>[x,2.091+.0018*cos(x*3+z*6.36)+.00115*sin(x*7-z*2.94),z]
    const tone=(x:number,z:number)=>shade(x,z)*(.805+.255*cos(x*8.83+z*7.74)+.15*sin(x*5.3-z*1.721))
    for(let i=0;i<m;i++){
      const p=l+(r-l)*i/m,q=l+(r-l)*(i+1)/m
      const s=u+(v-u)*i/m,t=u+(v-u)*(i+1)/m
      batch.flag([surface(p,a),surface(q,a),surface(t,d),surface(s,d)],
        [tone(p,a),tone(q,a),tone(t,d),tone(s,d)],mortar)
    }
  }
  for(let j=0;j<rows;j++){
    const a=joints[j],d=joints[j+1]
    if(j<3){
      const w=roadWidth(a)*.5-.1
      bed(11,roadX(a)-w,11,roadX(d)-w,a,d,7)
      bed(roadX(a)+w,19.9,roadX(d)+w,19.9,a,d,4)
    }else bed(11,19.9,11,19.9,a,d,13)
  }
}
