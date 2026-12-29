import { doorSounds } from './doors'
import { quayCalls } from './gulls'
import { recorder } from './materials'
import { fieldTake } from './field'
import { layered } from './layers'
import { GUIDE_SPEED, rackEvents, rackSounds } from './rack'
import { clapper, instruments, landingBell, stationEvents } from './stations'
import { bootGround } from './ground'
import { keeperSoles } from './sole'
import { fieldBoots } from './boots'
import { handwheels } from '../street/gatePose'
import type { Context } from '../api'
import type { Dinghy } from '../boats/physics'

type Spatial = (x: number, z: number, height?: number) => { pan: number, gain: number }

/** Prepare dry contacts on unlock. The first gesture after a take arrives
 * picks up its recording without replacing any voice still playing. */
function impressions(ac: BaseAudioContext, noise: AudioBuffer, seed: () => number, story: boolean) {
  const record = recorder(ac, noise, seed)
  const boots = fieldBoots(ac, keeperSoles(ac,noise,seed))
  const oilskin = record(.35)
  oilskin.scuff(0, .043, .073, .86, 810)
  oilskin.scuff(.053, .039, .06, .43, 2310)
  oilskin.scuff(.14, .038, .044, .35, 1260)
  const rack = rackSounds(ac, noise, seed)
  // The load spreads along the plank. Keep a quiet fallback for each
  // action, with no individual clicks or gravel in the line tension.
  const keel = record(.41), flex = record(.65), lift = record(.43)
  keel.scuff(.002, .004, .029, 1.02, 520)
  keel.ring(.005, 118, .039, .54, .043)
  keel.ring(.006, 246, .03, -.31, .052)
  keel.ring(.007, 389, .025, .13, .036)
  keel.scuff(.023, .019, .052, .47, 436)
  flex.scuff(0, .087, .131, 1, 349)
  flex.scuff(.085, .06, .089, .58, 696)
  flex.scuff(.192, .057, .092, .63, 310)
  lift.scuff(0, .045, .087, .82, 367)
  lift.scuff(.044, .046, .067, .63, 765)
  const ground = keel.finish(), tighten = flex.finish(), float = lift.finish()
  const timber = new Set<AudioBuffer>()
  function board(key: string, dry: AudioBuffer) {
    return layered(() => {
      const data = fieldTake(key)
      const clip = data ? ac.createBuffer(1, data.length, 24000) : dry
      if (data) clip.getChannelData(0).set(data)
      timber.add(clip)
      return clip
    })
  }
  const wood = {
    timber,
    contact: ['craftHullA','craftHullB','craftHullC'].map(key => board(key,ground)),
    line: ['craftFlexA','craftFlexB','craftFlexC'].map(key => board(key,tighten)),
    float: board('craftRise',float)
  }
  if (story) return Object.assign(boots, { oilskin: oilskin.finish(),
    rack, wood, bell: landingBell(record) })
  const bell = record(5.6)
  // A single cast bell. Close, unequal pairs beat as the higher modes fade.
  bell.ring(0, 153, .92, .39)
  bell.ring(.003, 304.6, 1.03, .84)
  bell.ring(.005, 305.5, .96, .34)
  bell.ring(.001, 365, .68, .31)
  bell.ring(.002, 456.5, .8, .18)
  bell.ring(.003, 612, .56, .42)
  bell.ring(.004, 614.5, .44, .22)
  bell.ring(0, 836, .26, .18)
  bell.ring(0, 1240, .045, .11, .09)
  return Object.assign(boots, { oilskin: oilskin.finish(),
    rack, wood, bell: bell.finish() })
}

