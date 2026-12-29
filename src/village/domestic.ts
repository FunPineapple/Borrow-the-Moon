import { fanlight } from './fanlight'
import { doorHead, shopHead } from './joinery'
import { canopy } from './canopy'
import { hardware, rivet, tiePlate } from './ironwork'
import { housePipe, rainGrate, roundel } from './houseMetal'
import { salvagedNumber } from './number'
import { doorway } from './threshold'
import { streetWall } from './facade'
import { Color } from 'three'
import type { Batch, Point } from './batch'

const iron = 0x353339, lead = 0x696c77, lintel = 0xc8b699
const halfPi = Math.PI / 2

/** A bar forged in the XY plane, with a squared-off end and real thickness. */
function strap(b:Batch,x0:number,y0:number,x1:number,y1:number,z:number,width:number,tint:number) {
  b.box((x0+x1)/2,(y0+y1)/2,z,Math.hypot(x1-x0,y1-y0)+width*.37,width,width*1.25,
    tint,0,0,Math.atan2(y1-y0,x1-x0),'joinery')
}

function ring(b:Batch,x:number,y:number,z:number,r:number,width:number,tint:number,steps=10) {
  for(let i=0;i<steps;i++) {
    const a=i*2*Math.PI/steps,c=(i+1)*2*Math.PI/steps
    strap(b,x+r*Math.cos(a),y+r*Math.sin(a),x+r*Math.cos(c),y+r*Math.sin(c),z,width,tint)
  }
}

/** Hand-cut slates bed into the one below. Gable roofs that face the
 * landing have full courses too. Keep extra cuts on their own stream. */
