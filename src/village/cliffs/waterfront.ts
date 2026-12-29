import { derrick } from './derrick'
import { stores } from './stores'
import { bent, bay, tideLadder } from './jetty'
import { gear } from './slings'
import { lay } from './rope'
import { tideWall } from './tideWall'
import { cask } from './cask'
import { flank, marketFront } from './flank'
import { stair } from './stair'
import { quayDetail } from './quayDetail'
import { pierLight } from './lamps'
import { lampFoot } from './plinth'
import { stairRail } from './stairRail'
import { Color } from 'three'
import { Batch, type Point } from '../batch'
import { forecourt } from './forecourt'
import { quayMarket } from './quayMarket'
import { marketFlag } from './marketPaving'

const slips:[number,number,number,number][]=[
  [-6.95,8.48,-62.993,5],[2.98,7.03,-63.399,4],[23.28,6.265,-63.174,4]
]
const deckBack=-64.1,deckLip=.925,deckY=3.82,deckHeight=.19
// Each jetty has one uninterrupted closed timber bed. Two millimetres
// of clearance on every side keeps cuts well clear of the fitted joints.
function inDeck(x:number,w:number,z:number,u:number,y:number,v:number) {
  return u>x+.002&&u<x+w-.002&&Math.abs(y-deckY)<deckHeight*.5-.002&&
    v>deckBack+.002&&v<z+deckLip-.002
}

// Heavier edge stones turn the corner below the rail. The tops still
// carry the lamp feet and meet the first flags of the market behind them.
function coping(b:Batch,l:number,r:number,top:number,depth:number,tilt:number,c:Color) {
  const {abs,cos,sin,PI,max,min}=Math
  const u=(l+r)/2, chip=.42+.22*sin(12.7*u)
  const age=.73+.42*cos(u*5.3)
  const n=b.low?5:8
  const bed=!b.skyBlockers && slips.find(([x,w])=>l<x+w&&r>x)
  const buried=(p:Point)=>bed&&inDeck(bed[0],bed[1],bed[2],p[0],p[1],p[2])
  let prior:Point[]=[], shades:number[]=[]
  for(let j=0;j<=n;j++){
    const t=.5-.5*cos(PI*j/n), x=l+(r-l)*t
    const end=max(0,1-min(t,1-t)*8)
    const bite=age*(.012+.063*max(0,1-abs(t-chip)*5))+.019*end
    const front=-64.18+depth*.5+.009*sin(13.2*x)-.013*end
    const y=top+tilt*(x-u)+.004*cos(7*x)-.013*end
    const low=3.739+.006*sin(8*x)
    const rib:Point[]=[
      [x,low,-64.05], [x,low,front-.034], [x,low+.026,front-.005],
      [x,y-.064-bite,front], [x,y-.017-bite*.69,front-bite*.24],
      [x,y-.003,front-.031-bite], [x,y,-64.29], [x,y-.018,marketFront],
    ]
    const stain=1-.34*end-.27*age*max(0,cos(x*11))**4
    const tone=[.37,.51,.68*stain,.97*stain,1.13*stain,1.15-.26*end,1,.66]
    if(b.low){rib.splice(3,1); tone.splice(3,1)}
    if(j)for(let k=1;k<rib.length;k++){
      if(buried(prior[k-1])&&buried(rib[k-1])&&buried(rib[k])&&buried(prior[k]))continue
      b.panel(prior[k-1],rib[k-1],rib[k],prior[k],c,
        [shades[k-1],tone[k-1],tone[k],shades[k]],'lime')
    }
    if(!j||j===n){
      const dusk=c.clone().multiplyScalar(.48)
      const middle:Point=[x,top-.16,-64.017]
      for(let k=0;k<rib.length;k++){
        const m=(k+1)%rib.length
        if(buried(middle)&&buried(rib[k])&&buried(rib[m]))continue
        b.tri(rib[j?m:k],rib[j?k:m],middle,dusk,'lime')
      }
    }
    prior=rib
    shades=tone
  }
}

/** The working quay at Tern Head. The delivery yard is two metres lower
 * than the market. Its slips, timberwork and scuppers face the causeway. */
