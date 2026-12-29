import type {Color} from 'three'
import type {Batch, Point} from '../batch'

const row=[4.4,12.3,18.56,24.9]
// Leave a bearing under the edge of the surround. The two smaller
// sinks turn with the cottages and their unequal plot scales.
function opening(x:number,z:number,w:number,d:number,yaw=0,u=0,v=0) {
  const s=Math.sin(yaw),c=Math.cos(yaw)
  const dx=yaw?.9:1,dz=yaw?.88:1
  return [
    (p:Point)=> c*(p[0]-x)/dx-s*(p[2]-z)/dz-u-w,
    (p:Point)=>-c*(p[0]-x)/dx+s*(p[2]-z)/dz+u-w,
    (p:Point)=> s*(p[0]-x)/dx+c*(p[2]-z)/dz-v-d,
    (p:Point)=>-s*(p[0]-x)/dx-c*(p[2]-z)/dz+v-d,
  ]
}
const grates=row.map(x=>opening(x,-75.91,.308,.183))
const gutters=[
  opening(10.32269,-79.86,.112,.109,.09,1.243,1.585+.117+.198),
  opening(14.672,-80.68,.112,.109,-.11,2.303,1.92+.117+.184),
]

/** Saw the affected flags and their exposed edges to the outline of
 * the frame. Carry the height and shading along each cut. Only the
 * strips outside the opening survive. All other panels pass through. */
export function paving(b:Batch,points:Point[],color:number|Color,gain:number[]){
  const cuts=points.some(p=>p[2]< -78.1)?gutters:grates
  const hole=cuts.find(edges=>edges.every(side=>points.some(p=>side(p)<0)))
  if(!hole){
    b.panel(points[0],points[1],points[2],points[3],color,gain,'schist')
    return
  }
  type Corner={p:Point,g:number}
  function along(a:Corner,d:Corner,t:number):Corner{
    const mix=(u:number,v:number)=>u+(v-u)*t
    return {p:[mix(a.p[0],d.p[0]),mix(a.p[1],d.p[1]),mix(a.p[2],d.p[2])],g:mix(a.g,d.g)}
  }
  function panel(a:Corner,d:Corner,e:Corner,f:Corner){
    b.panel(a.p,d.p,e.p,f.p,color,[a.g,d.g,e.g,f.g],'schist')
  }
  let piece=points.map((p,i)=>({p,g:gain[i]}))
  for(const side of hole){
    if(piece.length<3)break
    const keep:Corner[]=[],inside:Corner[]=[]
    let a=piece[piece.length-1],u=side(a.p)
    for(const d of piece){
      const v=side(d.p)
      if(u*v<0){
        const cut=along(a,d,u/(u-v))
        keep.push(cut)
        inside.push(cut)
      }
      if(v>=0)keep.push(d)
      if(v<=0)inside.push(d)
      a=d
      u=v
    }
    for(let j=1;j+1<keep.length;j+=2){
      const p=keep[j],q=keep[j+1],r=keep[j+2]
      if(r)panel(keep[0],p,q,r)
      else panel(keep[0],p,along(p,q,.5),q)
    }
    piece=inside
  }
}

/** A narrow stone rebate holds the iron flush with the walking face.
 * The bearing rails and seven worn ribs bridge a dark channel. */
export function marketDrains(b:Batch){
  for(const x of row){
    const at=(u:number,y:number,v:number):Point=>[x+u,4+y,-75.91+v]
    const ring=(w:number,h:number,d:number)=>[at(-w,h,d),at(w,h,d),at(w,h,-d),at(-w,h,-d)]
    const base=ring(.32,.049,.195),edge=ring(.32,.065,.195)
    const seat=ring(.294,.064,.169),inside=ring(.272,.064,.147)
    const well=ring(.272,.053,.147)
    b.quad(well[0],well[1],well[2],well[3],0x17171e,'stone')
    for(let i=0;i<4;i++){
      const k=(i+1)%4
      b.panel(base[i],base[k],edge[k],edge[i],0x6a605c,[.42,.35,.73,.82],'schist')
      b.panel(edge[i],edge[k],seat[k],seat[i],0x877d71,[.91,.88,.58,.72],'schist')
    }
    b.markMetal(()=>{
      for(let i=0;i<4;i++){
        const k=(i+1)%4
        b.panel(seat[i],seat[k],inside[k],inside[i],0x645747,[.52,.64,.87,.96],'joinery')
        b.panel(inside[i],inside[k],well[k],well[i],0x493d37,[.74,.88,.28,.27],'joinery')
      }
      for(let i=-3;i<=3;i++){
        const u=.077*i,top=.063+.0006*Math.sin(5*i+x)
        const a=at(u-.018,top,.147),d=at(u+.018,top,.147)
        const e=at(u+.018,top,-.147),f=at(u-.018,top,-.147)
        b.panel(a,d,e,f,i===2?0x796353:0x695d53,[.85,.74,.79,.97],'joinery')
        b.panel(at(u-.02,.053,.147),a,f,at(u-.02,.053,-.147),0x453835,[.28,.86,.77,.29],'joinery')
        b.panel(d,at(u+.02,.053,.147),at(u+.02,.053,-.147),e,0x413c39,[.75,.27,.28,.68],'joinery')
      }
    })
  }
}
