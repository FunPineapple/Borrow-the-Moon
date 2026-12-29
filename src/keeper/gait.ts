import { MathUtils, Vector3 } from 'three'
import type { Keeper, Sim } from '../api'
import { getShelter } from '../journey/safety'
import { refugeX } from '../layout'
import { stance } from './stance'
import { stairSupport } from './steps'

const TAU = Math.PI * 2
const {clamp, lerp, smoothstep} = MathUtils
const {sin,cos,abs} = Math

function sole() {
  return {p: new Vector3(), pitch: 0, roll: 0, yaw: 0, planted: false, air: 0}
}

/** Keep previous and current sole targets for interpolated rendering. A
 * planted foot has a world-space anchor even as the hip turns over it. */
export function makeStep() {
  return {
    x: 0, y: 0, z: 0, yaw: 0, stride: 0, raise: 0, time: 0,
    walk: 0, run: 0, look: 0, grade: 0, speed: 0, swing: 0, velocity: 0,
    load: 0, offset: new Vector3(), pivot: 0,
    soles: [sole(),sole()],
    supports: [0,1].map(() => ({...sole(), dx: 0, dz: 0, twist: 0, weight: 0, drive: 0})),
  }
}

export type Step = ReturnType<typeof makeStep>

const skiffDeck=refugeX(-26)

// Shorten a long right-foot landing on the skiff refuge. The right heel
// pivots on the timber while the other boot steps round, then follows it.
// The ordinary soles still set hip height and the pose of a loaded haul.
export function deckTurn(last:Step,s:Step,atSkiff:boolean) {
  s.pivot=0
  if(!atSkiff || s.z!==-26 || s.x<skiffDeck-.35)return
  const remaining=skiffDeck-s.x
  if(s.speed){
    // Commit at the start of the right swing. A diagonal arrival, a
    // partial return or a different footfall keeps its normal support.
    if(s.x<=last.x || (!last.pivot && (last.z!==-26 || last.x>=skiffDeck-.35 ||
      sin(s.yaw)>-.99 || cos(s.stride+TAU*remaining/1.48)>-.985)))return
    s.pivot=-1
  }else{
    if(!last.pivot || remaining!==0 || last.pivot>=23)return
    s.pivot=last.pivot<0 ? 1 : last.pivot+1
  }
  const t=s.pivot-1
  const swing=smoothstep(t,-1,10), set=smoothstep(t,10,22)
  const face=-.82+1.19*swing
  const heading=s.yaw-Math.atan2(sin(s.yaw),cos(s.yaw))
  for(let i=0;i<2;i++){
    const out=s.supports[i], base=s.soles[i]
    const load=i ? (1-smoothstep(remaining,.035,.35))*(1-set)
      : swing*(1-smoothstep(t,18,23))
    const pitch=i ? .055*(1-swing) : 0
    const z=.032*cos(pitch)-.08*sin(pitch)
    const x=i ? .13-z*sin(face-.055) : -.023
    const back=i ? -.018-z*cos(face-.055) : .121
    const lift=i ? .046*sin(Math.PI*clamp((t-10)/12,0,1)) : .074*sin(Math.PI*clamp((t+1)/11,0,1))
    out.p.set(lerp(base.p.x,skiffDeck+x,load),
      lerp(base.p.y,1.773+.032*sin(pitch),i?load*smoothstep(.11-remaining,0,.11):load)+lift,
      lerp(base.p.z,-26+back,load))
    out.pitch=lerp(base.pitch,pitch,load)
    out.yaw=lerp(base.yaw,heading+(i?face:1.075),load)
    out.roll=base.roll*(1-load)
  }
}

// The heel lifts around a loaded forefoot. Move the ankle forward by the
// matching arc, keeping the toe at its original point on the stone.
export function rollToe(target: Vector3, yaw: number, pitch: number, roll: number, drive: number, weight: number) {
  const h=.080*cos(roll), toe=.172, sy=sin(yaw), cy=cos(yaw)
  const up=h*cos(pitch)-toe*sin(pitch), back=toe*cos(pitch)+h*sin(pitch)
  const travel=toe*cos(pitch+drive)+h*sin(pitch+drive)-back
  target.x-=sy*travel
  target.z-=cy*travel

  // Keep a little bend as the leg nears full extension. Estimate how much
  // rotation shortens the reach and pivot about the same rubber pad.
  const d=target.length()
  if (d<=.780) return 0
  const limit=.786-.006**2/(d-.774)
  const along=target.x*sy+target.z*cy
  const bend=weight*Math.min(.20,(d-limit)*d/Math.max(.06,up*along-back*target.y))
  const s=sin(bend), c=1-cos(bend)
  const advance=up*s+back*c
  target.x-=sy*advance
  target.z-=cy*advance
  target.y+=back*s-up*c
  return bend
}

