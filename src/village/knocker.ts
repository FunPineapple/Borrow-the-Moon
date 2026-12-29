import { Vector3, type BufferAttribute, type BufferGeometry } from 'three'
import type { Context } from '../api'
import { IMPACT_DELAY } from '../terrain/address'
import type { Batch } from './batch'

type Ring={start:number,count:number,pin:Vector3,dx:number,dz:number}
const rings=new WeakMap<Batch,Ring>()

/** Only the hoop moves. The top of its centreline passes through the
 * eye, and the horizontal pin follows the scaled cottage's local X. */
export function hangKnocker(batch:Batch,first:number,x:number,y:number,z:number) {
  const frame=batch.localFrame(),m=frame.elements
  const pin=new Vector3(x,y,z).applyMatrix4(frame)
  const length=Math.hypot(m[0],m[2])
  rings.set(batch,{start:first*3,count:(batch.cursor('joinery')-first)*3,
    pin,dx:-m[2]/length,dz:m[0]/length})
}

// A culled mesh can retain a pending upload across several ticks. Keep
// other ranges, including a full door transfer, and reuse the small
// descriptor after Three has merged and consumed its previous contents.
export function spanUpload(a:BufferAttribute,start:number,count:number) {
  const range={start,count}
  return ()=>{
    a.needsUpdate=true
    const pending=a.updateRanges
    for(let i=0;i<pending.length;i++){
      const r=pending[i]
      if(r.start<=start&&r.start+r.count>=start+count)return
    }
    range.count=count
    pending.push(range)
  }
}

// From the foot of the steps a shallow pull points straight at the lens.
// Raise the heel above its seat, check it briefly in the hand, then drive
// it back onto the stop. The two diminishing returns follow the recording.
function swing(t:number) {
  const rise=.095, release=.12, lift=.89
  if(t<rise){
    const u=t/rise
    return -lift*u*u*(3-2*u)
  }
  if(t<release)return -lift
  const after=t-IMPACT_DELAY
  if(after< -1e-8)return -lift*(1-((t-release)/(IMPACT_DELAY-release))**2)
  if(after<1e-8||Math.abs(after-.12)<1e-8||after>=.19-1e-8)return 0
  const first=after<.12,u=first?after/.12:(after-.12)/.07
  return -(first?.10:.022)*4*u*(1-u)
}
const byte=(v:number)=>Math.max(-127,Math.min(127,Math.round(v)))

/** Rotate about the actual pin in the batched mesh's coordinates.
 * The return value is a brief catch of light for the wired number. */
export function doorKnock(batch:Batch,geometry:BufferGeometry) {
  const ring=rings.get(batch)
  if(!ring)return ()=>0
  const {start,count,pin,dx,dz}=ring
  const p=geometry.getAttribute('position') as BufferAttribute
  const n=geometry.getAttribute('normal') as BufferAttribute
  const xyz=p.array as Float32Array,norm=n.array as Int8Array
  const rest=xyz.slice(start,start+count),normal=norm.slice(start,start+count)
  const move=spanUpload(p,start,count),shade=spanUpload(n,start,count)
  let angle=0,cancelled=-Infinity,still=-Infinity
  return (ctx:Context|undefined,press:number)=>{
    const t=ctx&&press!==cancelled?ctx.sim.time-press:Infinity
    const active=t>=0&&t<.65
    if(!ctx)cancelled=still=-Infinity
    else if(!active&&!angle)return 0
    else if(ctx.scene?.userData.entrance?.open!==0){
      // The leaf was turned from rest before numberLight ran. Leave
      // those vertices alone, even when a reduced-motion jump interrupts
      // the lift. The hinge itself restores them when the door closes.
      cancelled=press
      angle=0
      return 0
    }
    if(active&&ctx?.controls.reduced)still=press
    const next=active&&press!==still?swing(t):0
    if(next!==angle){
      angle=next
      if(!angle){
        xyz.set(rest,start)
        norm.set(normal,start)
      }else{
        const c=Math.cos(angle),s=Math.sin(angle)
        for(let i=0;i<count;i+=3){
          const j=start+i,y=rest[i+1]-pin.y,z=(rest[i]-pin.x)*dx+(rest[i+2]-pin.z)*dz
          const shift=s*y+(c-1)*z
          xyz[j]=rest[i]+dx*shift
          xyz[j+1]=pin.y+c*y-s*z
          xyz[j+2]=rest[i+2]+dz*shift
          const nz=normal[i]*dx+normal[i+2]*dz,turn=s*normal[i+1]+(c-1)*nz
          norm[j]=byte(normal[i]+dx*turn)
          norm[j+1]=byte(c*normal[i+1]-s*nz)
          norm[j+2]=byte(normal[i+2]+dz*turn)
        }
      }
      move()
      shade()
    }
    if(!active||t<IMPACT_DELAY-1e-8)return 0
    const hold=still===press?.21:.055
    const fade=Math.max(0,(t-IMPACT_DELAY-hold)/.18)
    return fade>=1?0:Math.round(47*(1-fade*fade*(3-2*fade)))
  }
}
