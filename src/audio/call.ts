import { Vector3 } from 'three'
import type { Context } from '../api'
import { porch } from '../keeper/porch'
import { createFollow } from '../keeper/follow'
import { climbDog } from '../terrier/hearth'
import type { Welcome } from '../village/homecoming'
import { runPoint } from '../village/reunion'
import type { listener } from './coast'
import { makeYaps } from './yap'
import { layered, readCut } from './layers'
import { homeTake } from './homeSound'
import { recorder } from './materials'
import { FIRST_LIGHT } from '../village/kitchen'
import { addressState } from '../terrain/address'

const unit = (v: number) => Math.max(0, Math.min(1, v))

/** Air leaks around the fingers. The lip catches briefly, then holds
 * through the rise. Pressure drops before the fingers move away. */
export function mouthWhistle(ac: BaseAudioContext, noise: AudioBuffer) {
  const rate = 24000, duration = .385
  const clip = ac.createBuffer(1, rate * duration, rate)
  const out = clip.getChannelData(0), air = noise.getChannelData(0)
  let phase = 0, breath = 0, warm = 0, pressure = 0, peak = .001, cursor = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    const hiss = air[cursor++]
    if (cursor === air.length) cursor = 0
    breath += .63 * (hiss - breath)
    warm += .19 * (hiss - warm)
    pressure += .005 * (hiss - pressure)
    const puff = unit(t / .016) * unit((duration - t) / .088)
    const catchLip = unit((t - .017) / .021) * unit((.069 - t) / .027)
    const close = unit((t - .046) / .106)
    const seat = close * (2 - close)
    const ease = unit((t - .146) / .075)
    const release = unit((t - .241) / .077)
    const seal = (.29 * catchLip + seat * (1 - .24 * ease)) * (1 - release * release)
    const hz = 1095 + 76 * catchLip + 263 * seat - 26 * ease - 168 * release
      + 329 * pressure + 31 * warm
    phase += 2 * Math.PI * hz / rate
    const wave = Math.sin(phase)
    const lip = wave + (.17 - .077 * seal) * (wave * wave - .5)
    const draught = (breath - warm) * (.63 - .31 * seal) + .26 * (warm - pressure)
    out[i] = puff * (draught + seal * (.84 + 1.34 * pressure + .13 * warm) * lip)
    peak = Math.max(peak, Math.abs(out[i]))
  }
  for (let i = 0; i < out.length; i++) out[i] /= peak
  return clip
}

/** A hinge under load, then a worn brass latch being lifted from
 * inside. The wooden door and its glass absorb most of the high end. */
function welcome(ac: BaseAudioContext, noise: AudioBuffer) {
  let state = 23601
  const record = recorder(ac, noise, () =>
    ((state = (Math.imul(state, 1664525)+1013904223) >>> 0) / 4294967296))
  const door = record(.557)
  door.scuff(0,.016,.061,1.4,1210)
  door.ring(.022,241,.031,.095,.34)
  door.scuff(.077,.001,.01,1.13,3470)
  door.ring(.078,316,.017,.16,.19)
  door.ring(.081,1013,.027,.101,.10)
  door.ring(.084,2187,.017,.091,.07)
  door.scuff(.106,.002,.014,1.46,2420)
  door.ring(.107,442,.016,.193,.11)
  door.ring(.109,1299,.046,.122,.046)
  door.ring(.11,2403,.023,.085,.037)
  door.ring(.11,2411,.032,.065,.03)
  door.scuff(.194,.026,.063,1.17,1080)
  door.ring(.26,94,.036,.17,.18)
  door.scuff(.285,.003,.021,1.43,1630)
  door.ring(.286,172,.024,.33,.21)
  door.ring(.29,353,.022,.116,.15)
  door.ring(.296,672,.064,.04,.07)
  door.scuff(.337,.002,.013,.62,2170)
  door.ring(.342,1419,.021,.056,.09)
  return door.finish()
}

type Point = { x: number, z: number }

/** A call belongs to one gesture. Checkpoint restores and interruptions
 * discard pending replies. A newly visible skiff gets one small greeting. */
