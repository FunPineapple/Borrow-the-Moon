import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Mesh, Uint8BufferAttribute,
  type Group, type MeshStandardMaterial,
} from 'three'
import { roadX } from '../layout'

export type StoneBatch = {
  positions: number[]
  colors: number[]
  indices: number[]
  wear?: number[]
}

// A fracture plane across part of each exposed tread. The ends are
// fractions of the stone's length, the elevations fractions of its rise.
// A negative setback means the lower face came away with the flake.
const breaks=[
  [.04,.48,.32,.71,.012], [.28,.93,.73,.41,-.016],
  [.01,.82,.68,.29,.017], [.18,.96,.28,.74,-.021],
  [.19,.92,.71,.27,-.027],
]

/** Keep the full precision positions and the area-weighted normal sum.
 * Only quantize unit directions once the last bevel has contributed. */
export function packStoneNormals(geometry:BufferGeometry) {
  const normals=geometry.getAttribute('normal').array
  const packed=new Int16Array(normals.length)
  for(let i=0;i<packed.length;i++)packed[i]=Math.round(normals[i]*32767)
  geometry.setAttribute('normal',new BufferAttribute(packed,3,true))
}

/**
 * One bedded block. A broken upper arris steps back from the face at
 * different rates. Isolated pieces of that arris have flaked away in a
 * larger shell-shaped chip. Keep each station on the same spoke so all
 * these cuts still form a closed solid, even on a steeply sheared tread.
 */
