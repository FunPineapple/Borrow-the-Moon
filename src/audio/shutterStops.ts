import type { Context } from '../api'
import type { Play } from './doors'
import { recorder } from './materials'

const touch = .04

// The pin binds in short slips. As the broad board stops, the iron
// check flexes and chatters once against its mounting.
function panel(ac:BaseAudioContext, noise:AudioBuffer) {
  let word = 34781
  const clip = recorder(ac,noise,() => (word = (Math.imul(word,1664525)+1013904223) >>> 0)/4294967296)(.263)
  clip.scuff(0,.009,.027,1.45,1380)
  for (const t of [.003,.012,.018,.029,.034]) {
    const load = t/touch
    clip.ring(t,537+166*load,.009,.16+.21*load,.26)
    clip.ring(t,1075+292*load,.006,.11,.21)
  }
  clip.scuff(touch,.002,.014,2.1,1520)
  clip.ring(touch,183,.026,.89,.14)
  clip.ring(touch+.002,334,.022,.53,.13)
  clip.ring(touch+.003,927,.052,.37,.043)
  clip.ring(touch+.004,1492,.031,.27,.061)
  clip.scuff(.091,.001,.006,.96,2170)
  clip.ring(.092,916,.03,.14,.081)
  clip.ring(.094,1485,.017,.1,.072)
  return clip.finish()
}

// village/index starts both leaves on the committed pull. The clapper
// has its own flight time, and the light in this room waits for home.
export function shutterStops(ctx:Context, ac:BaseAudioContext, noise:AudioBuffer, play:Play) {
  let clip:AudioBuffer | undefined, source:AudioBufferSourceNode | undefined
  let rung:number | undefined, done = !!ctx.story?.bell
  function interrupt() {
    rung = source = undefined
    done = !!ctx.story?.bell
  }
  function update(before:number) {
    if (done) return
    const now = ctx.sim.time
    if (ctx.controls.reduced || ctx.controls.muted || now < before || now-before >= .21) {
      source?.stop()
      interrupt()
      return
    }
    rung ??= now
    if (now-rung > 4) return interrupt()
    // At 1.416 s into each swing the stop reverses the leaf
    // (village/shutters.ts). Use the outer edges in the upstairs sash.
    const left = now + 1e-8 < rung + 3.366
    const at = rung + (left ? 2.036 : 3.366)
    if (now + 1e-8 < at || before + 1e-8 >= at) return
    const x = left ? 12.45 : 13.79, y = 6.802, z = left ? -78.88 : -78.71
    const rate = left ? .96 : 1.08
    const p = ctx.camera.position
    const flight = Math.hypot(p.x-x,p.y-y,p.z-z)/343
    const delay = Math.max(0, flight - touch/rate - (now-at))
    clip ??= panel(ac,noise)
    const voice = play(clip,x,z,left ? .121 : .074,rate,delay,0,y)
    if (voice) source = voice.source
  }
  return {update,interrupt,owns:(buffer:AudioBuffer) => buffer === clip}
}
