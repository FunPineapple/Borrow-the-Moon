import { Color, Vector3 } from 'three'
import type { Batch, Point } from '../batch'
import { fishCrates } from './fishCrates'
import { lay } from './rope'

const { sin, cos, PI, abs, min } = Math
const oak=0x825039, worn=0xb08a64, bark=0x594135, iron=0x403833, braid=0xc49f68

/** The catch is still out under the old striped fly. In the last approach
 * the camera passes below the eaves and catches both faces of the hem. */
export function fishStall(b:Batch, shake:(r:number)=>number, workLight:(x:number,y:number,z:number)=>void){
  const low=b.low
  b.push(22.54,4.045,-67.79,-.219)

  // The slope of the seat on each knee follows the underside of the rafter.
  // Joint ends disappear inside solid timber, so only saw cuts get a cap.
  function timber(x:number,y:number,z:number,w:number,h:number,d:number,color:number,
                  rx=0,cut:'sawn'|'post'|'knee'|'leg'|'small'='sawn') {
    if(low&&cut==='small'){
      b.box(x,y,z,w,h,d,color,rx,0,0,'joinery')
      return
    }
    const axis=w>h&&w>d?0:h>d?1:2
    const radii=[w/2,h/2,d/2]
    const length=radii[axis], u=radii[(axis+1)%3], v=radii[(axis+2)%3]
    const c=cos(rx),s=sin(rx),age=sin(11*x+38*y+15*z)
    const bevel=min(.011,min(u,v)*.37)
    const ring=(a:number)=>{
      const point=(f:number,g:number):Point=>{
        const [i,j,k]=axis===0?[a,f,g]:axis===1?[g,a,f]:[f,g,a]
        let py=y+j*c-k*s,pz=z+j*s+k*c
        if(cut==='knee'){
          const along=a*s<0?(2.233-py-(pz-.016)*Math.tan(.237))/(c*Math.tan(.237)-s):
            ((s>0?.767:-.735)-pz)/c
          py-=s*along
          pz+=c*along
        }
        return [x+i,py,pz]
      }
      const r=bevel*(.91+.26*sin(age+3*a)),t=bevel*(1.08-.27*age)
      return [point(-u+r,-v),point(u-t,-v),point(u,-v+t),point(u,v-r),
        point(u-r,v),point(-u+t,v),point(-u,v-t),point(-u,-v+r)]
    }
    const side=(a:Point[],d:Point[],l:number,r:number)=>{
      for(let j=0;j<8;j++){
        const k=(j+1)%8
        const light=(j%2?1.26:.94)+.115*sin(4*age+j)
        b.panel(a[j],a[k],d[k],d[j],color,
          [.89*l*light,1.08*l*light,1.1*r*light,.95*r*light],'joinery')
      }
    }
    const start=ring(-length),end=ring(length)
    if(!low&&cut==='post'){
      const mid=ring(-length*.29)
      side(start,mid,.48,1.21)
      side(mid,end,1.21,.52)
    }else if(cut==='leg')side(start,end,.63,.96)
    else if(cut==='knee')side(start,end,.8,.69)
    else side(start,end,1+.09*age,.95-.11*age)
    if(cut==='post'||cut==='knee')return

    // Eccentric earlywood and a paler, roughened edge at the saw cut.
    // Run the dark core out of centre, as on a quartered plank.
    function cap(rim:Point[],face:number){
      let inner=rim
      if(!low&&axis===0&&cut==='sawn'&&(face<0||w>3.7)){
        inner=rim.map(([px,py,pz]):Point=>[px, y+(py-y)*.62-.17*u, z+(pz-z)*.79+.13*v*age])
        for(let j=0;j<8;j++){
          const k=(j+1)%8
          b.panel(rim[j],rim[k],inner[k],inner[j],color,[.71,.84,1.34,1.07],'joinery')
        }
      }
      const grain=new Color(color).multiplyScalar(.72+.095*age)
      for(let j=1;j<7;j++)b.tri(inner[0],inner[j],inner[j+1],grain,'joinery')
    }
    cap(start.reverse(),-1)
    if(cut!=='leg')cap(end,1)
  }

  // Peened bolts flare at the timber and leave a small worn crown.
  function bolt(x:number,y:number,z:number,r:number,face:number,tint=0xab885e) {
    b.markMetal(()=>{
      const sides=low?5:6, phase=sin(x+8*y+12*z)
      const point=(a:number,d:number):Point=>face===0?[x+a,y+r*d,z]:face===2?
        [x+a,y,z+r*d]:[x+face*r*d,y,z+a]
      const rim:Point[]=[],gain:number[]=[]
      let last=-1
      for(const scale of low?[1]:[1.15,.69]){
        for(let j=0;j<sides;j++){
          const a=phase+(face===0||face===1?-1:1)*2*PI*j/sides
          const p=point(r*scale*cos(a),scale>=1?-.075:.39)
          p[face===0?2:1]+=r*scale*sin(a)
          rim[j]=p
          gain[j]=.98+.26*sin(a)
        }
        if(!low)last=b.ring(rim,last,scale>=1?iron:tint,gain)
      }
      const tip=point(0,.56)
      for(let j=0;j<sides;j++)b.tri(rim[j],rim[(j+1)%sides],tip,tint,'joinery')
    })
  }
  function collar(x:number,y:number,z:number,w:number,h:number,d:number,color:number) {
    b.markMetal(()=>timber(x,y,z,w,h,d,color,0,'small'))
  }
  function post(x:number,z:number,h:number,side:number) {
    timber(x,h/2-.008,z,.096,h+.016,.096,z>0?0x794a34:oak,0,'post')
    collar(x,.078,z,.117,.165,.116,iron)
    collar(x,.153,z,.128,.032,.128,0x765a43)
    collar(x,h-.134,z,.114,.068,.112,iron)
    if(x<0||!low){
      const edge=x+side*.049,a=.009*sin(x+12*z)
      bolt(x+side*.0585,.079,z,.016,side)
      bolt(x+side*.057,h-.134,z,.017,side)
      if(!low){
        bolt(x,.08,z+.058,.015,2)
        b.tri([edge,.162,z-.014],[edge,.168,z+.001],[edge,.508+8*a,z+a],0x412a1e,'joinery')
        b.tri([edge,.167,z+.001],[edge,.44+8*a,z+a],[edge,.168,z+.008],worn,'joinery')
        b.tri([x-.022,h-.168,z+.049],[x-.014,h-.17,z+.049],[x+a,h-.43,z+.049],bark,'joinery')
        b.tri([x+a,h-.166,z+.049],[x+.024,h-.17,z+.049],[x+.022,h-.245,z+.049],0x944e2d,'joinery')
      }
    }
  }
  for(const side of [-1,1]){
    const x=1.725*side
    post(x,-.751,2.495,side)
    post(x,.783,2.118,side)
    timber(x,2.262,.016,.081,.099,1.695,oak,.237)
    timber(x,1.942,.536,.072,.096,.634,0x76513c,.697,'knee')
    timber(x,2.156,-.529,.07,.094,.59,0x704832,-.77,'knee')
    if(!low||side<0){
      for(const [a,h,ky,kz] of [[.783,1.75,2.086,.364],[-.751,1.992,2.309,-.371]]){
        collar(x,h,a,.113,.068,.119,0x605044)
        bolt(x+side*.0565,h,a,.016,side)
        if(!low)bolt(x+side*.036,ky,kz,.014,side)
      }
    }
  }
  timber(0,2.486,-.751,3.88,.093,.103,bark)
  timber(0,2.09,.783,3.88,.105,.103,0x52392c)

  // Through-pegged trestle and six broad boards. Keep the same hand cuts
  // so the village seed stream carries on unchanged after the stall.
  for(const side of [-1,1]){
    const x=1.512*side
    for(const sign of [-1,1]){
      timber(x,.406,sign*.38,.096,.844,.086,oak,-sign*.23,'leg')
      if(!low)bolt(x+side*.0535,.493,sign*.361,.019,side)
    }
    timber(x,.497,0,.107,.081,1.008,bark,0,'small')
    timber(x,.751,0,.107,.117,1.116,worn,0,'small')
    timber(0,.726,side*.431,3.343,.166,.084,bark)
    if(!low){
      timber(x,.383,0,.104,.176,.22,bark,0,'small')
      bolt(x,.742,.473,.019,2)
    }
  }
  timber(0,.37,0,3.336,.131,.096,oak,0,'small')
  for(let i=0;i<6;i++){
    const w=3.52+shake(.043),z=(i-2.5)*.194
    timber(0,.84,z,w,.076,.189,[0x855d44,oak,worn,0x80563a,0xa47a4c,0x936247][i])
    if(!low){
      const x=-w/2-.001,a=z+.051*sin(4.8*i)
      b.tri([x,.857,a],[x,.817,a-.017],[x,.817,a-.006],0x492e21,'joinery')
      b.tri([x,.832,a-.01],[x,.83,a-.021],[x,.849,a-.039],bark,'joinery')
      bolt(-1.508+.006*sin(i),.878,z+.021*cos(i*4),.011,0,0x5d4e42)
    }
  }

  fishCrates(b,shake,workLight)

  // Each strip is cut from a different bolt of waxed cloth. The rafters
  // restrain the corners, but the long span takes on a deeper belly.
  const blemishes=Array.from({length:low?30:240},()=>shake(.11))
  const across=low?[0,.05,.224,.46,.80,1]:[0,.036,.122,.238,.447,.536,.74,.815,.905,.966,1]
  const rails=low?[-.876,-.696,.062,.837,.912]:[-.876,-.804,-.696,-.273,.079,.425,.728,.837,.912]
  const skirt=low?[0,.898,1]:[0,.221,.493,.898,1]
  const span=across.length-1
  function column(band:number,f:number) {
    const u=(band+f)/10, phase=PI*u, ripple=2*PI*10*u
    const x=(u-.5)*3.958+sin(phase)*(.021*sin(17*u)+.012*cos(31*u))
    const pull=Math.exp(-((abs(x)-1.725)**2)/.019)
    const wind=sin(13*u+.8),pleat=cos(ripple+.38*sin(19*u))
    const fullness=.024+.102*sin(phase)**2-.012*wind
    const crown=Math.exp(-((abs(x)-1.799)**2)/.011)
    const roof=rails.map((z):Point=>{
      const t=min(1,Math.max(0,(z+.696)/1.424)),sag=sin(PI*t)
      const roll=sin(2*ripple+3*t+9*u)
      const edge=z>.84?1:z<-.81?-1:0
      const overhang=edge!==0&&(edge>0||!low) ? .016-.008*wind-.007*pleat : 0
      const height=2.536-.390*t-sag*(fullness-.011*pleat-.006*roll)
        +.002*pleat+(low?.003:.028)*crown*(1-sag)-overhang
      const seat=2.316-(z-.016)*Math.tan(.237)-Math.max(0,abs(abs(x)-1.725)-.116)*.34
      return [x+.022*sag*wind,Math.max(height,seat),z+edge*(.011*pleat+.013*wind)]
    })
    const [,y,z]=roof[roof.length-1]
    // Vary the bias of the cut. Pull the two corners down and in to the
    // lanyards. Scallops farther from the eyes turn out in the sea breeze.
    const curve=sin(PI*f)**.76*(1+.27*cos(3.1*band)*(f-.5))
    const drop=.139+.022*wind+(.102+.027*sin(2.3*band+.8))*curve+.043*pull
    const fold=.033*pleat+.021*sin(104*u+.43)+.016*sin(37*u)
    const hem=skirt.map((t):Point=>[
      x+t*(.023*wind+.011*sin(52*u)-.26*pull*(x-Math.sign(x)*1.725)),
      y-t*drop+.013*sin(PI*t)*sin(ripple+6*u),
      z+t*(.034+fold+.034*wind-.048*pull)+(.021+.008*pleat)*sin(PI*t)
    ])
    const [hx,hy,hz]=hem[hem.length-1]
    hem.push([hx,hy+.005,hz-.015])
    return {roof,hem,pleat,wind,pull}
  }

  function sew(a:Point,d:Point) {
    const n=Math.max(1,Math.round(Math.hypot(d[0]-a[0],d[1]-a[1])/.027))
    const at=(s:number,m:number):Point=>[
      a[0]+(d[0]-a[0])*s+m,a[1]+(d[1]-a[1])*s-m*.73,a[2]+(d[2]-a[2])*s+.0024]
    for(let i=0;i<n;i++){
      const p=(i+.12)/n,q=(i+.69)/n
      b.panel(at(p,-.0018),at(q,-.0012),at(q,.0021),at(p,.0018),
        0xc4b893,[.61,1.06,.94,.69],'joinery')
    }
  }

  // The canvas turns back under itself on both exposed edges of the fly.
  function selvedge(roof:Point[],side:number) {
    const turn=roof.map(([x,y,z]):Point=>[x-side*.006,y-.014,z])
    for(let j=1;j<roof.length;j++)b.panel(roof[j-1],roof[j],turn[j],turn[j-1],
      0x70928a,[1.19,1.14,.47,.51],'joinery')
  }

  // Cut an actual hole in the chafe patch. Fan the four corners out to
  // the rolled brass eye. The back of the eye shows from under the eave.
  function eye(corners:Point[],lip:Point,post:number){
    const [a,d,r,s]=corners.map(p=>new Vector3(...p))
    const at=low?.749:.49
    const along=s.clone().sub(a).normalize(),down=d.clone().sub(a).normalize()
    const normal=new Vector3().crossVectors(down,along).normalize()
    const up=new Vector3().crossVectors(normal,along)
    const centre=a.lerp(d,at).lerp(s.lerp(r,at),.5)
    const offset=(w:number,h:number,t:number):Point=>centre.clone()
      .addScaledVector(along,w).addScaledVector(up,h).addScaledVector(normal,t).toArray()
    const rim:Point[]=[],light:number[]=[]
    let last=-1
    const profile=low?[[.026,0],[.012,.004]]:
      [[.028,0],[.023,.005],[.012,.004],[.012,-.004],[.026,-.003]]
    for(const [radius,z] of profile){
      for(let i=0;i<8;i++){
        const t=(i+3)*PI/4
        rim[i]=offset(radius*cos(t),radius*sin(t),z)
        light[i]=(z<0?.67:1)+.28*sin(t-.5)
      }
      if(last<0)for(let i=0;i<4;i++){
        const left=corners[i],right=corners[(i+1)%4],j=i*2
        b.tri(left,right,rim[j+1],0x687c6a,'joinery')
        b.tri(left,rim[j+1],rim[j],0x607562,'joinery')
        b.tri(right,rim[(j+2)%8],rim[j+1],0x596c5c,'joinery')
      }
      b.markMetal(()=>{last=b.ring(rim,last,0xb89658,light)})
    }

    // The short end returns behind the hem, passes through the eye and
    // tucks under the standing part. Carry the lay right through the hitch.
    const [x,y,z]=lip
    const path:Point[]=[[x-.025,y-.079,z-.018],[x-.019,y-.049,z+.009],
      [x+.012,y-.045,z+.009],[x+.017,y-.027,z-.024],[x+.003,y+.003,z-.035],
      offset(0,-.009,-.023),offset(0,0,0),offset(0,-.009,.023),
      [x,y-.003,z+.021],[x-.003,y-.046,z-.01]]
    // Follow the twist over the long run, bowing just under its own weight.
    const [u0,v0,w0]=path[path.length-1],reaches=low?1:9
    for(let j=1;j<=reaches;j++){
      const t=j/reaches
      path.push([u0+(post-.035-u0)*t,v0+(1.651-v0)*t-.006*sin(PI*t),w0+(.858-w0)*t])
    }
    const bends=[[-.041,.057],[-.057,.041],[-.057,-.041],[-.041,-.057],
      [.041,-.057],[.057,-.041],[.057,.041],[.041,.057]]
    for(let i=0;i<=24;i++){
      const [u,v]=bends[i%8]
      path.push([post+u,1.595-i*.00248-.042*u,.783+v])
    }
    path.push([post-.067,1.543,.837],[post-.065,1.573,.853],[post-.04,1.587,.866],
      [post-.023,1.566,.854],[post-.032,1.531,.851],
      [post-.067,1.437,.861],[post-.063,post<0?1.402:1.376,.864])
    lay(b,path,.0104,0xc49c67,low?4:6,.48,.83)
  }

  const dye=[0x3e7070,0x73958a,0x396967,0x678f87,0x416c6a,
    0x699388,0x376469,0x74968c,0x3f6a6f,0x689084]
  for(let band=0;band<10;band++){
    const first=band===0,last=band===9
    const hole=first?(low?3:5):(low?2:3)
    let left=column(band,0)
    if(!low&&first)selvedge(left.roof,-1)
    for(let i=0;i<span;i++){
      const right=column(band,across[i+1]),seam=i===0
      const salt=blemishes[(band*span+i)%blemishes.length]
      const cloth=seam?0x829588:dye[band]
      for(let j=1;j<rails.length;j++){
        const blot=blemishes[((band*span+i)*7+j)%blemishes.length]
        const l=.95+.09*left.pleat+salt,r=.95+.09*right.pleat+blot
        b.panel(left.roof[j-1],left.roof[j],right.roof[j],right.roof[j-1],cloth,
          seam?[.58,.61,1.1,.98]:[l,l+blot,r+salt,r],'joinery')
      }
      const m=left.hem,n=right.hem
      const eyeRow=skirt.length-2
      for(let j=1;j<skirt.length;j++){
        const a=m[j-1],d=m[j],r=n[j],s=n[j-1]
        const patch=first&&i>=hole-(low?1:2)&&i<=hole&&j<=eyeRow&&(low||j>=2)
        if((first||last)&&i===hole&&j===eyeRow){
          const p=m[j+1],q=n[j+1]
          eye([a,d,r,s],[(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2],first?-1.725:1.725)
        }else{
          const hem=j===skirt.length-1
          const l=.96+.15*left.pleat+salt-.19*left.pull
          const v=.96+.15*right.pleat-.19*right.pull
          b.panel(a,d,r,s,hem?braid:patch?0x697e6b:cloth,
            hem?[.72+salt,1.12,1.05,.69]:seam?[.73,.55,1.08,1.16]:
            [l+.1*left.wind,l*.88,v*.9,v+.1*right.wind],'joinery')
        }
        if(!low&&patch){
          if(i===hole-2)sew(a,d)
          if(i===hole)sew(s,r)
          if(j===2)sew(a,s)
          if(j===eyeRow)sew(d,r)
        }
      }
      const j=skirt.length
      b.panel(m[j-1],m[j],n[j],n[j-1],0x96673f,[1,.46,.51,.93],'joinery')
      if(!low&&i===1){
        const [x,y,z]=n[1]
        bolt(x,y,z,.012,2,0xb89a63)
      }
      left=right
    }
    if(!low&&last)selvedge(left.roof,1)
  }
  if(!low){
    // Three turns over each beam and around the upright. Each successive
    // reach crosses the crown farther out and sits lower on the post.
    for(const side of [-1,1])for(const [h,z] of [[2.09,.783],[2.486,-.751]]){
      const x=1.725*side,line:Point[]=[]
      for(let j=0;j<3;j++){
        const u=x+side*(.057+.019*j),y=h-.065-.018*j
        line.push([u,h+.061,z-.056],[u,h+.061,z+.056],[u,h-.013,z+.062],
          [u,y,z+.061],[x-side*.057,y,z+.057],
          [x-side*.057,y,z-.057],[u,y,z-.061],[u,h-.013,z-.062])
      }
      line.push([x+side*.07,h+.004,z-.078])
      lay(b,line,.0095,braid,4,.23,.33)
    }
  }
  b.pop()
}