export function ashlar(batch: StoneBatch, low: boolean, x: number, y: number, z: number,
    w: number, h: number, d: number, tint: number, seed: number, cap: boolean,
    drift?: (z: number) => number) {
  const {positions, colors, indices, wear}=batch
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const identity=Math.floor(256*rand())
  const paint=new Color(tint)
  const u=w*.5, v=d*.5, b=h*.5
  const scale=Math.min(1, h/.17, w/.29, d/.29)
  const edge=scale*(.018+.011*rand())
  const lead=rand()*4, heel=rand()*4
  const tiltX=(rand()-.5)*.008, tiltZ=(rand()-.5)*.009
  const spacing=cap ? (low ? .10 : .049) : drift ? (low ? .164 : .119) : (low ? .263 : .146)
  // The path across the court is polished by boots and loses fewer
  // large flakes than the coping exposed to wave action.
  const polish=cap && drift ? .68 : 1
  const shoulders=Array.from({length:4},(_,j)=>{
    const clip=scale*((drift?.032:.017)+.049*rand())
    if(!drift||!cap||w>.68)return clip
    // One cheek has had more traffic than the other. The resulting
    // quarter-rounds vary between neighbours and across the flight.
    return clip+.013+.046*(.5+.5*Math.cos(identity*.83+j*2.13))
  })
  const step=(t:number, size:number)=>{
    const r=Math.abs(t-size)
    return Math.max(0,1-3.4*Math.min(r,4-r))**1.32
  }
  function vertex(px:number, py:number, pz:number, shade:number, cut:number){
    const z0=z+pz
    positions.push(x+px+(drift?drift(z0):0), y+py+tiltX*(px/u)+tiltZ*(pz/v),z0)
    colors.push(shade*paint.r,shade*paint.g,shade*paint.b)
    wear?.push(identity,Math.round(255*cut),0)
  }
  const base=positions.length/3
  vertex(0,-b,0,.46,0)
  vertex(0,b-(cap ? .002 : 0),0,1,0)
  // Work around the bed, keeping clear of the very end of each face.
  // Two unequal clips on either side of each corner expose its broken tip.
  const middle=!!drift || (!low || (!cap && y>-.39)) && h>.11
  const split=!!drift && !low && !cap
  const rings=6+Number(middle)+Number(cap)+Number(split)
  // The projecting corner of the last tread and one of the older
  // headers below it have shed a deeper shell along a dipping plane.
  const terminal=cap && w>.68
  const header=!!drift && !cap && y>.31 && y<.59 && x-roadX(z)>2
  const exposed=z> -10?1:-1
  const flight=cap&&drift
  const dress=flight?breaks[Math.max(0,Math.min(4,Math.round((x-roadX(z)-.325)/.45)))]:undefined
  const returns:Array<[number,number,number,number,number]>=[], inserts:number[]=[]
  let count=0
  for(let side=0;side<4;side++){
    const len=side%2?d:w
    const radius=side%2?u:v
    const steps=Math.max(2,Math.round(len/spacing))
    const first=shoulders[side]
    const span=len-first-shoulders[(side+1)%4]
    // A short pair of chisel marks interrupts a longer, dipping seam.
    // Concentrate the spokes on either side of a break. This makes its
    // recess visible in profile rather than painting a line on the face.
    const notch=1+Math.floor((steps-1)*(.5+.46*Math.sin(identity+side*2.49)))
    const cleft=!!drift && steps>=4 && (side%2===0 || cap)
    for(let i=drift&&(!low||side===(exposed>0?2:1)) ? -1 : 0;i<=steps;i++){
      const corner=i<0
      const lip=cleft && i===notch
      const t=i<=0 ? 0 : i===steps ? 1 :
        cleft && Math.abs(i-notch)<=1 ? (notch+.36*(i-notch))/steps : (i+.56*(rand()-.5))/steps
      const run=corner ? (.273+.063*Math.sin(2*identity+side))*first : first+t*span
      const turn=corner ? run : 0
      const px=side===0?run-u:side===1?u-turn:side===2?u-run:-u+turn
      const pz=side===0?-v+turn:side===1?run-v:side===2?v-turn:v-run
      const chip=step(side+t,lead)+.72*step(side+t,heel)
      const nick=rand()**6*polish
      const crown=Math.min(.39*radius,edge*(.58+.72*rand())+.038*scale*chip*polish+.013*scale*nick)
      const seat=edge*(.52+rand())
      const joint=(i<=0||i===steps)
      const score=((rand()-.5)*.012+(joint ? .003 : 0))*scale
      const gouge=Math.min(b*.64,crown*(.77+.45*rand())+.018*scale*nick)*polish
      const pitch=(rand()-.53)*.009*scale*polish
      const warmth=.9+.19*rand()
      const reach=drift ? Math.hypot(px,pz) : radius
      let depth=1
      let point=0
      function station(recess:number,level:number,shade:number,cut:number) {
        const ratio=1-depth*recess/reach
        vertex((px+point*Math.sign(px))*ratio,level,(pz+point*exposed)*ratio,shade*warmth,cut)
      }
      // At the landing a recessed lower bed supports the exposed blocks.
      // Keep each rise monotone on its own spoke, including a flaked tip.
      if(drift) {
        const distance=(u-px)*.85+(v-exposed*pz)*1.28
        const broken=terminal ? Math.min(1,Math.max(0,(.208-distance)/.148)) :
          header ? Math.min(1,Math.max(0,(.236-distance)/.174)) : 0
        const rough=.55+.45*Math.sin(37*px-12*pz+identity)
        const loss=broken*(.80+.20*rough)
        const fault=lip ? .46+.54*rand() : 0
        const shell=Math.min(1,.64*chip+.66*nick+.60*fault)
        const shoulder=Math.min(.31*b,.014+.022*rand()+.026*shell)
        // The outer step has lost a crescent of stone back from
        // its lip. Fade the hollow before the flat bearing of the boot.
        const face=cap?Math.max(0,1-(v-exposed*pz)/.152):0
        const along=(px+u)/w
        const bite=terminal ? face*Math.max(0,1-((along-.34)/.154)**2)**1.5 : 0
        const sideWear=cap&&!terminal ? face*(.5+.5*Math.sin(4.6*along+identity)) : 0
        const ridge=cap?.5+.5*Math.sin(32*px+13*pz+identity+.82*rough):0
        const spall=Math.min(1,bite+.71*sideWear+.37*ridge*nick)
        const easing=cap?.52+.48*ridge:1
        const top=Math.min(.68*b,(.023+.54*gouge)*easing+
          .037*shell*polish+.074*loss+.069*spall)
        const edge=(side%2 ? .003 : .006)
        const splitFace=edge*(rand()*1.65-1)+.012*shell+.018*fault
        const scar=.014*nick+.005*(joint?1:0)+.008*loss+.011*spall
        const seam=.024*shell+.013*chip+.045*loss+.039*spall
        const grain=1.03+.15*rand()
        const mouth=cap&&!terminal?.021*face*(.4+.6*rough)*Math.abs(2*along-1):0
        // The last tread is wider. Boots land near its leading edge.
        // With coarse spokes keep that inside bearing continuous by
        // narrowing the whole bevel, including the polished inner lip.
        const bearing=.061+.88*crown+seam+mouth
        if(low&&terminal&&px<0&&Math.abs(pz)<.31)depth=Math.min(1,.063/bearing)
        // A dipping plane has taken the exposed toe of the fourth stone.
        // Intersect it with the spoke at the face, carry the lip back to
        // that cut, then stop before the original bearing of the boot.
        const front=.005+scar+.21*seam+mouth
        const edgeDrop=z===-7&&dress===breaks[3] ? .26-.87*(u+px)-2*(v-pz):0
        const slope=Math.max(.1,(2*pz-.87*px)/reach)
        const cleave=Math.min(1.10*b,edgeDrop-slope*front)
        const fall=Math.max(top,cleave)
        const cut=Math.min(1,(fall-top)/.041)
        const runout=Math.max(0,Math.min(bearing-.009,edgeDrop/slope)-front)
        const rise=2*b-fall-shoulder-.011
        station(.012+seat+.008*nick+mouth,-b+.002*rand(),.36,.64)
        // Leave more sound stone at the corner below the broken lip.
        // The plate and old flake tips above retain their measured cuts.
        if(dress&&corner&&face>.45)point=turn*.48
        station(.003+.008*nick+.007*fault+mouth,-b+shoulder,.93-.19*shell,.94)
        const mid=-b+shoulder+rise*(.34+.17*rand())
        if(dress&&side===(exposed>0?2:0)&&!corner){
          const [start,end,from,to,set]=dress
          const s=exposed>0?along:1-along
          const f=Math.max(0,Math.min(1,(s-start)/(end-start)))
          const width=Math.min(1,4*f,4*(1-f))
          const line=2*b*(from+(to-from)*f)-shoulder
          const level=-b+shoulder+Math.max(.17*rise,Math.min(.74*rise,line))
          const bias=(.72+.28*rough)*width
          const faceCut=.002+.004*rough+.006*fault+.003*nick
          const upper=Math.max(0,set)*bias,lower=Math.max(0,-set)*bias
          const under=set<0?.79:1.08
          station(faceCut+lower,level,1.02+(under-1)*bias-.21*fault,.23+.31*fault)
          if(width>.04){
            const extra=Math.min(.13*rise,.008+.011*rough)
            const q=1-depth*(faceCut+upper)/reach
            const shade=(1.02+(set<0?.13:-.09)*bias-.16*fault)*warmth
            returns[count]=[px*q,level+extra,pz*q,shade,.41+.31*bias]
          }
        }else station(splitFace+.62*mouth,mid,grain-.46*fault-.13*nick,.12+.53*fault)
        if(split)station(splitFace*.36+.011*nick+.009*fault,mid+rise*(.17+.11*rand()),
          1.12-.28*fault,.26+.52*nick)
        point*=.46
        station(.002+scar+.005*fault+.71*mouth,b-fall-.011,1.03-.32*shell-.24*loss,.38)
        point=0
        station(front,b-fall,1.17-.33*nick+.21*loss,.86)
        const bevel=cap?.39+.17*ridge:.41
        const dip=Math.min(Math.max(0,bevel*top+pitch-.002),.026*loss+.006*shell+.025*spall)
        const facet=cap?.94+.32*ridge+.12*rough:1.32
        const faceInset=(.011+.26*crown)*easing+(.48+.12*ridge)*seam+mouth
        const lipInset=(.017+.81*crown)*easing+seam+mouth
        station(faceInset+cut*(front+runout*(1-bevel)-faceInset),b-bevel*fall,
          Math.max(1.58*loss,facet-.19*shell+loss*(.26+.48*rough)+.18*spall),1)
        station(lipInset+cut*(front+runout-lipInset),b+pitch-dip,
          1.04-.12*shell+.27*loss+.07*ridge,.68)
        if(cap)station(Math.min(.79*reach,bearing),b+pitch*.53-.17*dip,1,.14)
        count++
        continue
      }
      // Dark mortar bed, exposed split face, chisel cut, inset lip.
      station(score+seat,-b+.002*rand(),.33,.75)
      const loss=Math.min(1,.61*chip+.75*nick)
      station(score+.011*loss,-b+seat,joint ? .69 : .81,.88)
      if(middle) {
        // The low wall receives a shoulder without advancing its original
        // setting-out stream. The fitted coping and jamb remain in place.
        const grain=low ? .42+.38*nick : rand()
        const lift=low ? .5+.29*Math.sin(side+t+identity) : rand()
        station(.5*score-.003*grain+.012*loss,b*(lift-.5)*.33,
          (joint ? .86 : 1.02)-.25*loss,.1+.36*loss)
      }
      const flake=crown*nick*.20
      station(score+.005*loss,b-gouge-.014*scale,joint ? .73 : .92,.35)
      station(score+flake+.003*loss,b-gouge,1.01-.43*nick,.83)
      station(score+.46*crown+.42*flake,b-gouge*(.22+.20*rand()),1.18-.43*nick,1)
      station(score+crown,b+pitch,.94-.26*nick,.58)
      if(cap) station(Math.min(.78*radius,score+crown+.029+.028*rand()),b+pitch*.53,1,.14)
      count++
    }
  }
  // Taper the inclined cleave into the intact face at either end,
  // without adding a loop around the hidden back or splitting normals.
  for(let i=0;i<returns.length;i++)if(returns[i]){
    inserts[i]=positions.length/3
    vertex(...returns[i])
  }
  for(let i=0;i<count;i++){
    const a=base+2+i*rings, c=base+2+(i+1)%count*rings
    indices.push(base,a,c, base+1,c+rings-1,a+rings-1)
    for(let j=1;j<rings;j++){
      if(j===3&&inserts.length){
        const p=inserts[i],q=inserts[(i+1)%count]
        if(p&&q)indices.push(a+2,p,q,q,c+2,a+2, p,a+3,c+3,c+3,q,p)
        else if(p)indices.push(a+2,p,c+2,p,a+3,c+3,c+3,c+2,p)
        else if(q)indices.push(a+2,a+3,q,q,c+2,a+2,a+3,c+3,q)
        else indices.push(a+2,a+3,c+3,c+3,c+2,a+2)
      }else indices.push(a+j-1,a+j,c+j, c+j,c+j-1,a+j-1)
    }
  }
}

