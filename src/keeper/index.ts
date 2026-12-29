import { Euler, MathUtils, Mesh, Quaternion, Sprite, Vector3 } from 'three'
import type { Context, System } from '../api'
import { createFigure } from './figure'
import { advance, deckTurn, makeStep, rollToe } from './gait'
import { createLantern } from './lantern'
import { bindOilskin } from './skin'
import { GREETING, SCRATCH_AT } from '../story/state'
import { reach } from './answer'
import { haulPose } from './haul'
import { purchase } from './purchase'
import { ringPose } from './ring'
import { sight } from './sight'
import { porch } from './porch'
import { createFollow } from './follow'
import { followFit } from './followFit'
import { followCarry } from './followCarry'
import { emptyFollow, readFollow } from '../village/follow'
import { climbDog } from '../terrier/hearth'
import { runPoint } from '../village/reunion'

const { lerp, clamp, smoothstep } = MathUtils
const {sin, cos} = Math

/** Pose from interpolated gait and two-bone IK. The wrists inherit the
 * shoulder arc but the lantern's inertial frame stays aligned with gravity. */
export default function keeper(ctx: Context): System {
  const {scene, keeper: k, sim} = ctx
  const {root,pelvis,torso,head,eyes,legs,arms,bag,coat,grip,spill} = createFigure()
  const skin = bindOilskin(root,coat)
  scene.userData.entrance?.spill?.dress(root,'keeper')
  const gesture = reach(arms[0],head,torso)
  const watchLamp=sight(ctx,torso,head,eyes)
  const haul=haulPose()
  const braceLine=purchase()
  const bell=ringPose()
  scene.userData.keeperHaul=haul.contact
  scene.userData.keeperHome=root.position
  const stairs=porch(), dogAtHome=new Vector3()
  const climbOn=createFollow(ctx.quality==='low'), frame=emptyFollow(), fitter=followFit()
  const carryUp=followCarry(root,torso,head,bag,arms)
  const lamp = createLantern(ctx)
  root.name = 'The keeper'
  scene.add(root)
  arms[1].end.add(lamp.root)
  const feet = [new Vector3(),new Vector3()]
  const target = new Vector3()
  const angle = new Euler()
  const orientation = new Quaternion()
  let a = makeStep(), b = makeStep()
  let outflow = 0, previousOutflow = 0
  let welcomed = false, welcomeTime = -10, greeting = 0, previousGreeting = 0
  let arrived = Infinity
  let lastTug = 0, tugTime = -Infinity
  let checking=0, previousCheck=0

  function reset() {
    haul.reset()
    bell.reset()
    watchLamp.reset()
    outflow = previousOutflow = 0
    welcomed = false
    welcomeTime = -10
    arrived = Infinity
    checking=previousCheck=0
    lastTug = 0
    tugTime = -Infinity
    greeting = previousGreeting = 0
    a = makeStep()
    b = makeStep()
    advance(a,b,k,sim,0)
    advance(b,a,k,sim,0)
    scene.userData.keeperStep=b
    render(0,1)
  }

  function update(dt: number) {
    const c = b
    b = a
    a = c
    advance(b,a,k,sim,dt)
    scene.userData.keeperStep=b
    // Follow water actually leaving the pool. Ease through a pause or
    // reversal of the wheel without answering each ratchet tooth.
    previousOutflow = outflow
    const stream = k.waiting && !ctx.controls.reduced ? smoothstep(sim.flow,.5,4.7) : 0
    if (stream || outflow) {
      outflow = lerp(outflow,stream,1-Math.exp(-5.5*dt))
      if (!stream && outflow<.001) outflow = 0
    }
    // The terrier updates next. His latest draw still belongs to step a.
    // Keep the last loaded pose so the arm can relax more slowly than
    // the line springs back, even on a second interrupted attempt.
    const dog=scene.userData.terrier
    if(dog?.b.pull>0 && dog.b.pull>=dog.a.pull){
      lastTug=dog.b.pull
      tugTime=a.time
    }
    haul.update(k,ctx.story,dt,sim.time)
    haul.plant(a,b)
    deckTurn(a,b,ctx.story?.stop==='skiff')
    bell.update(k,ctx.story,dt)
    watchLamp.update(dt)
    if(k.home && arrived===Infinity)arrived=sim.time
    // Backing down, check the next stone on Pip's side. The boots can
    // reverse at once. The shoulders take a moment to follow.
    if(k.home && !ctx.controls.reduced){
      const steps=scene.userData.entrance
      previousCheck=checking
      const back=steps && (steps.climb<steps.previousClimb ||
        (checking && steps.apron<steps.previousApron))
      const free=!ctx.story || sim.time-ctx.story.callAt-(ctx.story.scratch??0)>=3.6
      checking=clamp(checking+dt*(back && free ? 3.35 : -2.1),0,1)
    }else checking=previousCheck=0
    if (ctx.story?.rescued && !welcomed) {
      welcomed = true
      welcomeTime = sim.time
    }
    // He brings his free hand down to the terrier's brow. A fresh flood
    // interrupts the greeting as soon as his first foot leaves the stone.
    previousGreeting = greeting
    const age = sim.time - welcomeTime
    const still = k.speed < .02 && Math.abs(k.z+26)<.04 && Math.abs(k.x-9.25)<.12
    // Lift as he turns back to the road so the fingertips clear the far ear.
    const bow = smoothstep(age,.16,.68)*(1-smoothstep(age,GREETING-.64,GREETING-.11))
    greeting = still ? bow : Math.max(0, greeting-dt*7)
  }

  function render(_dt: number, alpha: number) {
    const t = lerp(a.time,b.time,alpha)
    const welcome = lerp(previousGreeting,greeting,alpha)
    const called = ctx.story?.callAt??-100
    const since = t-called
    // If the dog lands during the whistle, lower the hand before the bow.
    const free = welcomeTime<0 || called>welcomeTime+GREETING ? 1
      : called<welcomeTime ? 1-smoothstep(t-welcomeTime,0,.16) : 0
    // Allow time to release the painter or ring. The hand stays on
    // the brass briefly after the journey has cleared the bell stop.
    const ringing=bell.amount(alpha)
    const rise = ctx.story?.stop === 'skiff' ? .24 : .18+.03*ringing
    const whistle = free*smoothstep(since,0,rise)*(1-smoothstep(since,.47,.81))
    // Drop the keeper's gaze to the little helper, then look up as the
    // lamps catch in turn. Do not carry that gesture onto the storm steps.
    const line=ctx.story?.pipLine??1
    const landing=(1-smoothstep(Math.abs(k.z+46),.075,.62))*(1-smoothstep(k.y,.51,.95))
    const thanks=landing*(1-smoothstep(line,.65,.98))*(1-whistle)
    const entrance=k.home && scene.userData.entrance
    const dash=entrance?.dash
    const following=entrance?.follow?.active&&!ctx.controls.reduced
    const away=following || (dash?.active&&!ctx.controls.reduced)
    const glance = away?0:Math.max(thanks,free*smoothstep(since,.02,.36)*(1-smoothstep(since,1.08,1.58)))
    const atHome = k.home && !away && called>=arrived
    const extra = atHome ? ctx.story?.scratch ?? 0 : 0
    const age = entrance && called===entrance.remoteCall ? lerp(entrance.previousHand,entrance.hand,alpha) : since-extra
    const turn = atHome ? smoothstep(age,.28,1.16)*(1-smoothstep(age,2.59,3.34)) : 0
    const kneel = atHome ? smoothstep(age,.7,1.48)*(1-smoothstep(age,2.33,3.07)) : 0
    const bow = Math.max(welcome,kneel)
    scene.userData.keeperStroke = smoothstep(bow,.73,.99)
    const climb=entrance && !ctx.controls.reduced && (entrance.previousClimb || entrance.climb)
      ? lerp(entrance.previousClimb,entrance.climb,alpha) : 0
    scene.userData.houseClimb=climb
    // On a tread they sit side by side. Turn both sides of the greeting
    // together so the hand still meets the same spot above the ear.
    let pet=ctx.story?.pet, greetingYaw=0
    if(climb && pet){
      pet=dogAtHome.copy(pet)
      greetingYaw=climbDog(climb,pet)
    }
    const f=following ? climbOn.pose(readFollow(entrance,frame,alpha),root.position) : undefined
    const yaw = f?.yaw ?? (lerp(a.yaw,b.yaw,alpha)+(1.02+greetingYaw)*turn)
    const yawSin = sin(yaw), yawCos = cos(yaw)
    const phase = lerp(a.stride,b.stride,alpha)
    const walk = lerp(a.walk,b.walk,alpha)
    const run = lerp(a.run,b.run,alpha)
    const lift = lerp(a.raise,b.raise,alpha)
    const look = lerp(a.look,b.look,alpha)
    const sluice = ctx.controls.reduced ? 0 : lerp(previousOutflow,outflow,alpha)
    const swing = lerp(a.swing,b.swing,alpha)
    const quiet = ctx.controls.reduced ? .2 : 1
    const available=1-Math.max(whistle,bow)
    // Pip sets his paws, backs up under load, then lets go. Follow the
    // pull at his mouth. The light mechanism retains its last notch even
    // when a flood takes the cord out of his teeth.
    let lean=0, elbow=0, curl=0, tails=0
    if(landing && line>0 && line<1){
      const dog=scene.userData.terrier
      const loose=dog && (dog.b.pull<dog.a.pull || !dog.b.pull)
      const p=loose ? lastTug : dog ? lerp(dog.a.pull,dog.b.pull,alpha) : line
      const attend=landing*available*quiet*(1-(loose ? smoothstep(t-tugTime,0,.22) : walk))
      lean=attend*smoothstep(p,.18,.44)*(1-smoothstep(p,.55,.86))
      elbow=attend*smoothstep(p,.24,.52)*(1-smoothstep(p,.61,.93))
      curl=attend*smoothstep(p,.31,.61)*(1-smoothstep(p,.68,.99))
      // The heavier back pleats follow the shoulder as the wrist turns.
      tails=.56*curl
    }else if(landing && line===1 && b.z< -46 && t-tugTime<.6){
      // As he turns onto the road, the loose tails follow a fraction
      // later. A return from shelter must not replay that first turn.
      const distance=-46-lerp(a.z,b.z,alpha)
      const dt=b.time-a.time
      tails=quiet*landing*smoothstep(distance,0,.042)*(1-smoothstep(distance,.042,.18))
        *smoothstep(a.yaw-b.yaw,.5*dt,2*dt)*(1-smoothstep(t-tugTime,.4,.6))
    }
    const {cast,pull,lead,load,check,slip,settle,roadPickup,gather,seated,target:lineGoal,contact}=haul.sample(alpha,available,quiet)
    const delay=.14*smoothstep(ringing,0,.77)
    const call=Math.max(0,(whistle-delay)/(1-delay))*(1-.5*contact.reach-.5*contact.grip)
    const ring=bell.sample(alpha,ringing,call,quiet)
    const hold=ring.reach, weight=ring.load
    const set=hold*(1-walk), leadTurn=hold*clamp(.91-yawSin,0,.53)
    const take=contact.reach
    const draw=braceLine(take,cast,pull,lead,load,quiet,settle)
    // The hips initiate each pull. Both boots keep their world anchors.
    const bend=draw.bend-.145*hold-.14*weight-.055*lean
    // He keeps his shoulders over the working line even as his head
    // and feet track the skiff rocking across the channel.
    const square=take ? clamp(Math.atan2(sin(1.43-yaw),cos(1.43-yaw)),-.45,.31)*take*smoothstep(yawSin,.32,.86) : 0
    const twist=draw.twist+square+.19*hold-.08*weight+.74*leadTurn-.048*lean
    let braceZ=draw.back-.03*set-.032*weight
    const breath = quiet * (.72*sin(2.17*t)+.28*sin(t*1.81))
    const shift = quiet * sin(t*.98+.43)
    const cycle = walk*cos(phase-.1)
    const transfer = -sin(phase-.17)*walk
    if(!f){
      root.position.set(lerp(a.x,b.x,alpha),lerp(a.y,b.y,alpha),lerp(a.z,b.z,alpha))
      if(climb)stairs.prepare(climb,root.position)
    }
    root.rotation.y = yaw

    // Lower the hip just enough for the leading boot on a descending step.
    let sway = .032*transfer+(.014*shift+.01)*(1-walk)+draw.sway-.048*set-.048*weight
    const grade = lerp(a.grade,b.grade,alpha)
    // Anticipate the next heel strike on grades so the body doesn't
    // suddenly drop as the trailing foot reaches full extension.
    const brace = Math.abs(grade)*(.19+.115*cos(phase*2-grade*1.5))
    let height = .858 + .004*breath - walk*(.039*(1+cos(phase*2))+brace) - .044*run - .19*bow-.06*kneel
    height+=draw.height-.042*set-.14*weight-.016*ring.lead
    // Lean over the right boot before lifting the left. Follow the same
    // arc back off the stone if a whistle or the tide calls him away.
    let strideToStep=0, riseToStep=0, clearance=0, bank=0, incline=0
    if(!f && entrance && (entrance.apron || entrance.previousApron || entrance.keeperStep || entrance.previousKeeperStep)){
      const p=lerp(entrance.previousApron??entrance.previousKeeperStep,entrance.apron??entrance.keeperStep,alpha)
      const unload=smoothstep(p,0,.28), load=smoothstep(p,.56,1)
      riseToStep=smoothstep(p,.09,.43)
      strideToStep=smoothstep(p,.18,.83)
      clearance=riseToStep-smoothstep(p,.68,.91)
      // Sit into the supporting leg, then follow the left knee up.
      sway+=.063*unload-.131*load
      braceZ-=.046*strideToStep+.079*load
      height-=.024*unload-.017*load
      bank=.163*load-.070*unload
      incline=.032*riseToStep+.053*strideToStep
    }
    const swingUp=climb&&!f ? stairs.pose.swing : 0
    if(climb&&!f){
      const {join,shift,roll,load,pulse}=stairs.pose
      const back=1-join
      sway+=.068*join+shift
      braceZ+=.125*join-.030*pulse
      height+=.007*join-load
      bank=bank*back+roll
      incline=incline*back+.075*pulse
      strideToStep*=back
    }
    const fit=f ? fitter(f,breath,shift) : undefined
    if(fit){
      sway=fit.sway
      height=fit.height
      braceZ=fit.braceZ
    }
    for (let i=0;i<2;i++) {
      const p = feet[i].lerpVectors(a.soles[i].p,b.soles[i].p,alpha).sub(root.position)
      if(f){
        p.copy(f.shoes[i]).sub(root.position)
      }else if(climb){
        const x=p.x-(i ? 0 : .045)
        p.copy(stairs.shoes[i]).sub(root.position)
        p.x=lerp(x,p.x,stairs.lateral[i])
      }else if(!i && riseToStep){
        // Seat the heel on the first worn tread in world space before
        // turning toward Pip. The toe must clear the nose on both passes.
        p.x-=.045*strideToStep
        p.z=lerp(p.z,-69.145-root.position.z,strideToStep)
        p.y=lerp(p.y,2.334-root.position.y,riseToStep)+.039*clearance
      }
      p.set(p.x*yawCos-p.z*yawSin,p.y,p.x*yawSin+p.z*yawCos)
      const x = p.x - sway - legs[i].upper.position.x
      height = Math.min(height,p.y+Math.sqrt(Math.max(.25,.788**2 - x*x - (p.z-braceZ)**2)))
    }
    pelvis.position.set(sway,Math.max(.595,height),braceZ)
    for (let i=0;i<2;i++) {
      const {upper,lower,end} = legs[i]
      // Keep the gait's hip height and lamp path. Only the leg follows
      // the original contact while the lane shifts beneath a planted boot.
      let l=a.soles[i], r=b.soles[i]
      if (!f && (a.pivot || b.pivot || a.supports[i].weight || b.supports[i].weight)) {
        if (a.pivot || a.supports[i].weight) l=a.supports[i]
        if (b.pivot || b.supports[i].weight) r=b.supports[i]
        const p=feet[i].lerpVectors(l.p,r.p,alpha).sub(root.position)
        p.set(p.x*yawCos-p.z*yawSin,p.y,p.x*yawSin+p.z*yawCos)
      }
      target.copy(feet[i]).sub(pelvis.position).sub(upper.position)
      angle.set(lerp(l.pitch,r.pitch,alpha),lerp(l.yaw,r.yaw,alpha)-yaw+(i ? -.055 : .055)+turn*(i ? .48 : .92),
        lerp(l.roll,r.roll,alpha),'YXZ')
      const old=a.supports[i], next=b.supports[i]
      if (!f && (old.weight || next.weight)) {
        angle.x-=rollToe(target,angle.y,angle.x,angle.z,
          lerp(old.drive,next.drive,alpha),lerp(old.weight,next.weight,alpha))
      }
      const d = clamp(target.length(),.1,.79)
      const thigh = .40, shank = .39
      const heading = Math.atan2(-target.z,Math.hypot(target.x,target.y))
      const spread = Math.atan2(target.x,-target.y)
      const flex = Math.acos(clamp((d*d+thigh**2-shank**2)/(2*thigh*d),-1,1))
      upper.rotation.set(heading+flex,0,spread,'ZXY')
      lower.rotation.x = -Math.acos(clamp((d*d-thigh**2-shank**2)/(2*thigh*shank),-1,1))
      if(f){
        angle.set(f.toes[i],f.yaws[i]-yaw,0,'YXZ')
      }else if(climb){
        angle.x=stairs.toes[i]
        angle.y-=turn*(i ? .48 : .92)
      }else if(!i && riseToStep){
        angle.x+=.06*clearance
        angle.y-=.92*turn*strideToStep
      }
      end.quaternion.copy(upper.quaternion).multiply(lower.quaternion).invert()
        .multiply(orientation.setFromEuler(angle))
    }

    const angleToPet=pet?Math.atan2(root.position.x-pet.x,root.position.z-pet.z)-yaw:0
    const watch=clamp(Math.atan2(sin(angleToPet),cos(angleToPet)),-1,1)*glance*(1-turn)
    torso.rotation.set(-.043-.057*walk-.15*run+.012*breath-.74*bow-.11*thanks+bend-incline-.08*sluice,
      .117*cycle+.018*shift+.11*look+.89*turn+.11*watch+twist+.41*swingUp,
      -.034*transfer+.014*shift+.022*lift+draw.bank+.128*hold+.108*weight+.026*lean+bank,'YXZ')
    head.rotation.set(.031-.049*walk-.085*lift+.018*breath+.065*run-.29*bow-.12*glance+.15*whistle-.24*thanks-.84*bend-.25*sluice
      -.35*hold-.32*weight+.78*incline+draw.nod, -.089*cycle+.83*look+(1-walk)*.084*shift+.33*watch+.18*turn-twist+.84*hold+1.17*leadTurn,
      .015*transfer-.056*lift-.12*hold-.62*bank+draw.chin)
    if(check){
      const glance=check*(1-smoothstep(yawSin,.08,.82))
      head.rotation.y+=.87*glance
      head.rotation.x-=.095*glance
      torso.rotation.y+=.24*glance*glance
    }
    if(away && dash?.active){
      const before=entrance.previousDash
      const weight=smoothstep(lerp(before.launch,dash.launch,alpha),0,1)*available
      runPoint(lerp(before.stride,dash.stride,alpha),dogAtHome)
      const dx=root.position.x-dogAtHome.x,dz=root.position.z-dogAtHome.z
      const pitch=Math.atan2(dogAtHome.y+.5-root.position.y-1.44,Math.hypot(dx,dz))
      head.rotation.x+=weight*clamp(pitch,-.52,.19)
      head.rotation.y+=weight*clamp(Math.atan2(dx,dz),-.70,.70)
    }
    const ledge=(1-smoothstep(Math.abs(root.position.z+51),0,.4))*smoothstep(root.position.y,1.3,1.68)*(1-walk)
    coat.rotation.set(-.058*walk-.045*run+.018*shift+.155*ledge,-.155*cycle,.051*transfer+.018*shift+.045*ledge)
    if(fit)coat.rotation.set(fit.pitch,fit.yaw,fit.roll)
    bag.rotation.set(-.055-.105*walk*sin(phase-.4),.032*cycle,-.037+.038*transfer)
    arms[0].upper.rotation.set(-.25-(.36+.17*run)*cycle+1.045*welcome+.75*kneel+.056*lean+swingUp,
      .025,-.26-.056*walk+.72*welcome-.038*elbow,'ZXY')
    arms[0].lower.position.y = -.31+.022*welcome
    arms[0].lower.rotation.x = .52+.31*run+.09*lift+.22*elbow
    if(welcome){
      // Let the elbow follow the last shake. Roll the shoulder towards
      // the crown and take up some of the swing as the fingertips settle.
      const age=t-welcomeTime,stroke=sin(8.8*age)
      const pat=welcome*smoothstep(age,.58,.83)*(1-smoothstep(age,1.63,1.94))
      arms[0].upper.rotation.z+=.062*pat
      arms[0].upper.rotation.x+=(.018-.013*stroke)*pat
      // Bend a little more to take the hand up before it swings away.
      const clear=smoothstep(age,1.51,1.68)
      arms[0].lower.rotation.x+=(.094+.041*stroke+.145*clear)*welcome-.064*pat
    }
    // His gaze leads the lamp down to the stones as the sluice drains.
    const level = lerp(lift*(1-.21*smoothstep(sluice,.12,1)),.74,kneel)
    // On the narrow outer crossing, carry the lamp above the ramp stones.
    // Reach a little further with the lamp to leave the crown clear.
    const carry = smoothstep(-root.position.z,10,14)*(1-level)
    arms[1].upper.rotation.set(-.14+1.20*level+.53*carry+.185*cycle*(1-level)+.58*bow+.4*kneel-.64*bend-.42*swingUp,
      -.13-.165*level-.29*carry-.15*kneel-.58*twist,-.02*transfer+.398+.1*level+.11*carry-.26*kneel,'YZX')
    arms[1].lower.rotation.x = .56+.45*level+.67*carry+.19*run-.076*cycle-.44*kneel
    if(!ctx.controls.reduced && (previousCheck || checking)){
      const glanceDown=available*smoothstep(lerp(previousCheck,checking,alpha),0,1)
      // The hood turns first. Leave room for the lamp on the far side.
      head.quaternion.premultiply(orientation.setFromEuler(
        angle.set(-.46*glanceDown,.87*glanceDown,-.075*glanceDown,'YXZ')))
      const shoulders=glanceDown*glanceDown
      torso.rotation.y+=.26*shoulders
      torso.rotation.z+=.063*shoulders
      arms[0].upper.rotation.z-=.13*shoulders
      arms[1].upper.rotation.y-=.23*shoulders
    }
    const rock=f ? carryUp(frame,f,dogAtHome,available) : 0
    // Sample the unmodified carry on every render, including a reset or seek.
    const wrist=arms[1].end.quaternion
    if(wrist.x || wrist.y || wrist.z)wrist.identity()
    arms[1].end.getWorldQuaternion(orientation)
    // The bail turns with his shoulders as he stoops. Keep the wire
    // across his knuckles without kinking the wrist against the cuff.
    lamp.root.quaternion.copy(orientation).invert().multiply(orientation.setFromEuler(
      angle.set(swing+rock+.022*shift+.064*lead+.057*ring.lead+.042*(curl-lean),
        yaw-.28+.89*turn,.046+.031*transfer+.024*shift,'YXZ')))
    // Leave the palm in place between rubs. The fingers share the same
    // easing so they never keep scratching through the quiet beat.
    const linger=extra>0 && kneel>0 ? since-SCRATCH_AT : 0
    const rub=linger ? since-.5*(linger-.58*sin(linger/.58)) : since
    const stroke=quiet*(kneel>0?7*rub:8.8*(t-welcomeTime))
    const close=ring.grip*(1-smoothstep(whistle,0,.14))
    const shade=watchLamp.sample(alpha,whistle)
    grip(lamp.root.quaternion,bow,call,stroke,contact.grip*(1-slip)+close,take+hold,curl+.24*shade*(1-call))
    if(shade>0)gesture.shade(shade,call)
    if(hold>0 && ring.target)gesture.ring(hold,ring.target.point,ring.target.rotation,call)
    if(take>0){
      // Lift the wrist outboard before turning it toward the lips.
      lineGoal.z+=.58*whistle
      lineGoal.y+=.30*whistle
      gesture.haul(take,lineGoal)
    }
    if(call>0 && !hold)gesture.call(call)
    if(kneel>0 && pet)gesture.scratch(kneel,pet,rub,greetingYaw)
    gesture.contact(contact.palm,contact.axis)
    // As the strand falls, clear the fingertips first, then bow it
    // away from the coat hem. The rope solver weights this by seated.
    lineGoal.copy(contact.palm)
    if(whistle>0 && seated>0 && seated<1){
      const loose=1-seated, drop=loose*smoothstep(whistle,0,.07)
      lineGoal.z+=drop*(1.25*loose-.96*seated**3)
      lineGoal.y-=drop*.4*seated**2
    }
    // Keep the original reach speed except when the wrist turns to whistle.
    const reachFor=lerp(take,Math.min(1,take+6*whistle),seated)
    scene.userData.belay?.(lineGoal,contact.axis,reachFor,seated,cast,gather,roadPickup)
    lamp.update(t)
    spill(k.lantern)
    const lifting=t-arrived
    if(lifting>0 && lifting<1.55 && ctx.story?.bell && !ctx.controls.reduced){
      // Lead with the shoulder, then let the elbow tuck under the raised light.
      const raise=smoothstep(lifting,0,.33)
      const tuck=smoothstep(lifting,.33,.78)
      const rest=smoothstep(lifting,.78,1.55)
      const swivel=(.070*(tuck-raise)+.165*(tuck-rest))*(atHome ? 1-smoothstep(since,0,.35) : 1)
      if(swivel){
        // Turn about the shoulder-to-bail axis to keep the hand in place.
        const {upper,lower,end}=arms[1]
        target.copy(end.position).applyQuaternion(lower.quaternion).add(lower.position).normalize()
        orientation.setFromAxisAngle(target,swivel)
        upper.quaternion.multiply(orientation)
        // Undo the swivel in forearm space so the fist keeps its original angle.
        wrist.copy(orientation.multiply(lower.quaternion).invert().multiply(lower.quaternion))
        upper.updateWorldMatrix(false,false)
        lower.updateWorldMatrix(false,false)
        end.updateWorldMatrix(false,false)
      }
    }
    const trail=quiet*(.56*cycle+.82*transfer)
    skin.flex(legs[0].upper.rotation.x,legs[1].upper.rotation.x,
      fit?.trail ?? (trail+1.5*tails+2*strideToStep),fit?.swayTail ?? (trail+.15*shift+1.45*tails-2*strideToStep))
  }

  reset()
  return {
    reset, update, render,
    dispose() {
      delete scene.userData.keeperStep
      delete scene.userData.keeperHome
      delete scene.userData.houseClimb
      delete scene.userData.keeperHaul
      delete scene.userData.keeperStroke
      root.removeFromParent()
      skin.dispose()
      root.traverse(node => {
        if (node instanceof Sprite) {
          node.material.map?.dispose()
          node.material.dispose()
          return
        }
        if (!(node instanceof Mesh)) return
        node.geometry.dispose()
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
          material.map?.dispose()
          material.dispose()
        }
      })
    },
  }
}
