import { tray } from './stores'
import { lay } from './rope'
import { bollard } from './post'
import { wicker } from './wicker'
import { tackle } from './tackle'
import { wallflower } from './growth'
import { tableLight } from './lamps'
import { Color } from 'three'
import { Batch, type Point } from '../batch'
import { dryingGear } from './dryingGear'
import { fishStall } from './awningGear'

/** A day's work interrupted by the tide. One crew left their torn net on a
 * rail. Across the slip a trestle and an oilcloth shelter the late catch. */
export function quayMarket(b:Batch){
  let seed=986331
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const shake=(r:number)=>r*(2*rnd()-1)
  const {sin,cos,PI}=Math,tau=2*PI
  const tar=0x403336,wood=0x92664a,edge=0xb98b60,cord=0xcfab76,fibre=0x97704c,oak=0x684438
  const low=b.low
  // Two crossed strips retain the silhouette of a strand at every angle.
  function line(p:Point,q:Point,r:number,tint:number){
    const [x,y,z]=p,[a,c,d]=q
    const h=Math.hypot(a-x,d-z)
    const u=h>1e-5?(d-z)/h:1,v=h>1e-5?(x-a)/h:0
    const s=Math.hypot(h,c-y)
    const Y=r*h/s, X=r*(c-y)*v/s, Z=-r*(c-y)*u/s
    b.quad([x-u*r,y,z-v*r],[x+u*r,y,z+v*r],[a+u*r,c,d+v*r],[a-u*r,c,d-v*r],tint,'joinery')
    b.quad([x-X,y-Y,z-Z],[x+X,y+Y,z+Z],[a+X,c+Y,d+Z],[a-X,c-Y,d-Z],tint,'joinery')
  }
  function coil(x:number,y:number,z:number,size:number){
    // A right-handed coil laid with the sun. Leave a palm's width in
    // the middle and a loose outside end to take up from the pier.
    const turns=low?3:6,span=low?11:16
    const path:Point[]=[[x+size-.113,y+.027,z-.532],[x+size-.036,y+.024,z-.327]]
    for(let i=0;i<=turns*span;i++){
      const t=i/span,a=t*tau,r=size-.057*t
      path.push([x+r*cos(a)+.008*sin(2*a)-.006*t,y+.025+.002*sin(2*a+t),
        z+(r*.91+.01*sin(3*a))*sin(a)+.003*t])
    }
    lay(b,path,.023,0xb89360,low?3:6,.69,.58,true,()=>[0,1,0])
  }
  function workLight(x:number,y:number,z:number) {
    tableLight(b,x,y,z)
  }

  // The mouth is bound with rope. Curved ribs hold the overlapping
  // wicker away from a dark lining, then turn down into the open funnel.
  function trap(x:number,y:number,z:number,scale:number){
    const phase=shake(.61)
    b.push(x,y,z,phase)
    b.scale(scale,scale,scale)
    const near=y<3
    const n=near?(low?18:26):(low?10:16)
    const rings=near?(low?14:17):(low?6:9)
    const ribs=near?(low?5:9):4
    // Keep a fixed sample of differently weathered osiers for each pot.
    const osiers=Array.from({length:low?50:126},()=>rnd())
    const pick=(slot:number)=>osiers[slot%osiers.length]
    const bend=(j:number,f:number,out=0):Point=>{
      const a=tau*j/n
      const irregular=.006*sin(a*5+phase)+.009*sin(a*3-phase+f)
      const r=.381+.067*sin(PI*f)-.195*f*f+irregular+out
      const rise=.59*f+.009*sin(a*2+f)*f
      return [r*cos(a)+.029*phase*f,rise,r*.915*sin(a)+.018*f]
    }
    for(let j=0;j<n;j++){
      // The innermost, tarred lining is visible through the narrow gaps.
      for(let s=0;s<3;s++){
        const l=s/3,h=(s+1)/3
        b.panel(bend(j,l,-.022),bend(j+1,l,-.022),bend(j+1,h,-.022),bend(j,h,-.022),
          s?0x65402c:0x372b27,[.68,.69,.86,.89],'joinery')
      }
      const stake=pick(j)>.5?0xbd8652:0xb27849
      for(let k=0;k<ribs;k++){
        const u=k/ribs,v=(k+1)/ribs,w=n*.0057
        b.panel(bend(j-w,u,.009),bend(j+w,u,.01),bend(j+w,v,.013),bend(j-w,v,.009),
          stake,[.65,1.1,1.2,.77],'joinery')
      }
      // At each upright a reed alternately emerges from the shade and
      // bends back under. Loose narrow gaps reveal the deeper courses.
      for(let k=0;k<rings;k++) {
        const f=(k+.52)/rings
        const course=(i:number,dir:number)=>{
          const over=(k+i)%2===0?.019:.002
          const h=f+(.32*dir+.084*sin(k*.8+tau*i*2/n))/rings
          return bend(i,h,over+(dir>0?.003:0))
        }
        const reed=new Color(k%4===2?0xb68962:0x986846)
          .multiplyScalar(.69+.52*pick(k*19+j))
        const a=(k+j)%2===0?1:.73,c=1.73-a
        b.panel(course(j,-1),course(j+1,-1),course(j+1,1),course(j,1),reed,
          [.62*a,.62*c,1.32*c,1.32*a],'joinery')
      }
      const v=bend(j,1),w=bend(j+1,1)
      const inner=(i:number)=>bend(i,.56,-.311)
      b.panel(v,w,inner(j+1),inner(j),0x835031,[.9,.8,.15,.14],'joinery')
      b.tri(inner(j),inner(j+1),[.013,.135,.009],0x281c18,'joinery')
      for(const f of [0.024,.948,1]) {
        if(near&&(f===1||(!low&&f<.1)))continue
        const end=f>.9
        line(bend(j,f,.012),bend(j+1,f,.012),end?.012:.018,
          !end?oak:f===1?cord:edge)
      }
      if(near&&(!low||j%2===0)){
        const knot=bend(j,.987,.028)
        if(low)line(bend(j-.24,.936,.023),knot,.0059,j%2?wood:cord)
        else lay(b,[bend(j-.21,.936,.023),knot,bend(j+.17,1.019,.014),
          bend(j+.23,.977,-.019)],.0069,j%2?edge:cord,3,0,0,false)
      }
    }
    if(near){
      // Follow each uneven lip with one bound osier and lash the tails
      // back under the close weave. A short overlap hides the splice.
      for(const f of low?[1]:[.024,1]){
        const rim=Array.from({length:n+1},(_,i)=>bend(i,f,.012))
        rim.push(bend(.13,f,.012))
        lay(b,rim,f===1?.013:.018,f===1?cord:oak,low?5:6,.27,.18,false)
      }
      // Each hauling eye is spliced to the crown on the outside.
      const start=bend(n*.18,.94,.018)
      const end=bend(n*.29,.94,.018)
      const grip:Point[]=[start]
      for(let j=1;j<=12;j++){
        const t=j/12
        const p:Point=[start[0]*(1-t)+end[0]*t+.02*sin(t*PI),
          start[1]*(1-t)+end[1]*t+.087*sin(t*PI),start[2]*(1-t)+end[2]*t+.049*sin(t*PI)]
        grip.push(p)
      }
      lay(b,grip,.0115,cord,low?6:7,.58,.42,false)
    }
    b.pop()
  }
  // Hauling equipment at the right-hand stair. A loose rope runs through
  // the horn of the wall cleat and tumbles down to the stack.
  trap(18.56,2.092,-65.24,1.03)
  trap(19.177,2.092,-65.97,.93)
  trap(18.31,2.092,-66.21,.83)
  trap(18.83,2.641,-65.812,.894)
  wicker(b)
  // A net still lies across the left-hand cask, with a warm hand lamp and
  // the mending shuttle set down on its lid.
  tackle(b)
  workLight(11.715,3.03,-66.98)
  // A working bitt on the apron, with a hawser down to the hanging float.
  bollard(b)

  fishStall(b,shake,workLight)

  // Weathered net rail, some of it laid out on an oaken stool for mending.
  b.push(8.12,4.051,-66.494,.286)
  dryingGear(b,shake)
  workLight(-.968,.879,.241)
  b.pop()
  // A stack of boxes waiting for the crane. Several distinct heights and
  // angles keep the long wharf edge broken against the stone.
  tray(b,-.633,4.054,-65.068,.214)
  tray(b,-.64,4.262,-65.051,.15)
  tray(b,-.632,4.47,-65.036,.05)
  trap(.813,4.046,-65.04,1.107)
  coil(4.21,4.052,-65.598,.497)
  trap(26.447,4.049,-65.027,.853)
  workLight(-1.796,4.052,-64.565)

  // A few tufts of salt grass find purchase in the open mortar. Anchor
  // each tuft inside a course so its roots darken the seam on both sides.
  function grass(x:number,y:number,z:number,scale:number,fall:boolean,across=0){
    const leaves=low?7:14
    for(let i=0;i<leaves;i++){
      const t=shake(PI),r=scale*(.32+.68*rnd()),w=.004+.032*r
      const u=x+shake(.091),v=z+shake(.035)
      const dx=across===0?.48*sin(t):across*(.66+.28*cos(t))
      const dz=across===0?(fall?.56+.37*cos(t):.61*cos(t)):.53*sin(t)
      const rise=fall?.42:.66+shake(.25),bend=fall?1.03:.44+shake(.21)
      const blade=(s:number,side:number):Point=>[
        u+r*dx*(1-(1-s)**2)+side*w*(1-s*.79)*dz,
        y-.024+r*(rise*s*1.95-bend*s*s*1.45),
        v+r*dz*(1-(1-s)**2)-side*w*(1-s*.79)*dx]
      const base=new Color(rnd()<.46?0x797936:0x847235)
      const parts=low?2:4
      for(let j=0;j<parts;j++){
        const a=j/parts,d=(j+1)/parts
        b.panel(blade(a,1),blade(a,-1),blade(d,-1),blade(d,1),base,
          [.52+a*.56,.48+a*.49,.63+d*.54,.71+d*.43],'joinery')
      }
    }
  }
  for(const sign of [-1,1]){
    const x=sign<0?11.11:19.79
    for(let j=0;j<7;j++){
      grass(x,2.109,-64.24-.60*j+shake(.192),.09+rnd()*.22,false)
    }
    for(let i=0;i<12;i++){
      if(rnd()<.47)grass(x+shake(.045),2.262+i*.1625,-69.21-i*.344,.137+rnd()*.213,false)
    }
    wallflower(b,sign<0)
    // Advance the five old bunches of grass without altering the details
    // on the lower landing, the front of the quay or the cordage.
    for(let i=0;i<5*(2+5*(low?7:14));i++)rnd()
  }
  for(const x of [2.438,10.397,13.395,19.827,22.615,25.017,29.718]) {
    grass(x,1.839,-63.934,.267+rnd()*.33,true)
    grass(x+shake(.42),1.396,-63.948,.216+rnd()*.21,true)
  }
  // Finish the exposed outer rim. The line sags between short posts set
  // into stone shoes, clear of the haul-out and the landing.
  const posts:Point[]=[[-5.57,4.773,-64.78],[-5.59,4.834,-67.56],[-5.48,4.758,-70.14],
    [-5.836,4.858,-72.57]]
  for(let i=0;i<posts.length;i++){
    const [x,y,z]=posts[i]
    b.cyl(x,4.183,z,.154,.202,.29,0x70695f,8)
    b.cyl(x,4.477,z,.086,.104,.87,oak,7)
    b.cyl(x,y,z,.102,.11,.094,tar,7)
    if(i>0){
      const [a,v,f]=posts[i-1]
      const point=(t:number):Point=>[a+(x-a)*t,v+(y-v)*t-.27*sin(PI*t),f+(z-f)*t]
      // Seat the rope below the ferrules. The ends disappear into
      // the timber and meet the next length inside the post.
      lay(b,Array.from({length:8},(_,j)=>point(j/7)),.031,fibre,low?3:5,.29,.2,false)
    }
  }
}
