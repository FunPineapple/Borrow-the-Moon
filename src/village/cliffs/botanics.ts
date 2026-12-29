import { Color } from 'three'
import type { Batch, Point } from '../batch'

const {cos,sin,PI}=Math, tau=2*PI
export const spiral=2.39996323

// Keep a plant's habit and its main flowering stems through a tier change.
// Each plant gets a separate stream from the paving, lamps and loose gear.
export function growth(seed:number) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
}

/** The tip hangs below the arch in older leaves. Let the whole blade
 * twist, keeping the central rib in the same place on both tiers. */
export function blade(b:Batch,base:Point,yaw:number,length:number,rise:number,arch:number,
                      width:number,roll:number,color:number,grass?:'marram'|'crocus') {
  const x=sin(yaw),z=cos(yaw),parts=b.low?(grass==='marram'?4:3):grass?6:5
  const fold=!b.low&&!grass, shade=new Color(color)
  let prevL:Point,prevR:Point,prevM:Point,gain=.29
  for(let j=0;j<=parts;j++){
    const t=j/parts,s=sin(PI*t), run=length*t*(1-.26*(1-t)), skew=roll*s*length*.14
    const w=width*(grass?1-.98*t**1.4:.035+.965*s**.78*(1.25-.46*t))
    const tilt=w*roll*(.31+t), vein=w*(.23+.16*s)
    const u=base[0]+x*run+z*skew, v=base[2]+z*run-x*skew
    const y=base[1]+rise*t+4*arch*t*(1-t)*(1+.47*roll*(1-2*t))
    const m:Point=[u,y,v],l:Point=[u-z*w,y-tilt-vein,v+x*w],r:Point=[u+z*w,y+tilt-vein,v-x*w]
    const g=.29+.76*t+.24*s
    if(j) {
      if(fold) {
        const tint=[gain*.77,gain*1.13,g*1.13,g*.77]
        b.panel(prevL!,prevM!,m,l,shade,tint,'joinery')
        b.panel(prevR!,prevM!,m,r,shade,tint,'joinery')
      } else b.panel(prevL!,prevR!,r,l,shade,[gain*.86,gain,g,g*.86],'joinery')
    }
    prevM=m;prevL=l;prevR=r;gain=g
  }
}

/** Join the curved scape to the flower's receptacle, even when a heavy
 * flower turns down. Rings share their normals along the bend. */
export function stalk(b:Batch,base:Point,tip:Point,w:number,bow:number,color:number) {
  const steps=b.low?2:4
  let previous=-1,left:Point,right:Point
  for(let j=0;j<=steps;j++){
    const t=j/steps, f=t*(.54+.46*t)
    const x=base[0]+(tip[0]-base[0])*f+.012*sin(PI*t)
    const y=base[1]+(tip[1]-base[1])*t+bow*t*(1-t)
    const z=base[2]+(tip[2]-base[2])*f
    const width=w*(1.22-.46*t), g=.32+.69*t
    if(b.low){
      const l:Point=[x-width,y,z+width*.37],r:Point=[x+width,y,z-width*.37]
      if(j)b.panel(left!,right!,r,l,color,[g-.34,g-.34,g,g],'joinery')
      left=l; right=r
    } else {
      previous=b.ring([[x,y,z+width],[x+width,y,z-.7*width],[x-width,y,z-.7*width]],
        previous,color,[g,g*.74,g*.91],t*(tip[1]-base[1]),width)
    }
  }
}

type Bloom='hellebore'|'primrose'|'crocus'

/** Shape the cup, petal shoulders and scalloped margin on a common
 * axis. The primrose has a nick in each petal, the crocus stands almost
 * closed. One shared ring around the throat avoids cracks between petals. */