export function roof(b: Batch, w: number, d: number, h: number, rise: number,
                     slate: number, yaw: number, rand: () => number, seed:number,
                     dormers?:readonly [number,number], closed?:readonly number[]) {
  const run = d/2 + .16, slope = rise*2/d, pitch = Math.atan(slope)
  const ridge = h+rise, length = Math.hypot(run,run*slope), span = w+.26
  // Slate beds range from plummy iron to green-grey chlorite. Retain some
  // of the local stone used on the later dormers and door hoods.
  const beds=[0x3e4350,0x656674,0x4f6969,0x504752,0x505660,0x625951,0x42536a,0x674f60,0x536259]
  const light=(c:Color)=>.213*c.r+.715*c.g+.072*c.b
  const original=new Color(slate), shade=new Color(beds[seed%beds.length]).lerp(original,.23)
  // Keep brighter beds closer to their original value without losing hue.
  const ratio=Math.min(1,light(original)/light(shade))
  shade.multiplyScalar(.71+.29*ratio)
  const tint=new Color(), lip=new Color(), stack=seed%2===0?-1:1
  const rows=Math.max(8,Math.round(length/.205)), cols=Math.round(span/.265)
  let state=Math.round((w+d*4+rise*16)*31609)
  const rough=()=>((state=Math.imul(state,1664525)+1013904223|0)>>>0)/4294967296
  const phase=Math.floor(rough()*12), rowPhase=Math.floor(rough()*8)*2
  const patchX=span*(phase-5.5)*.058, patchY=.24+rowPhase*.037
  // Small chips carry their mineral colour with little change in value.
  // Keep the larger patch distinct across several adjacent courses.
  const replacement=new Color(seed%3?0x334859:0x696974), oxide=new Color(0x896249)
  const chip=replacement.clone().multiplyScalar(.21+.79*light(shade)/light(replacement))
  oxide.multiplyScalar(.27+.73*light(shade)/light(oxide))
  const samples=b.low?4:1, slab=[1,1,1,1]
  const wind=Math.sin(yaw-.67)
  // A distant lap can occupy a fraction of a pixel. Keep the long
  // groups and the lightest slates especially close to the face tone.
  const relief=Math.min(1,.071/light(shade))
  const exposure=(b.low?.16:.4)*relief*(1-.24*Math.abs(wind))
  const cut=(b.low?.135:.395)*(.68+.32*relief)
  for(const side of [-1,1]) {
    // The pitch passes right through the two attic sashes at No. 13.
    // Cut both the sheathing and its slate courses, just inside the
    // lead cheeks. The two crosspieces land under the cap and apron.
    const face=.81*d/2, rear=face-.90, front=face+.06, half=span/2
    const strips=side===1&&dormers ? [
      [-half,dormers[0]-.382],
      [dormers[0]+.382,dormers[1]-.382],
      [dormers[1]+.382,half]
    ] : undefined
    if(strips){
      const sheet=(x:number,u:number,start:number,end:number)=>{
        const mid=(start+end)*.5
        b.box((x+u)*.5,ridge-mid*slope,mid,u-x,.142,(end-start)*length/run,shade,pitch,0,0,'roof')
      }
      sheet(-half,half,0,rear)
      sheet(-half,half,front,run)
      for(const [x,u] of strips)sheet(x,u,rear,front)
    }else b.box(0,ridge-run*slope/2,side*run/2,span,.142,length,shade,side*pitch,0,0,'roof')
    for(const end of [-1,1]) {
      const x=end*(span/2-.018)
      b.box(x,ridge-run*slope/2,side*run/2,.082,.268,length+.04,
        0x625e6b,side*pitch)
      if(b.low)continue
      // A narrow run of capstones takes the wind at the verge. Individual
      // copes project a few millimetres past the old pointing.
      const cover=Math.ceil(length/.415)
      const edge=(t:number,s:number,n:number):Point=>[
        x+end*s,ridge-run*slope*t+n*Math.cos(pitch),side*(run*t+n*Math.sin(pitch))]
      for(let i=0;i<cover;i++){
        const a=i/cover, c=(i+.977)/cover
        const y=.141+rough()*.009, front=.043+.006*rough()
        const p=edge(a,front,y),q=edge(c,front,y+.005)
        const color=rough()<.63?0x76737b:0x686876
        b.quad(edge(a,-.047,y),edge(c,-.047,y+.005),q,p,color)
        b.quad(p,q,edge(c,front,y-.078),edge(a,front,y-.085),color)
      }
    }
    if(side!==(yaw>1.4?-1:1))continue
    const point=(x:number,t:number,lift:number):Point=>[x,ridge-t*run*slope+lift,side*run*t]
    // Test whole quads in local metres, including the ragged tails.
    // The solid chimney body spans ±.245 and extends .50 below the ridge.
    // Leave 30 mm at each edge. The secondary stack uses seed+1.
    const primary=stack*(w/2-.36), secondary=-stack*(w/2-.43)
    const buried=(a:number,c:number,near:number,far:number)=>{
      if(near>-.03 && far<.31){
        if(a>primary-.215 && c<primary+.215 && (seed%3!==1 || far<.205))return true
        if(seed%3===0 && a>secondary-.215 && c<secondary+.215 && far<.205)return true
      }
      // Only peaked dormers close both cheeks into the cap. Their
      // sheathing meets the sill, rear and both cheeks. A slate rises
      // at most .137 above the pitch, below the .145 sill datum.
      if(closed && side>0 && seed%3!==2 && far<face-.03 && near>face-1.01 && (face-near)*slope<.70){
        for(const x of closed)if(a>x-.39 && c<x+.39)return true
      }
      return false
    }
    for(let row=0;row<rows;row++) {
      const shift=(row&1)*.5, count=cols+(row&1)
      const step=b.low?Math.ceil(count/3):1
      const top=(row-.12)/rows, fall=(row+.5)/rows, a=row+rowPhase, z=a+1
      const drift=.105*Math.sin(4*fall+seed), dy=(fall-patchY)*4.6
      const edge=row===rows-1?.065:.107, width=.57+.28*fall, soot=.41-.19*fall
      let gradient=0
      // The sheltered head stays damp. Exposed, riven tails wear pale,
      // strongest where a raised edge leaves more of the fold visible.
      const piece=(tl:Point,bl:Point,br:Point,tr:Point,lo:Point,hi:Point,m:number,n:number)=>{
        // Both cuts happen after all the random draws for this piece.
        // A lip can lie inside even when its slate projects past the jamb.
        const far=Math.max(side*bl[2],side*br[2])
        if(closed && buried(tl[0],tr[0],side*tl[2],far))return
        const l=side>0?bl:br, r=side>0?br:bl
        const u=side>0?lo:hi, v=side>0?hi:lo
        const tiltL=Math.min(1,(l[1]-u[1])*39), tiltR=Math.min(1,(r[1]-v[1])*39)
        const wearL=exposure*(.037+.157*tiltL)*(1+wind*l[0]/span)
        const wearR=exposure*(.037+.157*tiltR)*(1+wind*r[0]/span)
        slab[0]=1-gradient-wearL
        slab[1]=1-gradient+.86*wearL
        slab[2]=1+gradient+.86*wearR
        slab[3]=1+gradient-wearR
        // The cut only crosses whole rows. Keep the original material
        // and UV phase, even on Low where one slate can span both edges.
        if(strips&&top*run>=rear&&top*run<front){
          for(const [x,u] of strips){
            const left=Math.max(l[0],x),right=Math.min(r[0],u)
            if(right<=left)continue
            const start=(left-l[0])/(r[0]-l[0]), end=(right-l[0])/(r[0]-l[0])
            const at=(p:Point,q:Point,f:number):Point=>[
              p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1]),p[2]+f*(q[2]-p[2])]
            const low=at(l,r,start),high=at(l,r,end)
            b.course(at(tl,tr,start),low,high,at(tl,tr,end),tint,m+start*(n-m),m+end*(n-m),a,z,slab)
            b.quad(at(lo,hi,start),at(lo,hi,end),high,low,lip,'roof')
          }
          return
        }
        if(side>0)b.course(tl,l,r,tr,tint,m,n,a,z,slab)
        else b.course(tr,l,r,tl,tint,n,m,a,z,slab)
        // The lip can be thinner than a sample. A gradient across it
        // can extrapolate past the edge at multisampled pixel centers.
        if(!closed || !buried(tl[0],tr[0],Math.min(side*bl[2],side*br[2]),far))
          b.quad(u,v,r,l,lip,'roof')
      }
      let left=-.5*span
      for(let col=0;col<count;col+=step) {
        const fresh=col>0 && (b.low || yaw>1.23) ? rough : rand
        const last=col+step>=count
        const u=last?cols:col+step-shift
        const right=span*(u/cols-.5)+(last?0:(rough()-.5)*.041)
        const weather=fresh(), lift=.119+fresh()*.011
        const tilt=(fresh()-.5)*.014, k=fresh()
        const t=(row+1+weather*.077)/rows
        const t1=t+(rough()-.57)*.051/rows
        const gap=last?.003:.003+rough()*.004
        const l=point(left,t,lift), r=point(right-gap,t1,lift+tilt)
        const p=point(left,top,.109), q=point(right-gap,top,.109)
        const v=phase+(col?col-shift:0), j=phase+u
        // Water carries soot down from the chimney aprons. On low, average
        // the wash across each group instead of staining the whole course.
        const repair=rough(), fern=repair<.083
        let wash=0, patch=0, salt=0
        gradient=0
        for(let i=0;i<samples;i++){
          const f=(i+.5)/samples, x=left+f*(right-left)
          const offset=stack*(x+drift*fall)
          const trail=Math.abs(offset-w/2+.36)
          const opposite=seed%3===0?Math.abs(offset+w/2-.43):Infinity
          const drip=Math.max(0,1-Math.min(trail,opposite)/width)
          const bloom=Math.sin(x*2.86+seed+1.7*fall)*Math.cos(x*.86-3.4*fall+phase)
          const dx=(x-patchX+drift)*1.41
          wash+=drip
          patch+=Math.max(0,1.17-dx*dx-dy*dy)
          salt+=bloom
          gradient+=(f-.5)*(.208*bloom-soot*drip)
        }
        gradient=side*Math.max(-.15,Math.min(.15,gradient))
        const damp=soot*wash/samples+.23*fall*fall
        const cleave=(k-.5)*cut
        tint.copy(shade).lerp(replacement,Math.min(.75,patch/samples*(.71+.3*cleave)))
        if(fern)tint.lerp(oxide,b.low?.046:.17)
        else if(repair>.929)tint.lerp(chip,b.low?.062:.26)
        tint.multiplyScalar((1.146+cleave+.208*salt/samples)*(1-damp))
        const bottomL=point(left,t,edge),bottomR=point(right-gap,t1,edge)
        lip.copy(tint).multiplyScalar((fern?1.49:1.32)+.05*(weather-.5))
        // Riven edges have small losses, especially near the tail. The
        // cleft removes stone from the lip as well as the exposed face.
        if(!b.low&&rough()<.142) {
          const split=.15+rough()*.7, x=left+split*(right-gap-left)
          const exposed=t+split*(t1-t)-(.032+.074*rough())/rows
          const head=point(x,top,.109),tail=point(x,exposed,lift+split*tilt-.002)
          const bottom=point(x,exposed,edge),m=v+split*(j-v)
          piece(p,l,tail,head,bottomL,bottom,v,m)
          piece(head,tail,r,q,bottom,bottomR,m,j)
        } else piece(p,l,r,q,bottomL,bottomR,v,j)
        left=right
      }
    }
  }
  // Segmental ridge pieces overlap like the courses. The last exposed
  // ends are capped. All other seams lie under a projecting roll.
  const caps=Math.ceil(span/(b.low?1.28:.468)), n=b.low?5:8
  for(let i=0;i<caps;i++) {
    const u=i*span/caps-span/2,v=u+span/caps
    const ink=i%3===1?0x757988:0x606773
    const radius=.129+rough()*.005
    const at=(x:number,j:number,r:number):Point=>{
      const a=(j/n-.5)*4.62
      return [x,ridge+.078+r*Math.cos(a),r*Math.sin(a)]
    }
    for(let j=0;j<n;j++){
      const a=at(u,j,radius), d=at(u,j+1,radius)
      const x=i===caps-1?v:v+.024
      const c=at(x,j+1,radius+.01),p=at(x,j,radius+.01)
      b.quad(a,d,c,p,ink)
      if(!i)b.tri(a,d,[u,ridge+.046,0],ink)
      if(i===caps-1)b.tri(c,p,[x,ridge+.046,0],ink)
    }
  }
}

