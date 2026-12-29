import { MathUtils } from 'three'
import { coastWidth, coastHeight } from './fields'

// Shared by the shelf, surface and CPU contact instances.
const limit=-.849, lip=.020
const landing={x:6.45,z:-26.85,width:3,span:3.24,shoulder:.84}

/** First centimetres over a saddle transmit little wave energy. Keep
 * this ramp below the paved crossing and the independent court. */
export const transmission=/*glsl*/`
  vec2 shoreHeights(sampler2D chart,vec2 xz) {
    vec2 p=(xz+vec2(14.,74.))/vec2(48.,84.);
    vec2 k=abs(p-.5);
    vec2 bed=textureLod(chart,p,.0).rg*5.-2.8;
    return mix(bed,vec2(-4.),smoothstep(.46,.5,max(k.x,k.y)));
  }
  float waveAccess(float stage,float sill) {
    return max(smoothstep(-.39,-.11,stage),smoothstep(.014,.24,stage-sill));
  }
  // Only the last nine centimetres can be held on the strand. The
  // skin stops just below the lip, then the returning tide takes over
  // with a continuous slope. Open coasts have no high spill threshold.
  float lastWater(float stage,float sill,vec2 xz) {
    float pond=min(${limit},sill-${lip});
    float seam=max(.0,${lip}-abs(pond-stage));
    float retained=max(stage,pond)+${.25/lip}*seam*seam;
    // The deep haul channel below the landing supports the transom.
    // Keep that entire pocket on hydraulic depth, even with an empty
    // berth. Both transitions lie on the surrounding shoulders.
    vec2 bank=abs(xz-vec2(${landing.x},${landing.z}))-vec2(${landing.width.toFixed(1)},${landing.span});
    return mix(stage,retained,smoothstep(.0,${landing.shoulder},max(bank.x,bank.y)));
  }
`

// Match linear filtering at the centre of a contact or drifting foam.
export function shoreSill(chart:Uint8Array,x:number,z:number) {
  const u=(x+14)/48,v=(z+74)/84
  if(u<=0 || u>=1 || v<=0 || v>=1)return -4
  const px=MathUtils.clamp(u*coastWidth-.5,0,coastWidth-1)
  const pz=MathUtils.clamp(v*coastHeight-.5,0,coastHeight-1)
  const i=Math.min(coastWidth-2,Math.floor(px)), j=Math.min(coastHeight-2,Math.floor(pz))
  const a=2*(j*coastWidth+i)+1,b=a+2*coastWidth
  const top=MathUtils.lerp(chart[a],chart[a+2],px-i)
  const bottom=MathUtils.lerp(chart[b],chart[b+2],px-i)
  const y=MathUtils.lerp(top,bottom,pz-j)/51-2.8
  return MathUtils.lerp(y,-4,MathUtils.smoothstep(Math.max(Math.abs(u-.5),Math.abs(v-.5)),.46,.5))
}

export function waveAccess(chart:Uint8Array,x:number,z:number,stage:number) {
  return stage>=-.11?1:waveGain(stage,shoreSill(chart,x,z))
}

export function waveGain(stage:number,sill:number) {
  return Math.max(MathUtils.smoothstep(stage,-.39,-.11),MathUtils.smoothstep(stage-sill,.014,.24))
}

export function lastWater(stage:number,sill:number,x:number,z:number) {
  const pond=Math.min(limit,sill-lip)
  const seam=Math.max(0,lip-Math.abs(pond-stage))
  const retained=Math.max(stage,pond)+.25/lip*seam*seam
  const bank=Math.max(Math.abs(x-landing.x)-landing.width,Math.abs(z-landing.z)-landing.span)
  return MathUtils.lerp(stage,retained,MathUtils.smoothstep(bank,0,landing.shoulder))
}
