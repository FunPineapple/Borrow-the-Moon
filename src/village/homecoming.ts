import { MathUtils } from 'three'
import type { Context } from '../api'
import { reunion } from './reunion'
import { followKeeper } from './follow'
import { SCRATCH_AT } from '../story/state'
export { atDoor } from './doorstep'

const { smoothstep, clamp }=MathUtils
const onStep=2.58

/** The last movement of the moon is an invitation. Keep the trip local to
 * the house so the tide and camera can always leave first. */
export function homecoming(ctx:Context) {
  const run=reunion(),trail=followKeeper()
  const apart=()=>run.dash.active || run.previous.active || trail.follow.active || trail.previous.active
  let resume=false, remoteCall=-Infinity
  let previousHand=0, hand=0
  let previousOffer=0,offer=0
  let returning=false, trip=0, delay=0, passage=0, lead=0, beat=0, downstairs=false
  let previousKeeperStep=0, keeperStep=0, pace=0, accepted=false
  let previousClimb=0, climb=0, previousApron=0, apron=0, speed=0
  let rest=-1
  function reset(){
    run.reset()
    trail.reset()
    resume=false
    remoteCall=-Infinity
    hand=previousHand=0
    previousOffer=offer=0
    returning=downstairs=accepted=false
    trip=delay=passage=lead=beat=previousKeeperStep=keeperStep=pace=0
    previousClimb=climb=previousApron=apron=speed=0
    rest=-1
  }
  // The invitation still ends at the first left footfall. Then the
  // trailing boot joins it, and both travel up three more worn treads.
  // Hold the occupied tread through a greeting, even if the moon changes.
  function climbStair(dt:number,free:boolean) {
    previousClimb=climb
    previousApron=apron
    if(ctx.controls.reduced){
      previousClimb=climb=previousApron=apron=speed=0
      rest=-1
      return
    }
    if(!climb && !(returning && free && keeperStep===1 && previousKeeperStep===1)){
      // Coming down from above, leave time to transfer weight back to
      // the last boot before stepping from the first stone onto the quay.
      apron=Math.max(keeperStep,apron-dt/(free ? .80 : .52))
      if(previousApron===previousKeeperStep)apron=keeperStep
      return
    }
    apron=1
    if(free)rest=-1
    else if(rest<0)rest=clamp(Math.round(climb+.08*speed),1,4)
    const goal=apart() ? 4 : free ? (returning ? 4 : 0) : rest
    const rate=free ? 1/(climb<1 ? .64 : .77) : 1.96
    const target=Math.sign(goal-climb)*rate
    speed+=clamp(target-speed,-32*dt,32*dt)
    const next=climb+dt*speed
    if((goal-climb)*(goal-next)<=0){
      climb=goal
      speed=0
    }else climb=clamp(next,0,4)
  }
  function update(dt:number) {
    const {sim,keeper,story}=ctx
    if(!keeper.home||!story){reset();return}
    // Leave some play at the end of the drag. A finger slipping a few
    // pixels back after release should not send the watcher upstairs.
    const wasReturning=returning
    if(sim.moon<.045)returning=true
    else if(sim.moon>.16)returning=false
    const greeting=sim.time-story.callAt-(story.scratch??0)
    const free=greeting>=3.6-1e-8
    // Let the elbow come down under the lantern's weight if the player
    // turns the tide or whistles halfway through the welcome.
    previousOffer=offer
    const beatOfLight=story.finish-7.56
    const lifted=story.welcomeAt<0 ? smoothstep(beatOfLight,.1,.88)*(1-smoothstep(beatOfLight,3.4,4.03)) : 0
    offer+=clamp(lifted-offer,-2.48*dt,2.48*dt)
    if(ctx.controls.reduced){
      previousOffer=offer=0
      run.reset()
      trail.reset()
      remoteCall=-Infinity
      hand=previousHand=0
    }else{
      const ready=climb===4 && free && trip===delay+onStep
      run.step(dt,returning,ready,!free)
      // The keeper follows in his own lane. A whistle can reach them
      // both from a distance, but a held paw must never stall the return.
      trail.step(dt,returning && run.dash.stride>=1)
      previousHand=hand
      if(apart()){
        if(!free)remoteCall=story.callAt
        previousHand=hand=0
      }else if(remoteCall===story.callAt){
        // Wait for the last boot as well as the paws before taking over
        // a continuing hold. A tap alone never queues a bow.
        const waiting=story.scratch && greeting<=SCRATCH_AT+.045
        hand=waiting ? Math.min(SCRATCH_AT,hand+dt) :
          hand<SCRATCH_AT ? Math.max(0,hand-dt) : Math.min(3.6,hand+dt)
      }else hand=0
    }
    if(!returning)resume=false
    else if(!wasReturning&&trip>0)resume=true
    if(trip===0){
      if(!returning){
        if(apron || previousApron || climb || previousClimb)
          climbStair(dt,sim.time-story.callAt-(story.scratch??0)>=3.6-1e-8)
        return
      }
      const elapsed=story.welcomeAt<0?-1:sim.time-story.welcomeAt
      // Anyone still on the landing has further to walk. A whistle
      // partway through the trip must not restart either clock.
      passage=Math.max(1.49,elapsed)
      delay=1.12*(1-smoothstep(elapsed,1.49,3.94))
      beat=0
    }
    const before=trip, end=delay+onStep
    if(ctx.controls.reduced){
      trip=returning?end:0
      beat=4
      previousKeeperStep=keeperStep=pace=0
      accepted=resume=false
    }else{
      // Only Pip crosses the sweep of the door. His clock still owns it.
      trip=clamp(trip+(returning||run.dash.active?dt:-dt),0,end)
      if(trip>delay+2.19)beat=Math.min(4,beat+dt)
      // Pause for a real greeting. Finish accepting the invitation once
      // both hands are free, unless the tide has already turned away.
      if(!free && returning && trip===end && climb<4)resume=true
      if(!free || !returning)accepted=false
      else if(trip===end && beat>=.50 && (beat<1.27 || resume)){
        accepted=true
        resume=false
      }
      previousKeeperStep=keeperStep
      if(accepted||keeperStep>0){
        const speed=accepted?1/.84:free?-1/.80:-1/.52
        // The pose eases into its two planted ends. Brake briefly when
        // redirected in the air, clearing the rise before the bow.
        pace=keeperStep===0||keeperStep===1 ? speed :
          pace+clamp(speed-pace,-27*dt,27*dt)
        keeperStep=clamp(keeperStep+dt*pace,0,1)
      }
    }
    climbStair(dt,free)
    if(story.welcomeAt>=0 && !downstairs){
      // A call can catch the watcher on the way down or on the very
      // tick the tide turns. Once her face leaves the upstairs pane
      // she goes on to the kitchen, even if the door closes again.
      const reach=Math.max(before,trip), through=passage+reach*1.32
      if(reach>delay+1.30)downstairs=true
      else if(through>=2.30-1e-8)lead=Math.max(lead,through-(sim.time-story.welcomeAt))
    }
  }
  return {reset,update,
    dash:run.dash,previousDash:run.previous,
    follow:trail.follow,previousFollow:trail.previous,
    get remoteCall(){return remoteCall},
    get hand(){return hand},
    get previousHand(){return previousHand},
    get offer(){return offer},
    get previousOffer(){return previousOffer},
    get declined(){return beat>=1.27 && !accepted && !resume && !climb && !keeperStep},
    get previousClimb(){return previousClimb},
    get climb(){return climb},
    get previousApron(){return previousApron},
    get apron(){return apron},
    get previousKeeperStep(){return previousKeeperStep},
    get keeperStep(){return keeperStep},
    get away(){return smoothstep(trip,.07,.84)},
    get downstairs(){return downstairs},
    get entry(){return trip-delay},
    get open(){return smoothstep(trip-delay,.85,2.10)},
    get step(){return smoothstep(trip-delay,1.72,2.45)},
    get wave(){return smoothstep(beat,.09,.54)*(1-smoothstep(beat,1.27,1.87))*
      smoothstep(trip-delay,2.13,onStep)},
    landing(welcome:number){
      if(downstairs)return -1
      // A press can be drawn before the next fixed update.
      const stairs=trip>0 ? passage+trip*1.32 : -1
      return welcome>=0 ? Math.max(stairs,welcome+lead) : stairs
    }
  }
}

export type Welcome=ReturnType<typeof homecoming>