export function chimney(b:Batch,u:number,ridge:number,pitch:number,seed:number,stone:number) {
  b.push(u,ridge,0,0)
  const tall = .53+.11*(seed%4)
  const pair = seed%3!==1, depth = pair ? .68 : .47
  // The coping below covers the top of the stack on all four sides.
  b.box(0,tall*.5-.245,0,.49,tall+.51,depth,stone,0,0,0,'stone',2,true,seed===11?0:1<<4)
  // Saddle flashing around the stack. The aprons follow both roof planes.
  for(const sign of [-1,1]){
    b.box(0,.185-Math.tan(pitch)*depth*.34,sign*depth*.34,.66,.047,depth*.79/Math.cos(pitch),lead,sign*pitch,0,0,'joinery')
    b.box(0,.164-Math.tan(pitch)*depth*.5,sign*depth*.5,.55,.21,.049,0x48434b)
    if(!b.low && seed<17) {
      for(let j=0;j<3;j++) {
        // The first two folds end at |x|=.236 inside the .49-wide
        // stack. The last fold reaches past the brickwork at the back.
        const inside=j<2 && seed!==11 ? 1<<(sign<0?2:3) : 0
        b.box(sign*.258,.21-(j+.34)*Math.tan(pitch)*depth*.16,(j+.4)*depth*.16,
          .044,.174,.174,j===0?0x7d8085:0x635e5d,0,0,0,'joinery',2,true,inside)
      }
    }
  }
  b.box(0,tall-.13,0,.55,.067,depth+.075,0x857366)
  b.box(0,tall+.018,0,.62,.111,depth+.124,0x544747)
  // A sloping mortar fillet carries water from the pots to the coping.
  const corner=(j:number,inset:number,y:number):Point=>[
    (j===1||j===2?1:-1)*(.296-inset),tall+y,
    (j<2?1:-1)*(depth*.5+.05-inset)]
  for(let j=0;j<4;j++){
    const k=(j+1)%4
    b.panel(corner(j,0,.073),corner(k,0,.073),corner(k,.088,.126),
      corner(j,.088,.126),0x817269,[.66,.75,.94,.86],'stone')
  }
  b.quad(corner(0,.088,.126),corner(1,.088,.126),corner(2,.088,.126),
    corner(3,.088,.126),0x897870)
  for(const side of pair ? [-1,1] : [0]){
    const x=side*.045, z=side*.161, h=.265+.074*((seed+side)%3)
    const clay=seed%2?0xb86242:0x91543e
    if((seed===11 || seed===18) && side>0) {
      // Wind has broken the rim of the seaward flue. The chipped edge
      // exposes the unweathered clay inside and its soot-black bore.
      const contour=[.72,.95,1,.83,.61,.72,.53,.56,.87]
      const point=(i:number,level:number,r:number):Point=>{
        const a=i*Math.PI*2/contour.length
        return [x+r*Math.sin(a),tall+.066+h*level,z+r*Math.cos(a)]
      }
      for(let i=0;i<contour.length;i++) {
        const j=(i+1)%contour.length
        const a=point(i,contour[i],.10),c=point(j,contour[j],.10)
        const q=point(j,contour[j],.074),p=point(i,contour[i],.074)
        b.quad(point(i,0,.122),point(j,0,.122),c,a,clay,'joinery')
        b.quad(a,c,q,p,0xc37b53,'joinery')
        b.quad(p,q,point(j,0,.086),point(i,0,.086),0x271c23,'joinery')
      }
    } else {
      // Hollow, turned clay with a scorched throat. Keep the centres
      // and heights at the measured smoke origins for both quality tiers.
      const y=tall+(b.low?.066:.1045)+h
      const sides=b.low?5:9
      const circle=(i:number,level:number,r:number):Point=>{
        const angle=2*Math.PI*i/sides
        return [x+r*Math.sin(angle),level,z+r*Math.cos(angle)]
      }
      const band=(a:number,r:number,c:number,s:number,hue:number,start:number,end:number)=>{
        for(let i=0;i<sides;i++) {
          b.panel(circle(i,a,r),circle(i+1,a,r),circle(i+1,c,s),circle(i,c,s),
            hue,[start,start,end,end],'joinery')
        }
        b.smoothMetalRing(sides)
      }
      const bulge=(seed+side)%3===1
      const foot=tall+.112
      if(b.low)band(foot,.12,y,.095,clay,.83,.61)
      else {
        const waist=foot+(y-foot)*.45
        band(foot,.122,waist,bulge?.118:.1,clay,.67,1.03)
        band(waist,bulge?.118:.1,y-.064,.092,clay,1.03,.72)
        band(y-.064,.092,y-.044,.12,clay,.57,.78)
        band(y-.044,.12,y,.113,clay,1.14,.91)
      }
      band(y,b.low?.095:.113,y-.007,.074,0xac563b,.83,.58)
      band(y-.007,.074,foot,.077,0x28181d,1,.29)
      for(let i=0;i<sides;i++){
        b.tri(circle(i,foot+.018,.081),circle(i+1,foot+.018,.081),
          [x,foot+.018,z],0x20191c,'joinery')
      }
    }
  }
  b.pop()
}