export function createCall(ctx: Context, ac: BaseAudioContext, output: AudioNode,
  noise: AudioBuffer, spatial: ReturnType<typeof listener>, seed: () => number,
  baseline = -100) {
  if (!ctx.story) return
  const s = ctx.story
  const whistle = mouthWhistle(ac, noise)
  const [first, second] = makeYaps(ac, noise, seed)
  // The first sight of Pip has a single quiet yip. Thereafter his
  // replies alternate, keeping the same two animation and audio clocks.
  function reply(base: AudioBuffer, name: 'barkHome' | 'yipHome' | 'barkRun' | 'yipRun') {
    return layered(() => {
      if (!readCut) return base
      const dry = base.getChannelData(0)
      const clip = ac.createBuffer(1, dry.length, base.sampleRate)
      const data = clip.getChannelData(0)
      readCut(name, data)
      for (let i=0; i<data.length; i++) data[i] = .88*data[i] + .12*dry[i]
      return clip
    })
  }
  const replies = [
    [reply(first,'barkHome'), reply(second,'yipHome')],
    [reply(first,'barkRun'), reply(second,'yipRun')],
  ]
  let pair = 0
  let latch: AudioBuffer | undefined
  const unlock = layered(() => homeTake(ac, 'homeBolt') ?? welcome(ac, noise))
  let pending = false, silentKnock = -Infinity
  let invited = s.welcomeAt === s.callAt ? baseline : s.welcomeAt
  const active = new Map<AudioBufferSourceNode, () => void>()
  let appeared = ctx.keeper.z <= -18.75
  let previous = baseline, nextUpdate = -1
  const mouth = new Vector3()
  let stairs: ReturnType<typeof porch> | undefined
  let crossing: ReturnType<typeof createFollow> | undefined
  let low = false

  // Home bookmarks stay at the quay. Pip runs ahead and the keeper
  // follows. Use their independent ground poses even in the recorder,
  // where neither the keeper nor the terrier has a rendered skeleton.
  function locateVoice(position: Point) {
    const walk = ctx.scene?.userData.entrance as Welcome | undefined
    if (ctx.keeper.home && walk?.climb && !ctx.controls.reduced) {
      if (position === s.pet) {
        if (walk.dash?.active) runPoint(walk.dash.stride, mouth)
        else climbDog(walk.climb, mouth.copy(s.pet))
        return spatial(mouth.x, mouth.z, mouth.y + .39)
      }
      if (position === ctx.keeper) {
        if (walk.follow?.active) {
          if (!crossing || low !== (ctx.quality === 'low')) crossing = createFollow(low = ctx.quality === 'low')
          crossing.pose(walk.follow, mouth)
        } else {
          stairs ??= porch()
          stairs.prepare(walk.climb, mouth.copy(ctx.keeper))
        }
        return spatial(mouth.x, mouth.z, mouth.y + 1.5)
      }
    }
    return spatial(position.x, position.z)
  }

  // Schedule the answer in audio time for sample-accurate spacing, but
  // follow the actual positions of the terrier and the camera until it ends.
  function speak(clip: AudioBuffer, position: Point, time: number, level: number, pitch: number, bend = 0) {
    const sound = ac.createBufferSource(), amp = ac.createGain()
    const panner = ac.createStereoPanner(), air = ac.createBiquadFilter()
    sound.buffer = clip
    sound.playbackRate.value = pitch + bend
    if (bend) {
      // Let the pressure change through the middle of one breath. Balance
      // the faster attack against the slower tail, or the other way around.
      const span = clip.duration / pitch
      sound.playbackRate.setTargetAtTime(pitch - bend, time + .34 * span, .16 * span)
    }
    air.type = 'lowpass'
    air.Q.value = -3
    function locate() {
      const {pan, gain} = locateVoice(position)
      const now = ac.currentTime
      const attenuation = Math.min(1, Math.max(.52, gain))
      panner.pan.setTargetAtTime(pan, now, .024)
      air.frequency.setTargetAtTime(1600 + 6100 * attenuation * attenuation, now, .024)
      amp.gain.setTargetAtTime(level * attenuation, now, .024)
    }
    amp.gain.value = 0
    locate()
    sound.connect(air).connect(amp).connect(panner).connect(output)
    active.set(sound, locate)
    sound.onended = () => {
      active.delete(sound)
      sound.disconnect()
      air.disconnect()
      amp.disconnect()
      panner.disconnect()
    }
    sound.start(time)
  }
  function cancel(keepLatch = false) {
    for (const src of active.keys()) {
      if (keepLatch && src.buffer === latch) continue
      src.stop()
      active.delete(src)
    }
  }
  function interrupt() {
    cancel()
    pending = false
    silentKnock = addressState(ctx.sim).thirteen
    invited = s.welcomeAt
    previous = s.callAt
    appeared ||= ctx.keeper.z <= -18.75
    nextUpdate = -1
  }
  function reset() {
    interrupt()
    pair = 0
    appeared = ctx.keeper.z <= -18.75
  }
  function update() {
    if (ctx.controls.muted) {
      interrupt()
      return
    }
    const {callAt, pet, welcomeAt} = s
    const age = ctx.sim.time - callAt
    const now = ac.currentTime
    // A knock can bring someone downstairs without a whistle. The first
    // whistle can also be the gesture that creates this audio context.
    const elapsed = ctx.sim.time - welcomeAt
    if (welcomeAt !== invited) {
      invited = welcomeAt
      const heard = callAt === welcomeAt || addressState(ctx.sim).thirteen > silentKnock
      pending = heard && ctx.keeper.home && welcomeAt >= 0 && elapsed >= 0 && elapsed <= .21
    }
    if (callAt !== previous) {
      previous = callAt
      cancel(true)
      if (callAt >= 0 && age >= 0 && age <= .21) {
        // Keep one draw per voice. A firmer bark carries a little more,
        // and a different draw shapes the release so the pair can vary.
        const breath = seed() - .5, bark = seed() - .5, reply = seed() - .5
        speak(whistle, ctx.keeper, now, .086, 1 + .04 * breath, .04 * bark)
        const [call, echo] = replies[pair]
        pair = 1-pair
        speak(call(), pet, now + .56, .164 + .018 * bark, 1 + .06 * bark, .084 * reply)
        speak(echo(), pet, now + .87, .111 + .028 * reply, 1 + .06 * reply, .096 * breath)
      }
    }
    // The brass latch belongs to the closed door. If the watcher
    // comes out first, closing the leaf again cannot revive this cue.
    if (pending && ctx.scene?.userData.entrance?.open) pending = false
    // A later call must neither replay nor cut off the latch.
    if (pending && (ctx.controls.reduced || elapsed > FIRST_LIGHT)) {
      pending = false
      latch = unlock()
      speak(latch, {x:14.67,z:-79}, now + .055, .105, 1)
    }
    if (!appeared && ctx.keeper.z <= -18.75) {
      appeared = true
      if (age > 2 && ctx.keeper.z > -20 && !s.rescued) speak(replies[1][1](), pet, now, .11, .94)
    }
    if (active.size && now >= nextUpdate) {
      nextUpdate = now + .032
      for (const move of active.values()) move()
    }
  }
  return {update, reset, interrupt, dispose: cancel}
}
