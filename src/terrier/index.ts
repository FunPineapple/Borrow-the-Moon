import {
  BufferGeometry, DataTexture, Float32BufferAttribute, LinearFilter, MathUtils,
  Mesh, MeshBasicMaterial, PlaneGeometry, Points, PointsMaterial, Quaternion, Vector3,
} from 'three'
import type { Context, System } from '../api'
import { createBody } from './body'
import { createHead } from './head'
import { drawStart, drawX, drawZ, follow } from './follow'
import { climbDog, highTreads, lowTreads } from './hearth'
import { createReunion } from './reunion'
import { footing, refugeFlight, stairSupport } from './footing'
import { bindPelt } from './skin'
import { GREETING, SCRATCH_AT } from '../story/state'
import { peg } from '../story/cord'
import { roadX, roadY } from '../layout'
import { addressState, doorAnchors, IMPACT_DELAY } from '../terrain/address'
import { hullMotion } from '../boats/motion'
import { answeringWindow } from '../village/answer'
import type { Welcome } from '../village/homecoming'
import { emptyDash, readDash } from '../village/reunion'

const {sin,cos,PI,acos,hypot,atan2}=Math
const {lerp,smoothstep,clamp}=MathUtils
const tension=(pull:number)=>smoothstep(pull,.075,.32)*(1-smoothstep(pull,.71,.94))
const raised=(beat:number)=>smoothstep(beat,.1,.65)*(1-smoothstep(beat,3.4,4.15))
const answering=(age:number)=>smoothstep(age,.045,.19)*(1-smoothstep(age,1.04,1.64))

function glanceAtKeeper(toward:number,z:number){
  const angle=atan2(sin(toward),cos(toward))
  // On the cord stair, a call can pass directly behind his back.
  // Ease out of neck range before the bearing changes sign there.
  const behind=smoothstep(Math.abs(angle),2.35,PI)*(1-smoothstep(Math.abs(z+46),.72,1.05))
  return clamp(angle,-1.16,1.16)*(1-behind)
}

// Start the look before the shoulders come around. Hold an even angular
// speed in the middle and leave twice as long to settle as to set off.
function pivotLead(u:number){
  const arc=u<.11 ? u*u/.22 : u>.78 ? .835-(1-u)**2/.44 : u-.055
  return PI*(arc/.835-smoothstep(u,0,1))
}