/** Alternating long and short corner stones, damp splash course, and iron ties. */
export function masonry(b:Batch,w:number,d:number,h:number,seed:number,faceLeft:boolean,home:boolean) {
  const rows = Math.round(h/.281), step = h/rows
  const stone = [0x978677,0xb1a595,0x988e86,0xb4a18d,0x827366]
  if(home)streetWall(b,w+.108,d+.114,-.0195,.3375,0x62595a,'stone')
  else b.box(0,.159,0,w+.108,.357,d+.114,0x62595a)
  for (const s of [-1,1]) {
    const front=s*w/2
    for(let j=1;j<rows;j++){
      const dx = (j+seed)%2===0 ? .286 : .16
      const dz = .45-dx
      const tint = stone[(j*3+s+seed)%stone.length]
      if(!b.low || j%2===0) {
        // Shorter quoins leave room for the two narrow shop cases.
        const end=seed===13 && (j+1)*step>.74 && j*step<1.68
        const tip=end?Math.min(dx,.087):dx, deep=end?Math.min(.081,dz):dz
        // The first bed is inside the .3375-high plinth. No. 13's
        // plinth is open through the hall so leave its masonry alone.
        const caps=!home && j===1 && !b.skyBlockers ? 1 : 2
        b.box(front-s*tip/2,(j+.5)*step,d*.5-deep/2,tip+.09,step-.018,deep+.09,tint,0,0,0,'stone',caps)
        if(s<0 && faceLeft) {
          b.box(front+dx/2,(j+.5)*step,-d*.5+dz/2,dx+.09,step-.018,dz+.09,tint,0,0,0,'stone',caps)
        }
      }
    }
    if (b.low || seed%3===1 || w<3.3) continue
    const pipe=seed%2===0?-1:1
    const x=s*(w/2-(s===pipe ? .309 : .252)), y=h>3.38?1.985:h-.694
    b.markMetal(()=>tiePlate(b,x,y,d/2,seed*3+s,seed===3||seed===11))
  }
}

