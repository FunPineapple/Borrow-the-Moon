import { MathUtils, Mesh, Vector3, type Group, type Scene } from 'three'
import { REFUGES, refugeHalf, roadX, roadY } from '../layout'

// Five pads plus the heel fringe, which can swing onto a higher stone.
const toes=[0,-.005,-.024,-.027,-.009,-.040,.009,-.040,.024,-.027,0,.029]
const cell=(m:number)=>Math.floor(m*4)

// Each board runs straight between the two edges of the curved road.
// Use the same chord as street/refuges, including the raised cleats.
const flights=new Map(REFUGES.filter(z=>z<=-26).map(z=>{
  const half=refugeHalf(z), a=roadX(z-half), b=roadX(z+half)
  const start=roadY(z), rise=(1.69-start)/1.8
  const count=z===-46 ? 11 : Math.ceil((1.69-start)/(z===-56||z===-41 ? .153 : .18))
  return [z,{z,start,rise,tread:1.8/count,count,origin:.1+(a+b)*.5,skew:(b-a)/(2*half),
    cleated:z===-26||z===-41||z===-51,rake:z===-46 ? .52 : 0}] as const
}))

export function refugeFlight(z:number,lane:number) {
  if(lane<=-.29||lane>=2.22)return
  const station=-26+5*Math.round((z+26)/5)
  if(Math.abs(z-station)<refugeHalf(station))return flights.get(station)
}

// Outline of the pads, claws and damp fringe, in ankle space. Opposite
// edges can straddle different steps while the dog is turning downhill.
const rim=[.014,-.062,.036,-.045,.040,-.012,.037,.016,.014,.032,
          -.014,-.062,-.036,-.045,-.040,-.012,-.037,.016,-.014,.032,0,-.017]
type Flight=NonNullable<ReturnType<typeof refugeFlight>>

export function stairSupport(root:Group) {
  const up=new Vector3(), probe=new Vector3(), down=new Vector3()
  let flight:Flight, retreat=0, cr=1, sr=0, gradient=0, lip=0, settle=0
  function prepare(next:Flight,roll:number) {
    flight=next
    up.set(0,1,0).applyQuaternion(root.quaternion)
    // Lifting along the leg also draws the pad back down the slope.
    retreat=Math.max(.10,flight.skew*up.z-up.x)
    gradient=up.y+flight.rise*retreat*(flight.cleated ? 1 : flight.rake)
    lip=.046/gradient
    cr=Math.cos(roll)
    sr=Math.sin(roll)
    // The deepest timber steps can span both diagonal supports. Reach
    // straight down once the sole has cleared the projecting nose.
    settle=flight.cleated||flight.rake||flight.tread<=.20 ? 0 :
      MathUtils.smoothstep(-root.rotation.x,.24,.53)
    if(settle)down.set(-Math.cos(root.rotation.x)*Math.sin(root.rotation.z),-up.y,Math.sin(root.rotation.x))
  }
  function lift(ankle:Vector3,pitch:number) {
    const {z,start,rise,tread,count,origin,skew,cleated,rake}=flight
    const cp=Math.cos(pitch), sp=Math.sin(pitch)
    let height=-.029, floor=height, room=0
    for(let j=0;j<rim.length;j+=2){
      const x=rim[j], dz=rim[j+1], y=sr*x-.032*cr
      probe.set(ankle.x+cr*x+.032*sr,.034+cp*y-sp*dz,ankle.z+sp*y+cp*dz)
        .applyQuaternion(root.quaternion).add(root.position)
      const along=probe.x-origin-skew*(probe.z-z)
      if(along<.10){
        floor=Math.max(floor,(roadY(probe.z)-probe.y)/up.y)
        height=Math.max(height,floor)
      }
      if(along<-.05)continue
      const deck=(1.69-probe.y)/up.y
      const landing=Math.min(deck,(along-1.746)/retreat)
      if(landing>height){height=landing;room=0}
      if(along>1.85)continue
      if(cleated){
        const base=(start+rise*along-probe.y)/gradient
        const at=along-base*retreat, d=at-tread*(Math.floor(at/tread)+.5)
        const edge=MathUtils.clamp((d+.035)/retreat,0,lip)
        const fade=MathUtils.smoothstep(d,.035+lip*retreat,.06+lip*retreat)
        height=Math.max(height,Math.min(deck,base+edge*(1-fade)))
      } else {
        // The paw clears a tread as soon as it passes the top or pulls
        // back over the projecting edge. The stone flight has a slight rake.
        const n=Math.floor(along/tread)
        for(let k=Math.max(0,n-1);k<=n+1 && k<count;k++){
          const top=start+rise*MathUtils.lerp(tread*(k+.5),along,rake)
          const edge=(along-k*tread+(rake ? -.004 : .016))/retreat
          const cap=(top-probe.y)/gradient
          if(settle){
            if(cap<=edge)floor=Math.max(floor,cap)
            else if(edge>height)room=cap-edge
          }
          height=Math.max(height,Math.min(cap,edge))
        }
      }
    }
    if(settle && room>0 && height>floor && height<.12){
      // Keep a swinging ankle free. For a loaded paw, bound the extra
      // extension by the lower step and the clearance at the upper edge.
      const weight=settle*(1-MathUtils.smoothstep(ankle.y,.04,.075))
      const drop=weight*Math.min(.046,up.y*Math.min(height-floor,room))
      ankle.x+=down.x*drop
      ankle.z+=down.z*drop
      height+=down.y*drop
    }
    // On flat boards the damp fringe can yield a few millimetres under
    // the paw. Keep the full clearance over cleats and raked stone.
    return Math.min(height-(cleated||rake ? 0 : .003),.120)
  }
  return {prepare,lift}
}

