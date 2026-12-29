import { Euler, Group, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'

const {clamp,smoothstep}=MathUtils

/** Resolve the keeper's free arm in chest space. Measuring the other
 * arm for the lantern has already updated the tree through the chest. */
export function reach(arm:{upper:Group,lower:Group,end:Group},head:Group,torso:Group){
  const {upper,lower,end}=arm
  const wrist=end.getObjectByName('Open hand')!
  const lip=head.getObjectByName('Whistle')!.position
  const tip=wrist.getObjectByName('Fingertip')!.position
  const palm=wrist.getObjectByName('Palm')!.position
  const fist=new Vector3(.0265,-.0298,0)
  const x=new Vector3(),y=new Vector3(),z=new Vector3(),w=new Vector3()
  const ray=new Vector3(),hinge=new Vector3(),bone=new Vector3(),fore=new Vector3()
  const q=new Quaternion(),joint=new Quaternion(),orientation=new Quaternion()
  const frame=new Matrix4()
  const whistle=new Quaternion().setFromEuler(new Euler(3.30,-.3,.24,'YXZ'))
  const brow=new Quaternion().setFromEuler(new Euler(.54,2.45,-2.36,'YXZ'))
  const caress=new Quaternion().setFromEuler(new Euler(-.265,-2.1,-1.842,'YXZ'))
  const line=new Quaternion().setFromEuler(new Euler(.25,1.42,.36,'YXZ'))
  function solve(blend:number,ease=0){
    const a=-lower.position.y,b=-end.position.y-wrist.position.y
    ray.subVectors(w,upper.position)
    // Ease toward full extension on the scratch so the elbow never snaps straight.
    const reach=ray.length(),limit=a+b-.0001
    const d=ease && reach>limit-ease
      ? limit-ease*ease/(reach-limit+2*ease)
      : clamp(reach,.07,limit)
    ray.normalize()
    const along=(a*a-b*b+d*d)/(2*d)
    hinge.addScaledVector(ray,-hinge.dot(ray)).normalize()
    bone.copy(ray).multiplyScalar(along).addScaledVector(hinge,Math.sqrt(Math.max(0,a*a-along*along)))
    fore.copy(ray).multiplyScalar(d).sub(bone).normalize()
    y.copy(bone).normalize().negate()
    x.crossVectors(fore,y).normalize()
    z.crossVectors(x,y)
    q.setFromRotationMatrix(frame.makeBasis(x,y,z))
    joint.setFromEuler(local.set(Math.acos(clamp(-fore.dot(y),-1,1)),0,0))
    upper.quaternion.slerp(q,blend)
    lower.quaternion.slerp(joint,blend)
    wrist.quaternion.slerp(q.multiply(joint).invert().multiply(orientation),blend)
  }
  const local=new Euler()
  function grasp(goal:Vector3,rotation:Quaternion) {
    torso.matrixWorld.decompose(x,orientation,y)
    orientation.invert().multiply(rotation)
    w.copy(goal).applyMatrix4(frame.copy(torso.matrixWorld).invert())
    w.sub(x.copy(fist).applyQuaternion(orientation))
  }
  return {
    shade(blend:number,call:number){
      // Shade above the brow. On a whistle, arc out around the cheek
      // as the mouth takes over the wrist, clearing the eye and beard.
      const away=call*(2-call)
      orientation.copy(head.quaternion).multiply(brow)
      w.set(-.173-.075*away,.089,-.254-.075*away).applyQuaternion(head.quaternion).add(head.position)
      hinge.set(-.85,-1,.03)
      solve(blend)
    },
    ring(hold:number,goal:Vector3,rotation:Quaternion,call:number) {
      grasp(goal,rotation)
      hinge.set(-.25,-1,.50)
      if(hold===1)return solve(1)
      // Slide along the wrist before turning away. Once the thumb is
      // outside the eye, ease the curved fingertips past the near edge.
      const leaving=1-hold
      const slide=smoothstep(leaving,0,.23)
      w.add(x.set(-.036*smoothstep(slide,.11,.64),.117*slide,0).applyQuaternion(orientation))
      // Ease into the rest of the swing, then carry its speed through.
      // Divide the departure between the resting arm and a whistle.
      const u=Math.max(0,leaving-.15)
      const away=(u<.14 ? u*u/.28 : u-.07)/.78
      const mouth=away>0 ? away*call/leaving : 0
      const blend=1-away+mouth
      const arc=4*blend*(1-blend)
      w.y+=.12*arc
      w.z+=.06*arc
      // A whistle takes the open hand straight to the mouth. Ease the
      // fingers out of the ring before drawing the elbow in to the ribs.
      if(mouth>0) {
        const t=mouth/blend
        q.copy(head.quaternion).multiply(whistle)
        bone.copy(lip).applyQuaternion(head.quaternion).add(head.position)
        bone.sub(x.copy(tip).applyQuaternion(q))
        w.lerp(bone,t)
        w.x-=.14*4*t*(1-t)
        orientation.slerp(q,t)
        hinge.set(-.25-.28*t,-1,.50-.47*t)
      }
      solve(blend)
    },
    haul(blend:number,goal:Vector3) {
      // Follow the return line with the hollow between curled fingers
      // and thumb. Bias the elbow clear of the coat as it folds back.
      grasp(goal,line)
      hinge.set(-1,-.10,.05)
      solve(blend)
    },
    contact(out:Vector3,axis:Vector3) {
      upper.updateWorldMatrix(false,false)
      lower.updateWorldMatrix(false,false)
      end.updateWorldMatrix(false,false)
      wrist.updateWorldMatrix(false,false)
      out.copy(fist).applyMatrix4(wrist.matrixWorld)
      axis.setFromMatrixColumn(wrist.matrixWorld,2).normalize()
    },
    call(blend:number){
      orientation.copy(head.quaternion).multiply(whistle)
      w.copy(lip).applyQuaternion(head.quaternion).add(head.position)
      w.sub(x.copy(tip).applyQuaternion(orientation))
      hinge.set(-.53,-1,.03)
      solve(blend)
    },
    scratch(blend:number,dog:Vector3,t:number,yaw=0){
      // Lift the fingertips around Pip's nearer ear as the wrist turns.
      const arc=4*blend*blend*(1-blend)
      w.copy(dog)
      const dx=.048+.015*Math.sin(7*t)+.094*arc,dz=-.003-.088*arc
      w.x+=dx*Math.cos(yaw)+dz*Math.sin(yaw)
      w.y+=.510-.0015*Math.cos(7*t)+.156*arc
      w.z+=dz*Math.cos(yaw)-dx*Math.sin(yaw)
      w.applyMatrix4(frame.copy(torso.matrixWorld).invert())
      orientation.copy(caress)
      w.sub(x.copy(palm).applyQuaternion(orientation))
      hinge.set(-.6,-1,.07)
      solve(blend,.020)
    },
  }
}