export function rainshed(b:Batch,w:number,d:number,h:number,rise:number,seed:number) {
  const y = h-.32*rise/d-.039, z=d/2+.185
  const pipe=(seed%2===0 ? -1 : 1)*(w/2-.117)
  // Only the eight houses on the quay have an exposed drain at grade.
  const quay=[16,7,18,13,11,3,9,4].includes(seed)
  b.box(0,y+.045,z-.081,w+.18,.171,.15,0x4a4242,0,0,0,'joinery')
  b.markMetal(()=>{
    b.cyl(0,y,z,.071,.071,w+.254,iron,8,0,0,halfPi,'joinery')
    if(seed===11)housePipe(b,pipe,y,z-.068)
    else if(quay)rainShoe(b,pipe,y,z-.068,seed)
    else b.cyl(pipe,y*.49,z-.068,.047,.052,y*.98,iron,6,0,0,0,'joinery')
    b.cyl(pipe,y-.059,z-.058,.09,.061,.168,lead,8,0,0,0,'joinery')
    if(b.low)return
    if(quay)for(const side of [-1,1]){
      b.cyl(side*(w*.5+.093),y,z,.079,.079,.038,lead,8,0,0,halfPi,'joinery')
    }
    if(seed!==11)for(let i=.54;i<y-.1;i+=1.04) {
      b.cyl(pipe,i,z-.068,.063,.063,.072,0x716559,7,0,0,0,'joinery')
      b.box(pipe,i,z-.158,.154,.082,.074,iron,0,0,0,'joinery')
    }
    for(let i=.12;i<w;i+=.68) {
      b.box(i-w/2,y-.065,z-.109,.076,.076,.304,0x56483e,-.38,0,0,'joinery')
    }
  })
}

// Turned rivets, studs and rings share the existing joinery draw.
function stud(b:Batch,x:number,y:number,z:number,r:number,depth:number,tint:number) {
  b.cyl(x,y,z,r*.73,r,depth,tint,8,halfPi,0,0,'joinery')
}

function hoop(b:Batch,x:number,y:number,z:number,r:number,s:number,tint:number,n:number) {
  const sides=b.low?4:6, gain=[1,.93,.85,.91,.94,.98]
  let previous=-1
  for(let i=0;i<=n;i++){
    const a=(i/n-.25)*Math.PI*2
    const section:Point[]=[]
    for(let k=0;k<sides;k++){
      const t=k*2*Math.PI/sides,d=r+s*Math.cos(t)
      section.push([x+d*Math.cos(a),y+d*Math.sin(a),z-s*Math.sin(t)])
    }
    previous=b.ring(section,previous,tint,gain)
  }
}

// Leave a level bearing under the door. Repeated boots wear the arris
// furthest down at the latch, where the curved nose of the step catches light.
function doorstep(b:Batch,seed:number,home:boolean) {
  const wearScale=seed%2===0 ? .85 : 1
  const path=[
    [-.54,-.019],[-.54,.551],[-.512,.598],
    ...(home?[[-.374,.596],[-.321,.578],[-.285,.594],[-.093,.595],[.069,.587],
      [.162,.589],[.288,.596],[.421,.598]]:b.low?[]:[[-.293,.598],[.038,.598],[.258,.598]]),
    [.496,.598],[.54,.568],[.54,-.019]
  ]
  const top:Point[]=[],edge:Point[]=[],bottom:Point[]=[]
  for(const [x,z] of path){
    const wear=(.014+.021*Math.exp(-16*(x-.114)**2))*wearScale
    const cut=.012+.007*Math.cos(seed+x*32)+wear*.3
    bottom.push([x,-.018,z])
    edge.push([x,.241-wear,z])
    top.push([x-Math.sign(x)*cut*(Math.abs(x)>.48?1:0),.241,z>.5?z-cut:z])
  }
  for(let i=0;i<path.length;i++){
    const j=(i+1)%path.length
    if(home&&path[i][1]>.5&&path[j][1]>.5){
      // A dark tide mark in the first few inches of the riser. Keep
      // the boot bearing level and let the worn nose take the light.
      const sill=(k:number):Point=>[path[k][0],.058+.012*Math.cos(path[k][0]*31),path[k][1]]
      const a=sill(i),c=sill(j)
      b.panel(bottom[i],bottom[j],c,a,0x837469,[.23,.27,.63,.68],'stone')
      b.panel(a,c,edge[j],edge[i],0x9b8c7f,[.52,.56,.97,.89],'stone')
    }else b.panel(bottom[i],bottom[j],edge[j],edge[i],0x9b8c7f,[.34,.37,.82,.85],'stone')
    b.panel(edge[i],edge[j],top[j],top[i],0x9b8c7f,home?[.92,1.04,1.35,1.28]:[.86,.94,1.14,1.16],'stone')
    b.tri([0,.241,.27],top[i],top[j],0x9b8c7f)
    b.tri([0,-.018,.27],bottom[j],bottom[i],0x5f5351)
  }
}

