import { roadX } from '../layout'
import type { StoneBatch } from './ashlar'

// Coordinates in the unsheared bed, in metres. Most of a crown is quiet.
// The last step has an old split running back from the broken shoulder.
type Mark = ['pick'|'silt'|'split',number,...number[]]
const marks: Mark[][] = [
  [],
  [['silt',.018,.094,-.256,.035,-.215,.011,-.19,-.038,-.181,-.097,-.137]],
  [['pick',.008,-.116,.182,-.088,.166,-.056,.167],
   ['pick',.006,-.095,.129,-.071,.124,-.049,.114]],
  [],
  [['split',.012,-.14,.366,-.104,.272,-.08,.25,-.062,.182,.015,.135,.045,.089],
   ['silt',.01,-.085,.256,-.034,.235,.023,.237]],
  [['pick',.009,.025,-.273,.056,-.252,.094,-.22]],
  [],
  [['split',.007,.123,.194,.043,.17,-.01,.128,-.065,.113,-.096,.101]],
  [['silt',.022,-.093,-.04,-.062,-.089,-.052,-.168,-.02,-.196]],
  [['pick',.008,.134,-.27,.167,-.218,.203,-.209],
   ['pick',.01,.151,-.309,.185,-.27,.22,-.249]],
]

/** Keep all vertices of the original arris. Subdivide only the centre
 * fan, taking heights from the actual cut stone at the bearing points.
 * The existing wetness, light and grain then follow the new facets. */
export function dressTread(batch:StoneBatch&{wear:number[]},first:number,startIndex:number,
    step:number,centre:number,z:number){
  const {positions:p,colors:c,indices,wear}=batch
  const stone=step+(z===-7?0:5), hub=first+1
  // Four of the five near stones otherwise have the same warm albedo.
  // Carry the change of bed around the cheek, across the existing chips.
  const tint=[-.07,.052,-.014,-.034,.045,.018,-.038,.032,-.053,-.015][stone]
  for(let j=3*first;j<c.length;j+=3){
    c[j]*=.965+tint
    c[j+1]*=.99+.59*tint
    c[j+2]*=1.016+.19*tint
  }
  if(!marks[stone].length)return
  const fan:number[]=[]
  // Map a directed edge to the opposite vertex. Only the inset is small
  // enough to retriangulate locally. The sides, chips and bed stay fixed.
  const stride=p.length/3+64
  const links=new Map<number,number>()
  function add(a:number,b:number,d:number){
    links.set(a*stride+b,d)
    links.set(b*stride+d,a)
    links.set(d*stride+a,b)
  }
  function remove(a:number,b:number,d:number){
    links.delete(a*stride+b)
    links.delete(b*stride+d)
    links.delete(d*stride+a)
  }
  let out=startIndex
  for(let j=startIndex;j<indices.length;j+=3){
    const a=indices[j],b=indices[j+1],d=indices[j+2]
    if(a===hub){
      fan.push(b,d)
      add(a,b,d)
    }else{
      indices[out++]=a
      indices[out++]=b
      indices[out++]=d
    }
  }
  indices.length=out
  const area=(a:number,b:number,x:number,t:number)=>
    (p[3*b+2]-p[3*a+2])*(x-p[3*a])-(p[3*b]-p[3*a])*(t-p[3*a+2])
  const span=(a:number,b:number)=>(p[3*a]-p[3*b])**2+(p[3*a+2]-p[3*b+2])**2
  function join(a:number,b:number,q:number){
    const d=links.get(b*stride+a)
    // Flip only when the replacement is a shorter interior diagonal
    // and both triangles retain a positive projected area.
    if(d!==undefined && span(q,d)<span(a,b)*.999 &&
       area(a,d,p[3*q],p[3*q+2])>1e-6 && area(d,b,p[3*q],p[3*q+2])>1e-6){
      remove(b,a,d)
      join(a,d,q)
      join(d,b,q)
    }else add(a,b,q)
  }
  function place(u:number,v:number,cut=0,tone=1,rust=0){
    const t=z+v,x=roadX(t)+centre+u
    // Interpolate the original plate before displacing the deposit.
    let y=0
    for(let j=0;j<fan.length;j+=2){
      const b=fan[j],d=fan[j+1]
      const a0=area(b,d,x,t),a1=area(d,hub,x,t),a2=area(hub,b,x,t)
      if(Math.min(a0,a1,a2)<1e-6)continue
      y=(a0*p[3*hub+1]+a1*p[3*b+1]+a2*p[3*d+1])/(a0+a1+a2)
      break
    }
    if(!y)return
    for(const edge of links.keys()){
      const a=Math.floor(edge/stride),b=edge-a*stride
      if(a>b)continue
      const d=links.get(edge)!
      if(a>d)continue
      if(Math.min(area(a,b,x,t),area(b,d,x,t),area(d,a,x,t))<1e-6)continue
      const q=p.length/3
      p.push(x,y+cut,t)
      const k=3*hub
      c.push(c[k]*tone*(1+.21*rust),c[k+1]*tone*(1-.095*rust),c[k+2]*tone*(1-.36*rust))
      wear.push(wear[0],Math.round(19+29*Math.min(1,Math.abs(cut)*700)),0)
      remove(a,b,d)
      join(a,b,q)
      join(b,d,q)
      join(d,a,q)
      return
    }
  }
  // The terminal stone extends past the last planted boot.
  for(const v of [-.29,0,.29])for(const dx of [-.133,0,.133])
    place(dx+(step===4?-.15:0),v)
  for(const [kind,width,...path] of marks[stone]){
    for(let j=0;j<path.length;j+=2){
      const a=Math.max(j-2,0),b=Math.min(j+2,path.length-2)
      const dx=path[b]-path[a],dz=path[b+1]-path[a+1]
      const r=width*(1+.23*Math.sin(stone+j*3.7))/Math.hypot(dx,dz)
      const open=j===a||j===b?0:.84+.15*Math.cos(stone-j*4.8)
      const silt=kind==='silt',pick=kind==='pick'
      // Return to the undisturbed bed a few centimetres either side of
      // the cut. No extra vertices are required on the polished field.
      if(j===2||j===6)for(const side of [-2.4,2.4])
        place(path[j]-side*dz*r,path[j+1]+side*dx*r)
      for(const side of [-1,0,1]){
        const strength=side===0?open:0
        const lip=side===1&&!silt?open:0
        place(path[j]-side*dz*r,path[j+1]+side*dx*r,
          strength*(pick?-.0019:silt?-.00042:-.0013)+lip*.00048,
          1-strength*(pick?.48:silt?.28:.56)+lip*.22,silt?strength:.11*strength)
      }
    }
  }
  for(const edge of links.keys()){
    const a=Math.floor(edge/stride),b=edge-a*stride
    const d=links.get(edge)!
    if(a<b&&a<d)indices.push(a,b,d)
  }
}
