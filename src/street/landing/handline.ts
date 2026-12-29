import { Color, Vector3 } from 'three'
import type { Landing } from './stock'

type Rig=Landing & {seams:number[]}
type Member=(a:Vector3,b:Vector3,w:number,h:number,hex:number,metal?:number,sides?:number,taper?:number)=>void
const Y=new Vector3(0,1,0),Z=new Vector3(0,0,1)
const turn=Math.PI*2

/** The same three turns take the strain of the handline at each end.
 * Follow the four arrises and tuck the ends under the last winding. */
export function handline(low:boolean,z:number,uprights:[Vector3,Vector3][],member:Member,
                         rig:Rig){
  const {positions,colors,uv,alloy,indices,seams}=rig
  const dye=new Color()
  const fibre=z===-56?0xb39a77:z===-21?0xbba382:0xc2a174
  const point=new Vector3()
  function sweep(path:(t:number)=>Vector3,n:number,cols:number,r:number,hex:number,axis:Vector3,
                 lay:'wrap'|'span'|'twine'='twine',scale:(t:number)=>number=()=>1) {
    dye.setHex(hex)
    const points=Array.from({length:n+1},(_,i)=>path(i/n))
    const laid=lay!=='twine',per=cols/3
    // The section is the outside of three compressed bundles. Each
    // subtends a third turn. The shared shoulders meet in a narrow nip.
    const orbit=cols===6?.232:.314, strand=1-orbit
    const stock=Array.from({length:cols},(_,j)=>{
      const a=((j%per)/per-.5)*turn/3
      const d=orbit*Math.sin(a)
      const radius=orbit*Math.cos(a)+Math.sqrt(strand*strand-d*d)
      const tint=j%per===0?.58:Math.floor(j/per)===1?1.10:Math.floor(j/per)===2?1:.92
      return {radius,tint}
    })
    let distance=0,turns=0
    for(let i=0;i<=n;i++){
      const p=points[i]
      const step=i?p.distanceTo(points[i-1]):p.distanceTo(points[1])
      if(i)distance+=step
      const age=1+.019*Math.cos(8.15*distance+z)+.017*Math.sin(22.1*distance+z)
      const width=r*scale(i/n)*age
      if(i)turns+=Math.min(laid?(low?.138:.11):1,step/(width*11.74))
      const phase=laid?turns-1/6:0
      const tangent=points[Math.min(n,i+1)].clone().sub(points[Math.max(0,i-1)]).normalize()
      const u=new Vector3().crossVectors(tangent,axis).normalize(), v=tangent.clone().cross(u)
      const start=positions.length/3
      seams.push(start,start+cols)
      for(let j=0;j<=cols;j++){
        const k=j%cols,theta=turn*(k/cols+phase),c=Math.cos(theta),s=Math.sin(theta)
        const seat=lay==='wrap'?Math.max(0,-c):0
        const depth=width*(laid?stock[k].radius:1)
        const q=point.copy(p).addScaledVector(u,depth*c*(1-.08*seat)).addScaledVector(v,depth*s)
        positions.push(q.x,q.y,q.z)
        const scuff=1+.046*Math.sin(33.2*distance+9*k)+.041*Math.cos(7*k+2.47*i)
        const tint=(.98+.203*(u.y*c+v.y*s))*(laid?stock[k].tint:1)*age*scuff*(1-.36*seat)
        colors.push(dye.r*tint,dye.g*tint,dye.b*tint)
        uv.push(.375*(j/cols+phase),.18*turns)
        alloy.push(3)
        if(i&&j<cols) {
          const a=start+j,b=a-cols-1
          indices.push(b,b+1,a+1,b,a+1,a)
        }
      }
      if(i===0||i===n)for(let j=1;j<cols-1;j++){
        if(i===0)indices.push(start,start+j+1,start+j)
        else indices.push(start,start+j,start+j+1)
      }
    }
  }
  const ties:Vector3[]=[]
  for(let i=0;i<2;i++) {
    const [base,p]=uprights[i]
    const strap=base.clone().addScaledVector(Y,i?.135:.158)
    member(strap.clone().addScaledVector(Y,-.048),strap.clone().addScaledVector(Y,.05),.122,.117,0x51382e,.82,8)
    const stud=strap.clone().addScaledVector(Z,.051)
    member(stud,stud.clone().addScaledVector(Z,.023),.038,.038,0x996340,.81,low?5:6,.82)
    // The lashing hugs the four corners, with its loose ends on the
    // back of the post. A slight rise follows the pull of the rail.
    const wrap=(t:number)=>{
      const a=(t-.5)*3*turn
      // Bend each cut end across the neighbouring turn, following the
      // rake of the post all the way down to the bottom of the wrap.
      const tuck=.013*(1+Math.cos(Math.min(1,14*Math.min(t,1-t))*Math.PI))
      const drop=.098-.084*t-.006*Math.sin(a)+(t>.5?tuck:-tuck)
      const radius=.0617-.0037*Math.cos(4*a)+.0008*Math.sin(2*a+z+i)
      const centre=p.clone().lerp(base,drop/(p.y-base.y))
      return centre.add(new Vector3(radius*Math.sin(a),0,radius*Math.cos(a)))
    }
    sweep(wrap,low?40:48,low?6:9,.0158,fibre,Y,'wrap')
    const tie=wrap(.5).addScaledVector(Z,.028)
    ties.push(tie)
  }
  // The chain line through two unequal post heights. The horizontal
  // component of tension per unit weight sets a different sag at each site.
  const [first,last]=ties
  const span=Math.hypot(last.x-first.x,last.z-first.z)
  const tension=5.86+.91*Math.cos(z)
  const lowPoint=span*.5-tension*Math.asinh((last.y-first.y)/(2*tension*Math.sinh(span/(2*tension))))
  const height=Math.cosh(lowPoint/tension)
  const rail=(t:number)=>{
    const p=ties[0].clone().lerp(ties[1],t)
    p.y=first.y+tension*(Math.cosh((span*t-lowPoint)/tension)-height)
    return p
  }
  // Let the last part roll over the lashing along the tangent of the
  // catenary. A short, weighted end with its whipping still in place.
  const incline=Math.atan(Math.sinh((span-lowPoint)/tension))
  const lead=(t:number)=>{
    const p=ties[1].clone()
    const a=incline-(incline+Math.PI*.5)*Math.min(1,t/.302)
    const fall=Math.max(0,t-.302)
    p.x+=.048*(Math.sin(incline)-Math.sin(a))+.006*Math.sin(4*fall)-.006*fall
    p.z+=.008*Math.sin(3*t)+.006*fall*Math.sin(6*t+z)
    p.y+=.048*(Math.cos(a)-Math.cos(incline))-fall*(.376+.028*Math.sin(z))
    return p
  }
  const railSteps=low?84:96,fallSteps=low?17:24,steps=railSteps+fallSteps
  const tail=(t:number)=>(steps*t-railSteps)/fallSteps
  const path=(t:number)=>tail(t)>0?lead(tail(t)):rail(t*steps/railSteps)
  sweep(path,steps,9,.019,fibre,Z,'span',t=>{
    const f=tail(t)
    const pinch=.088*Math.max(0,1-Math.abs(f)*6)
    return 1-pinch-.33*Math.max(0,f)
  })
  // A pair of riding turns seize each end to the middle of the lashing.
  for(let i=0;i<2;i++){
    const tilt=i?.19:Math.atan(Math.sinh(-lowPoint/tension))
    const axis=new Vector3(Math.cos(tilt),Math.sin(tilt),0)
    const collar=(t:number)=>{
      const a=turn*(2.35*t-.37),len=.024*(t-.5),y=.0215*Math.cos(a)
      return ties[i].clone().addScaledVector(axis,len)
        .add(new Vector3(-axis.y*y,axis.x*y,.034*Math.sin(a)-.011))
    }
    sweep(collar,low?19:24,low?4:5,.0055,0x835333,axis)
  }
  member(lead(.742),lead(.84),.029,.03,0x5b3928,3,low?5:8)
  const bind=(t:number)=>{
    const a=t*turn*(low?4.1:5.65)
    return lead(.738+.104*t).add(new Vector3(.0145*Math.cos(a),0,.0145*Math.sin(a)))
  }
  sweep(bind,low?25:40,low?3:4,low?.0047:.00365,0x92513b,Y)
  if(!low)for(let j=-1;j<=1;j++){
    const tip=lead(1)
    const end=tip.clone().add(new Vector3(.012*j-.003,-.041+.007*j,.008-.015*j*j))
    member(tip,end,.013,.012,j?fibre:0xd1bf95,3,4,.56)
    for(let k=-1;k<=1;k++){
      const curl=(t:number)=>tip.clone().lerp(end,.76+.24*t)
        .add(new Vector3(.012*k*t,.003*t*k-.014*t*t,.009*t*Math.cos(j*8+k)))
      sweep(curl,3,3,.00167,k===0?0xd0b891:fibre,Z,'twine',t=>1-.74*t)
    }
  }
}