// The pipe ends in an open, swept shoe. The mouth projects clear of
// the damp stonework and turns towards an iron drain set into the flags.
function rainShoe(b:Batch,x:number,y:number,z:number,seed:number) {
  const m=b.low?6:9, gain=[.94,1,.89,.95,.84,.91,.95,.85,.89]
  let previous=-1
  const turn=(v:number,w:number,a:number,r:number,c:number)=>{
    const section:Point[]=[]
    for(let i=0;i<m;i++){
      const p=i*Math.PI*2/m, t=r*Math.cos(p)
      section.push([x-r*Math.sin(p),v+t*Math.sin(a),z+w+t*Math.cos(a)])
    }
    previous=b.ring(section,previous,c,gain)
  }
  const rust=seed%2===0?0x6e5042:0x65554b
  turn(y-.12,0,0,.048,iron)
  turn(.36,0,0,.052,iron)
  if(!b.low){
    turn(.355,0,0,.066,rust)
    turn(.278,0,0,.066,rust)
  }
  turn(.27,0,0,.052,0x623f34)
  turn(.197,.028,.70,.053,iron)
  turn(.154,.087,1.08,.054,iron)
  turn(.144,.106,1.08,.062,rust)
  turn(.139,.116,1.08,.062,rust)
  turn(.139,.116,1.08,.043,rust)
  turn(.193,.015,.55,.037,0x1b1820)
  if(seed===13)return rainGrate(b,x,z+.198)
  b.box(x,.017,z+.198,.24,.039,.236,0x2a2424,0,0,0,'joinery')
  if(!b.low){
    for(const side of [-1,1]) b.box(x+side*.108,.04,z+.198,.026,.02,.237,rust,0,0,0,'joinery')
    // The five bars enter the solid iron bed. Both rim strips overhang.
    for(let i=-2;i<=2;i++) b.box(x,.039,z+.198+.044*i,.21,.02,.02,0x55483c,0,0,0,'joinery',b.skyBlockers?2:1)
  }
}

// A small die-cast relief with a turned-in rim. Shade the lower lip
// more heavily than the rubbed top where fingers have worn the oxide.
function relief(b:Batch,xy:number[][],back:number,z:number,tint:number) {
  const n=xy.length
  let area=0,x=0,y=0
  for(let i=0;i<n;i++) {
    const [u,v]=xy[i], [a,c]=xy[(i+1)%n]
    area+=u*c-a*v
    x+=u/n; y+=v/n
  }
  if(area<0)xy.reverse()
  const edge=xy.map(([u,v]):Point=>[u,v,b.low?back:z-(z-back)*.35])
  const upper=xy.map(([u,v]):Point=>[u+.18*(x-u),v+.18*(y-v),z])
  for(let i=0;i<n;i++) {
    const j=(i+1)%n
    const [u,v]=xy[i], [a,c]=xy[j]
    const rub=1+.42*(u-a)/Math.hypot(a-u,c-v)
    if(!b.low)b.panel([u,v,back],[a,c,back],edge[j],edge[i],tint,[.24,.28,.57,.51],'joinery')
    b.panel(edge[i],edge[j],upper[j],upper[i],tint,[.42,.39,rub,rub],'joinery')
    b.tri(upper[i],upper[j],[x,y,z+.004],new Color(tint).multiplyScalar(.47+.39*rub),'joinery')
  }
}

