import { MathUtils, Vector3 } from 'three'
import type { Context, Stop, Story } from '../api'
import { getShelter } from '../journey/safety'
import { roadX } from '../layout'

const {clamp, lerp, smoothstep} = MathUtils
export const GREETING=2.2
export const SCRATCH_AT=1.82 // palm down, paw up, both barks finished
export const stations = [
  new Vector3(roadX(-36)-1.31, 2.21, -36),
  new Vector3(roadX(-51)-1.31, 3.21, -51),
  new Vector3(48.4, 18.46, -89),
]
export const bellPoint = new Vector3(roadX(-61)-1.24, 3.51, -61)
export const berth = new Vector3(7.445, .775, -27.1)
export const stops = ['gate','skiff','signal','cord','beacon','bell','return'] as const
export type Chapter = typeof stops[number]
export const isChapter = (v: string | null): v is Chapter => !!v && stops.some(s => v === s)
export const stationNumber = (s: Story) => s.stop === 'signal' ? 0 : s.stop === 'beacon' || s.lit[0] ? 1 : 0
export const active = (s: Story) => s.stop === 'signal' && !s.lit[0] || s.stop === 'beacon' && !s.lit[1]

// The lantern drums are calibrated around the measured direction to the
// next optic. Aim is angular in world space, independent of the viewport.
const ranges = [[-.56,1.05,-.23,.43],[-.12,1.37,-.09,.52]]
const notch=.092
export const courses = ranges.map(([left,right,down,up],i)=>{
  const vec=stations[i+1].clone().sub(stations[i])
  return {
    span: vec.length(), left,right,down,up,
    u: (Math.atan2(vec.x,-vec.z)-left)/(right-left),
    v: (Math.atan2(vec.y,Math.hypot(vec.x,vec.z))-down)/(up-down),
  }
})

export function opening(s?: Story): Story {
  return {
    stop: null, haul: 0, hauled: 0, towTension: 0, towSpeed: 0,
    afloat: false, secured: false, rescued: false,
    skiff: (s?.skiff ?? new Vector3()).set(0, 1.8, -27),
    pet: (s?.pet ?? new Vector3()).set(0, 2, -27), callAt:-100, pipLine:-1, welcomeAt:-100,
    scratch:0, shutter:{sent:0,ordered:0,held:0,age:0},
    aim: [.11,courses[1].u], tilt: [.83,courses[1].v], lit: [false, false], charge:0,
    dusk:0, finish:0, beacon: 0, pull: 0, bell: 0,
  }
}

export function pullIn(s:Story) {
  // The detent draws the drum into line before the final click. Keep
  // charging against the raw controls and release the draw as the hand
  // moves past the notch, even while the old charge is winding down.
  if(!(s.charge>0)||s.lit[0])return 0
  const miss=errorAngle(s,0)
  return miss ? .94*smoothstep(s.charge,0,1)*(1-smoothstep(miss,notch,.144)) : 0
}

export function direction(s: Story, i: number, out: Vector3, seat=i===0?pullIn(s):0) {
  const {left,right,down,up,u,v}=courses[i]
  const aim=s.aim[i]+(u-s.aim[i])*seat, tilt=s.tilt[i]+(v-s.tilt[i])*seat
  const a=lerp(left,right,aim), b=lerp(down,up,tilt)
  return out.set(Math.sin(a)*Math.cos(b), Math.sin(b), -Math.cos(a)*Math.cos(b))
}

export function train(s: Story, i: number, point: Vector3) {
  // The outer drum is bolted to its bearing and has a shutter instead.
  if(i===1)return
  const {left,right,down,up}=courses[i]
  const {x,y,z}=stations[i], dx=point.x-x,dy=point.y-y,dz=point.z-z
  const bearing=Math.atan2(dx,-dz)
  s.aim[i]=clamp((bearing-left)/(right-left),0,1)
  s.tilt[i]=clamp((Math.atan2(dy,Math.hypot(dx,dz))-down)/(up-down),0,1)
}

export function errorAngle(s:Story,i:number) {
  const {left,right,down,up,u,v}=courses[i]
  return Math.hypot((u-s.aim[i])*(right-left),(v-s.tilt[i])*(up-down))
}

/** The cam keeps short taps visible and cuts the third slot three times as
 * long. Lifting a finger releases the spring. A later tap can already be
 * waiting on the next slot while the headland returns the previous flash. */
const short=.25, long=.75, cadence=.67
const slot=(s:Story)=>s.shutter?.sent===2 ? long : short
const warmth=[0,.15,.34,.66] as const
export const waitingForRelease=(s:Story)=>!!s.shutter && s.shutter.held===s.shutter.sent+1 && s.shutter.age>=slot(s)

/** The tower asks once on the walk from the cord. Its stationary pilot
 * and the relay jewel share this clock even if a frame is skipped. */
export function invitation(ctx:Context,peak=1,idle=0,gap=0) {
  const start=ctx.story?.shutter?.requestAt
  if(start==null||ctx.story?.stop||ctx.controls.reduced||getShelter(ctx.keeper)!==null)return idle
  const t=ctx.sim.time-start
  const age=t<cadence?t:t<2*cadence?t-cadence:t-2*cadence
  const duration=t<2*cadence?short:long
  // Dim the primed jewel only in the gaps between pulses.
  const base=t<short/2||t>2*cadence+long/2?idle:gap
  return lerp(base,peak,smoothstep(Math.min(age,duration-age),0,.065))
}

export function pressLamp(s:Story, manual=false) {
  const r=s.shutter
  if(!r||s.stop!=='beacon'||s.lit[1]||r.held||r.ordered===3)return
  r.requestAt=null
  r.ordered++
  if(manual)r.held=r.ordered
}

