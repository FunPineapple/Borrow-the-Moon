import { MathUtils, Vector3 } from 'three'
import type { Context, Story } from '../api'
import type { Dinghy } from '../boats/physics'
import { REFUGES, roadX } from '../layout'
import { getShelter, routeWater } from '../journey/safety'
import { GREETING } from '../story/state'
import { peg, waitingForPip } from '../story/cord'

const {clamp,lerp,smoothstep}=MathUtils
const {sin,cos,atan2,abs,hypot}=Math
const PI=Math.PI
export const berth = -26
export const landing = roadX(berth)-.71
// Approach from down the lane. Once the keeper is clear, step across
// behind the eye and take its weight along the axis of the shoulders.
const drawYaw=1.29, stanceX=.348, biteTurn=.77
export const drawStart=.036, drawX=.193, drawZ=.119
const trailYaw=-.72, takeUp=.225, pullSeconds=1.67
const turnSeconds=.65, exitSpeed=.78
type Planar={x:number,z:number,yaw:number}

function turn(from:number,to:number) {
  return atan2(sin(to-from),cos(to-from))
}

function pose(){
  return {
    p:new Vector3(), yaw:-1.96, time:0, speed:0, cycle:0, tilt:0, roll:0,
    jump:0, pull:0, arcIn:0, arcOut:0, crouch:0, sit:1, wag:0, ears:0, gaze:0, lift:0, shake:0, atCord:false,
  }
}
type Pose=ReturnType<typeof pose>

function refuge(z:number) {
  let best=-61
  for(const site of REFUGES) if(abs(z-site)<abs(z-best))best=site
  return best
}

/** All contact points are authoritative simulation coordinates, never the
 * last rendered boat transform. The pet shares the keeper's refuge rule. */
