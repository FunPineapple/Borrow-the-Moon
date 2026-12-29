import { MathUtils } from 'three'
import { REFUGES, refugeHalf, roadX, roadY } from '../layout'
import type { Step } from './gait'

const { abs, cos, sin }=Math
const { smoothstep }=MathUtils
const flights=REFUGES.map(z=>{
  const half=refugeHalf(z)
  const x=(roadX(z-half)+roadX(z+half))*.5
  const skew=(roadX(z+half)-roadX(z-half))/(2*half)
  const start=roadY(z), rise=1.69-start
  const cleated=z===-26 || z===-41 || z===-51
  const count=z>=-13 ? 4 : z===-16 ? 8 : z===-46 ? 11 :
    Math.ceil(rise/(z===-21||z===-41||z===-56 ? .153 : .18))
  return {z,half,x,skew,start,grade:rise/1.8,cleated,stone:z>=-16 || z===-46,tread:1.8/count}
})

// Sample the rounded rubber welt from figure.ts, including the upturned toe.
const welt=Array.from({length:20},(_,i)=>{
  const angle=i*Math.PI/10
  const curve=(v:number)=>Math.sign(v)*abs(v)**.63
  const z=.14*curve(cos(angle))-.057
  return {x:.076*curve(sin(angle)),y:-.079+.11*Math.max(0,-z-.16),z}
})

// The tide follows a continuous ramp. Feet meet the tread noses and
// cleats above it, including the higher corner of a boot on a skew flight.
export function stairSupport(foot:Step['soles'][number],side:number,oldHeight:number,dt:number,lift:number) {
  const {p}=foot, swing=.61*lift
  // The highest tread plus the welt and 2 mm clearance is 1.771 m.
  // Bound the tilt by |sin(a)| <= |a|. Still honour the descent limit.
  if (p.y>=1.771+.076*abs(foot.roll)+.197*abs(foot.pitch)+swing
      && (dt<=0 || p.y>=oldHeight-4.9*dt)) return
  for(let i=0;i<flights.length;i++){
    const {z,half,x,skew,start,grade,cleated,stone,tread}=flights[i]
    if(abs(p.z-z)>half+.23)continue
    const lane=p.x-x-skew*(p.z-z)
    if(lane<-.29 || lane>2.29)return
    const yaw=foot.yaw-side*.055
    const sy=sin(yaw),cy=cos(yaw),sp=sin(foot.pitch),cp=cos(foot.pitch),sr=sin(foot.roll),cr=cos(foot.roll)
    let support=p.y
    for(let j=0;j<welt.length;j++){
      const v=welt[j]
      const X=cr*v.x-sr*v.y,Y=sr*v.x+cr*v.y
      const dy=cp*Y-sp*v.z, Z=sp*Y+cp*v.z
      const dz=p.z-z+cy*Z-sy*X
      if(abs(dz)>half+.01)continue
      const along=p.x+cy*X+sy*Z-(stone ? roadX(z+dz) : x+skew*dz)-.1
      if(along<-.05)continue
      const center=(Math.floor(along/tread)+.5)*tread
      let top=1.69
      if(along<(z>=-13 ? 1.80 : 1.742)){
        if(cleated){
          top=start+grade*along+.046*(1-smoothstep(abs(center-along),.035,.061))
        } else {
          // Roll onto the raised edge during approach, before the centre
          // of the sole passes it. The granite at the cord is partly raked.
          const front=center+.5*tread-along
          const next=center+tread*(1-smoothstep(front,stone ? -.006 : .010,stone ? .013 : .034))
          top=start+grade*(z===-46 ? .48*next+.52*along : next)
        }
      }
      // Keep the swinging foot clear of the steps between plants.
      support=Math.max(support,Math.min(top,1.69)-dy+.001+swing)
    }
    // Limit the extra rise during a fast lateral turn. Preserve the
    // original swing and measure total lift above the hydraulic bed.
    if(dt>0) support=Math.max(p.y,MathUtils.clamp(support,oldHeight-4.9*dt,oldHeight+5.4*dt))
    foot.air+=support-p.y
    p.y=support
    return
  }
}