export function releaseLamp(s:Story, commit:boolean) {
  const r=s.shutter
  if(!r)return
  if(r.held&&!commit){
    if(r.held===r.sent+1)r.age=0
    r.ordered--
  }
  r.held=0
}

export function aperture(s:Story) {
  const t=s.shutter?.age??0
  return smoothstep(t,0,.13)*(1-smoothstep(t-slot(s),0,.15))
}

/** Only the stationary pilot answers a signal. The drive and reflected
 * sweep remain off until the third reply has run its course. */
export function pilot(s:Story,reduced:boolean) {
  if(!s.shutter)return 0
  const {age,sent}=s.shutter
  const rest=warmth[sent]
  if(!age||s.lit[1])return rest
  const t=age-slot(s)
  const flash=smoothstep(t,.135,.32)*(1-smoothstep(t,.38,.65))
  const base=lerp(rest,warmth[sent+1],smoothstep(t,.135,.59))
  return lerp(base,reduced ? .61+.13*sent : .78+.11*sent,flash)
}

function advanceLamp(s:Story,dt:number) {
  const r=s.shutter
  if(!r||r.sent===r.ordered||dt<=0)return
  r.age+=dt
  if(r.held===r.sent+1)r.age=Math.min(r.age,slot(s))
  if(r.age>=slot(s)+.65-1e-8){
    r.sent++
    r.age=0
    s.lit[1]=r.sent===3
    s.charge=s.lit[1]?0:r.sent/3
  }
}

/** The brass detent catches only with the two axes in register. The dog
 * and the keeper can take shelter while the signal stays on its bearing. */
export function advanceStory(ctx:Context, dt:number) {
  const s=ctx.story!
  s.dusk=Math.max(s.dusk,smoothstep(-ctx.keeper.z,19,59))
  // Pip can run ahead. Wait for both of them to reach the lighted walk.
  // A fresh shutter has no timestamp. Null retires the call through
  // retreats and cancelled presses until opening() replaces the shutter.
  const r=s.shutter
  if(dt>0&&r&&r.requestAt!==null&&s.lit[0]&&s.pipLine===1){
    if(s.stop==='beacon'||s.lit[1]||r.ordered)r.requestAt=null
    else if(r.requestAt===undefined){
      if(ctx.keeper.z<=-48.83&&getShelter(ctx.keeper)===null)
        r.requestAt=ctx.controls?.reduced?null:ctx.sim.time
    }else if(ctx.controls?.reduced||getShelter(ctx.keeper)!==null||
      ctx.sim.time-r.requestAt>=2*cadence+long)r.requestAt=null
  }
  if(s.stop==='beacon'&&!s.lit[1])advanceLamp(s,dt)
  else if(active(s)){
    const i=stationNumber(s), error=errorAngle(s,i)
    const hit=error<(i ? .049 : notch)
    s.charge=clamp(s.charge+(hit ? 3.8 : -6.5)*dt,0,1)
    if(hit && s.charge>=1){
      s.aim[i]=courses[i].u
      s.tilt[i]=courses[i].v
      s.lit[i]=true
      s.charge=0
    }
  }
  if(s.lit[1]) s.beacon=Math.min(1,s.beacon+dt*.89)
  if(s.stop==='bell' && s.pull>=.78) s.bell=1
  if(ctx.keeper.home && ctx.sim.sea>1.345 && ctx.sim.moon<.045) s.finish+=dt
  else s.finish=0
}

/** Continuous one-switch alternative. Holding it turns the geared drive,
 * then releases at the notch. Each new handle requires a fresh press. */
export function crank(s: Story, kind: Stop, i:number, dt:number) {
  if(kind!==s.stop)return
  if(kind==='skiff' && s.afloat && !s.secured) s.haul=Math.min(1,s.haul+dt*.46)
  if(active(s) && stationNumber(s)===i) {
    if(kind==='beacon'){
      const r=s.shutter
      if(dt>0&&r&&r.ordered===r.sent)pressLamp(s)
      return
    }
    const {u,v}=courses[i]
    const amount=Math.min(1,dt*.39/Math.max(.001,Math.hypot(u-s.aim[i],v-s.tilt[i])))
    s.aim[i]=lerp(s.aim[i],u,amount)
    s.tilt[i]=lerp(s.tilt[i],v,amount)
  }
  if(kind==='bell') s.pull=Math.min(1,s.pull+dt*1.85)
}

export function atChapter(ctx:Context, chapter:Chapter){
  if(chapter==='gate')return ctx.keeper.waiting
  if(chapter==='cord')return ctx.keeper.z===-46 && ctx.story?.pipLine===-1
  if(chapter==='return')return ctx.keeper.home
  return ctx.story?.stop===chapter
}

// The bookmark replays the complete causal chain instead of placing a
// character at arbitrary coordinates on top of a fresh flood.
export function seek(ctx:Context, chapter:Chapter, tick:()=>void){
  const s=ctx.story
  if(!s)return false
  ctx.sim.moon=1
  for(let step=0;step<60*135;step++){
    if(atChapter(ctx,chapter)){
      for(let j=0;j<(chapter==='return'?98:54);j++)tick()
      return true
    }
    if(ctx.keeper.waiting)ctx.sim.gateTarget=1
    if(s.stop==='skiff'){
      ctx.sim.moon=s.secured ? 1 : .37
      if(s.afloat)s.haul=1
    }
    if(s.stop==='signal')train(s,0,stations[1])
    if(s.stop==='beacon')crank(s,'beacon',1,1/60)
    // A bookmark recreates the run and pull at the same speed as play.
    if(chapter!=='cord' && s.lit[0] && s.pipLine<0)s.pipLine=0
    if(s.stop==='bell')s.pull=1
    tick()
  }
  return false
}