export default function terrier(ctx: Context): System {
  if (!ctx.story) return {}
  const story=ctx.story
  const motion=follow(ctx,story)
  const support=footing(ctx.scene)
  let greetedAt=-100, sniffAt=-100, firstSight=-100, arrived=Infinity, lastTug=0
  let braceZ=0
  let down=0, previousDown=0
  let onward=0, previousOnward=0
  let cleatAt=-100, listenUntil=Infinity, knockUntil=-Infinity
  let loopAt=-100, loopEnd=Infinity
  let lantern=0, lastLight=-100
  // Each diagonal will land under the shoulders or hips at the middle
  // of its next stance. Cache the prints once, independent of frame rate.
  const prints=Array.from({length:6},()=>({x:0,z:0,yaw:0}))
  let entryPhase=0, entrySpeed=0, entryLook=0, entryLift=0
  let cutAt=-100, cutIn=0, cutOut=0
  function update(dt:number){
    const landed=story.rescued
    motion.update(dt)
    const {a,b}=motion.frames
    if((b.arcIn && !a.arcIn) || (b.arcOut && !a.arcOut)){
      const leaving=b.arcOut>0, count=leaving ? 4 : 6
      cutAt=-100
      entryPhase=a.cycle
      entrySpeed=a.speed
      // A call already in progress can have turned him much further
      // than the resting neck pose. Carry that look into the first step.
      const age=a.time-(story.callAt??-100)
      const ready=(1-.58*smoothstep(a.speed,.035,.84))*(1-a.crouch)
      // A flood can interrupt the turn with the braid still in his
      // teeth. Preserve the load's suppression of the answering look.
      const held=smoothstep(a.pull,.015,.15)*(1-smoothstep(a.pull,.81,.975))
      const listen=(1-held)*ready*answering(age)*smoothstep(age,.11,.36)*(ctx.controls.reduced ? .45 : 1)
      const dx=a.p.x-ctx.keeper.x, dz=a.p.z-ctx.keeper.z
      entryLook=lerp(a.gaze,glanceAtKeeper(atan2(dx,dz)-a.yaw,a.p.z),listen)
      entryLift=lerp(a.lift,clamp(atan2(ctx.keeper.y+1.08-a.p.y,hypot(dx,dz)),0,.53),listen)
      for(let j=0;j<count;j++)
        motion.sampleTurn(j===0 ? 0 : j===count-1 ? 1 : (j+.5)/count,leaving,prints[j])
    }else if(!b.arcIn && !b.arcOut && (a.arcIn||a.arcOut) && (a.arcIn||a.arcOut)<1){
      // Yield the last print to the first escaping stride after a flood.
      cutAt=a.time
      cutIn=a.arcIn
      cutOut=a.arcOut
    }
    if(b.pull>=a.pull){
      lastTug=b.pull
      braceZ=b.p.z
    }
    if(ctx.keeper.home){
      // Choose the next direction on the stone. A reversal in midair
      // must not spin him around before he has a paw to turn on.
      const walk=ctx.scene.userData.entrance as Welcome|undefined
      previousDown=down
      previousOnward=onward
      if(!walk || !walk.climb || ctx.controls.reduced)down=onward=0
      else if(walk.previousClimb!==walk.climb){
        const turn=1-smoothstep(Math.abs(walk.climb-Math.round(walk.climb)),.13,.32)
        down=clamp(down+(walk.climb<walk.previousClimb?1:-1)*dt*9*turn,0,1)
        onward=Math.min(1,onward+dt*5)
      }else onward=Math.max(0,onward-dt*5)
      if(arrived===Infinity){arrived=ctx.sim.time;lastLight=-100}
      // A slight rise of the moon can extinguish the late invitation
      // before the door closes. Release only the look already made.
      if(ctx.controls.reduced)lastLight=-100
      else if(story.finish>7.35 && (story.finish<11.5 || lantern)){
        lastLight=ctx.sim.time
        lantern=raised(story.finish-7.35)
      }
      // A second whistle clears the scratch clock. Remember that Pip was
      // under the hand, so he never starts a belated look at the kitchen.
      if(listenUntil===Infinity && story.welcomeAt>=0){
        // A knock can bring the watcher down before the first whistle.
        // A later call must not resume a listening turn Pip never made.
        if(story.callAt<story.welcomeAt){
          listenUntil=-Infinity
          // The house accepts the strike after Pip's fixed update.
          // Check the pull just once, before another tap can replace it.
          const strike=addressState(ctx.sim).thirteen+IMPACT_DELAY
          if(Math.abs(strike-story.welcomeAt)<1e-8 && story.welcomeAt-story.callAt>=1.64 &&
            ctx.sim.time-story.welcomeAt<=dt+1e-8)knockUntil=Infinity
        }
        else if(story.callAt===story.welcomeAt){
          if(story.scratch || ctx.controls.reduced)listenUntil=-Infinity
          else if(ctx.sim.moon<.15)listenUntil=ctx.sim.time
        }
      }
      if(knockUntil>0){
        if(ctx.controls.reduced || ctx.sim.time-story.welcomeAt>1.35+dt)knockUntil=-Infinity
        else if(knockUntil===Infinity && (ctx.sim.moon<=.45 || walk?.away || walk?.apron || walk?.climb ||
          b.speed>.12 || b.sit<.5 || story.scratch || ctx.scene.userData.keeperStroke || story.callAt>=story.welcomeAt))
          knockUntil=a.time<=story.welcomeAt ? -Infinity : a.time
      }
    }
    if(!landed&&story.rescued)greetedAt=ctx.sim.time
    if(cleatAt===-100 && story.secured){
      const near=story.stop==='skiff' && !ctx.controls.reduced && ctx.sim.time-story.callAt>1.64
      cleatAt=near ? ctx.sim.time : -1
    }else if(cleatAt>=0 && (b.jump || ctx.controls.reduced || ctx.sim.time>cleatAt+1.5))cleatAt=-1
    // Time a single sniff over the stern. Even a retreat or a pause
    // between here and the yap must let the nose come back up.
    if(sniffAt===-100 && ctx.keeper.z<=-17.65){
      const near=ctx.keeper.z>-18.75 && !story.rescued && !ctx.controls.reduced
      sniffAt=near && ctx.sim.time-(story.callAt??-100)>2 ? ctx.sim.time : -1
    }
    if(firstSight===-100&&ctx.keeper.z<=-18.75){
      const visible=ctx.keeper.z>-20 && !story.rescued
      firstSight=visible && ctx.sim.time-(story.callAt??-100)>2 ? ctx.sim.time : -1
    }
    // Notice the loop just once. A retreat or a sent line ends the
    // gesture even when a second whistle would still be inaudible.
    if(loopAt===-100 && b.atCord)loopAt=ctx.controls.reduced ? -1 : b.time
    else if(loopAt>=0){
      if(ctx.controls.reduced || b.time-loopAt>1.95)loopAt=-1
      else if(!b.atCord && loopEnd===Infinity)loopEnd=a.time
    }
  }
  const {root,torso,legs,tail,bend,tip,plumeCore,tag,moisture}=createBody(ctx.quality!=='low')
  const head=createHead(ctx.quality!=='low')
  root.name='The terrier'
  head.root.position.set(0,.09,-.185)
  torso.add(head.root)
  const unbind=bindPelt(root,tail,bend,tip,plumeCore)
  ctx.scene.userData.entrance?.spill?.dress(root,'pip')
  ctx.scene.add(root)
  ctx.scene.userData.terrier=motion.frames
  ctx.scene.userData.pipHome=root.position

  // Contact occlusion under the paws is still visible beyond the key
  // light's near shadow bounds. The card follows the supporting surface.
  const pixels=new Uint8Array(32*32*4)
  for(let i=0;i<32*32;i++){
    const x=(i%32-15.5)/16, z=(Math.floor(i/32)-15.5)/16
    const d=Math.max(0,1-x*x-z*z)
    pixels.set([255,255,255,Math.round(255*d*d)],i*4)
  }
  const contactMap=new DataTexture(pixels,32,32)
  contactMap.magFilter=contactMap.minFilter=LinearFilter
  contactMap.needsUpdate=true
  const contact=new Mesh(new PlaneGeometry(.46,.62).rotateX(-PI/2),
    new MeshBasicMaterial({map:contactMap,color:0x180e18,transparent:true,depthWrite:false,opacity:.54}))
  contact.position.y=.013
  root.add(contact)

  const spray=new Float32BufferAttribute(new Float32Array(108),3)
  const drops=new Points(new BufferGeometry().setAttribute('position',spray),
    new PointsMaterial({color:0xffe3bb,size:.017,transparent:true,opacity:.82,depthWrite:false}))
  drops.name='Shake dry'
  drops.frustumCulled=false
  root.add(drops)

  const hip=new Vector3(), level=new Quaternion(), undo=new Quaternion()
  const stairs=stairSupport(root)
  const treads=ctx.quality==='low' ? lowTreads : highTreads
  const reunion=createReunion(ctx.quality==='low'), dashFrame=emptyDash()
  const steps=legs.map(()=>({delta:new Vector3(),angle:0,yaw:0}))
  function render(_dt:number,alpha:number) {
    const {a,b}=motion.frames
    const t=lerp(a.time,b.time,alpha)
    const quiet=ctx.controls.reduced ? .45 : 1
    let sit=lerp(a.sit,b.sit,alpha)
    let crouch=lerp(a.crouch,b.crouch,alpha)
    const q=lerp(a.jump,b.jump,alpha)
    const leap=b.jump>0?sin(q*PI):0
    const shake=lerp(a.shake,b.shake,alpha)
    const ageAshore=Math.max(0,t-greetedAt)
    moisture.value=greetedAt<0 ? 1 : (1-.42*smoothstep(ageAshore,.19,.66))*Math.exp(-.04*ageAshore)
    const wag=lerp(a.wag,b.wag,alpha)
    const ears=lerp(a.ears,b.ears,alpha)
    root.position.lerpVectors(a.p,b.p,alpha)
    const heading=lerp(a.yaw,b.yaw,alpha)
    const fading=t<cutAt+.067
    const plant=fading ? 1-smoothstep(t-cutAt,0,.067) : 1
    const entering=b.arcIn>a.arcIn || (fading && cutIn>0)
    const rejoining=b.arcOut>a.arcOut || (fading && cutOut>0)
    const pivot=fading ? cutIn||cutOut : entering ? lerp(a.arcIn,b.arcIn,alpha) : rejoining ? lerp(a.arcOut,b.arcOut,alpha) : 0
    const beats=rejoining ? 4 : 6
    const gather=plant*smoothstep(pivot,0,.22)*(1-smoothstep(pivot,.76,1))
    const climb=ctx.keeper.home && !ctx.controls.reduced ? ctx.scene.userData.houseClimb??0 : 0
    const walk=ctx.keeper.home && !ctx.controls.reduced ? ctx.scene.userData.entrance as Welcome|undefined : undefined
    const dash=walk?.dash ? readDash(walk,dashFrame,alpha) : undefined
    const trip=dash?.active ? reunion.pose(dash,t,root.position,heading-.51) : undefined
    const away=trip&&dash ? smoothstep(dash.launch,0,.68) : 0
    const seat=trip&&dash ? dash.sit : 0
    const palm=trip&&dash ? seat*smoothstep(dash.pat,.29,1) : 0
    const phase=trip?.phase??lerp(a.cycle,b.cycle,alpha)
    const speed=lerp(a.speed,b.speed,alpha)
    const moving=trip?.moving??smoothstep(speed,.035,.84)
    const run=trip?.moving??smoothstep(speed,1.85,4.35)
    let yaw=heading, bound=0, pushOff=0, rise=0, padSeat=-1
    if(trip){
      yaw=trip.yaw
      sit=trip.sit
      crouch=trip.crouch
      bound=trip.bound
      pushOff=trip.pushOff
    }else if(climb){
      yaw+=climbDog(climb,root.position)
      const u=climb%1
      rise=smoothstep(u,0,.16)*(1-smoothstep(u,.84,1))
      // Stay on his feet over the middle steps. Leave a little more
      // weight on the haunches before the last push or a pause for a pat.
      const passing=smoothstep(lerp(previousOnward,onward,alpha),0,1)*
        smoothstep(climb,.53,.96)*(1-smoothstep(climb,3.15,3.53))
      rise+=passing*(1-rise)*(.8-.24*smoothstep(climb,2,3))
      const stride=smoothstep(u,.16,.84)
      bound=4*stride*(1-stride)
      padSeat=4*(Math.round(climb)-1)
      const descend=smoothstep(lerp(previousDown,down,alpha),0,1)
      yaw-=2.01*bound*descend
      pushOff=bound*(1-2*stride)*(1-2*descend)
      sit*=1-rise
      crouch+=.51*(rise-bound)
    }
    let grade=lerp(a.tilt,b.tilt,alpha), bank=lerp(a.roll,b.roll,alpha)
    const lane=root.position.x-roadX(root.position.z)
    const flight=!trip && story.rescued ? refugeFlight(root.position.z,lane) : undefined
    let allowance=0, avoid=0
    contact.position.y=.013+(trip?.shadowY??0)
    if(trip||climb){
      grade=bank=0
    }else if(story.rescued){
      // Even at rest, the uphill paw at the bell rests higher than the
      // downhill paw. Express the local street plane in the dog's frame.
      const {x,z}=root.position
      let slope=(roadY(z-.126)-roadY(z+.126))/.252, across=0
      if(flight){
        const toe=clamp((lane+.21)/.62,0,1)
        across=flight.rise*toe*clamp((2.19-lane)/.58,0,1)
        slope=slope*(1-toe)+across*(roadX(z+.08)-roadX(z-.08))/.16
        // Bound through the join without driving the lead foot into the first tread.
        const arc=flight.rise*Math.max(0,.31-Math.abs(lane-.1))**2/1.24
        root.position.y+=arc
        contact.position.y-=arc
      } else if(lane>-.035){
        // A refuge climbs across the road on a skew. Measure its rise
        // between the two axles and carry the turn through the landing.
        const left=ctx.sim.sample(x-.127,z).bed
        const right=ctx.sim.sample(x+.127,z).bed
        across=clamp((right-left)/.254,0,.95)
        slope=slope*(1-smoothstep(lane,.1,1.9))+across*(roadX(z+.08)-roadX(z-.08))/.16
      }
      grade=atan2(slope*cos(yaw)-across*sin(yaw),1)
      bank=atan2((slope*sin(yaw)+across*cos(yaw))*cos(grade),1)
      if(flight){
        avoid=clamp((z-ctx.keeper.z)*8,-1,1)*sin(yaw)*smoothstep(lane,-.21,.1)*(1-smoothstep(lane,1.88,2.20))
        allowance=.86*bank
        bank-=allowance
      }
    }
    root.rotation.set(grade,yaw,bank,'YXZ')
    // Carry the fitted boat pose through to Pip's paws while aboard.
    // His takeoff and landing remain in the fixed-step world.
    if(!story.rescued && !a.jump && !b.jump){
      const tide=hullMotion.get(ctx.sim)
      if(tide?.rides[2].lengthSq())root.applyMatrix4(tide.passenger)
    }
    const pawRoll=allowance*.59
    if(flight)stairs.prepare(flight,pawRoll)
    // The landing and its first greeting take precedence. A whistle can
    // turn the dog's head without moving his planted feet or steering him.
    const called=story.callAt??-100
    const age=t-called
    const home=ctx.keeper.home&&called>=arrived
    const free=greetedAt<0 || (t-greetedAt>GREETING && called-greetedAt>GREETING)
    // A tap during the first stroke is still a real whistle. Let him
    // answer under the palm, then lift his chin as the hand rises.
    const asked=!free && greetedAt>=0 && called>=greetedAt && age>0 && age<1.6
    // Follow the rising palm until the keeper has taken the first step.
    // Let the return of his gaze lead the turn of his shoulders.
    const answerBack=asked ? smoothstep(ageAshore,1.94,2.12)*(1-smoothstep(age,1.3,1.59))*
      (1-.76*smoothstep(ageAshore,2.09,2.9)) : 0
    // His ears and tail still answer a whistle as he bites. Keep the
    // two nods, but don't turn his neck or open his jaw under load.
    const pull=lerp(a.pull,b.pull,alpha)
    const lettingGo=b.pull<a.pull && lastTug>0
    const retained=lettingGo ? smoothstep(pull,0,lastTug) : 1
    const draw=lettingGo ? lastTug : pull
    const freeJaw=1-smoothstep(draw,.015,.15)*(1-smoothstep(draw,.81,.975))*retained
    const ready=(free ? 1-(.58-.33*away)*moving : answerBack)*(1-leap)*(1-crouch)
    const hello=t-firstSight
    const notice=smoothstep(hello,0,.045)*(1-smoothstep(hello,.11,.18))
    const whistle=answering(age)
    const attention=ready*Math.max(.72*notice,whistle)
    const glance=freeJaw*attention*smoothstep(age,.11,.36)
    // A whistle or the single yap lifts him out of the sniff, starting
    // from the pose reached. The ears lead the nose as he looks up.
    let sniff=0, pricked=0, noseUp=0
    if(sniffAt>=0 && t<sniffAt+.94 && !ctx.controls.reduced){
      const stop=Math.min(called>=sniffAt ? called : Infinity,firstSight>=0 ? firstSight : Infinity)
      sniff=ready*smoothstep(Math.min(t,stop)-sniffAt,.03,.36)*
        (1-smoothstep(t-sniffAt,.56,.94))*(1-smoothstep(t-stop,0,.23))
    }
    if(firstSight>=0 && hello>0 && hello<1.6 && !ctx.controls.reduced){
      const cut=called>=firstSight
      const elapsed=cut ? Math.min(hello,called-firstSight) : hello
      const release=ready*(1-smoothstep(hello,.68,1.6))*(cut ? 1-smoothstep(age,0,.32) : 1)
      pricked=Math.max(.72*notice*ready,.9*smoothstep(elapsed,0,.076)*release)
      noseUp=smoothstep(elapsed,.04,.24)*release
    }
    // The keeper and Pip turn together on the stair. Retain the same
    // relative look during a call and the contact under the palm.
    const dx=(climb ? lerp(a.p.x,b.p.x,alpha) : root.position.x)-ctx.keeper.x
    const dz=(climb ? lerp(a.p.z,b.p.z,alpha) : root.position.z)-ctx.keeper.z
    const toward=atan2(dx,dz)-(climb ? heading : root.rotation.y)
    const outward=sit>.2 && Math.abs(root.position.z+51)<.35 && root.position.y>1.6
    const turn=outward ? -1.27 : glanceAtKeeper(toward,root.position.z)
    const distance=hypot(dx,dz)
    const lookUp=clamp(atan2(ctx.keeper.y+1.08-root.position.y,distance),0,.53)
    const first=smoothstep(age,.495,.56)*(1-smoothstep(age,.62,.714))
    const reply=smoothstep(age,.805,.87)*(1-smoothstep(age,.93,1.054))
    const yaps=first+.88*reply
    const bark=ready*(yaps+.68*notice)
    const delight=asked ? smoothstep(age,.01,.14)*(1-smoothstep(age,.87,1.44)) : 0
    const soften=delight ? delight*(1-shake)*(1-smoothstep(age,.2,.42))*quiet : 0
    // From the fourth tread onward Pip can hear the keeper, but it
    // is the hand at the door that reaches him. Keep both paws down.
    const pat=trip ? 0 : ctx.scene.userData.keeperStroke??0
    const extra=home ? story.scratch??0 : 0
    const greeting=walk && called===walk.remoteCall ? lerp(walk.previousHand,walk.hand,alpha) : age-extra
    const offer=!trip&&home&&free ? smoothstep(greeting,1.13,1.47)*(1-smoothstep(greeting,2.12,2.52))*(1-moving) : 0
    const lean=home ? pat : 0
    // Let the near ear fold as Pip tips into the resting hand. His eyes
    // open just before the keeper lifts his hand away.
    const rest=extra ? smoothstep(extra,0,.62)*(1-smoothstep(greeting,1.83,2.27))*lean : 0
    const nestle=rest*quiet
    contact.visible=trip ? trip.contact>.01 : leap<.02 && bound<.02
    contact.scale.x=trip&&dash ? .55+.45*smoothstep(dash.stride,8,9) : climb ? 1-.45*smoothstep(climb,.2,.8) : 1
    contact.scale.z=trip&&dash ? 1-.53*away*(1-smoothstep(dash.stride,8,9)) : 1
    contact.material.opacity=(.55-.21*moving)*(trip?.contact??1)

    // The hindquarters gather under the chest before launch. The paired
    // diagonals of a trot give way to a bound on steeper rescue sprints.
    const breath=.0032*sin(t*4.6)*quiet
    const spring=lerp(lerp(-.012-.011*cos(2*phase),.018*sin(phase+.5),run)*moving,-.018,gather)
    const pitch=trip?.pitch??(.435*sit-.18*crouch+(.082*run*sin(phase)+.023*moving*cos(phase*2))*(1-gather)+.31*pushOff)
    // On a crowded landing Pip ducks under the oilskin. Pivot around
    // his planted haunches and let the neck recover part of the gaze.
    const bow=!trip&&story.rescued ? .21*smoothstep(lane,1.74,2.15)*(1-smoothstep(distance,.32,.46)) : 0
    const duck=bow ? .128*(sin(pitch)-sin(pitch-bow)) : 0
    // Turn the shoulders away as the near ear passes the moving hem.
    const pass=avoid ? avoid*smoothstep(grade,.02,.24)*(1-smoothstep(distance,.35,.76)) : 0
    // The steeper the crossfall, the closer his uphill ear gets to the coat.
    const leanOut=pass && flight ? pass*smoothstep(Math.abs(flight.skew),.45,1.16) : 0
    if(trip){
      torso.position.set(trip.sway,.219+breath+trip.heave,.03*sit)
      torso.rotation.set(pitch,0,trip.bank)
    }else{
      torso.position.set(.008*moving*sin(phase)-.047*avoid-.032*leanOut,.219+breath-.057*sit-.052*crouch+spring-duck,.03*sit)
      torso.rotation.set(pitch-bow,.085*shake*sin(38*t-1.7)+.20*pass+.18*leanOut,
        .26*shake*sin(38*t-1.1)+.024*moving*sin(phase)+.132*avoid+.23*pass+.05*leanOut)
    }
    undo.copy(torso.quaternion).invert()
    let compress=0
    const ledge=!trip && story.rescued && lane>2.12
    const onStone=!trip && story.rescued && !flight && lane<-.08 && root.position.z> -65.1
    const weight=cos(grade)*cos(bank)*smoothstep(root.position.z,-65,-64.68)
    // Push away from the lid, then draw the hocks forward as the front
    // paws reach for the stone. The forelegs take the landing first.
    const stretch=leap ? smoothstep(q,.17,.59) : 0
    const tuck=b.jump ? smoothstep(q,.54,.93)
      : greetedAt>=0 && ageAshore<.11 ? 1-smoothstep(ageAshore,0,.11) : 0
    // The line runs at a slight angle to his shoulders. Measure the five
    // short backward steps along its pull, independent of the forward trot.
    // A flood eases the last step into the escape without replaying it.
    let backing=0, stride=0, stepX=0, stepZ=0
    if(a.pull||b.pull){
      backing=smoothstep(draw,.23,.31)*(1-smoothstep(draw,.93,1))
      if(lettingGo)backing*=smoothstep(pull,draw-.15,draw)
      stride=clamp(((lettingGo ? braceZ : root.position.z)-peg.z-drawStart)*5/drawZ,0,5)
      stepX=(drawX*cos(yaw)-drawZ*sin(yaw))/5
      stepZ=(drawZ*cos(yaw)+drawX*sin(yaw))/5
    }
    for(let i=0;i<4;i++){
      const rear=i>1, left=(i&1)===0
      const {upper}=legs[i]
      const side=left?-1:1
      const diagonal=rear===left?PI:0
      const offset=rear ? PI+(left ? .26 : -.26) : left ? -.1 : .1
      const u=(phase+lerp(diagonal,offset,run)+2*PI)/(2*PI)%1
      const toeOff=lerp(.35,.22,run)
      const swing=clamp((u-toeOff)/(1-toeOff),0,1)
      const travel=lerp(.69,1.18,run)*(u-toeOff*.5-smoothstep(swing,0,1))
      const reach=clamp(travel*moving,-.133,.133)
      let lift=sin(PI*swing)*(.065+.03*run)*moving
      hip.copy(upper.position).applyQuaternion(torso.quaternion).add(torso.position)
      const hold=i===1&&extra&&offer ? Math.max(0,age-SCRATCH_AT) : 0
      const give=i===1 && offer ? offer*quiet*(1-smoothstep(hold,3.17,4.25)) : 0
      const f=steps[i]
      const dz=reach-(rear ? .077 : .026)*sit-.094*give
      const y=.034+lift+.105*give
      f.angle=-.53*sin(PI*swing)*moving+.05*give
      const v=f.delta.set(upper.position.x+side*(rear ? .008 : .004)*sit,
        y,lerp(hip.z,upper.position.z,moving)+dz)
      if(rise){
        // The hind legs leave the stone last. Fold them beneath the
        // haunches as the forelegs reach out for the next tread.
        const perch=upper.position.z*cos(.435)+.03-(rear ? .077 : .026)
        v.x+=side*(rear ? .008 : .004)*(rise-bound)
        v.z=lerp(perch,v.z,bound)+bound*(rear ? .043 : -.068)+pushOff*.086
        v.y+=(rear ? .077 : .059)*bound+(rear ? -.028 : .029)*pushOff
        f.angle-=.55*bound+.27*pushOff
      }
      if(padSeat>=0 && bound<.25)
        v.y+=.001*treads[padSeat+i]*(1-smoothstep(bound,0,.25))*(1-give)
      if(leap||tuck){
        if(rear){
          const fold=tuck*(left ? .82 : 1)
          v.z+=leap*(.134-.106*stretch+.009*side)-.023*fold
          lift=leap*(.067+.023*stretch)+.046*fold
          f.angle-=leap*(.68-.32*stretch)+.22*fold
        }else{
          v.z-=leap*(.023+.118*stretch+.014*side)
          lift=leap*(.089-.021*stretch-.003*side)
          f.angle-=leap*(.83-.54*stretch)
        }
        v.y=.034+lift
      }
      if(backing){
        // Each diagonal bears the load until the other has landed. Let
        // the rear paw lead its partner a little as the toes roll under.
        const beat=diagonal ? (stride<3 ? 1 : 3) : stride<2 ? 0 : stride<4 ? 2 : 4
        // Ease into a flatter swing so the longer steps don't whip past.
        const t=clamp((stride-beat-(rear ? 0 : .04))/.96,0,1)
        const progress=smoothstep(t,0,1)+1.6*t*t*(1-t)*(1-t)*(1-2*t)
        const push=lerp(beat<=1 ? 0 : beat-.5,beat>=3 ? 5 : beat+1.5,progress)-stride
        const arc=4*progress*(1-progress)
        v.x+=stepX*push*backing
        v.z=lerp(v.z,upper.position.z+stepZ*push,backing)
        lift=lerp(lift,(rear ? .032 : .037)*arc,backing)
        v.y=.034+lift
        f.angle=lerp(f.angle,-.21*arc,backing)
      }
      if(entering||rejoining){
        // Take short cross-steps. While the opposite diagonal is off the
        // ground, keep both this ankle and its toe direction on one stone.
        const at=pivot*beats, first=left===rear ? 1 : 0
        const beat=clamp(2*Math.floor((at-first)/2)+first,first,beats-2+first)
        const from=prints[Math.max(0,beat-1)], to=prints[Math.min(beats-1,beat+1)]
        const u=smoothstep(at,beat,beat+1)
        const angle=to.yaw-from.yaw
        const direction=from.yaw+atan2(sin(angle),cos(angle))*u
        let x=lerp(from.x,to.x,u)-root.position.x, z=lerp(from.z,to.z,u)-root.position.z
        let rise=(rear ? .037 : .044)*4*u*(1-u), toe=-5*rise
        if(rejoining && beat===beats-1){
          // The final crossing step is already the first walking swing.
          // Carry it through the tangent instead of touching down twice.
          rise=lerp(rise,lift,u)
          toe=lerp(toe,f.angle,u)
        }
        if(beat<2 && entrySpeed>.035){
          // A running return preserves each diagonal's last print until
          // lift-off, even when the chest has already begun to slow.
          const run=smoothstep(entrySpeed,1.85,4.35)
          const phase=(entryPhase+lerp(diagonal,offset,run)+2*PI)/(2*PI)%1
          const off=lerp(.35,.22,run), swing=clamp((phase-off)/(1-off),0,1)
          const weight=smoothstep(entrySpeed,.035,.84)
          const dz=clamp(lerp(.69,1.18,run)*(phase-off*.5-smoothstep(swing,0,1))*weight,-.133,.133)
          x+=sin(from.yaw)*dz*(1-u)
          z+=cos(from.yaw)*dz*(1-u)
          const carry=sin(PI*swing)*weight*(1-u)
          rise+=carry*(.065+.03*run)
          toe-=.53*carry
        }
        const relative=direction-yaw, c=cos(relative), s=sin(relative)
        f.yaw=atan2(s,c)*plant
        v.x=lerp(v.x,x*cos(yaw)-z*sin(yaw)+upper.position.x*c+upper.position.z*s,plant)
        v.z=lerp(v.z,x*sin(yaw)+z*cos(yaw)-upper.position.x*s+upper.position.z*c,plant)
        lift=lerp(lift,rise,plant)
        v.y=.034+lift
        f.angle=lerp(f.angle,toe,plant)
      }
      if(hold && give){
        // Reach toward his knee, then let the toes curl. One smaller
        // nudge follows before Pip puts his paw back on the stone.
        const touch=give*smoothstep(extra,0,.46)
        const reach=smoothstep(hold,.05,.47)*(1-smoothstep(hold,.51,1.11))
        const settle=smoothstep(hold,.62,1.53)
        const nudge=smoothstep(hold,2,2.34)*(1-smoothstep(hold,2.38,3.01))
        v.z+=touch*(.042*settle-.051*reach-.022*nudge)
        v.y+=touch*(.021*reach-.047*settle+.019*nudge)
        f.angle+=touch*(.16*reach-.46*settle+.18*nudge)
      }
      if(flight){
        if(grade>.02){
          // Account for the shoulder lean before sampling an uphill step.
          // At 198 mm of lateral and vertical reach after compression
          // the 201 mm leg has only 35 mm of fore-aft travel left.
          const span=hypot(hip.x-v.x,hip.y-v.y-.035)
          const trim=lerp(.68,1,smoothstep(span,.175,.198))
          v.z=lerp(v.z,clamp(v.z,hip.z-.025,hip.z+.025),trim*smoothstep(grade,.02,.26))
        }
        v.y+=stairs.lift(v,f.angle)
        const fold=smoothstep(v.y-hip.y,-.083,.005)
        v.x-=.040*allowance*fold
        f.angle*=1-.8*fold
      }
      if(ledge){
        // Fold the leading ankle back onto the plank while turning to sit.
        const px=root.position.x+v.x*cos(yaw)+(v.z-.017)*sin(yaw)
        const pz=root.position.z-v.x*sin(yaw)+(v.z-.017)*cos(yaw)
        const lip=Math.max(0,px-roadX(pz)-2.615)
        v.x-=lip*cos(yaw)
        v.z-=lip*sin(yaw)
      }
      if(support && onStone && lift<.032){
        // A fast bound carries the toes across recessed joints. Keep
        // the full correction for stones standing proud of the road.
        const rise=support(root,v)
        v.y+=weight*(rise<0 ? rise*(1-.5*run) : rise)*(1-smoothstep(lift,.004,.032))
      }
      if(trip)reunion.paw(i,f)
      v.sub(hip)
      // Compress the stance while the leading ankle reaches out. Both
      // diagonal pairs then share one coherent pelvis height.
      const vertical=Math.sqrt(Math.max(.006,.201**2-v.x*v.x-v.z*v.z))
      compress=Math.max(compress,-v.y-vertical)
    }
    compress=Math.min(.035,compress)
    torso.position.y-=compress
    for(let i=0;i<4;i++){
      const {upper,lower,paw}=legs[i]
      const rear=i>1
      const {angle,delta:v}=steps[i]
      // In a deep fold the ankle can come close to hip height because
      // the leg reaches sideways. Keep the length limit on the full
      // vector below, so a tucked paw can still clear a raised edge.
      const depth=Math.max(trip||flight||onStone ? .020 : .047,-v.y-compress)
      const spread=atan2(v.x,depth), dy=hypot(v.x,depth)
      const limit=Math.sqrt(Math.max(.001,.201**2-dy**2))
      const dz=clamp(v.z,-limit,limit)
      const d=clamp(hypot(dy,dz),.05,.201)
      const sign=rear?1:-1
      const flex=sign*acos(clamp((d*d+.105**2-.096**2)/(.21*d),-1,1))
      upper.rotation.set(atan2(-dz,dy)+flex,0,spread,'ZXY')
      upper.quaternion.premultiply(undo)
      lower.rotation.x=-sign*acos(clamp((d*d-.105**2-.096**2)/(2*.105*.096),-1,1))
      const placed=trip||entering||rejoining
      paw.rotation.set(angle,placed ? steps[i].yaw : 0,pawRoll,placed ? 'YXZ' : 'XYZ')
      level.copy(torso.quaternion).multiply(upper.quaternion).multiply(lower.quaternion).invert()
      paw.quaternion.premultiply(level)
    }
    const roll=shake*quiet
    // Lean into the open hand and let the near ear settle under it.
    const tilt=(.066+.065*ears)*sin(1.7*t+.3)*quiet*(1-moving)*(1-.82*rest)
    const sash=ctx.keeper.home&&!ctx.controls.reduced && away<1 && answeringWindow(ctx)
    const entrance=sash ? walk : undefined
    const welcome=story.welcomeAt<0?-1:t-story.welcomeAt
    let upstairs=0, atSash=0
    if(sash && (welcome<.19 || knockUntil>0)){
      const first=story.finish ? 0 : raised(t-arrived-1.46)*(1-(entrance?.away??0))
      const light=lastLight>=arrived ? lantern*(1-smoothstep(t-lastLight,0,.29)) : 0
      atSash=Math.max(first,light)
      upstairs=atSash*(1-smoothstep(welcome,0,.19))
    }
    // The ears lead the nose as the watcher steps into the lower pane.
    // A new whistle or the retreat to sea releases only the turn already made.
    let downstairs=0, catchSound=0
    if(sash && home && !extra && welcome>4.48 && welcome<7.1){
      const stop=Math.min(listenUntil,called>story.welcomeAt ? called : Infinity)
      const elapsed=Math.min(t,stop)-story.welcomeAt
      const release=1-smoothstep(t-stop,0,.2)
      catchSound=smoothstep(elapsed,4.48,4.71)*(1-smoothstep(elapsed,5,5.15))*release
      downstairs=smoothstep(elapsed,4.63,5.15)*(1-smoothstep(elapsed,6.07,6.9))*release
    }
    // His ears catch the first motion of the hand outside. Follow
    // the wave on the step, yielding the turn to a whistle or a pat.
    const wave=entrance?.wave
    if(wave){
      const available=home ? 1-smoothstep(greeting,0,.22)+smoothstep(greeting,3.1,3.58) : 1
      catchSound=Math.max(catchSound,available*smoothstep(wave,0,.28))
      downstairs=Math.max(downstairs,available*wave)
    }
    const noticeHome=(upstairs+downstairs)*(1-away)
    const look=sash&&(noticeHome||atSash)?atan2(root.position.x-sash.elements[12],root.position.z-sash.elements[14])-root.rotation.y:0
    const windowYaw=noticeHome||atSash?clamp(atan2(sin(look),cos(look)),-1.15,1.15):0
    const listening=Math.max(glance,pricked)*quiet
    let lift=lerp(lerp(a.lift,b.lift,alpha),lookUp,listening)
    const idle=lerp(lerp(a.gaze,b.gaze,alpha),turn,listening)
    let gaze=lerp(idle,windowYaw,noticeHome)
    if(entering||rejoining){
      // Ease the neck from the starting look as the shoulders come
      // around. On release find the road before the final pair lands.
      const look=smoothstep(pivot,0,entering ? .97 : .61)
      const lead=rejoining ? 1-smoothstep(pivot,.51,.96) : 0
      gaze=lerp(gaze,lerp(entryLook,lerp(gaze,-.19,lead),look),plant)
      lift=lerp(lift,lerp(entryLift,lerp(lift,.14,lead),look),plant)
    }
    lift+=quiet*(.153*bark+.06*lean)+.39*noseUp-.35*sniff
    // The last eye drops onto the cleat. Cock one ear at the sound,
    // check the gap to the stone and look back to the keeper.
    let clink=0, gap=0
    if(cleatAt>=0 && !ctx.controls.reduced){
      const stop=called>=cleatAt ? called : Infinity
      const elapsed=Math.min(t,stop)-cleatAt
      const release=ready*(1-smoothstep(t-stop,0,.23))
      clink=release*smoothstep(elapsed,.03,.14)*(1-smoothstep(elapsed,.24,.63))
      gap=release*smoothstep(elapsed,.13,.5)*(1-smoothstep(elapsed,.78,1.45))
      lift=lerp(lift,-.45,gap)
      gaze=lerp(gaze,-.13,gap)
    }
    // One ear finds the cloth before the muzzle follows it. Aim from
    // the neck joint, then lift the chin back toward the keeper.
    let swivel=0, checkLoop=0, ask=0
    if(loopAt>=0 && !ctx.controls.reduced){
      const stop=Math.min(loopEnd,called>=loopAt ? called : Infinity)
      const elapsed=Math.min(t,stop)-loopAt
      const release=1-smoothstep(t-stop,0,.14)
      swivel=release*smoothstep(elapsed,.04,.19)*(1-smoothstep(elapsed,.42,.69))
      checkLoop=release*smoothstep(elapsed,.20,.63)*(1-smoothstep(elapsed,1.10,1.61))
      ask=release*smoothstep(elapsed,1.14,1.55)*(1-smoothstep(elapsed,1.63,1.92))
      if(checkLoop){
        hip.copy(peg).sub(root.position).applyQuaternion(level.copy(root.quaternion).invert())
          .sub(torso.position).applyQuaternion(undo).sub(head.root.position)
        gaze=lerp(gaze,clamp(atan2(-hip.x,-hip.z),-1.15,1.15),checkLoop)
        lift=lerp(lift,clamp(atan2(hip.y,hypot(hip.x,hip.z))-.12,-.32,.28),checkLoop)
      }
      lift+=.085*ask
    }
    const brace=story.rescued ? .75*sit*grade : 0
    let chin=-pitch*.84+.5*bow-brace+lerp(lift,.45,noticeHome)-.09*downstairs+.036*sin(t*2.4)*quiet-.10*crouch
    let face=lerp(gaze,.25,sniff)+.28*roll*sin(38*t)+.044*sin(3*t)*quiet-.16*pat+.36*pass+.19*leanOut
    let cock=tilt+.17*clink+.09*checkLoop+.46*roll*sin(38*t+.55)-.10*pat+quiet*(.085*lean+.115*attention-.13*reply*ready)-.13*nestle+.13*noseUp
    // One ear catches the iron. If he is already watching upstairs,
    // dip straight to the pull instead of turning back past the keeper.
    let prick=0
    if(knockUntil>0 && ctx.keeper.home && !ctx.controls.reduced && welcome>0 && welcome<1.35){
      const stop=Math.min(knockUntil,called>=story.welcomeAt ? called : Infinity)
      const elapsed=Math.min(t,stop)-story.welcomeAt
      const release=(1-smoothstep(t-stop,0,.2))*(1-smoothstep(welcome,.85,1.35))
      prick=release*smoothstep(elapsed,.05,.15)*(1-smoothstep(elapsed,.29,.64))
      if(release){
        hip.subVectors(doorAnchors[13].pull,root.position).applyQuaternion(level.copy(root.quaternion).invert())
          .sub(torso.position).applyQuaternion(undo).sub(head.root.position)
        const aim=clamp(atan2(-hip.x,-hip.z),-1.15,1.15)
        const dip=atan2(hip.y,hypot(hip.x,hip.z))-.12
        const turn=smoothstep(elapsed,.13,.35)
        face+=release*(lerp(lerp(idle,windowYaw,atSash),aim,turn)-gaze)
        chin=lerp(chin,dip,release*turn)
        cock+=.14*release*turn
      }
    }
    if(trip&&dash){
      // Look up the stairs and down on the way back. Lead each planted
      // turn with the muzzle, keeping the eyes level through the bounds.
      const incline=1-smoothstep(dash.stride,6.8,8.45)
      const ahead=cos(yaw+.11248)
      const door=smoothstep(dash.stride,12,15.9)*(.5+.5*ahead)
      const swivel=.39*sin(PI*dash.launch)+(dash.pivot ? pivotLead(dash.turn) : 0)
      const listen=attention*(1-seat)
      const trail=.025+.32*incline*ahead+.065*pitch+.027*bound
      // Leave the last few millimetres of the lean for the fingers.
      // A call can still turn an ear without wrenching the crown away.
      const lift=lerp(trail,.55+.013*palm,door)+.073*listen+.016*sin(3*t)
      chin=lerp(chin,lift-pitch,away)
      face=lerp(face,swivel+.20*door*(1-seat)+.08*listen+.024*sin(t*2.4),away)
      cock=lerp(cock,-.57*trip.bank+.055*listen+.035*sin(t*2.6)*(1-seat)-.027*palm,away)
    }
    head.root.rotation.set(chin,face,cock,'YXZ')
    // As the shiver ends, the palm brushes one ear back before the
    // other relaxes. The lids lift again while the hand is still there.
    // At home he already leans into the fingers and keeps one ear up.
    let brush=0, trailEar=0, squint=0, relax=0
    if(palm && dash){
      // The thumb passes over his right ear. Wait until the palm meets
      // the fur, then close his eyes for the first slow stroke.
      const stroke=Math.max(smoothstep(dash.touch,.10,.34)*(1-smoothstep(dash.touch,.74,1.19)),
        dash.rub*(1-attention))
      brush=palm*(.56+.17*stroke)
      trailEar=.16*palm*stroke
      squint=palm*(.54+.44*stroke)
      relax=.89*palm
    }else if(pat && !ctx.controls.reduced){
      if(home){
        brush=.63*pat*smoothstep(greeting,1.2,1.56)*(1-.45*smoothstep(greeting,1.68,2.04))
      }else if(ageAshore<GREETING){
        const stroke=pat*smoothstep(ageAshore,.56,.81)
        brush=stroke*(1-.66*smoothstep(ageAshore,1.06,1.44))
        trailEar=.34*pat*smoothstep(ageAshore,.68,.93)*(1-smoothstep(ageAshore,1.21,1.61))
        squint=.94*stroke*(1-smoothstep(ageAshore,.91,1.27))
        relax=.84*stroke*(1-smoothstep(ageAshore,1.17,1.68))
      }
    }
    const blink=smoothstep(cos(t*1.95+.45*sin(.71*t)),.989,.999)*(1-attention)*freeJaw
    const releaseBlink=rejoining ? .7*quiet*plant*smoothstep(pivot,.01,.09)*(1-smoothstep(pivot,.09,.23)) : 0
    head.blink(Math.max(blink,releaseBlink,shake*.84,.63*lean,rest,soften,squint))
    const mouth=-.034-.26*wag-.043*wag*sin(13*t)
    // The pawl remembers the lights. His teeth follow the actual cloth.
    // Relax only the grip he had before the cord sprang back.
    const line=lettingGo ? lastTug : b.pull
    const grip=smoothstep(line,.09,.29)*(1-smoothstep(line,.79,.94))*retained
    // A whistle during the bound still gets both yaps. Only the
    // jaw answers while Pip is gathering, airborne or landing.
    const across=greetedAt<0 || called<greetedAt
    head.jaw.rotation.x=asked
      ? lerp(mouth,-.054,Math.max(delight,relax))-.49*yaps*quiet
      : lerp(mouth,-.054,Math.max(freeJaw*attention,lean*.75,grip,downstairs,noseUp,sniff,across?whistle:0,clink,gap,relax))
        -.49*Math.max(freeJaw*bark,across?yaps:0)*quiet
    const perk=Math.max(attention,.77*noticeHome,.45*catchSound*(1-away),pricked,.48*away*(1-seat))*quiet
    // The port ear catches the call first. The folds spring back a beat
    // behind each nod, losing their bounce under the keeper's palm.
    const listen=age>0 && age<1.2 ? ready*quiet*(1-pat) : 0
    const twitch=listen*smoothstep(age,.045,.145)*(1-smoothstep(age,.145,.33))
    const settle=listen*(smoothstep(age,.568,.68)*(1-smoothstep(age,.68,.805))+
      .77*smoothstep(age,.877,.989)*(1-smoothstep(age,.989,1.16)))
    const flutter=(trip ? .10*moving*sin(phase-.45)+.24*bound
      : .21*moving*sin(2*phase+.33)+.42*(leap+bound))+.42*roll*sin(38*t-1.3)-.16*bark*quiet
    // His far ear relaxes first. The near one stays under the keeper’s
    // little finger until it slides clear of the fold.
    const fold=soften ? soften*smoothstep(ageAshore,1.30,1.56) : 0
    head.leftEar.rotation.set(flutter-.08+.14*settle+.24*pushOff+.43*trailEar,.048-.11*twitch+.37*trailEar,
      .29-.5*ears+.085*sin(t*3.7)*quiet-perk*(.59-.29*ears)-.14*twitch+.075*settle+.32*soften-.32*clink-.23*swivel-.27*prick)
    head.rightEar.rotation.set(flutter+.034*sin(5*t)+.095*settle-.14*pushOff+.43*brush,-.05+.04*twitch-.37*brush,
      -.24+.47*ears-.06*cos(t*3.1)*quiet-.26*pat-.22*palm+perk*(.54-.29*ears)-.175*twitch-.12*settle-.33*nestle-.43*fold+.13*ask)
    // Follow the loose line back from its last engaged pose. A flood
    // just as Pip lets go must never turn into a second backward tug.
    const load=lettingGo ? tension(lastTug)*retained
      : lerp(tension(a.pull),tension(b.pull),alpha)
    const sight=firstSight>=0 ? smoothstep(hello,.025,.26)*(1-smoothstep(hello,.68,1.62)) : 0
    const ashore=smoothstep(ageAshore,.025,.27)*(1-smoothstep(ageAshore,.51,1.43))
    const joy=Math.max(attention,.86*sight,ashore,.58*offer,.46*pat,delight,.42*away*moving,.68*seat)
    // The first excited flurry adds one complete turn of phase, finished
    // before another whistle can restart the clock. Between calls the
    // strokes come in small groups with a pause to listen.
    const answer=called>=greetedAt && !free ? 0 : smoothstep(age,.025,1.49)
    const wagTime=10.3*t+.83*sin(2.17*t)+.34*sin(3.86*t+.74)+
      2*PI*(answer+smoothstep(ageAshore,.04,1.39))
    const sway=.52+.29*sin(1.72*t-.6)+.22*sin(.88*t+.57)
    const pace=.16+.81*smoothstep(sway,.25,.88)
    // Keep the phase on a motion preference change. During an extended
    // scratch the tail settles as the outstretched paw comes to rest.
    const settleIn=palm&&dash ? palm*(.23+.58*smoothstep(dash.touch,.77,2.12))*(1-attention)
      : lean ? lean*smoothstep(age,4.99,6.07) : 0
    const sweep=quiet*lerp(wag*pace*(1-.41*moving),1,joy)*(1-.91*load)*(1-.74*settleIn)
    const arc=sweep*sin(wagTime), trail=sweep*cos(wagTime)
    // The dock leads each reversal. As he backs up with the cord, he
    // carries the tail to starboard, turning the light brush back at the tip.
    const carry=.59*sit+.82*load*(1-sit)-.13*wag-.09*joy+.18*leap-.13*away*bound
    tail.rotation.set(carry+.086*trail,.36*arc+.18*roll*sin(38*t-2),-.215*load-.39*arc)
    bend.rotation.set(-.10*load+.098*sweep*cos(wagTime-.57),0,-.13*load+.27*trail)
    tip.rotation.set(-.11*load+.12*sweep*cos(wagTime-1.23),0,.12*load+.31*sweep*cos(wagTime-.68))
    tag.rotation.set(.18*sin(phase*2)*moving-pitch,0,.52*roll*cos(38*t)+.088*sin(t*5.2))

    // Thirty-six ballistic droplets follow the first shiver after landing.
    drops.visible=shake>.01 && !ctx.controls.reduced
    if(drops.visible){
      for(let i=0;i<spray.count;i++){
        const s=i%2?1:-1
        const f=(t*2.65+i*.618034)%1
        const x=s*(.095+(.28+.27*sin(i*3.78)**2)*f)
        const y=.31+(.22+.21*cos(i*4.3)**2)*f-.698*f*f
        spray.setXYZ(i,x,Math.max(.01,y),.22*sin(i*5.1)+f*.14*sin(i*7.3))
      }
      spray.needsUpdate=true
      drops.material.opacity=.87*shake
    }
  }
  render(0,1)
  return {
    update,render,
    reset(){
      greetedAt=sniffAt=firstSight=cleatAt=loopAt=-100
      cutAt=-100
      arrived=listenUntil=loopEnd=Infinity
      knockUntil=-Infinity
      lastTug=previousDown=down=previousOnward=onward=0
      motion.reset()
      render(0,1)
    },
    dispose(){
      root.removeFromParent()
      unbind()
      contact.geometry.dispose()
      contact.material.dispose()
      contactMap.dispose()
      drops.geometry.dispose()
      drops.material.dispose()
      delete ctx.scene.userData.terrier
      delete ctx.scene.userData.pipHome
    },
  }
}
