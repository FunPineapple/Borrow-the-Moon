import type { Context } from '../api'
import { listener } from './coast'
import type { Play } from './doors'
import { fieldTake } from './field'
import { layered } from './layers'
import type { recorder } from './materials'

type Motion = 'homeHinge' | 'homeReturn' | 'homeClose'

export function homeTake(ac: BaseAudioContext, key: Motion | 'homeBolt' | 'homeRoom') {
  const take = fieldTake(key)
  if (!take) return
  const clip = ac.createBuffer(1,take.length,24000)
  clip.getChannelData(0).set(take)
  return clip
}

// The instruments share a 22.05 kHz recorder. Lift a new sash only on
// the first answer after delivery. Leave a playing dry reply untouched.
export function sashLift(record: ReturnType<typeof recorder>, dry: AudioBuffer) {
  return layered(() => {
    const take = fieldTake('homeSash')
    if (!take) return dry
    const clip = record(1.18).finish()
    const x = clip.getChannelData(0)
    for (let i=0; i<x.length; i++) {
      const j = i*24000/22050, n = Math.floor(j)
      const a = take[n] ?? 0
      x[i] = a + (j-n)*((take[n+1] ?? 0)-a)
    }
    return clip
  })
}

// A small sound from the oak dresser can escape through the open leaf.
// The window and the first light at the closed latch never play this.
export function kitchenDoor(ctx: Context, ac: BaseAudioContext, play: Play) {
  const locate = listener(ctx)
  const cache = new Map<Motion | 'homeRoom',AudioBuffer>()
  function get(key: Motion | 'homeRoom') {
    let value = cache.get(key)
    if (!value) {
      value = homeTake(ac,key)
      if (value) cache.set(key,value)
    }
    return value
  }
  type Voice = Exclude<ReturnType<Play>,void>
  let room: Voice | undefined, motion: Voice | undefined
  let next = 0, opening = false
  let admission: 'ready' | 'waiting' | 'spent' = 'ready'
  const x = 14.63, y = 3.94, z = -79.19, level = .065
  function interrupt(entry: number) {
    room?.source.stop()
    motion?.source.stop()
    room = motion = undefined
    admission = entry > .85 ? 'spent' : 'ready'
  }
  function turn(key: Motion, dry: () => AudioBuffer, gain: number, rate: number) {
    const clip = get(key)
    const voice = play(clip ?? dry(),key==='homeClose' ? 15.18 : 14.12,-78.88,gain,rate)
    if (clip && voice && key!=='homeClose') {
      motion = voice
      opening = key==='homeHinge'
      voice.source.addEventListener('ended',() => { if (motion===voice) motion=undefined },{once:true})
    }
    if (key==='homeHinge' && admission==='ready') admission = voice ? 'waiting' : 'spent'
  }
  function admit() {
    admission = 'spent'
    const sound = get('homeRoom')
    if (!sound) return
    const air = play(sound,x,z,level,1,0,0,y)
    if (air) {
      room = air
      next = 0
      if (air.envelope) air.envelope.gain.value = 0
      air.source.addEventListener('ended',() => { if (room===air) room=undefined },{once:true})
    }
  }
  function update(before: number, entry: number, open: number) {
    const now = ac.currentTime
    if (motion && entry!==before && opening!==(entry>before)) {
      motion.envelope?.gain.setTargetAtTime(0,now,.009)
      motion.source.stop(now+.053)
      motion = undefined
    }
    if (entry<=.85) {
      admission = 'ready'
      room?.source.stop()
      room = undefined
    }
    // Wait for a real opening, and keep the longer decode off the
    // hinge frame. Returning before the door is clear yields no room.
    if (admission==='waiting' && before<1.96 && entry>=1.96) admit()
    if (!room || now<next) return
    next = now+.032
    const {pan,gain} = locate(x,z,y)
    room.panner?.pan.setTargetAtTime(pan,now,.039)
    room.envelope?.gain.setTargetAtTime(level*gain*gain*open,now,.044)
  }
  return {turn,update,interrupt,owns(clip:AudioBuffer) {
    for (const value of cache.values()) if (value===clip) return true
    return false
  }}
}