export function waterfront(batch:Batch) {
  let seed:number
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
  const jitter=(r:number)=>(2*rand()-1)*r
  const stone=[0x878794,0x968885,0x797679,0x857f78,0x9a9996,0x797581]
  const timber=[0x755444,0x896d5c,0x614333,0x886750,0x63473b,0x926650]
  const pick=(p:number[])=>p[Math.floor(rand()*p.length)]
  const pitch=0x3f3431, rope=0xb38f62
  const low=batch.low
  const wood=(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,rx=0,ry=0,rz=0)=>
    batch.box(x,y,z,w,h,d,tint,rx,ry,rz,'joinery')
  // The approach connects to paving ending at z -65. Continue flush with
  // the last stone and leave the full foot corridor free through z -68.7.
  // Carry the full quay and its returns into the seabed. At low tide the
  // old footing at -2.997 left daylight under the last courses of stone.
  const crown=2.077, toe=-3.9
  batch.box(13,(crown+toe)/2,-68.65,38,crown-toe,9.30,0x4a454b)
  for(const [a,b] of [[-6,11],[19.9,32]]) {
    batch.box((a+b)/2,3.041,-68.65,b-a,1.982,9.3,0x403c45)
    // Resume after the old western and eastern faces. The quay has its
    // own stream so the fish market stays put when a joint is recut.
    seed=a<0 ? (low?-920890600:1852266968) : (low?-586189050:-1337745112)
    const stones=Math.ceil((b-a)/1.25), span=(b-a)/stones
    const seam=(i:number)=>a+span*i+(i===0||i===stones?0:.17*Math.sin(i*2.8+a))
    for(let i=0;i<stones;i++){
      const l=seam(i),r=seam(i+1),x=(l+r)/2
      const y=3.9+jitter(.009),depth=.88+jitter(.054)
      const tint=new Color(0xa09a92).multiplyScalar(.79+jitter(.17))
      const yaw=jitter(.026),tilt=jitter(.012)
      if(x>6&&x<24.5)coping(batch,l+.007,r-.007,y+.1535,depth,tilt,tint)
      else batch.box(x,y,-64.18,r-l-.014,.307,depth,tint,0,yaw,tilt,'lime')
    }
    // Overlapping flags across the market, with a narrow gutter and
    // contact darkening beneath the tables, baskets and foot of the wall.
    batch.box((a+b+(a<0?-.205:.205))/2,4.026,-68.74,b-a-.205,.031,8.97,0x524945)
    // Adjacent flags share the contact shadow along their common seam,
    // but each corner still has its own mineral variation.
    const shade=(x:number,z:number)=>{
      const spot=(u:number,v:number,w:number,d:number)=>Math.exp(-((x-u)**2/w+(z-v)**2/d))
      return .86-.59*spot(8.2,-66.54,2.9,.79)-.62*spot(22.1,-67.56,3.57,1.72)
        -.44*spot(-.87,-65.2,1.5,.64)-.45*spot(25.5,-65.7,1.65,.89)
        -.5*spot(.19,-68.8,3.9,.62)-.53*spot(29.38,-66.05,1.45,1.83)
        -.51*spot(26.4,-68.13,1.08,.72)-.4*spot(-2.26,-65.74,1.43,.76)
        -.41*spot(5.5,-67.09,.5,.41)-.45*spot(28.43,-69.92,1.04,1.13)
    }
    const adjust=(value:number)=>Math.max(.151,value+jitter(.064))
    const rows=low?12:18
    for(let j=0;j<rows;j++){
      const n=Math.round((b-a)/(low?1.36:.871))
      const depth=8.54/rows,z=marketFront-j*depth
      let l=a,near=shade(a,z),far=shade(a,z-depth)
      for(let i=0;i<n;i++){
        const r=i===n-1?b:a+(i+1+jitter(.28))*(b-a)/n
        const t=4.055+jitter(.004)
        const right=shade(r,z),back=shade(r,z-depth)
        const color=new Color(pick(stone)).multiplyScalar(.86+jitter(.15))
        const tint=[adjust(near),adjust(right),adjust(back),adjust(far)]
        if(a<0 ? r>7.15 : l<23.75) {
          // The coping owns the inward 22 cm. Leave a runnel below the flags.
          marketFlag(batch, Math.max(l,a<0?a:20.155), Math.min(r,a<0?10.745:b),
            z,depth,t,color,tint,i*7+j*19+(a<0?0:43))
        } else {
          batch.panel([l+.006,t,z-.006],[r-.006,t,z-.006],[r-.006,t,z-depth+.006],[l+.006,t,z-depth+.006],
            color,tint,'lime')
        }
        l=r
        near=right
        far=back
      }
    }
    flank(batch,a===-6)
  }
  tideWall(batch)
  seed=low?-1106299625:1470971989
  forecourt(batch,rand)
  stair(batch)
  // The landing and steps have their own generators. Resume the original
  // sequence for the remaining masonry and timberwork beyond the steps.
  seed=low?1125850036:-2044008313

  // Gas lamps on cast pedestals. A broad pool on the ground and a much
  // smaller warm spot at the globe keep the row legible from across the bay.
  function lamp(x:number,y:number,z:number,h:number) {
    pierLight(batch,x,y,z,h)
  }
  for(const x of [11.63,19.27]) {
    batch.markMetal(()=>lampFoot(batch,x))
    lamp(x,2.663,-68.426,1.64)
    stairRail(batch,x)
  }
  // Keep the landing cask with the stairs on Low. Mixing it with
  // the distant stores would broaden the opaque culling bounds.
  if(low)cask(batch)
  for(const [x,z] of [[-3.33,-63.96],[4.14,-64.35],[10.66,-64.21],[20.44,-64.23],[27.68,-64.07]])lamp(x,4.05,z,1.92)

  // Wet piles, mortised stringers and cross bracing. Mooring rope hangs
  // between alternate pairs, leaving room at the ladder and capstan.
  function jetty(x:number,w:number,z:number,count:number) {
    wood(x+w/2,deckY,(z+deckLip+deckBack)/2,w,deckHeight,z+deckLip-deckBack,pitch)
    const back=-64.13
    const span=z+.95-back
    const step=w/Math.ceil(w/(low?.55:.258))
    for(let i=step/2;i<w;i+=step){
      wood(x+i,3.962+jitter(.009),(back+z+.95)/2,step-.009,.158,span+jitter(.11),pick(timber))
    }
    wood(x+w/2,3.704,z+.76,w+.08,.312,.232,0x6b4f3e)
    wood(x+w/2,3.477,z+.74,w,.137,.195,0x503c36)
    const d=(w-.42)/count, ladder=x<0?0:x<20?2:1
    for(let i=0;i<=count;i++) {
      const u=x+.21+i*d, v=z+.855+jitter(.052)
      const top=4.26+rand()*.33
      bent(batch,u,v,top,pick(timber),jitter(.011),i===0||i===count,ladder===2&&i===1)
      if(i===count)continue
      bay(batch,u,d,z,i,ladder,pick(timber))
      if(i===ladder || (i%3===0&&x>20))continue
      const points=low?2:5
      const sag=(t:number)=>4.137+.57*(t-.5)**2+.045*Math.sin(u+t)
      const handrail=Array.from({length:points+1},(_,j):Point=>[u+d*j/points,sag(j/points),z+.927])
      lay(batch,handrail,.024,rope,low?3:5,0,0,false)
      if(i%2===(x<0?0:1)){
        // Six twists per set retain the yard's original timber sequence.
        const twists=low?[]:Array.from({length:6},()=>jitter(.18))
        gear(batch,u,d,z,x<0,i===count-1,twists)
      }
    }
    const ladderX=x+.21+d*(ladder+.47)
    // Continue the same timber picks so the next jetty and market retain
    // their established layout even on ladders with a longer tidal reach.
    tideLadder(batch,ladderX,z,[pick(timber),pick(timber)],Array.from({length:12},()=>pick(timber)))
  }
  for(const slip of slips)jetty(...slip)

  derrick(batch,()=>pick(timber))
  stores(batch,jitter,()=>pick(timber))
  if(!low)cask(batch)
  quayMarket(batch)
  quayDetail(batch)
}
