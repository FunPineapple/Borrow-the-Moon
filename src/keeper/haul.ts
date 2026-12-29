import { MathUtils, Vector3 } from 'three'
import type { Keeper, Story } from '../api'
import type { Step } from './gait'
import { refugeX, roadX, roadY } from '../layout'

const {clamp, lerp, smoothstep} = MathUtils
const pickup=.318, closed=.432, extended=.875
const causeway=roadX(-26), refuge=refugeX(-26)

/** Take up the return line from the causeway or its raised refuge.
 * Phase follows the hull in either direction. The hand returns to the
 * hanging line before it opens. */
export function haulPose() {
  let effort=0, lastEffort=0, travel=0, lastTravel=0
  let load=0, lastLoad=0, rate=0, lastRate=0
  let look=0, lastLook=0
  const roadPoint=new Vector3(causeway-.18,roadY(-26)+.69,-25.627)
  const contact:{palm:Vector3, axis:Vector3, reach:number, grip:number}={
    palm:new Vector3(),axis:new Vector3(),reach:0,grip:0,
  }
  const pose={pull:0,cast:0,lead:0,load:0,check:0,slip:0,settle:0,gather:0,seated:0,
    roadPickup:undefined as Vector3|undefined,target:new Vector3(),contact}
  return {
    contact,
    reset() {
      effort=lastEffort=travel=lastTravel=0
      load=lastLoad=rate=lastRate=0
      look=lastLook=0
      pose.roadPickup=undefined
    },
    update(k:Keeper,s:Story|undefined,dt:number,now:number) {
      lastTravel=travel
      lastEffort=effort
      lastLoad=load
      lastRate=rate
      travel=Math.min(.94,s?.hauled??0)
      // The tide can float the skiff while the road is still clear.
      // Start reaching during the turn, close only once both boots stop.
      const atLine=s?.stop==='skiff' && s.afloat && !s.secured && Math.abs(k.z+26)<.06
      const road=atLine && Math.abs(k.x-causeway)<.055
      const near=atLine && (road || Math.abs(k.x-refuge)<.055) && k.speed<.35
      const bearing=near ? Math.sin(k.yaw) : 0
      const ready=near && k.speed<.02 && bearing>.89
      // A first pull can arrive during the scramble up the ramp. Look
      // back at the taking strain now, without reaching through the lamp.
      const onRamp=atLine && !ready && (s.haul>travel+.001 || s.towTension>.05)
      lastLook=look
      if(onRamp || look)look=lerp(look,onRamp?1:0,1-Math.exp(-12*dt))
      if(look<.001)look=0
      // A whistle before first contact interrupts the reach. Leave an
      // already seated line to the normal release and re-grip motion.
      const earlyCall=near && now-s.callAt<.24 && smoothstep(effort,0,pickup)<.74
      const gap=near ? s.haul-travel : 0
      const working=near && bearing>.46 && !earlyCall && (Math.abs(travel-lastTravel)>.002*dt || Math.abs(gap)>.001)
      // Keep the same piece of the bight until the hand has cleared it,
      // even if a flood makes the keeper start towards the other station.
      if(!lastEffort)pose.roadPickup=working && road ? roadPoint : undefined
      const limit=ready ? 1 : .19
      const release=k.speed>.35 ? 6.2 : ready || s?.secured ? 2.15 : 3.3
      effort=working && effort<=limit ? Math.min(limit,effort+2.52*dt)
        : Math.max(0,effort-release*dt)
      if(!effort){
        load=rate=0
        return
      }
      // Brace on the accepted drag before the skiff breaks away. The
      // moving rope then carries the weight, even as the gap narrows.
      const strain=working ? Math.max(.9*smoothstep(gap,0,.065),s.towTension) : 0
      load=lerp(load,strain,1-Math.exp(-(strain>load ? 23 : 10)*dt))
      // A pause settles the grip. Reverse the working hand only when
      // the line itself changes direction, even if the drag reversed first.
      const speed=working && dt>0 ? s.towSpeed || (travel-lastTravel)/dt : 0
      rate=lerp(rate,clamp(speed/.16,-1,1),1-Math.exp(-26*dt))
    },
    plant(before:Step,after:Step) {
      // His head follows the skiff while the boots brace on the boards.
      // Let the stance turn again as the grip opens. A step always wins.
      if(!effort || after.speed>=.02 || before.speed>=.02 || after.walk>.04)return
      const weight=smoothstep(effort,0,pickup)
      for(let i=0;i<2;i++){
        const a=before.soles[i],b=after.soles[i]
        b.p.lerp(a.p,weight)
        b.yaw=lerp(b.yaw,a.yaw,weight)
        b.pitch=lerp(b.pitch,a.pitch,weight)
        b.roll=lerp(b.roll,a.roll,weight)
      }
    },
    sample(alpha:number,free:number,quiet:number) {
      const take=lerp(lastEffort,effort,alpha)
      const reach=smoothstep(take,0,pickup),grip=smoothstep(take,pickup,closed),tension=smoothstep(take,closed,extended)
      pose.gather=.35*reach+.18*grip+.47*tension
      pose.check=quiet*free*lerp(lastLook,look,alpha)
      contact.reach=reach*free
      // Keep the rope in the palm until the thumb has opened. It returns
      // along the same path before the fingers can curl around it again.
      pose.seated=smoothstep(reach,.74,1)*smoothstep(free,.32,.84)
      contact.grip=grip*smoothstep(free,.84,1)
      pose.cast=tension*free
      pose.load=free*lerp(lastLoad,load,alpha)
      pose.settle=smoothstep(take,0,.48)*free
      // Four long draws with three quicker returns. Finish at the hip
      // when the eye seats at .94, before the unused tail is taken up.
      const stroke=lerp(lastTravel,travel,alpha)*(3.65/.94)
      const u=stroke-Math.floor(stroke)
      const drawing=u<.65
      const phase=Math.PI*(drawing ? u/.65 : (1-u)/.35)
      const pull=.5-.5*quiet*Math.cos(phase)
      pose.pull=pose.cast*pull
      pose.lead=pose.cast*quiet*Math.sin(phase)*lerp(lastRate,rate,alpha)*(drawing ? 1 : -1)
      // Ease the fingers and lift the knuckles on the sliding return.
      // The thumb stays around the line throughout this shorter stroke.
      const slide=Math.max(0,-pose.lead)**2
      pose.slip=.21*slide
      // Lift the open hand over the working end before closing it.
      const arc=4*contact.reach*(1-contact.reach)*(1-tension)
      pose.target.set(lerp(11.22,10.78+.39*pull,tension),
        lerp(2.38,2.49+.165*pull,tension)+.13*arc+.030*slide,
        lerp(-25.627,-25.79+.12*pull,tension)+.09*arc+.026*slide)
      if(pose.roadPickup){
        pose.target.x+=roadPoint.x-11.22
        pose.target.y+=roadPoint.y-2.38
      }
      return pose
    },
  }
}