export function createFoley(ctx: Context, ac: BaseAudioContext, output: AudioNode,
  noise: AudioBuffer, spatial: Spatial, seed: () => number) {
  const clips = impressions(ac, noise, seed, !!ctx.story)
  const active = new Set<AudioBufferSourceNode>()
  const { keeper, sim, gatePosition } = ctx
  const ground = bootGround(keeper,sim)
  const boats = (ctx.scene.userData.boats ?? []) as Dinghy[]
  const hulls = boats.map(b => ({
    contact:b.grounded, slack:b.tension < .42, hold:0, pull:-1, free:-1, y:b.position.y, at:sim.time
  }))
  let nextLine = -1
  let home = keeper.home, stride = keeper.stride, raise = keeper.raise
  let lastStep = -1, dragged = false
  let ringing: {source: AudioBufferSourceNode, locate: (now: number) => void} | undefined
  let reply: typeof ringing
  let birds: ReturnType<typeof quayCalls> | undefined
  let bellReady = false
  const emit = ctx.story && instruments(recorder(ac, noise, seed), clips.bell, play, seed)
  const stations = ctx.story && emit && stationEvents(ctx.story, home, (event, drum, sliding) => {
    emit(event,drum,sliding)
    if (event==='bell' && active.size <= 10 && !ctx.controls.muted) {
      birds ??= quayCalls(ctx,ac,noise,spatial,play)
      birds.start()
    }
  })
  const doors = ctx.story && doorSounds(ctx,ac,noise,clips,play)
  function play(clip: AudioBuffer, x: number, z: number, volume: number, pitch: number, delay = 0, floor = 0, height?: number, follow = false) {
    if (ctx.controls.muted || active.size >= (clip === clips.bell ? 13 : 12)) return
    const { pan, gain: distanceGain } = spatial(x, z, height)
    // Keep the mechanism legible when inspecting it from the wide orbit.
    const gain = Math.max(floor, distanceGain)
    const level = volume * (clip === clips.bell ? Math.max(.48, gain) : gain)
    if (level < .002) return
    if (ctx.story && clip === clips.bell && !bellReady) {
      clapper(clip)
      bellReady = true
    }
    const source = ac.createBufferSource(), envelope = ac.createGain(), panner = ac.createStereoPanner()
    source.buffer = clip
    source.playbackRate.value = pitch
    envelope.gain.value = level
    panner.pan.value = pan
    // Keep the heel's short bass transient as the high-frequency scrape
    // falls away across the bay.
    const air = gain < .9 ? ac.createBiquadFilter() : undefined
    if (air) {
      air.type = 'lowpass'
      air.frequency.value = 1000 + 8400 * gain ** 2
      air.Q.value = -3
      source.connect(air).connect(envelope)
    } else source.connect(envelope)
    envelope.connect(panner).connect(output)
    active.add(source)
    if (ctx.story && clip === clips.bell) {
      // The camera walks past the yoke before the bronze stops vibrating.
      // Follow this single long tail without restarting the strike.
      let next = ac.currentTime + .032, side = pan, previous = gain
      ringing = {source, locate(now) {
        if (now < next) return
        next = now + .032
        const at = spatial(x, z)
        const distance = Math.max(floor, at.gain)
        if (at.pan !== side) panner.pan.setTargetAtTime(side = at.pan, now, .042)
        if (distance !== previous) {
          previous = distance
          envelope.gain.setTargetAtTime(volume * distance, now, .042)
          air?.frequency.setTargetAtTime(1000 + 8400 * distance ** 2, now, .042)
        }
      }}
    } else if (follow) {
      // The distant pilot and the later upstairs sash each have a
      // delay long enough for the listener to turn before contact.
      let next = ac.currentTime + .032, side = pan
      reply = {source, locate(now) {
        if (now < next) return
        next = now + .032
        const at = spatial(x, z, height)
        if (at.pan !== side) panner.pan.setTargetAtTime(side = at.pan, now, .016)
      }}
    }
    source.onended = () => {
      if (ringing?.source === source) ringing = undefined
      if (reply?.source === source) reply = undefined
      active.delete(source)
      source.disconnect()
      air?.disconnect()
      envelope.disconnect()
      panner.disconnect()
    }
    if (clip === clips.rack.slide) {
      source.loop = true
      envelope.gain.value = 0
    }
    source.start(ac.currentTime + delay)
    return {source, envelope, panner}
  }
  const wheel = handwheels.get(ctx)
  const rack = rackEvents(sim, (event, contact, volume, pitch) => {
    const {bite,tooth,stop} = clips.rack
    const i = Math.abs(contact) % tooth.length
    const clip = event === 'seat' ? stop : event === 'bite' ? bite : tooth[i]
    // The rushing jet masks the small catches first. Account for the
    // same hydraulic power as the coast mix, leaving quiet stops alone.
    const rush = Math.min(1, Math.abs(sim.flow * (sim.court - sim.sea)) / 12)
    const gain = 1 + rush * (clip === tooth[i] ? .56 : .24)
    play(clip, gatePosition.x, gatePosition.z, volume * gain, pitch + (i - 1) * .031)
  })
  let drag: ReturnType<typeof play>
  function hush() {
    if (!drag) return
    const {source, envelope} = drag
    envelope.gain.setTargetAtTime(0, ac.currentTime, .013)
    source.stop(ac.currentTime + .089)
    drag = undefined
  }
  let lastRack = -1
  function interrupt() {
    // A paused audio clock would otherwise replay the old contact and
    // its brake after resume. Preserve a stroke still in motion.
    doors?.interrupt()
    for (const h of hulls) h.pull = h.free = -1
    birds?.stop()
    reply?.source.stop()
    reply = undefined
    const {bite, stop, slide, tooth} = clips.rack
    for (const source of active) {
      const b = source.buffer
      if (b && (b === bite || b === stop || b === slide || tooth.includes(b) ||
          clips.wood.timber.has(b) || doors?.owns(b))) source.stop()
    }
    drag = undefined
    lastRack = -1
    if (!sim.gateVelocity) rack.reset()
  }
  function guides() {
    // Follow travel even under mute. play() discards muted contacts so
    // restoring sound halfway through a stroke cannot fire a second bite.
    const engaged = rack.update(wheel?.held)
    if (ctx.controls.muted) {
      hush()
      if (!sim.gateVelocity) rack.reset()
      return
    }
    const speed = Math.abs(sim.gateVelocity)
    if (!engaged || speed < GUIDE_SPEED) return hush()
    if (sim.time - lastRack < .025) return
    lastRack = sim.time
    const {x,z} = gatePosition
    const pace = Math.min(1, .5 * speed)
    const load = Math.min(1, .48 * Math.abs(sim.court - sim.sea))
    const pitch = .64 + .46 * pace
    drag ??= play(clips.rack.slide, x, z, 1, pitch)
    if (!drag) return
    const level = (.12 + .06 * load) * Math.sqrt(pace) * spatial(x,z).gain
    drag.source.playbackRate.setTargetAtTime(pitch, ac.currentTime, .043)
    drag.envelope.gain.setTargetAtTime(level, ac.currentTime, .023)
  }
  function update(dt: number) {
    const { x, z } = keeper
    const now = ac.currentTime
    doors?.update()
    birds?.update(now)
    ringing?.locate(now)
    reply?.locate(now)
    const step = Math.floor(keeper.stride / Math.PI)
    if (step !== Math.floor(stride / Math.PI) && now - lastStep > .16 && Math.abs(keeper.speed) > .09) {
      const foot = step % 2 ? .105 : -.105
      const {x:px,z:pz,height,wet,splash,timber} = ground(step)
      const strike = seed()
      const pace = Math.abs(keeper.speed)
      const pitch = .939 + strike * .075 + foot * .048 + Math.min(.068, .023 * pace)
      // A close tracking shot brings four more feet into the same mix.
      // Lighten each footfall where the two gaits overlap.
      const steps = ctx.story?.rescued ? .65 : 1
      const swing = seed()
      // During a quick step the ball of the foot rolls down sooner.
      // A patchy film cushions some landings. Only free water splashes.
      const damp = wet > .035 + .105 * swing
      dragged = !dragged && swing < .17 && !damp && !timber && pace > .7 && pace < 1.95
      if (!ctx.controls.muted && active.size < 12) {
        const short = strike < Math.min(.92, .22 + .65 * Math.max(0,pace - 1.56))
        const boot = timber ? clips.timber() : dragged ? clips.scrape()
          : short ? clips.turnover(foot < 0, damp) : clips.heel(foot < 0, damp)
        const weight = Math.min(1, pace / 2.2)
        const force = .139 + .027 * weight - .057 * wet + .042 * swing + .011 * strike
        // Follow the exposed causeway into the shelter of the quay.
        // Carry the pressure through the surf, ease it back as the
        // masonry cuts the spray, and keep the step under a wide camera.
        const open = Math.min(1, Math.max(0, (z + 60) / 12))
        const load = (1.44 + 1.04 * open) * steps
        play(boot, px, pz, force * load, pitch, 0, .8, height)
        if (splash) {
          // At the first court the boot pushes through a shallow puddle.
          // Let the dry heel land before the droplets reach the surface.
          const pool = pz > -8.65 && pz < -5.65 && !timber
          const level = pool ? .218 * Math.sqrt(splash) : splash * .145
          play(pool ? clips.pool() : clips.splash, px, pz, level * steps, pitch, .018, pool ? .68 : 0, height)
        }
      }
      // The free sleeve sweeps farther than the arm carrying the lamp.
      // Let its existing variation in speed also change the brushing force.
      if (!ctx.controls.muted && active.size < 12) {
        const sleeve = clips.sleeve()
        const brush = (.005 + .009 * swing) * (foot > 0 ? 1 : .62) * Math.min(1, .38 + .30 * pace)
        play(sleeve ?? clips.oilskin, x, z, brush * steps, .84 + swing * .22, .065)
      }
      lastStep = now
    }
    if (keeper.raise > .26 && raise <= .26 && !ctx.controls.muted)
      play(clips.sleeve(true) ?? clips.oilskin, x, z, .038, .94 + .046 * Math.sin(keeper.stride))
    stride = keeper.stride
    raise = keeper.raise
    guides()
    for (let i = 0; i < boats.length; i++) {
      const b = boats[i], h = hulls[i]
      h.hold -= dt
      const {x:bx,y:by,z:bz} = b.position
      // Measure heave from consecutive poses. Replay and live play
      // share the same flotation, contact and vertical displacement.
      const span = sim.time - h.at
      const speed = span > 0 && span < .21 ? Math.min(1, 2.25 * Math.abs(by - h.y) / span) : 0
      h.y = by
      h.at = sim.time
      // A runner rocking momentarily off the sand still sounds planted.
      if (b.grounded || !h.contact || b.flotation < .92) h.free = -1
      else if (h.free < 0) h.free = sim.time
      const lift = h.free >= 0 && sim.time - h.free >= .128
      if (lift || b.grounded && !h.contact) {
        h.contact = !lift
        if (h.hold <= 0 && !ctx.controls.muted) {
          const weight = .108 + .079 * speed
          const pitch = .96 + .055 * i + .066 * seed()
          const clip = lift ? clips.wood.float() : clips.wood.contact[i % 3]()
          play(clip,bx,bz,lift ? weight * .43 : weight,pitch,0,0,by)
        }
        h.hold = .48
      }
      // A taut painter can move around the chock without slipping
      // again. Wait for slack and a new pull. The skiff has its own
      // hand-and-cleat cues in rescue, even during a rapid regrip.
      if (b.tension < .12) h.slack = true
      if (h.slack && b.tension >= .42) {
        h.slack = false
        h.pull = sim.time
      }
      // Listen to the first fraction of the load. A slight tug only
      // flexes the line. A stronger one also bears against the wood.
      if (h.pull < 0) continue
      const elapsed = sim.time - h.pull
      if (ctx.controls.muted || (i === 2 && ctx.story) || h.contact || b.flotation <= .8 ||
          b.tension < .39 || now < nextLine || elapsed < 0 || elapsed > .32) h.pull = -1
      else if (elapsed >= .143 || b.tension >= .59) {
        const load = b.tension >= .57 ? 2 : b.tension >= .50 ? 1 : 0
        const pitch = .94 + .044 * i + .095 * seed()
        play(clips.wood.line[load](),bx,bz,.05 + .009 * load,pitch,0,0,by)
        nextLine = now + 3.8
        h.pull = -1
      }
    }
    if (stations) stations.update(now, keeper.home)
    else if (keeper.home && !home) play(clips.bell, x, z, .258, 1, .18)
    home = keeper.home
  }
  function dispose() {
    birds?.stop(true)
    ringing = undefined
    reply = undefined
    drag = undefined
    for (const source of active) source.stop()
    active.clear()
  }
  function reset() {
    dispose()
    home = keeper.home
    doors?.interrupt()
    stations?.reset(home)
    stride = keeper.stride
    raise = keeper.raise
    rack.reset()
    lastStep = lastRack = -1
    clips.resetSteps()
    dragged = false
    nextLine = -1
    boats.forEach((b, i) => {
      hulls[i].contact = b.grounded
      hulls[i].slack = b.tension < .42
      hulls[i].hold = 0
      hulls[i].pull = hulls[i].free = -1
      hulls[i].y = b.position.y
      hulls[i].at = sim.time
    })
  }
  return { update, reset, dispose, interrupt }
}
