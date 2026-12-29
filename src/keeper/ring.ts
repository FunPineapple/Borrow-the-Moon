import {MathUtils, type Object3D, type Quaternion, type Vector3} from 'three'
import type {Keeper,Story} from '../api'
import {roadX} from '../layout'
import {bellPoint} from '../story/state'

const {clamp,lerp,smoothstep}=MathUtils
const quay=roadX(bellPoint.z)
type Grip={rope:Object3D,closed:boolean,point:Vector3,rotation:Quaternion,speed:number,sample(alpha:number):void}
export const bellGrip=new WeakMap<Story,Grip>()
const idle={reach:0,grip:0,load:0,lead:0,target:undefined}

/** The arm can reach for the ring during this step, but cannot pull yet. */
export function approachingRing(k:Keeper,s:Story) {
  const distance=k.z-bellPoint.z
  return distance>0 && distance<=.33 && Math.abs(k.x-quay)<.23 &&
    s.lit[1] && k.speed>0 && Math.cos(k.yaw)>.4
}

/** Take the ring on arrival. An abandoned tug is still in hand as it
 * swings back. Only a committed blow lets it swing away unattended. */
export function ringPose() {
  let last=0,effort=0,release=0
  const pose={...idle,target:undefined as Grip|undefined}
  return {
    reset(){
      last=effort=release=0
      if(pose.target)pose.target.closed=false
      pose.target=undefined
    },
    update(k:Keeper,s:Story|undefined,dt:number){
      last=effort
      const distance=k.z-bellPoint.z
      if(!effort && (!s || distance>.33 || distance<-.045 || s.bell)) {
        pose.target=undefined
        return
      }
      // The hand starts up over the final step. Keep the fingers open
      // until he has reached the landing and can take the weight.
      const near=Math.abs(k.x-quay)<.23
      const step=s && approachingRing(k,s)
      const still=near && Math.abs(distance)<.045 && k.speed<.12
      if(s && !s.bell && (step || (still && s.stop==='bell'))) {
        pose.target??=bellGrip.get(s)
        if(pose.target)effort=Math.min(step?.77:1,effort+(step?1.65:2.15)*dt)
        release=0
      }else{
        // Keep hold through the throw, opening the fingers just before
        // the arm follows through. The journey clears stop on the blow.
        release+=dt
        if(still && s?.bell && release<.067)effort=Math.min(1,effort+3.25*dt)
        else effort=Math.max(0,effort-(still?2.75:5.6)*dt)
      }
      // Fixed-step contact. The render interpolation never authorizes input.
      if(pose.target)pose.target.closed=still && effort===1 && s?.stop==='bell'
    },
    amount(alpha:number){
      return pose.target ? lerp(last,effort,alpha) : 0
    },
    sample(alpha:number,amount:number,call:number,quiet:number){
      const ring=pose.target
      if(!ring)return idle
      ring.sample(alpha)
      pose.reach=smoothstep(amount,0,.77)*(1-call)
      pose.grip=smoothstep(amount,.77,1)
      // Use the moving eye, not the pointer travel. The stock keeps
      // moving after a reversal and can swing above the resting height.
      pose.load=pose.reach*clamp((bellPoint.y-.817-ring.point.y)/.48,-.3,1)
      pose.lead=pose.reach*quiet*clamp(ring.speed/5,-1,1)
      return pose
    },
  }
}