export class CourtStones implements StoneBatch {
  readonly positions:number[]=[]
  readonly colors:number[]=[]
  readonly indices:number[]=[]
  readonly wear:number[]=[]
  private readonly box=new BoxGeometry()

  /** A dark grouted core spans the whole course behind the dressed faces.
   * The same square cut makes the thin drip slate below the crown. */
  core(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,slate=false){
    const offset=this.positions.length/3
    const p=this.box.attributes.position
    const color=new Color(tint)
    for(let i=0;i<p.count;i++){
      this.positions.push(x+w*p.getX(i),y+h*p.getY(i),z+d*p.getZ(i))
      this.colors.push(color.r,color.g,color.b)
      this.wear.push(0,0,slate?0:255)
    }
    for(const index of this.box.index!.array)this.indices.push(offset+index)
  }

  finish(group:Group,name:string,material:MeshStandardMaterial){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.positions,3))
    // Preserve the narrow differences between neighbouring grey stones
    // in linear light while keeping six bytes of colour per vertex.
    const rgb=new Uint16Array(this.colors.length)
    for(let i=0;i<rgb.length;i++)rgb[i]=Math.round(Math.min(1,this.colors[i])*65535)
    g.setAttribute('color',new BufferAttribute(rgb,3,true))
    g.setAttribute('ashlar',new Uint8BufferAttribute(this.wear,3,true))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    packStoneNormals(g)
    const mesh=new Mesh(g,material)
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=true
    group.add(mesh)
  }
}
