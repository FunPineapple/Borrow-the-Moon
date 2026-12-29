import {Euler, type Group, MathUtils, Matrix4, Quaternion, Vector3} from 'three'
import type {Context} from '../api'
import {getShelter} from '../journey/safety'
import {direction, stations} from '../story/state'

const {clamp,lerp,smoothstep}=MathUtils

/** The eyes find the amber glass first. The head takes a little longer
 * to follow the moving drum. Keep both delays on the simulation clock. */
export function sight(ctx:Context,torso:Group,head:Group,eyes:Group){
  const jewel=new Vector3(),last=new Vector3(),follow=new Vector3()
  const local=new Matrix4(),d=new Vector3(),q=new Quaternion(),angle=new Euler()
  let focus=0,previous=0,lift=0,before=0,linger=0
  let aiming=false
  return {
    reset(){
      focus=previous=lift=before=linger=0
      aiming=false
    },
    update(dt:number){
      previous=focus
      before=lift
      const {keeper:k,story:s,controls}=ctx
      const i=s?.stop==='signal'?0:s?.stop==='beacon'?1:-1
      if(i<0 && !focus && !lift)return
      const still=k.speed<.02 && getShelter(k)===null
      const first=Math.abs(k.z-stations[0].z)<.04
      const here=i===0 ? first : i===1 && Math.abs(k.z-stations[1].z)<.04
      // The journey clears the stop on the tick the first drum locks.
      // Only a keeper who was watching it reacts to the catch.
      if(aiming && first && s?.lit[0])linger=.34
      aiming=still && first && i===0 && !s?.lit[0]
      last.copy(follow)
      if(s && here && still){
        direction(s,i,jewel).multiplyScalar(-.36).add(stations[i])
        if(!focus)last.copy(jewel)
        follow.lerpVectors(last,jewel,1-Math.exp(-(controls.reduced?5:11)*dt))
        // Carry an established lift through queued replies. A cancelled
        // press should barely stir the wrist.
        if(i && s.shutter?.ordered>s.shutter?.sent)linger=lift<.5 ? 2*dt : .15
      }
      linger=still && !controls.reduced ? Math.max(0,linger-dt) : 0
      const watch=still && (here || linger>0)
      focus=clamp(focus+dt*(watch?(controls.reduced?1.45:2.5):-4.8),0,1)
      // The first stop allows 39 ticks before the keeper walks on.
      const rate=linger>0 ? (first?3.05:2.6) : !still ? -5.4 : first ? -3.25 : -2.85
      lift=clamp(lift+dt*rate,0,1)
    },
    sample(alpha:number,whistle:number){
      const look=lerp(previous,focus,alpha)
      const shade=smoothstep(lerp(before,lift,alpha),0,1)
      eyes.position.set(0,0,0)
      if(!look)return shade
      // The lantern wrist has already updated the torso's world matrix.
      local.copy(torso.matrixWorld).invert()
      d.lerpVectors(last,follow,alpha).applyMatrix4(local).sub(head.position)
      const yaw=Math.atan2(-d.x,-d.z)
      const pitch=Math.atan2(d.y,Math.hypot(d.x,d.z))-Math.asin(.068/d.length())
      q.setFromEuler(angle.set(clamp(pitch,-.32,.72),clamp(yaw,-.78,.78),0,'YXZ'))
      head.quaternion.slerp(q,.95*smoothstep(look,.16,1)*(1-whistle))
      d.copy(jewel).applyMatrix4(local).sub(head.position).applyQuaternion(q.copy(head.quaternion).invert())
      d.y-=.068
      d.z+=.185
      d.setLength(.009)
      const gaze=smoothstep(look,0,.26)*(1-whistle)
      eyes.position.set(clamp(d.x,-.00165,.00165)*gaze,clamp(d.y,-.00125,.00125)*gaze,0)
      return shade
    },
  }
}