export function follow(ctx:Context,story:Story) {
  const {sim,keeper:k}=ctx
  const start=new Vector3(), end=new Vector3(), normal=new Vector3()
  const hull:Dinghy | undefined=ctx.scene.userData.boats?.[2]
  const frames={a:pose(),b:pose()}
  let launch=-1, duration=0, landed=-1, brace=0
  let lastSide=0
  const stepPose={x:0,z:0,yaw:0}
  const approach={...stepPose,speed:0}, departure={...stepPose,cycle:0,next:0,lead:0,flight:false}
  let rejoining=false

  function leaveEye(a:Pose,flight:boolean){
    departure.x=a.p.x
    departure.z=a.p.z
    departure.yaw=a.yaw
    departure.cycle=a.cycle
    departure.flight=flight
    departure.next=2*PI*(.175+Math.round(a.cycle/(2*PI)+.26))
    departure.lead=0
  }

  // Both the fixed root and the footprints sample the same turn. Ease
  // the first and last fifth, sharing the middle evenly between steps.
  function sampleTurn(phase:number,outgoing:boolean,out:Planar){
    const u=clamp(phase,0,1)
    const f=u<.2 ? u*u/.32 : u>.8 ? 1-(1-u)**2/.32 : (u-.1)/.8
    const from=outgoing ? departure : approach
    out.yaw=from.yaw+turn(from.yaw,outgoing ? trailYaw : drawYaw)*f
    if(outgoing && departure.flight){
      // Turn on the stone, then bound across it. The first stair lies
      // behind the loaded shoulders, on the other side of the keeper.
      out.yaw=from.yaw+turn(from.yaw,-PI/2)*f
      out.x=from.x+.050*(cos(from.yaw)-cos(out.yaw))+.065*f+.028*Math.max(0,5*u-4)**2
      out.z=lerp(from.z,-46+.242,f)-.036*sin(PI*f)
    }else if(outgoing){
      // As his shoulders straighten, trade the last fifth of the
      // circular stride for an accelerating step along its tangent.
      const stride=.1*turnSeconds*exitSpeed*Math.max(0,5*u-4)**2
      out.x=from.x+.125*(cos(from.yaw)-cos(out.yaw))-stride*sin(trailYaw)
      out.z=from.z+.125*(sin(out.yaw)-sin(from.yaw))-stride*cos(trailYaw)
    }else{
      // Walk the shoulders up to the eye as the hindquarters come
      // round. Start from the actual stance, including a late whistle.
      // Carry the last stride off the shelter into the turn. A call
      // from a standstill has no incoming momentum to absorb.
      const axle=.14, carry=approach.speed*pullSeconds*takeUp*u*(1-u)**4
      out.x=lerp(from.x-axle*sin(from.yaw),peg.x+stanceX-axle*sin(drawYaw),f)+axle*sin(out.yaw)-carry*sin(from.yaw)
      out.z=lerp(from.z-axle*cos(from.yaw),peg.z+drawStart-axle*cos(drawYaw),f)+axle*cos(out.yaw)-carry*cos(from.yaw)
    }
  }

  function seat(s:Pose) {
    if(hull){
      // Top of the lidded fish box on the after thwart. It is fixed to
      // the hull, so a heeled keel changes all three contact coordinates.
      s.p.set(0,.51,-1.28).applyQuaternion(hull.rotation).add(hull.position)
      normal.set(0,1,0).applyQuaternion(hull.rotation)
      s.tilt=atan2(normal.x*sin(s.yaw)+normal.z*cos(s.yaw),normal.y)
      s.roll=atan2(-normal.x*cos(s.yaw)+normal.z*sin(s.yaw),normal.y)
    } else {
      s.p.copy(story.skiff)
      s.p.y+=.26
    }
  }

  function reset(){
    launch=landed=-1
    duration=brace=lastSide=0
    rejoining=false
    story.rescued=false
    frames.a=pose()
    frames.b=pose()
    seat(frames.a)
    seat(frames.b)
    story.pet.copy(frames.b.p)
  }

  function update(dt:number){
    const a=frames.b, b=frames.a
    frames.a=a
    frames.b=b
    const t=sim.time
    b.time=t
    b.p.copy(a.p)
    b.yaw=a.yaw
    b.cycle=a.cycle
    b.pull=b.arcIn=b.arcOut=0
    b.atCord=false
    b.speed=b.jump=b.crouch=b.shake=b.tilt=b.roll=0
    let sit=0, gaze=0, lift=0, wag=.12, ears=0
    const side=k.x-roadX(k.z)

    if(launch<0) {
      seat(b)
      const distance=hypot(k.x-b.p.x,k.z-b.p.z)
      const seen=smoothstep(-k.z,14,24)
      // Check the water only when poised to jump. The same sample
      // supplies both safety thresholds and the landing height.
      const poised=story.stop==='skiff' && story.secured && !k.home &&
        abs(k.z-berth)<.08 && abs(side)<.25
      const water=poised ? routeWater(sim) : undefined
      const stone=water?.low && !water.alarm ? sim.sample(landing,berth) : undefined
      const ready=stone && stone.depth<.045 && stone.surface<.095
      brace=ready?brace+dt:Math.max(0,brace-dt*2)
      sit=1-smoothstep(story.hauled+.22*seen,.22,.78)
      const toKeeper=atan2(b.p.x-k.x,b.p.z-k.z)
      const toStone=atan2(b.p.x-landing,b.p.z-berth)
      const desired=-2.08 + turn(-2.08,toStone)*smoothstep(story.hauled,.25,1)
      b.yaw+=turn(a.yaw,desired)*(1-Math.exp(-6*dt))
      gaze=clamp(turn(b.yaw,toKeeper),-1.18,1.18)*(.4+.6*seen)
      lift=clamp(atan2(k.y+1.12-b.p.y,distance),-.25,.43)*seen
      ears=seen
      wag=.08+.69*seen+.16*story.hauled
      b.crouch=smoothstep(brace,.16,.45)
      if(ready && brace>=.47){
        start.copy(b.p)
        end.set(landing,stone.bed,berth)
        launch=t
        duration=clamp(.51+.043*start.distanceTo(end),.56,.73)
      }
    } else if(landed<0) {
      // Interpolate under constant gravity with a launch speed chosen to
      // clear the gunwale and land on the first dry row of stones.
      const f=clamp((t-launch)/duration,0,1)
      b.p.lerpVectors(start,end,f)
      b.p.y+=4.905*duration*duration*f*(1-f)
      b.jump=f
      b.crouch=1-smoothstep(f,0,.15)
      b.tilt=.37*cos(f*PI)*sin(PI*f)**.5
      ears=.9
      wag=.18
      if(f>=1){
        landed=t
        story.rescued=true
      }
    } else {
      // The doorstep stays dry. Keep Pip within reach through the greeting.
      const flood=!k.home && routeWater(sim).alarm
      const age=t-landed
      const onStairs=side>.05
      const safeSite=getShelter(k)
      if(flood || safeSite!==null || k.z< -48.1)rejoining=false
      const comingDown=side<lastSide-1e-5
      const waiting=age<GREETING && !flood && safeSite===null && !onStairs
      const gap=.54
      let tz=k.z+gap
      let tx:number
      let pace=2.75
      let ledgeHeading:number|undefined
      let working=false, leaving=false
      // A flood releases the cord. The pawl holds the farthest notch
      // reached while the loose line springs back to nose height.
      if(safeSite!==null||flood)b.pull=Math.max(0,a.pull-dt*(1.8+3.5*a.pull))
      // Carry the last shiver into the first stride. Never start one
      // on the run or prolong it beyond the ordinary settling time.
      if(!waiting && a.shake>0)
        b.shake=Math.max(0,Math.min(a.shake-8*dt,1-smoothstep(age,.52,.65)))
      if(waiting){
        tx=end.x
        tz=end.z
        b.crouch=sin(PI*clamp(age/.22,0,1))*.75
        b.shake=smoothstep(age,.18,.29)*(1-smoothstep(age,.52,.65))
      } else if(safeSite!==null && safeSite!==-61) {
        const station=safeSite
        if(station===-46){
          if(a.pull>=.25 && !a.arcOut)leaveEye(a,true)
          if(departure.flight && a.arcOut<1 && (a.arcOut || a.pull>=.25))
            b.arcOut=Math.min(1,a.arcOut+dt/.36)
        }
        const align=abs(station-b.p.z)<.285
        const beacon=station===-51, cord=station===-46
        const summit=beacon ? 2.475 : cord ? 2.51 : 2.49
        const heading=atan2(roadX(station+.08)-roadX(station-.08),.16)
        // Take the sheltered side of the step. During descent let the
        // keeper reach the foot first, then bound back onto the lane.
        const span=b.p.x-roadX(b.p.z)
        const climb=smoothstep(span,1.58,2.46)
        const lane=k.z>station+.001 && station>-46 ? lerp(-.155,.242,smoothstep(span,.81,1.52)) : .242
        // At the last three landings the handline, heel or lamp takes part
        // of the deck. Finish the climb on the open side of the boards.
        const perch=beacon ? -.08 : cord ? .16 : station===-41 ? .14 : -.21*sin(heading)
        tz=station+(align ? lerp(lane,perch,climb) : 0)
        // The keeper walks along the centre of each flight, Pip on a
        // parallel board. Measure the space behind his swinging coat in
        // world coordinates, even where the stairs cross the lane askew.
        const target=roadX(tz)+summit
        tx=align
          ? Math.min(target,b.p.x+.58,comingDown ? k.x+.68 : target)
          : roadX(station)-.34
        // Round the steepest turn just behind the swinging light.
        pace=beacon ? 4.15 : 5.15
        // The steeply skewed landing turns the other way at the last
        // bend. Sit along its planks, with the muzzle clear of the coat.
        ledgeHeading=beacon ? heading-.05 : heading+PI-(cord ? .27 : 0)
      } else if(safeSite===-61 || (flood && k.z<=-61)){
        tz=Math.min(k.z+.55,-61)
        tx=roadX(tz)-.48
        pace=4.8
      } else if(story.pipLine>=0 && story.pipLine<1 && !flood && k.z< -36) {
        // Stay close to the keeper's refuge until the last few steps.
        // Back up with the cloth between the teeth to throw the lever.
        b.pull=a.pull
        const tug=smoothstep(b.pull,.31,.84)
        const endZ=peg.z+.34
        tz=Math.max(endZ,k.z-1.12)
        const align=1-smoothstep(tz,endZ,endZ+1.65)
        tx=lerp(roadX(tz)-.92,peg.x+.115,align)
        pace=3.56
        working=a.pull>0 || (tz===endZ && hypot(b.p.x-tx,b.p.z-tz)<.215)
        if(working && k.z<=-45.965){
          tx=peg.x+stanceX+drawX*tug
          tz=peg.z+drawStart+drawZ*tug
          b.pull=Math.min(1,b.pull+dt/pullSeconds)
          if(!a.pull){
            approach.x=a.p.x
            approach.z=a.p.z
            approach.yaw=a.yaw
            approach.speed=a.speed
          }
          // Interrupting the turn clears its phase. Residual tension
          // while the cord recoils must never revive a previous path.
          if(!a.pull || (a.arcIn>0 && a.arcIn<1))b.arcIn=Math.min(1,b.pull/takeUp)
          story.pipLine=Math.max(story.pipLine,b.pull)
        }
      } else if(k.home || (story.stop && story.stop!=='bell')) {
        tz=k.z+.33
        tx=roadX(tz)-(k.home ? .76 : .61)
      } else {
        // Behind the belfry, keep a tail's length to the iron heel. A
        // stable shoulder line lets him sit and leave without a sidestep.
        // End the roaming stride at the red loop. At a standstill even
        // a small lateral sway can turn the whole dog across the road.
        const nearLoop=k.z<=-45.45 && !flood && safeSite===null && waitingForPip(story)
        const stop=nearLoop && k.z===-46
        const roam=nearLoop ? smoothstep(k.z,-46,-45.45) : smoothstep(abs(tz+60.46),0,.84)
        // Let the keeper open the gap. At twice that distance Pip's
        // target joins the usual trail with the same forward velocity.
        leaving=!flood && k.z>berth-2*gap
        const u=leaving ? Math.max(0,(berth-k.z)/(2*gap)) : 1
        if(leaving)tz=berth-gap*u*u
        if(!flood && a.pull===1){
          leaveEye(a,false)
          rejoining=true
        }
        if(rejoining){
          if(a.arcOut<1 && (a.arcOut>0 || a.pull===1))
            b.arcOut=Math.min(1,a.arcOut+dt/turnSeconds)
          // Match the trailing target's first speed to the tangent.
          // Ease back to the usual gap as the keeper lengthens his stride.
          if(a.arcOut===1)departure.lead=tz-a.p.z+exitSpeed*cos(trailYaw)/9
          tz-=departure.lead*(1-smoothstep(-k.z,46.78,48.1))
        }
        tx=roadX(tz)-.54+.075*sin(t*2.1)*roam
        if(rejoining){
          const join=smoothstep(-k.z,46.58,47.25)
          tz=lerp(Math.min(a.p.z,tz),tz,join)
          tx=lerp(a.p.x+(tz-a.p.z)*Math.tan(trailYaw),tx,join)
          ledgeHeading=trailYaw
        }
        // Give the passing boot room before drifting back to his side.
        if(!flood && k.z>berth-1.85)tx=lerp(landing,tx,smoothstep(berth-k.z,.45,1.85))
        b.atCord=stop && hypot(b.p.x-tx,b.p.z-tz)<.09
      }
      // Finish a descent before turning onto the longitudinal lane. This
      // also covers an emergency climb cancelled halfway up a narrow stair.
      const lastRefuge=refuge(b.p.z)
      if (lastRefuge!==-61 && abs(lastRefuge-b.p.z)<.35 &&
          abs(lastRefuge-tz)>.26 && b.p.x-roadX(b.p.z)>.05) {
        tz=lastRefuge+.242
        tx=roadX(tz)-.25
        pace=3.8
      }
      const arc=b.arcIn||b.arcOut
      if(arc){
        sampleTurn(arc,b.arcOut>0,stepPose)
        tx=stepPose.x
        tz=stepPose.z
      }
      const dx=tx-b.p.x, dz=tz-b.p.z
      const d=hypot(dx,dz)
      const speed=arc ? d/dt : Math.min(pace,d*9,a.speed+dt*(pace>3 ? 27 : 12))
      const step=arc ? d : Math.min(d,speed*dt)
      if(arc){
        b.p.x=tx
        b.p.z=tz
      }else if(step>1e-5){
        b.p.x+=dx*step/d
        b.p.z+=dz*step/d
      }
      b.p.y=sim.sample(b.p.x,b.p.z).bed
      b.speed=b.arcIn===1 ? 0 : step/dt
      if(b.arcOut){
        const u=b.arcOut
        b.cycle=lerp(departure.cycle,departure.next,smoothstep(u,0,1))+
          u*u*(u-1)*turnSeconds*exitSpeed*2*PI/.69
      }
      else b.cycle+=step*2*PI/lerp(.69,1.18,smoothstep(speed,1.9,4.8))
      const toKeeper=atan2(b.p.x-k.x,b.p.z-k.z)
      const moving=speed>.12 && !b.atCord
      // Turn from watching his boots into the first stride as it gathers
      // speed. A pause on the landing leaves Pip facing the keeper.
      const stride=leaving ? smoothstep(speed,.01,.85) : moving ? 1 : 0
      // Stand between the two sight lines so either is in reach of his neck.
      const targetYaw=working && b.pull>0 ? drawYaw
        : working ? atan2(b.p.x-peg.x,b.p.z-peg.z)
        : b.atCord ? toKeeper+.5*turn(toKeeper,atan2(b.p.x-peg.x,b.p.z-peg.z))
        : leaving ? toKeeper+stride*turn(toKeeper,atan2(-dx,-dz))
        : moving ? atan2(-dx,-dz) : ledgeHeading??toKeeper
      // Leave the last landing by turning toward the open side.
      // The shorter turn would sweep his muzzle through the iron bar.
      let angle=turn(a.yaw,targetYaw)
      if(safeSite===-51 && comingDown && moving && b.p.z<-51 && angle>2.3)angle-=2*PI
      // If the tide calls him off the eye, turn up the road before
      // striking across to the steps. The keeper can already be on
      // the ramp while Pip is still turning on the first stone.
      if(safeSite===-46 && moving && dx>0 && angle>2.7)angle-=2*PI
      const swivel=angle*(1-Math.exp(-dt*(5+10*stride)))
      if(arc)b.yaw=stepPose.yaw
      else if(abs(b.p.z+46)<.95){
        const limit=dt*(safeSite===-46 ? 7+5*smoothstep(speed,.75,3.8) : 7)
        b.yaw+=clamp(swivel,-limit,limit)
      }else b.yaw+=swivel
      gaze=clamp(turn(b.yaw,toKeeper),-.92,.92)*(moving ? .17 : b.atCord ? 1 : .87)
      if(safeSite===-51)gaze=lerp(-1.01,gaze,smoothstep(b.p.z,-51,-50.82))
      lift=moving ? .045 : .48
      if(working) {
        // A small neck turn lets him take the lower strand crosswise.
        gaze=b.pull>0 ? biteTurn : 0
        lift=.094-.11*smoothstep(b.pull,.19,.37)+.17*smoothstep(b.pull,.46,.78)
        b.crouch=.58*smoothstep(b.pull,.12,.37)*(1-smoothstep(b.pull,.55,.85))
      }
      ears=moving ? .65 : .92
      wag=k.home ? 1 : moving ? .61 : .84
      sit=!moving && (k.home || !!story.stop || onStairs)?1:0
      const slope=clamp((b.p.y-a.p.y)/Math.max(.005,step),-.66,.66)
      b.tilt=lerp(a.tilt,Math.atan(slope),1-Math.exp(-dt*17))
    }
    lastSide=side
    b.sit=lerp(a.sit,sit,1-Math.exp(-dt*5))
    b.ears=lerp(a.ears,ears,1-Math.exp(-dt*9))
    b.gaze=lerp(a.gaze,gaze,1-Math.exp(-dt*8))
    b.lift=lerp(a.lift,lift,1-Math.exp(-dt*7))
    b.wag=lerp(a.wag,wag,1-Math.exp(-dt*6))
    story.pet.copy(b.p)
  }
  reset()
  return {frames,reset,update,sampleTurn}
}
