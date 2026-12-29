import type { Mesh, Scene } from 'three'
import { bed as grade, roadWidth, roadX, roadY } from '../layout'
import { CUTS, DZ, NX, NZ, Z0 } from './runlet'

export interface ApronSurvey {
  bed:Float32Array
  west:Float32Array
  east:Float32Array
}

// The row centred on z=-5 runs along a mortar joint. Include both
// neighbouring stone shoulders in its storage volume.
const floorCuts=5
const start=Z0-DZ*.5

function sections(cuts:number) {
  const dz=DZ/cuts, n=NZ*cuts
  const x=new Float64Array(n), half=new Float64Array(n)
  for(let i=0;i<n;i++){
    const z=start+(i+.5)*dz
    x[i]=roadX(z)
    half[i]=roadWidth(z)*.5
  }
  return {dz,n,x,half}
}

// Clip a transverse triangle slice to the dressed lip. At a joint the
// backing is the highest unbroken obstruction between sea and gutter.
function lip(out:Float32Array,i:number,edge:number,side:number,
    left:number,right:number,y:number,slope:number) {
  const lo=Math.max(left,edge-(side>0 ? .27 : .04))
  const hi=Math.min(right,edge+(side>0 ? .04 : .27))
  if(lo<=hi)out[i]=Math.max(out[i],y+((slope>0?hi:lo)-left)*slope)
}

// Read the two static world-space meshes once, before the first tide.
// Each fine cut supplies only its own width of flow, so a missing corner
// never opens a whole row. All arrays are ordered toward increasing z.
export function surveyApron(scene:Scene):ApronSurvey {
  const edges=sections(CUTS), floor=sections(floorCuts)
  const west=new Float32Array(edges.n), east=new Float32Array(edges.n)
  const heights=new Float32Array(floor.n*NX)
  for(const name of ['Harbor setts','Storm refuges • court headers and tide piers']){
    const mesh=scene.getObjectByName(name) as Mesh|undefined
    if(!mesh?.geometry?.index)continue
    const g=mesh.geometry, ix=g.index!.array, p=g.attributes.position.array
    const stone=name==='Harbor setts'?g.attributes.masonry?.array:undefined
    for(let k=0;k<ix.length;k+=3){
      // Exclude vertical retaining courses and wrack on the paved mesh.
      const family=stone?.[4*ix[k]+2]
      if(family===115||family===230)continue
      const a=ix[k]*3,b=ix[k+1]*3,c=ix[k+2]*3
      const az=p[a+2],bz=p[b+2],cz=p[c+2]
      const low=Math.min(az,bz,cz), high=Math.max(az,bz,cz)
      if(high<=start||low>=start+NZ*DZ)continue
      const ax=p[a],bx=p[b],cx=p[c]
      if((bz-az)*(cx-ax)<=(bx-ax)*(cz-az))continue
      const ay=p[a+1],by=p[b+1],cy=p[c+1]
      for(let pass=0;pass<2;pass++){
        const rows=pass?floor:edges
        const first=Math.max(0,Math.ceil((low-start)/rows.dz-.5))
        const end=Math.min(rows.n,Math.ceil((high-start)/rows.dz-.5))
        for(let i=first;i<end;i++){
          // A half-open section intersects exactly two triangle edges.
          const z=start+(i+.5)*rows.dz
          const ab=(az<=z)!==(bz<=z), bc=(bz<=z)!==(cz<=z)
          const t=(z-az)/((ab?bz:cz)-az), u=(z-cz)/((bc?bz:az)-cz)
          const x0=ax+t*((ab?bx:cx)-ax), x1=cx+u*((bc?bx:ax)-cx)
          if(x0===x1)continue
          const y0=ay+t*((ab?by:cy)-ay), y1=cy+u*((bc?by:ay)-cy)
          const left=Math.min(x0,x1),right=Math.max(x0,x1)
          const y=x0<x1?y0:y1, slope=(y1-y0)/(x1-x0)
          const x=rows.x[i], h=rows.half[i]
          if(!pass){
            if(left<=x-h+.27)lip(west,i,x-h,-1,left,right,y,slope)
            if(right>=x+h-.27)lip(east,i,x+h,1,left,right,y,slope)
          }else{
            const dx=(2*h-.53)/NX, origin=x+(.5-NX*.5)*dx
            const from=Math.max(0,Math.ceil((left-origin)/dx))
            const to=Math.min(NX-1,Math.floor((right-origin)/dx))
            for(let j=from;j<=to;j++){
              const q=i*NX+j
              heights[q]=Math.max(heights[q],y+(origin+j*dx-left)*slope)
            }
          }
        }
      }
    }
  }

  // Standalone water scenes can omit the street entirely.
  for(let i=0;i<edges.n;i++){
    if(west[i]&&east[i])continue
    const z=start+(i+.5)*edges.dz
    west[i] ||= roadY(z)+.068
    east[i] ||= Math.max(roadY(z)+.068,grade(edges.x[i]+edges.half[i],z))
  }
  const bed=new Float32Array(NX*NZ)
  for(let r=0;r<NZ;r++)for(let c=0;c<NX;c++){
    let sum=0
    for(let j=0;j<floorCuts;j++){
      const i=r*floorCuts+j
      const x=floor.x[i]+(c+.5-NX*.5)*(floor.half[i]*2-.53)/NX
      sum+=heights[i*NX+c]||grade(x,start+(i+.5)*floor.dz)
    }
    bed[r*NX+c]=sum/floorCuts
  }
  return {bed,west,east}
}