export function entrance(b: Batch, d:number, seed:number, paint:number, slate:number, home:boolean, lower:boolean) {
  b.push(0,0,d*.5,0)
  // The fixed jamb backing and step enter the solid street wall.
  // The opening to the keeper's hall keeps every face.
  const back=home?0:1<<1
  if(lower)doorstep(b,seed,home)
  else b.box(0,.114,.284,1.08,.254,.628,0x9b8c7f,0,0,0,'stone',2,true,back)
  if(home) {
    // A rebated oak stop sits just behind the latch, framing a clear
    // passage to the hall. Its lower rail is buried under the saddle.
    const oak=0x543729
    for(const s of [-1,1]){
      b.box(s*.39825,1.0755,.041,.0875,1.671,.123,oak,0,0,0,'joinery')
      b.box(s*.37,1.0755,.109,.031,1.671,.015,0x785038,0,0,0,'joinery')
    }
    b.box(0,1.94775,.041,.884,.0735,.123,oak,0,0,0,'joinery')
    b.box(0,.19575,.041,.884,.0885,.123,0x29212b)
    doorHead(b,lintel)
  }else{
    b.box(0,1.068,.041,.884,1.833,.123,0x29212b,0,0,0,'stone',2,true,back)
    if(lower&&(seed===13||seed===18))shopHead(b,seed===13)
    else b.box(0,2.02,.075,1.137,.19,.23,lintel,0,0,0,'stone',2,true,back)
  }
  for(const sign of [-1,1]) b.box(sign*.449,1.088,.096,.1,1.745,.161,0x887564)
  const ajar = !home && seed%4===0
  const finishLeaf=home?doorway(b):undefined
  b.push(-.378,.236,.115,ajar?-.29:0)
  // Only a closed leaf seats fully in the backing. Its cross rails
  // penetrate the wood in both poses, as do the two raised panels.
  b.box(.38,.86,0,.755,1.71,.057,paint,0,0,0,'joinery',2,true,ajar?0:back)
  for (const x of [.062,.697]) b.box(x,.858,.042,.092,1.712,.045,paint,0,0,0,'joinery')
  for (const y of [.083,.942,1.575]) b.box(.38,y,.047,.725,.124,.052,paint,0,0,0,'joinery',2,true,back)
  if(lower) {
    if(!b.low||home)for(const x of [.247,.511]) {
      b.box(x,.477,.032,.224,.682,.031,paint,0,0,0,'joinery',2,true,back)
      const panel=new Color(paint).multiplyScalar(.62)
      b.box(x,.479,.058,.166,.554,.033,panel,0,0,0,'joinery',2,true,back)
      if(!b.low)for(const side of [-1,1]){
        b.box(x+side*.088,.479,.061,.018,.601,.034,paint,0,0,0,'joinery')
        b.box(x,.479+side*.285,.067,.158,.02,.023,paint,0,0,0,'joinery')
      }
    }
    if(!b.low||home||seed===3||seed===7||seed===13)b.markMetal(()=>hardware(b,home,seed))
    if(!b.low || home) {
      // The rain bar sheds drips onto the step ahead of the joint below.
      b.box(.38,.112,.068,.746,.046,.042,paint,.29,0,0,'joinery')
      for(const s of [-1,1]) {
        b.box(.38+s*.365,1.053,.021,.019,1.124,.014,
          new Color(paint).multiplyScalar(.47),0,0,0,'joinery')
      }
    }
  }
  const lit=!home && seed%2===0
  fanlight(b,home,lit,lower,seed)
  if(home) {
    b.spill(.38,1.215,.079,.87,.10,true)
    // Screened by the lead and reeded glass. Centre the soft glow on
    // the right light so the middle stile still reads against the lamp.
    b.glow(.446,1.217,.075,.84,new Color(0xffad56).multiplyScalar(.224),true)
  }
  b.box(.38,1.244,.056,.044,.402,.029,paint,0,0,0,'joinery')
  b.pop()
  finishLeaf?.()
  if(home)canopy(b,paint,slate)
  else if(lower && seed%3!==0) {
    b.box(0,2.241,.323,1.29,.096,.74,slate,.245,0,0,'roof')
    b.markMetal(()=>{
      b.box(0,2.153,.668,1.285,.067,.05,lead,0,0,0,'joinery')
      b.box(0,2.395,.054,1.306,.121,.084,lead,0,0,0,'joinery')
      b.cyl(0,2.194,.694,.016,.016,1.309,0x897c69,8,0,0,halfPi,'joinery')
    })
    for(const s of [-1,1]) {
      // A folded verge closes the edge of both courses.
      b.markMetal(()=>b.box(s*.637,2.287,.338,.024,.076,.716,lead,.245,0,0,'joinery'))
      const brace=seed===7
      if(brace)b.box(s*.461,1.985,.359,.056,.084,.504,paint,-.886,0,0,'joinery')
      else b.box(s*.461,2.008,.312,.056,.084,.533,paint,-.76,0,0,'joinery')
      if(brace) {
        b.push(s*.476,0,0,-halfPi)
        b.box(.204,1.94,0,.062,.563,.076,0x564338,0,0,0,'joinery')
        b.box(.364,2.159,0,.52,.058,.075,0x584439,0,0,-.245,'joinery')
        if(!b.low)b.markMetal(()=>{
          // The scrolls land on the timber ends of the two knee braces.
          const side=-s*.04
          hoop(b,.273,2.083,side,.066,.011,0x765a3e,12)
          b.box(.3745,1.96,side,.477,.024,.025,0x493429,0,0,.852,'joinery')
          hoop(b,.48,1.968,side,.057,.01,0x765a3e,12)
          stud(b,.223,1.785,side,.026,.032,0x8e6c44)
          stud(b,.512,2.119,side,.021,.041,0x8e6c44)
        })
        b.pop()
      }
    }
    // Two courses of canted slate over a continuous watertight apron.
    // Lay the upper course at a gentler pitch to seat the back edge on
    // the apron while the tails rest on the lower course.
    for(let row=0;row<2;row++)for(let i=0;i<5+row;i++){
      const left=Math.max(-.5,(i-row*.5)/5-.5)
      const right=Math.min(.5,(i+1-row*.5)/5-.5)
      const t=row?-.149:.182, key=i*31+seed*13+row
      const lift=(row ? .0735 : .06)+.0012*Math.sin(key)
      b.box((left+right)*.641,2.241+lift*.97-t*.243,.323+lift*.243+t*.97,
        (right-left)*1.282-.005,.032,row ? .41 : .36,i%2?0x465169:slate,
        row ? .185 : .244,0,0,'roof')
    }
  }
  if(home){
    roundel(b,paint)
    salvagedNumber(b)
  }
  b.pop()
}

/** A narrow vent high on the blind gable above the lane. */
export function vent(b:Batch,w:number,h:number,d:number) {
  b.push(w*.5,h+.27,0,halfPi)
  const r=d*.083
  b.cyl(0,0,.044,r,r,.084,0x241d23,12,halfPi)
  ring(b,0,0,.103,r,.061,0x907c69,b.low?8:12)
  for(let i=-2;i<=2;i++){
    const t=i*r*.341
    b.box(0,t,.093,1.89*Math.sqrt(r*r-t*t),.054,.083,0x685854,.53,0,0,'joinery')
  }
  b.box(0,-r-.074,.063,r*1.78,.073,.185,0x918976)
  b.pop()
}

