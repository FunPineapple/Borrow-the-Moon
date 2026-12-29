import { MathUtils, Vector4 } from 'three'
import type { Sim } from '../api'
import type { Step } from '../keeper/gait'
import { roadY } from '../layout'

const { smoothstep } = MathUtils
const { sin, cos } = Math

// The displaced water rushes back as the rubber lifts, then the wet
// imprint slowly breaks apart. Run this independently under each pad.
function release(t:number) {
  return (1-.32*smoothstep(t,.068,.31))*(1-smoothstep(t,.31,2.35))
}

/** Read the last completed gait tick. Draws and mirror passes never
 * stamp the road, even when a boot is swinging between fixed poses. */
export function bootTrail() {
  const prints = Array.from({length:8},()=>new Vector4(0,0,0,0))
  const roll = new Float32Array(4*prints.length)
  const marks = prints.map(()=>({step:-1,age:0,touch:0,heel:0,toe:0,back:0,ball:0}))
  const water = [0,0,0,0]
  let lastStep=0

  function transfer(sim:Sim, f:Step['soles'][number], print:Vector4, pad:number) {
    // Local rubber-to-stone gap after ankle roll and pitch. The storm
    // stairs can hold the whole boot clear of the flagstone beneath.
    const along=pad%2 ? -.127 : .032
    const yaw=f.yaw+(pad<2 ? .055 : -.055)
    const dx=.08*sin(f.roll), dy=-.08*cos(f.roll)
    const dz=along*cos(f.pitch)+dy*sin(f.pitch)
    const x=f.p.x+cos(yaw)*dx+sin(yaw)*dz, z=f.p.z-sin(yaw)*dx+cos(yaw)*dz
    const y=f.p.y+dy*cos(f.pitch)-along*sin(f.pitch)
    const s=sim.sample(x,z)
    const pressure=1-smoothstep(y-s.bed,.019,.046)
    if(!pressure || s.bed-roadY(z)>.012) return 0
    const moisture=Math.min(1,Math.max(water[pad],s.wetness*1.5))
    water[pad]=s.depth>.005 ? 1 : moisture*.63
    // A quick turn can replant the boot between heel and toe contact.
    // Keep the water on the rubber, but don't print the old toe position.
    if(pad%2 && Math.hypot(x-print.x+.07*sin(print.z),z-print.y+.07*cos(print.z))>.065) return 0
    return s.depth<.012 ? pressure*moisture : 0
  }
  function update(gait:Step|undefined, sim:Sim, dt:number) {
    if(!gait) return
    for(let i=0;i<4;i++) water[i]=Math.max(0,water[i]-dt*.046)
    const cycles=gait.stride/(2*Math.PI)
    const step=Math.floor(2*cycles), side=step%2, phase=cycles-.5*step
    const foot=gait.soles[side]
    const slot=step%prints.length, p=prints[slot], current=marks[slot]
    if(step!==lastStep && foot.planted) {
      // Level the striking heel to centre the print at mid-stance.
      // Retain the slope of the road and the toe-out of the actual boot.
      const pitch=foot.pitch-.19*gait.walk*(1-smoothstep(phase,0,.09))
      const dx=.08*sin(foot.roll)
      const dz=-.08*cos(foot.roll)*sin(pitch)-.057*cos(pitch)
      const yaw=foot.yaw+(side ? -.055 : .055)
      p.set(foot.p.x+cos(yaw)*dx+sin(yaw)*dz,foot.p.z-sin(yaw)*dx+cos(yaw)*dz,yaw,0)
      current.step=step
      current.age=current.heel=current.toe=0
      current.touch=-1
      current.back=transfer(sim,foot,p,2*side)
      current.ball=0
    }
    lastStep=step
    // Sample again as the ball comes down. It may land beyond the old
    // waterline while the heel is dry, or vice versa.
    if(current.step===step && current.touch<0 && phase>=.049 && foot.planted && current.age<.2) {
      current.touch=current.age
      current.ball=transfer(sim,foot,p,2*side+1)
    }
    const lift=.54-.13*gait.run
    for(let i=0;i<prints.length;i++) {
      const m=marks[i]
      if(m.step<0) continue
      const print=prints[i], phase=cycles-.5*m.step
      if(phase>lift-.11) m.heel+=dt
      if(phase>lift) m.toe+=dt
      const fade=(1-smoothstep(phase,2.6,4))*(1-smoothstep(m.age,.75,3.15))
      print.w=Math.max(m.back,m.ball)
      if(!fade || m.toe>=2.35 || (!print.w && (m.touch>=0 || m.age>=.2))) {
        print.w=0
        m.step=-1
        continue
      }
      roll[i*4]=m.back*fade*smoothstep(phase,-.008,.036)*release(m.heel)
      roll[i*4+1]=m.ball*fade*smoothstep(phase,.049,.097)*release(m.toe)
      roll[i*4+2]=m.age
      roll[i*4+3]=m.age-m.touch
      m.age+=dt
    }
  }
  function reset() {
    lastStep=0
    for(const print of prints) print.set(0,0,0,0)
    for(const m of marks) m.step=-1
    water.fill(0)
    roll.fill(0)
  }
  return {prints,roll,update,reset}
}
