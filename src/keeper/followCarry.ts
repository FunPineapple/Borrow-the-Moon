import { type Group, MathUtils, Quaternion, Vector3 } from 'three'
import type { Follow } from '../village/follow'
import type { FollowPose } from './follow'

const {smoothstep,lerp,clamp}=MathUtils
const {sin,cos,PI}=Math

/** Sample the carry from the planted feet before the wrist is aligned
 * with the bail. The first and last poses on tread four still belong
 * entirely to the porch, including any whistle or held greeting. */
export function followCarry(root:Group, torso:Group, head:Group, bag:Group,
  arms:{upper:Group,lower:Group}[]){
  const d=new Vector3(), inverse=new Quaternion()
  const [free,lamp]=arms
  return (frame:Follow, step:FollowPose, dog:Vector3, available:number)=>{
    const {stride,pivot,turn}=frame
    if(!stride)return 0
    const {walk,phase,stair,support,shoes,yaw,arc}=step
    const join=smoothstep(stride,0,.9)
    const down=1-smoothstep(cos(yaw),-.58,.55)
    const pivoting=pivot ? sin(PI*turn)**2 : 0
    const lead=Math.sign(arc)*pivoting
    const weight=walk*support*sin(PI*phase)*(1-.6*pivoting)
    // Keep the opposite arm ahead at heel strike. During a planted
    // reversal the distance along his new heading changes continuously.
    const [left,right]=shoes
    const split=(right.z-left.z)*cos(yaw)+(right.x-left.x)*sin(yaw)
    // Arrive gently at each end of the swing on the longer, diagonal
    // steps. A hard stop on the shoulder also snaps the lantern.
    const swing=walk*sin(clamp(split/(.65-.306*stair),-1.28,1.28)*(PI/2.56))
    const raise=smoothstep(stride,0,1.35)*(1-smoothstep(stride,7.6,10.4))
    const lower=smoothstep(stride,8.15,10.9)
    const settle=smoothstep(stride,13.9,16)*(1-down)

    // Put the shoulder over the climbing knee. Descending, keep his
    // weight farther back and let the hood check the next pair of stones.
    torso.rotation.x-=walk*(.035+.072*stair-.082*down*stair)+.104*settle
    torso.rotation.y+=.082*swing+.112*lead
    torso.rotation.z+=.014*raise-.035*weight
    bag.rotation.x+=.064*weight+.041*raise
    bag.rotation.y-=.077*swing
    bag.rotation.z+=.030*weight
    free.upper.rotation.x-=.30*swing
    free.upper.rotation.z-=.039*walk
    free.lower.rotation.x+=.11*raise-.069*swing

    // Bring the fire above the next riser, then lower it on the flags.
    // Keep the elbow outboard and shorten the swing on the loaded side.
    lamp.upper.rotation.x+=.194*raise-.31*lower-.13*settle+.067*swing
    lamp.upper.rotation.y-=.129*join+.086*lead
    lamp.upper.rotation.z+=.025*raise-.064*lower-.022*weight
    lamp.lower.rotation.x+=.05*raise-.131*lower-.052*swing
    // As he turns to Pip, open the elbow and take the lamp a hand's
    // breadth clear of his coat without lifting it away from the flags.
    const outboard=smoothstep(stride,14,16)*(1-down)
    lamp.upper.rotation.x+=.10*outboard
    lamp.upper.rotation.y-=.06*outboard
    lamp.upper.rotation.z+=.17*outboard
    lamp.lower.rotation.x-=.29*outboard

    // The root can turn through a half circle. Aim from the neck in
    // chest space, losing sight of Pip as he passes behind the shoulder.
    d.subVectors(dog,root.position)
    d.y+=.50
    d.applyQuaternion(inverse.copy(root.quaternion).invert()).sub(torso.parent!.position)
    d.applyQuaternion(inverse.copy(torso.quaternion).invert()).sub(head.position)
    const see=smoothstep(-d.z,-.13,.51)*lerp(.49-.17*down,1,settle)
    const up=smoothstep(stride,11.8,13.7)*(1-smoothstep(stride,13.7,15.4))*(1-down)
    const pitch=Math.atan2(d.y-.068,Math.hypot(d.x,d.z))
    const path=-.235-.072*stair-.33*down-torso.rotation.x
    const look=lerp(lerp(path,pitch,see),-.025,up)
    const glance=Math.atan2(-d.x,Math.max(.16,-d.z))
    const neck=head.rotation
    neck.x=lerp(neck.x,lerp(.145,clamp(look,-.62,.15),available),join)
    neck.y=lerp(neck.y,available*clamp(see*glance+.52*lead,-.69,.69),join)
    neck.z+=available*(.023*weight-.048*lead)
    return .035*swing-.067*weight
  }
}