// Two faces on the inn board, visible separately from the stair and
// the end of the quay. The lifted spine keeps the chased brass in relief.
function mackerel(b:Batch) {
  const board=(i:number,w:number,h:number,z:number):Point=>
    [i%4===1||i%4===2?w:-w,i%4>1?h:-h,z]
  const edge=(i:number)=>board(i,.418,.266,.051)
  b.panel(edge(0),edge(1),edge(2),edge(3),0x295054,[.47,.72,1.02,.83],'joinery')
  b.markMetal(()=>{
    const copper=0xd7a665
    // Varnish wears back to the dark timber under the rolled brass strip.
    for(let i=0;i<4;i++){
      const j=i+1
      const outer=(k:number)=>board(k,.4665,.305,.0395)
      const lip=(k:number)=>board(k,.434,.282,.059)
      b.panel(outer(i),outer(j),lip(j),lip(i),0x89613f,[.53,.8,1.31,.98],'joinery')
      b.panel(lip(i),lip(j),edge(j),edge(i),i===0?0xb17a40:0xd5ab69,
        [1.02,1.18,.53,.58],'joinery')
    }
    // x, belly, back and stand-off at the lateral line.
    const body=[
      [-.342,-.004,.011,.06],[-.253,-.067,.064,.071],
      [-.175,-.097,.092,.078],[-.084,-.115,.102,.082],
      [.008,-.108,.095,.079],[.106,-.069,.063,.073],
      [.193,-.027,.03,.064],[.219,-.023,.026,.065]
    ]
    for(let i=0;i<body.length-1;i++){
      const [x,y,v,z]=body[i], [u,a,c,d]=body[i+1]
      const l:Point=[x,.003,z],r:Point=[u,.003,d]
      b.panel([x,y,.058],[u,a,.058],r,l,0xe6bf85,[.34,.42,1.12,1.08],'joinery')
      b.panel(l,r,[u,c,.058],[x,v,.058],i<2?copper:0xbf9963,[1.18,1.14,.62,.68],'joinery')
      b.quad([x,v,.058],[u,c,.058],[u,c,.05],[x,v,.05],0x926744,'joinery')
      b.quad([x,y,.05],[u,a,.05],[u,a,.058],[x,y,.058],0x6e4931,'joinery')
    }
    relief(b,[[.174,.006],[.339,-.131],[.291,.012]],.05,.063,copper)
    relief(b,[[.174,.006],[.291,.012],[.346,.137]],.05,.063,copper)
    relief(b,[[-.129,.089],[-.04,.099],[-.088,.159]],.05,.058,0xb18752)
    relief(b,[[-.14,-.078],[-.044,-.157],[-.071,-.08]],.05,.061,0xb18752)
    rivet(b,-.247,.019,.071,.019,.52,0x3c3030)
    // Chisel cuts across the back, a gill cover and a turned-up fin.
    for(let i=0;i<6;i+=b.low?2:1){
      const x=-.106+.044*i,h=.095-.033*(i/5)**2,z=.084-.012*(i/5)**2
      b.tri([x,h,.065],[x+.023+.006*Math.sin(i),.018+.005*(i%3),z],
        [x+.016,h-.008,.066],0x754f34,'joinery')
    }
    b.tri([-.175,.065,.071],[-.197,.004,.08],[-.168,-.066,.07],0x72492e,'joinery')
    b.tri([-.161,-.006,.081],[-.063,-.063,.078],[-.089,-.012,.086],0x996334,'joinery')
    for(const s of [-1,1]){
      const x=s*.299
      b.panel([x-.019,.217,.055],[x+.019,.217,.055],[x+.024,.306,.067],[x-.024,.306,.067],
        0x5c4842,[.47,.74,.97,.62],'joinery')
      b.quad([x-.024,.306,.067],[x+.024,.306,.067],[x+.018,.338,.018],[x-.018,.338,.018],
        iron,'joinery')
      rivet(b,x,.242,.057,.014,s*.25,0xc1985c)
    }
  })
}

/** A fishing loft with a timber hoist. The quay-side inn keeps its old
 * mackerel cut from brass, hung on two short iron links. */
export function trade(b:Batch,w:number,d:number,h:number,seed:number) {
  if (seed===16) {
    b.push(-w/2,h+.08,-.842,-halfPi)
    b.box(0,0,.496,.121,.14,1.079,0x5e4c42,0,0,0,'joinery')
    b.box(0,-.333,.253,.094,.088,.849,0x56413a,-.872,0,0,'joinery')
    b.box(0,-.095,.915,.14,.191,.128,iron)
    b.cyl(0,-.194,.915,.126,.126,.148,0x564535,8,0,0,halfPi)
    b.cyl(0,-.692,1.024,.017,.017,1.049,0x8a694b,5)
    b.box(0,-1.23,1.024,.092,.143,.057,iron)
    if (!b.low) {
      b.cyl(0,-.257,.494,.015,.015,.811,0x795836,5,halfPi)
      b.box(.048,-1.279,1.024,.113,.036,.043,iron)
      b.box(.098,-1.226,1.024,.034,.123,.043,iron)
    }
    b.pop()
  } else if (seed===3) {
    b.push(w*.402,2.58,d*.5,0)
    b.markMetal(()=>{
      b.box(0,0,.571,.062,.078,1.188,iron,0,0,0,'joinery')
      b.box(0,-.213,.206,.052,.054,.596,iron,-.78,0,0,'joinery')
      b.box(0,-.157,.093,.098,.61,.195,iron,0,0,0,'joinery')
      for(const r of [.441,1.04]) {
        b.cyl(0,-.107,r,.019,.019,.247,iron,7,0,0,0,'joinery')
        b.cyl(0,-.17,r,.032,.032,.037,0x805738,7,0,0,0,'joinery')
      }
      b.cyl(0,0,1.154,.049,.061,.039,0x7f593a,9,halfPi,0,0,'joinery')
      rivet(b,0,0,1.173,.044,.31,0xcca368)
    })
    b.push(0,-.515,.743,halfPi)
    b.box(0,0,0,.933,.61,.079,0x855d3b,0,0,0,'joinery')
    mackerel(b)
    b.push(0,0,0,Math.PI)
    mackerel(b)
    b.pop()
    b.pop()
    b.pop()
  }
}
