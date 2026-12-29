/** The granite bed runs under these terraces and is meshed in cliffs/index.
 * Keeping the arcades apart from the rock lets the latter retain smooth
 * weathered normals and continuous salt staining across nominal joints. */
import { Batch } from './batch'
import { market } from './cliffs/market'
import { pierLight } from './cliffs/lamps'
export { waterfront } from './cliffs/waterfront'

export function headland(batch: Batch) {
  batch.push(0,0,-9,0)
  batch.scale(1.1,1,1)
  let s = 137
  const rand = () => ((s = Math.imul(1664525, s) + 1013904223 | 0) >>> 0) / 4294967296
  const pick = (p: number[]) => p[Math.floor(p.length*rand())]
  const granite = [0x686773,0x726d74,0x878692,0x4e4d59,0x787583,0x696372]
  // The levels of the village are walkable terraces cut into the hillside.
  const terrace = (x:number,z:number,w:number,d:number,y:number) => {
    // The top of the core lies 34 mm below the projecting cap.
    batch.box(x,y*.5-1.534,z,w,y+3,d,0x686171,0,0,0,'stone',2,true,1<<4)
    batch.box(x,y-.09,z,w+.17,.18,d+.09,0x5c5660)
    for(let i=0;i<w;i+=1.28) {
      batch.box(x-w*.5+i+.62,y-.3,z+d*.5,1.24,.51,.15,pick(granite),0,.02*rand())
    }
  }
  terrace(12,-71.10,35,14.16,4.05)
  terrace(14,-78,31,8.6,6.19)
  terrace(17,-85,25,7,7.14)
  terrace(28.1,-82,13.4,7.2,8)
  terrace(30.45,-74.66,8.5,6.8,6.61)
  terrace(36.05,-79.55,4.95,7.15,8.45)
  batch.cyl(44,13.47,-80,2.18,2.63,1.10,0x807876,15)
  batch.pop()
  market(batch)
  // The lane narrows and climbs beside the last cottage on its way to
  // the beacon. A second, shorter stair reaches the upper row.
  function stair(x:number,z:number,from:number,to:number,n:number,width:number,upperLanding=false) {
    for(let j=0;j<n;j++){
      const y=from+(j+1)*(to-from)/n
      // Even the widest tread at maximum yaw covers the core. In the
      // tread frame its rear corner reaches .175 + .91*.0165 < .1955.
      batch.box(x,(y+from-2)*.5,z-j*.34,width,y-from+1.965,.35,0x484048,0,0,0,'stone',2,true,1<<4)
      batch.box(x,y-.092,z-j*.34,width+.05,.184,.391,pick(granite),0,(rand()-.5)*.033)
      batch.box(x+width*.5,y+.11,z-j*.34,.21,.25,.33,0x897b70)
      if(!(j%4))batch.cyl(x+width*.5,y+.565,z-j*.34,.035,.05,.786,0x2b2424,5)
    }
    const span=(n-1)*.34,rise=(to-from)*(n-1)/n
    batch.box(x+width*.5,to+.944-rise*.5,z-span*.5,.074,.077,
      Math.hypot(span,rise)+.21,0x654538,Math.atan2(rise,span))
    const u=x+width*.5,v=z-span
    pierLight(batch,u,to,v,2.02,upperLanding)
  }
  stair(31.73,-75.28,4.05,6.61,16,1.82)
  stair(37.50,-80.98,6.61,8.45,11,1.44,true)
}