// A change in stance near a landing can move a loaded boot across the
// stone. Keep its original contact until toe-off, then spend the remaining
// distance in the first half of the swing. Turns can interrupt either.
function support(s: Step, last: Step, i: number, k: Keeper, dt: number, u: number, toeOff: number, t: number) {
  const f=s.soles[i], prev=last.soles[i], next=s.supports[i], old=last.supports[i]
  next.weight=0
  if (!old.weight && !(f.planted && prev.planted && (s.offset.x || last.offset.x)
      && (f.p.x!==prev.p.x || f.p.z!==prev.p.z))) return
  const forward=k.speed>.9 && k.speed<2.3 && k.z<last.z-last.load*last.offset.z && !k.waiting
    && abs(k.yaw-last.yaw)<.035 && getShelter(k)===null
  const anchor=old.weight ? old : prev
  if (forward && prev.planted && s.walk>.93 && (!old.weight || old.weight===1)) {
    const dx=anchor.p.x-f.p.x, dz=anchor.p.z-f.p.z, twist=anchor.yaw-f.yaw
    if (dx*dx+dz*dz<.16**2 && abs(twist)<.30) {
      next.dx=dx
      next.dz=dz
      next.twist=twist
      // A foot planted inside a bend must yield before the opposite
      // boot passes it. Ease off as for a turn without moving that boot.
      const pass=(u+.5-toeOff)/(1-toeOff)
      const inward=(i ? -1 : 1)*(dx*cos(k.yaw)-dz*sin(k.yaw))
      next.weight=!old.weight && pass>0 && pass<.36 && inward>.03 ? Math.max(0,1-dt/.12) : 1
    }
  }
  if (!next.weight) {
    next.weight=forward && t>0 ? Math.min(old.weight,1-smoothstep(t,.06,.58))
      : Math.max(0,old.weight-dt/.12)
    if (!next.weight) return
    next.dx=old.dx
    next.dz=old.dz
    next.twist=old.twist
  }
  next.p.set(f.p.x+next.dx*next.weight,0,f.p.z+next.dz*next.weight)
  next.yaw=f.yaw+next.twist*next.weight
  next.planted=f.planted
}

