import type { Context } from '../api'
import type { StoneBatch } from './ashlar'

/** Left coping then right coping, each from the island towards the quay.
 * Dimensions are the nominal stone before chipping. Sample the actual
 * crown 40 mm in from each end and on the centre of the stone. */
export type CourtCap = {
  x:number; z:number; halfWidth:number; halfLength:number
  farY:number; y:number; nearY:number
}
export const courtCaps=new WeakMap<Context,CourtCap[]>()

// Only project the triangles of the last block. Keep the three heights
// for the water pass without retaining the masonry construction buffers.
export function measureCap({positions:p,indices}:StoneBatch, start:number,
  x:number,z:number,halfWidth:number,halfLength:number):CourtCap {
  const height=(at:number)=>{
    let top=-Infinity
    for(let k=start;k<indices.length;k+=3){
      const a=indices[k]*3,b=indices[k+1]*3,c=indices[k+2]*3
      const X=x-p[a],Z=at-p[a+2]
      const bx=p[b]-p[a],bz=p[b+2]-p[a+2],cx=p[c]-p[a],cz=p[c+2]-p[a+2]
      const det=bz*cx-bx*cz
      if(det<=0)continue
      const u=Z*cx-X*cz,v=bz*X-bx*Z
      if(u<0||v<0||u+v>det)continue
      top=Math.max(top,p[a+1]+(u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]))/det)
    }
    return top
  }
  const offset=halfLength-.04
  return {x,z,halfWidth,halfLength,farY:height(z-offset),y:height(z),nearY:height(z+offset)}
}
