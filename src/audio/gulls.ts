import { STEP, type Context } from '../api'
import type { GullPose } from '../sky/air/gull'
import { flight } from '../sky/air/roost'
import { cry } from './cry'
import { quill } from './quill'
import { layered } from './layers'

type Spatial = (x:number, z:number, height:number) => {pan:number, gain:number}
type Voice = {source:AudioBufferSourceNode, envelope:GainNode, panner:StereoPannerNode}
type Play = (clip:AudioBuffer, x:number, z:number, level:number, rate:number, delay:number,
  floor:number, height:number) => Voice | undefined

// One short, continuous voice per gull. Set the broad wing's air pulse
// on the measured fastest part of each downstroke in sky/air/roost.
function takeoff(ac: BaseAudioContext, noise: AudioBuffer, outer: boolean) {
  const rate = 22050, start = outer ? .172 : .401
  const buffer = ac.createBuffer(1, Math.round(rate * (outer ? .758 : .996)), rate)
  const out = buffer.getChannelData(0)
  const call = cry(ac,noise,outer).getChannelData(0)
  const wing = quill(ac,noise,outer).getChannelData(0)
  for (let i=0; i<call.length; ++i) out[i] = call[i] * (outer ? .53 : .43)
  function beat(at:number, gain:number, pace:number) {
    const first = Math.round((at-start-.056/pace)*rate)
    for (let i=first; i<out.length; ++i) {
      const f=(i-first)*pace, k=Math.floor(f)
      if (k+1>=wing.length) break
      out[i]+=gain*(wing[k]+(wing[k+1]-wing[k])*(f-k))
    }
  }
  if (outer) {
    beat(.356, 1.32, 1)
    beat(.681, 1.02, 1.065)
  } else {
    beat(.561, 1.14, 1)
    beat(.861, .86, .982)
    beat(1.151, .44, 1.073)
  }
  return {buffer,start,outer}
}

export function quayCalls(ctx:Context, ac:BaseAudioContext, noise:AudioBuffer, spatial:Spatial, play:Play) {
  const pair = layered(() => [takeoff(ac,noise,true),takeoff(ac,noise,false)])
  const moving: {outer:boolean,voice:Voice}[] = []
  const point = {} as GullPose
  const level = .082
  let heard = 0, next = 0, last = 0
  function stop(dispose = false) {
    // On disposal the parent stops the entire active set itself.
    if (!dispose) for (const {voice} of moving) voice.source.stop()
    moving.length=0
  }
  function start() {
    if (!ctx.story?.bellStruck || ctx.controls.muted || ctx.controls.reduced) return
    // The live scene can omit air entirely. The offline recorder carries
    // the same clapper edge but has no render graph.
    const world = ctx.scene.children
    const roost = world?.find(o=>o.name==='Harbor air')?.children.find(o=>o.name==='Quay gulls')
    if (world && (!roost || roost.userData.strike < 0)) return
    const tick = roost?.userData.strike
    const elapsed = tick === undefined ? 0 : (ctx.sim.tick - tick) * STEP
    if (elapsed > .20 || elapsed < 0) return
    const ear = ctx.camera.position
    // Preserve the bell's first transients even on a fully stalled draw.
    const delay = Math.max(-.12, Math.hypot(ear.x-21.5,ear.y-4.21,ear.z+63.95)/343 - elapsed)
    heard = ac.currentTime + delay
    for (const {buffer,start,outer} of pair()) {
      flight(point,start,outer,ctx.quality==='low')
      const wait = Math.max(0, heard+start-ac.currentTime)
      const voice = play(buffer,point.x,point.z,level,1,wait,0,point.y+.16)
      if (voice) moving.push({outer,voice})
    }
    last=ctx.sim.tick
    next=heard+.137
  }
  function update(now:number) {
    if (!moving.length) return
    if (ctx.controls.muted || ctx.controls.reduced || ctx.sim.tick<last || ctx.sim.tick-last>12) return stop()
    last=ctx.sim.tick
    if (now < next) return
    const age=now-heard
    if (age>1.4) { moving.length=0; return }
    next=now+.032
    for (const {outer,voice} of moving) {
      if (age < (outer ? .137 : .366) || age > (outer ? .93 : 1.397)) continue
      flight(point,age,outer,ctx.quality==='low')
      const p = spatial(point.x,point.z,point.y+.16)
      voice.panner.pan.setTargetAtTime(p.pan,now,.035)
      voice.envelope.gain.setTargetAtTime(level*p.gain,now,.035)
    }
  }
  return {start,update,stop}
}