export function advance(s: Step, last: Step, k: Keeper, sim: Sim, dt: number) {
  s.x = k.x
  s.y = k.y
  s.z = k.z
  s.yaw = k.yaw
  s.speed = k.speed
  s.stride = k.stride
  s.raise = k.raise
  s.time = sim.time
  s.walk = lerp(last.walk, smoothstep(k.speed, .02, .90), 1-Math.exp(-15*dt))
  s.run = lerp(last.run, smoothstep(k.speed, 1.8, 3.6), 1-Math.exp(-10*dt))
  const rise = (s.y-last.y)/Math.max(dt*k.speed,.006)
  s.grade = lerp(last.grade,clamp(rise,-.57,.57),1-Math.exp(-12*dt))
  // Follow the gate while waiting. Head turn precedes the shoulder.
  const toWheel = Math.atan2(k.x-5.45,k.z+7) - k.yaw
  const look = k.waiting ? clamp(Math.atan2(sin(toWheel),cos(toWheel)),-.88,.88) : 0
  s.look = lerp(last.look,look,1-Math.exp(-8*dt))

  // A damped lantern of effective length 23 cm. Inertia swings the frame
  // backwards on acceleration. Avoid a hard snap during an escape turn.
  const kick = clamp(k.speed-last.speed,-.3,.3)
  const push = 2.65 * cos(k.stride+.16) * s.walk + 4.5 * s.run * cos(k.stride)
  s.velocity = (last.velocity + dt*(push - 43*last.swing) - .84*kick) * Math.exp(-3.15*dt)
  s.swing = clamp(last.swing+s.velocity*dt,-.44,.44)

  const sy = sin(k.yaw), cy = cos(k.yaw)
  const length = stance(k,sy,cy,s.walk,s.offset)
  // Carry the shoulders over the planted leg on approach. Unload the
  // shift as he turns, preserving the still reach to the line and dog.
  s.load = lerp(last.load,.74*length*s.walk,1-Math.exp(-10*dt))
  s.x += s.load*s.offset.x
  s.z += s.load*s.offset.z
  for (let i=0;i<2;i++) {
    const f = s.soles[i], prev = last.soles[i], side = i ? 1 : -1
    const u = (k.stride/TAU + i*.5) % 1
    const toeOff = .54 - .13*s.run
    const t = clamp((u-toeOff)/(1-toeOff),0,1)
    const pitch = .19*(1-smoothstep(u,0,.09))
      - (.40+.26*s.run)*smoothstep(u,toeOff-.11,toeOff+.05)
      + (.59+.26*s.run)*smoothstep(t,.27,.94)
    const reach = 1.48 * (u - smoothstep(t,0,1)) - .365
    const z = lerp(-side*.045,reach,s.walk*length)
    const x = side*(.115-.012*s.walk+.021*sin(Math.PI*t))
    const newX = k.x+x*cy+z*sy+s.offset.x, newZ = k.z-x*sy+z*cy+s.offset.z
    // Let a foot turn over the ball when sheltering or coming to rest.
    f.planted = u<toeOff && s.walk>.93
    if (prev.planted && f.planted && Math.hypot(newX-prev.p.x,newZ-prev.p.z)<.065) {
      f.p.copy(prev.p)
      f.yaw = prev.yaw
    } else {
      f.p.set(newX,0,newZ)
      f.yaw = k.yaw
    }
    const lift=s.walk*(.095+.12*s.run)*sin(Math.PI*t)
    seat(f,prev.p.y,side,k,sim,dt,s.walk,pitch,lift,sy,cy)
    support(s,last,i,k,dt,u,toeOff,t)
    const held=s.supports[i], old=last.supports[i]
    held.drive=held.weight*Math.max(0,-s.walk*pitch)
    if (held.weight) seat(held,old.weight ? old.p.y : prev.p.y,side,k,sim,dt,s.walk,pitch,lift,sy,cy)
  }
}

// Sample the actual footprint, including any part of the welt over a nose.
function seat(f: Step['soles'][number], oldY: number, side: number, k: Keeper, sim: Sim,
              dt: number, walk: number, pitch: number, lift: number, sy: number, cy: number) {
    // On a steep transverse escape ramp, shorten the stance rather than
    // stretch the shin over the lip or plant a boot in empty space.
    let b = sim.sample(f.p.x,f.p.z).bed
    if (abs(b-k.y)>.204) {
      const dx=f.p.x-k.x, dz=f.p.z-k.z
      let low=0, high=1
      for (let j=0;j<5;j++) {
        const m=(low+high)/2
        const y=sim.sample(k.x+m*dx,k.z+m*dz).bed
        if (abs(y-k.y)>.204) high=m
        else low=m
      }
      f.p.set(k.x+low*dx,0,k.z+low*dz)
      b=sim.sample(f.p.x,f.p.z).bed
    }
    const fore = sim.sample(f.p.x-.13*sy, f.p.z-.13*cy).bed
    const outer = sim.sample(f.p.x+.08*cy,f.p.z-.08*sy).bed
    const slope = clamp((fore-b)/.13,-.77,.77)
    // The top board is level even where the bend places the toe
    // beyond its edge. Once the heel bears on the deck the unloaded
    // toe must not dip to the incline below.
    const level = k.z < -14 && k.z >= -56.35
      ? smoothstep(k.y,1.56,1.69)*smoothstep(b,1.59,1.69) : 0
    f.pitch = (1-level)*Math.atan(slope) + walk*pitch
    f.roll = (1-level)*Math.atan(clamp((outer-b)/.08,-.54,.54))
    f.air = lift + walk*abs(sin(pitch)) * (pitch<0 ? .172 : .07)
    f.p.y = b+.083+f.air
    stairSupport(f,side,oldY,dt,lift)
}