/** Only the rig follows the individual stones. The moon, boats, wet
 * footprints and simulation all continue to use the hydraulic bed. */
export function footing(scene:Scene) {
  const street=scene.getObjectByName('Quay causeway')
  if(!(street instanceof Mesh))return
  const {index,attributes}=street.geometry
  const p=attributes.position.array, surface=attributes.masonry
  if(!index||!surface)return
  const faces=index.array
  const bins:number[][]=[]
  for(let i=0;i<faces.length;i+=3){
    const v=faces[i],a=3*v
    // Upward faces of the lane, excluding the curb, wrack and far wall.
    if(p[a+2]>-24||surface.getZ(v)>.22||surface.getX(v)<.18||surface.getW(v)>.65)continue
    const b=3*faces[i+1],c=3*faces[i+2]
    if((p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])<1e-8)continue
    const left=cell(Math.min(p[a],p[b],p[c])), right=cell(Math.max(p[a],p[b],p[c]))
    const near=cell(-Math.max(p[a+2],p[b+2],p[c+2])), far=cell(-Math.min(p[a+2],p[b+2],p[c+2]))
    for(let z=near;z<=far;z++)for(let x=left;x<=right;x++)(bins[(z-95)*96+x]??=[]).push(i)
  }
  const foot=new Vector3()
  return function support(root:Group,local:Vector3){
    let rise=-.021
    for(let k=0;k<toes.length;k+=2){
      foot.set(local.x+toes[k],0,local.z+toes[k+1]).applyQuaternion(root.quaternion).add(root.position)
      const candidates=bins[(cell(-foot.z)-95)*96+cell(foot.x)]
      if(!candidates)continue
      for(const i of candidates){
        const a=3*faces[i],b=3*faces[i+1],c=3*faces[i+2]
        const dx=foot.x-p[a], dz=foot.z-p[a+2]
        const ux=p[b]-p[a],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vz=p[c+2]-p[a+2]
        const u=dz*vx-dx*vz, v=dx*uz-dz*ux, area=uz*vx-ux*vz
        if(u<0||v<0||u+v>area)continue
        const top=p[a+1]+(u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]))/area
        rise=Math.max(rise,top-foot.y-(k===toes.length-2 ? .002 : 0))
      }
    }
    return Math.min(.024,rise)
  }
}