export function blossom(b:Batch,kind:Bloom,base:Point,r:number,yaw:number,pitch:number,
                        phase:number,cup:number,color:number) {
  const ca=cos(yaw),sa=sin(yaw),ct=cos(pitch),st=sin(pitch)
  const head=(a:number,f:number,lift:number):Point=>{
    const u=r*f*cos(a),v=r*f*sin(a),w=r*lift
    return [base[0]+ca*u-sa*ct*v+sa*st*w,base[1]+st*v+ct*w,base[2]-sa*u-ca*ct*v+ca*st*w]
  }
  const tall=kind==='crocus', rose=kind==='hellebore', petals=tall?6:5
  const samples=b.low?4:rose?8:6, steps=b.low?1:rose?3:2
  const center=tall?.15:.195, gold=rose?0xddbd67:tall?0xfdb52f:0xe6a03b
  const tint=new Color(color),throat=tint.clone().lerp(new Color(rose?0xb9b87a:gold),.49)
  let previous=-1
  for(let j=0;j<=steps;j++) {
    const ring:Point[]=[], light:number[]=[],t=j/steps
    for(let i=0;i<petals*samples;i++){
      const u=i%samples/samples-.5, a=phase-tau*i/(petals*samples)
      const wave=sin(5*a+phase),rim=Math.abs(2*u)
      const flare=tall?1-.16*rim**2:1-.45*rim**4-(kind==='primrose'&&u===0?.107:0)
      const width=center+t*(flare*(1+.082*sin(3*a+.19)) - center)+.114*sin(PI*t)
      const rise=cup*(t*(1-(tall?.48:.28)*rim**4)+.09*wave*t)
      const lift=rise+.045*sin(PI*t)-.037*t*sin(11*a)
      ring.push(head(a,width,lift))
      light.push((.61+.48*t+.096*wave)*(1-.25*rim**3))
    }
    // Keep the fine grain in the direction of growth. Use the same light
    // relief as for thread, scaled to the diameter of this corolla.
    previous=b.ring(ring,previous,j?tint:throat,light,t*r*.32,r*.18)
  }

  const n=b.low?petals:petals*2
  const button=head(0,0,tall?.45:.202)
  for(let j=0;j<n;j++) {
    const a=phase-tau*j/n,e=phase-tau*(j+1)/n
    const edge=(u:number)=>head(u,center*1.34,-.032)
    b.tri(button,edge(e),edge(a),j%2?gold:0xc89840,'joinery')
    if(!b.low)b.tri(base,edge(a),edge(e),0x8c954d,'joinery')
    if(!b.low&&(rose||tall)) {
      const h=(tall?.94:.265)+.083*sin(13*a), d=tall?.14:.23
      b.panel(head(a,.082,.057),head(e,.08,.064),head(e,d,h),head(a,d,h+.038),
        gold,[.38,.41,1.21,1.32],'joinery')
      b.tri(head(a,d,h+.038),head(e,d,h),head((a+e)*.5,d+.042,h+.107),0xffdf87,'joinery')
    }
  }
}

/** Branchlets of heather or rosemary. Older wood lies low across the
 * soil, the young growth bends up towards the kitchen windows. */
export function sprays(b:Batch,heath:boolean) {
  const random=growth(heath?39581:47904),count=b.low?12:heath?22:17
  const soil=heath?.423:.386, scale=heath?.89:1.19
  for(let i=0;i<count;i++){
    const a=i*spiral+.34*random(),u=sin(a),v=cos(a)
    const t=Math.sqrt(random()),r=scale*(.075+.231*t),h=scale*(.627-.279*t+.096*random())
    const base:Point=[u*r*.38,soil,v*r*.38]
    const point=(f:number):Point=>[base[0]+u*r*.62*f+.034*f,soil+h*f,base[2]+v*r*.62*f]
    const tip=point(.967),wood=heath?0x7a6746:0x747743
    const leaf=heath?[0x68804a,0x729342,0x877949]:[0x789271,0x6a896d,0x89936e]
    const blush=[0xce7088,0xd382a3,0xb97580,0xbf5f82][i%4]
    b.panel([base[0]-.007,soil,base[2]],[base[0]+.007,soil,base[2]],
      [tip[0]+.003,tip[1],tip[2]],[tip[0]-.003,tip[1],tip[2]],wood,[.28,.26,.79,.89],'joinery')
    const nodes=b.low?11:20
    for(let j=0;j<nodes;j++) {
      const f=.051+.887*j/(nodes-1), bud=heath&&f>.5&&i%5!==1
      const angle=a+j*spiral,s=sin(angle),c=cos(angle),w=bud?.013:heath?.012:.016
      const length=scale*(bud?.02+.021*(1-f):(.116-.063*f)*(heath?.92:1))*(b.low?1.26:1)
      const gain=.37+.63*f+.14*sin(5*angle), side=w*(b.low?1.82:1)
      const [x,y,z]=point(f)
      const p:Point=[x+s*length,y+length*(.33+.64*f+.29*sin(4*angle)),z+c*length]
      const l:Point=[p[0]-side*c,p[1],p[2]+side*s],d:Point=[p[0]+side*c,p[1],p[2]-side*s]
      const hue=bud?blush:leaf[(i+j)%3]
      if(b.low) {
        // Long narrow leaves and rounder shoulders on the small bells.
        const top:Point=[p[0]+s*length*.42,p[1]+side*(bud?.63:1.12),p[2]+c*length*.42]
        b.panel([x,y,z],l,top,d,hue,[gain*.31,gain*.85,gain*1.13,gain*.67],'joinery')
        continue
      }
      b.panel([x-.22*side*c,y,z+.22*side*s],[x+.22*side*c,y,z-.22*side*s],d,l,
        hue,[gain*.48,gain*.5,gain,gain*1.18],'joinery')
      const top:Point=[p[0]+s*length*.22,p[1]+side*(bud?.47:.86),p[2]+c*length*.22]
      b.tri([x,y,z],l,top,hue,'joinery')
      b.tri([x,y,z],top,d,hue,'joinery')
      b.tri(top,l,d,bud?0xd88398:hue,'joinery')
    }
  }
}
