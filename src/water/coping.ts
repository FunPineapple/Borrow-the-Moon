import type { BufferGeometry } from 'three'
import type { Context } from '../api'
import { COURT, roadWidth, roadX } from '../layout'
import { courtCaps, type CourtCap } from '../street/courtCaps'

// The two continuous crowns share the same setting-out on both tiers.
// Interpolate between the measured shoulders across a joint. The mortar
// below it can get wet, but the groove is too narrow to supply a sheet.
function crest(caps:CourtCap[],start:number,z:number) {
  let last=caps[start].farY, at=caps[start].z-caps[start].halfLength+.04
  for(let k=start;k<start+7;k++){
    const c=caps[k], run=c.halfLength-.04
    const s=z-c.z
    if(s< -run){
      const f=k===start?0:(z-at)/(c.z-run-at)
      return last+(c.farY-last)*f
    }
    if(s<=run)return c.y+((s<0?c.farY:c.nearY)-c.y)*Math.abs(s)/run
    last=c.nearY
    at=c.z+run
  }
  return last
}

// Position Y is unused by the displaced water grid. Store the height of
// the crossing here, extending the same profile across both approaches.
// The depth buffer still locates individual chips on the submerged face.
export function seatCoping(ctx:Context,geometry:BufferGeometry) {
  const caps=courtCaps.get(ctx)
  if(caps?.length!==14)return
  const p=geometry.getAttribute('position')
  const {left,right,far,near}=COURT, margin=1.25
  const end=roadX(far)-roadWidth(far)*.5
  const start=roadX(near)+2.65
  for(let i=0;i<p.count;i++){
    const z=p.getZ(i)
    if(z<far-margin||z>near+margin)continue
    const x=p.getX(i)
    const west=Math.abs(x-left), east=Math.max(Math.abs(x-right),z-near+.20)
    const side=Math.min(west,east)
    const corner=Math.max(0,x-end,left+.18-x,Math.abs(z-far))
    const jamb=Math.max(0,x-4.77,start-x,Math.abs(z-near))
    if(Math.min(side,corner,jamb)>margin)continue
    // The far return has two headers, surveyed across the width of
    // each on both tiers. Bridge their 9 mm joint at x=1.245 m. Keep
    // the last long cap over the corner where it overlaps the first.
    let y:number
    if(corner<side && x>left+.25){
      y=1.353+.008*Math.max(0,Math.min(1,(x-1.20)/.09))
    }else if(jamb<side){
      // The single near header sits beneath the left gate cheek.
      // The blade is separate and carries its own moving crest.
      y=1.3603
    }else y=crest(caps,west<east?0:7,z)
    p.setY(i,y)
  }
  p.needsUpdate=true
}
