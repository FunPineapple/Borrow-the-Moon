import type { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { IMPACT_DELAY } from './address'

export type Ring = { first:number, count:number, pivot:Vector3, front:Vector3 }
export type Pull = (elapsed:number, reduced?:boolean)=>void

// The lift ends at rest, then the heel accelerates into the door. Use
// a damped return with zero displacement and velocity at the last sample.
function swing(t:number,lift:number,stop:number) {
  const rise=.09
  if(!(t>0&&t<.65))return 0
  if(t<rise)return -lift*(1-(1-t/rise)**2)
  if(t<IMPACT_DELAY)return (lift+stop)*((t-rise)/(IMPACT_DELAY-rise))**2-lift
  const u=(t-IMPACT_DELAY)/(.65-IMPACT_DELAY),phase=2*Math.PI*u
  const rebound=.15*(lift/.44)
  return (1-u)**2*(stop*Math.cos(phase)-rebound*Math.sin(phase))
}

// A short, steady catch of bronze on the heel replaces the swing in
// reduced motion. Only the edges of the hold need a half-strength step.
function bronze(t:number) {
  if(!(t>=-.05&&t<.31))return 0
  return t<0||t>=.24?.5:1
}

// A plate on a short wire shivers when the iron lands. Catch the sky
// once at the rolled edge, then let it die before the next possible lift.
function plateCatch(t:number) {
  const age=t-IMPACT_DELAY
  if(!(age>=-1e-8&&age<.397))return 0
  const u=Math.min(1,.38+age*10,(.397-age)/.235)
  return u*u*(3-2*u)
}

function changed(a:BufferAttribute,start:number,length:number){
  // These attributes have exactly one moving part. If the mesh was
  // culled during the last tick, replace the still-pending range.
  a.clearUpdateRanges()
  a.addUpdateRange(start,length)
  a.needsUpdate=true
}
const packed=(n:number)=>Math.max(-32767,Math.min(32767,Math.round(n)))

/** Both rings share a buffer with static scenery. Keep the axis in that
 * buffer's coordinates and rotate in the vertical, door-normal plane. */
export function hangPull(g:BufferGeometry,{first,count,pivot,front}:Ring,lift:number,stop:number,plate:{value:number}):Pull {
  const pos=g.getAttribute('position') as BufferAttribute
  const norm=g.getAttribute('normal') as BufferAttribute
  const color=g.getAttribute('color') as BufferAttribute
  // Tag the actual ironwork, independent of its shared material or detail count.
  g.userData.dynamicPositions=true
  const xyz=pos.array as Float32Array,normal=norm.array as Int16Array
  const start=3*first,length=3*count,dx=front.x,dz=front.z
  let rest:{p:Float32Array,n:Int16Array}|undefined,angle=0
  let metal:Uint16Array|undefined,warmth=0
  return (elapsed,reduced=false)=>{
    plate.value=plateCatch(elapsed)
    const level=reduced?bronze(elapsed-IMPACT_DELAY):0
    if(level!==warmth){
      warmth=level
      const rgb=color.array as Uint16Array
      metal??=rgb.slice(start,start+length)
      if(!level)rgb.set(metal,start)
      else for(let i=0;i<length;i+=3){
        const j=start+i
        const y=rest?rest.p[i+1]:xyz[j+1]
        const gain=level*Math.max(0,Math.min(1,(pivot.y-y-.066)*9))
        rgb[j]=Math.min(65535,metal[i]+Math.round(10000*gain))
        rgb[j+1]=Math.min(65535,metal[i+1]+Math.round(5900*gain))
        rgb[j+2]=Math.min(65535,metal[i+2]+Math.round(1630*gain))
      }
      changed(color,start,length)
    }
    const next=reduced?0:swing(elapsed,lift,stop)
    if(next===angle)return
    angle=next
    // Capture only the small moving span, and only on the first knock.
    rest??={p:xyz.slice(start,start+length),n:normal.slice(start,start+length)}
    const {p,n}=rest
    if(angle===0){
      xyz.set(p,start)
      normal.set(n,start)
    }else{
      const c=Math.cos(angle),s=Math.sin(angle)
      for(let i=0;i<length;i+=3){
        const j=start+i
        const y=p[i+1]-pivot.y,z=(p[i]-pivot.x)*dx+(p[i+2]-pivot.z)*dz
        const shift=s*y+(c-1)*z
        xyz[j]=p[i]+dx*shift
        xyz[j+1]=pivot.y+c*y-s*z
        xyz[j+2]=p[i+2]+dz*shift
        const nz=n[i]*dx+n[i+2]*dz,turn=s*n[i+1]+(c-1)*nz
        normal[j]=packed(n[i]+dx*turn)
        normal[j+1]=packed(c*n[i+1]-s*nz)
        normal[j+2]=packed(n[i+2]+dz*turn)
      }
    }
    changed(pos,start,length)
    changed(norm,start,length)
  }
}
