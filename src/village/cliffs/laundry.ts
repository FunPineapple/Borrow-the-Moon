import type { Batch, Point } from '../batch'
import { hang } from './laundryWind'

const {sin,cos,PI}=Math
// Fractions along the line, load at each peg, length and faded dye.
const wash=[
  ['trousers',.081,.186,.47,.875,0x74899b],
  ['linen',.244,.419,.42,.687,0xf7ecd4],
  ['towel',.478,.548,.207,.553,0xc88769],
  ['shirt',.635,.747,.355,.737,0x9cb8b1]
] as const

// Between point loads a clothesline under tension hangs almost straight.
// Include the weight of the line itself, then sample it at the actual pins.
function anchor(t:number):Point {
  let sag=.36*t*(1-t)
  for(const [,a,b,w] of wash) {
    sag+=w*(Math.min(a,t)*(1-Math.max(a,t))+Math.min(b,t)*(1-Math.max(b,t)))
  }
  return [1.96+5.42*t,7.22-sag,-76.01+.63*t-.045*sag]
}

/** Four pieces of damp laundry by the west gables. The shirt hangs from
 * its shoulders. The heavier waistband of the trousers rides on the rope. */
export function washing(b:Batch) {
  const low=b.low, hemp=0xb79569
  const pins=[0,...wash.flatMap(([,a,d])=>[a,d]),1]
  for(const t of [0,1]){
    const [x,y,z]=anchor(t)
    b.box(x,(y+4.118)*.5,z,.079,y-3.97,.083,0x87634a,0,0,0,'joinery')
    for(const offset of [-.012,.009]) {
      b.box(x,y+offset,z,.097,.017,.101,hemp,0,0,t?.043:-.034,'joinery')
    }
  }
  let prev=-1
  const sides=low?3:5
  for(const t of pins) {
    const [x,y,z]=anchor(t), ring:Point[]=[], gain:number[]=[]
    for(let j=0;j<sides;j++){
      const a=j*2*PI/sides
      ring.push([x,y+.009*cos(a),z+.009*sin(a)])
      gain.push(.91+.16*cos(a))
    }
    prev=b.ring(ring,prev,hemp,gain,t*5.65,.009)
    if(t>0&&t<1){
      // A short beech peg sits over the line, with the fabric under its jaw.
      const slant=.016*sin(t*69)
      b.panel([x-.013,y-.052,z+.019],[x+.013,y-.052,z+.019],
        [x+slant+.012,y+.056,z+.012],[x+slant-.012,y+.056,z+.012],
        0xbf955d,[.62,.8,1.13,1.02],'joinery')
      b.panel([x+.013,y-.052,z+.019],[x+.013,y-.052,z-.015],
        [x+slant+.012,y+.056,z-.01],[x+slant+.012,y+.056,z+.012],
        0x886348,[.54,.67,.78,.92],'joinery')
      if(!low)b.quad([x-.013,y-.052,z-.015],[x+.013,y-.052,z-.015],
        [x+slant+.012,y+.056,z-.01],[x+slant-.012,y+.056,z-.01],0x976b45,'joinery')
    }
  }

  for(const [kind,a,d,load,h,color] of wash) {
    const first=b.cursor('lime')
    const [x,y,z]=anchor(a),[r,s,t]=anchor(d)
    const legs=kind==='trousers', neck=kind==='shirt', towel=kind==='towel'
    const n=low?(towel?4:6):(towel?6:10)
    const rows=kind==='linen'?(low?[0,.333,.667,1]:[0,.2,.4,.6,.8,1]):
      low?[0,.31,.74,1]:[0,.078,.31,.65,.912,1]
    const gust=.13-.141*load,phase=13.68*a
    const fabric=(u:number,v:number,side:number):Point=>{
      if(neck&&v===.078&&(u===0||u===1)){
        const p=fabric(u,0,side),q=fabric(u,.31,side)
        return [p[0]+.078/.31*(q[0]-p[0]),p[1]+.078/.31*(q[1]-p[1]),p[2]+.078/.31*(q[2]-p[2])]
      }
      const hem=v*v, selvage=2*u-1
      const part=legs?Math.max(0,(v-.31)/.69):0
      const opening=part*(.062*side-.045*selvage)
      const collar=neck?.113*Math.max(0,1-4*Math.abs(u-.5))*(1-v)**5:0
      const sag=(neck?.021:.054)*sin(PI*u)*(1-.65*v)
      const fold=sin(u*(towel?8:13)+phase+.93*v)+.62*cos(19*u-2.6*v+phase)
      const gather=(1-.24*v)*sin(PI*u)
      const lift=gust*v*(.62+.38*v)+.027*hem*sin(5*u+phase)
      return [
        x+(r-x)*u+lift+opening+.019*sin(5*v+phase)*v*selvage,
        y+(s-y)*u-h*v-collar-sag+.023*hem*fold+.01*part*side,
        z+(t-z)*u-.096*v*gust/.1+.041*fold*(gather+.83*v)+.036*part*side
      ]
    }
    const shade=(u:number,v:number)=>.984+.124*sin(13*u+phase+.93*v)+.075*cos(19*u-2.6*v+phase)-.112*v
    for(let i=0;i<n;i++){
      const u=i/n,w=(i+1)/n,side=i<n/2?-1:1
      for(let j=1;j<rows.length;j++){
        const v=rows[j-1],q=rows[j]
        // Faded blue yarn in both warp and weft, darkest at the crossing.
        const check=i%2+(j+1)%2
        const hue=kind==='linen'?[color,0xd2d4c6,0xabbcbc][check]:
          !low&&v>.9&&towel?0xefd19a:!low&&q<.1&&legs?0x607382:color
        b.panel(fabric(u,v,side),fabric(u,q,side),fabric(w,q,side),fabric(w,v,side),
          hue,[shade(u,v),shade(u,q),shade(w,q),shade(w,v)],'lime')
      }
    }
    if(neck)for(const sign of [-1,1]) {
      // Slack sleeves hang from the shoulder and the first side seam.
      const u=sign===1?1:0
      const top=fabric(u,0,sign),seam=fabric(u,.31,sign)
      const sleeve=(f:number,edge:number):Point=>{
        const q=edge?seam:top
        return [q[0]+sign*((edge?.074:.267)*f+.041*sin(PI*f))+.062*f*f,
          q[1]-(edge?.334:.489)*f+.038*edge*sin(PI*f),q[2]+.04*sign*f-.068*f*f]
      }
      const pieces=low?2:4
      for(let i=0;i<pieces;i++){
        const v=i/pieces,w=(i+1)/pieces
        b.panel(sleeve(v,0),sleeve(v,1),sleeve(w,1),sleeve(w,0),
          i===pieces-1?0x7b9791:color,[1.06,.76,.72,.98],'lime')
      }
    }
    hang(b,first,x,y,z,(s-y)/(r-x),load)
  }
}
