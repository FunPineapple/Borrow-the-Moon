import type { Context, Sample } from '../api'
import { hullMotion } from '../boats/motion'
import { BOATS, roadX } from '../layout'
import { outfall } from './outfall'
import { waterVoice } from './waterVoice'

const clamp = (x: number) => Math.max(0, Math.min(1, x))

/** Stereo listener in metres. Camera roll and pitch shouldn't change direction
 * when the source passes through the bottom of the frame. */
export function listener({camera}: Pick<Context, 'camera'>) {
  return (x: number, z: number, height?: number) => {
    const q = camera.quaternion
    const rightX = 1 - 2 * (q.y * q.y + q.z * q.z)
    const rightZ = 2 * (q.x * q.z - q.w * q.y)
    const dx = x - camera.position.x, dz = z - camera.position.z
    const vertical = height === undefined ? 2 : Math.max(.1, Math.abs(camera.position.y - height))
    const d = Math.hypot(dx, dz, vertical)
    return {
      pan: Math.tanh(1.57 * (dx * rightX + dz * rightZ) / d),
      gain: Math.min(1.16, 17 / (7 + d)),
    }
  }
}

/** Locate swash, including the short draining tail after the front passes a
 * probe. Dry stones and deep water don't make a shingle sound. */
export function shingle(s: Sample) {
  if (s.depth <= 0) return s.wetness * clamp(1 - s.exposure / .74)
  const speed = Math.hypot(s.vx, s.vz)
  return clamp(1 - s.depth / .51) * (.17 + .83 * clamp(speed * 1.2))
}

/** Dissipated power scales with both discharge and hydraulic head. Use a
 * softer curve so the end of a drain remains audible on small speakers. */
export function rush(flow: number, head: number) {
  const power = Math.abs(flow * head)
  return Math.sqrt(power / (power + 4))
}

/** The long train breaks on a crest. Match the water shader's fade over
 * shallow ground so a formerly flooded bank can't drive the surf. */
export function breaker(height: number, depth: number) {
  const wet = clamp((depth - .014) / (.79 - .014))
  return clamp(height / .16) * wet * wet * (3 - 2 * wet)
}

// A breaking crest sheds foam against the wall. Let it run down after
// the pressure lifts, clearing the residue across a missed stretch.
export function wash(previous: number, force: number, dt: number) {
  const target = force * force
  if (dt <= 0 || dt > .21) return target
  const next = target + (previous - target) * Math.exp(-dt / (target > previous ? .17 : .32))
  return next < .001 ? 0 : next
}

// Each outer bank extends away from its end of the sea wall at z = -55.
// As we climb inland, ease into line-source falloff from the closest
// point on that bank. Keep a diffuse floor on the widest orbits.
export function offshoreGain(p: Context['camera']['position'], sea: number, flank: number, side: number) {
  const inland = -p.z - 55
  if (inland <= 10) return 1
  const across = Math.max(0, (flank - p.x) * side)
  const distance = Math.hypot(inland, across, p.y - sea)
  const t = Math.min(1, (inland - 10) / 4)
  return 1 + t * t * (3 - 2 * t) * (Math.sqrt(10 / Math.min(20, distance)) - 1)
}

// Mirrors vCrest in water/glsl.ts so discrete breakers brighten at the same
// time as the moving foam. Positive values measure a crest near this probe.
function crest(x: number, z: number, t: number) {
  const phase = z * 2.6 + x * .88 + Math.sin(x * 1.18 + z * .25) * .68 - t * 2.55
  const gust = Math.sin(z * 1.84 - x * .44 - t * 1.9)
  return clamp((Math.sin(phase) + .34 * gust - .24) / 1.08)
}

// The painter spans 5.35 by 1 metre. Its last six percent ties the
// cleat without further travel. Use the wake shader's speed window.
const towLength = Math.hypot(5.35, 1) / .94
export function hullWash(speed: number) {
  const f = clamp((Math.abs(speed) * towLength - .36) / 2.1)
  return f * f * (3 - 2 * f)
}

// The broad gust crossing the flues in sky/air/hearths, with the short
// eddies arriving separately at the two sides of the harbor.
function breeze(t: number, x: number) {
  const pressure = .5 + .318 * Math.sin(.61*t - .062*x) + .182 * Math.sin(.93*t + .21*x)
  return pressure * pressure
}

/** Shelter under the roofs grows beyond the last landing. */
function shelterAtQuay(z: number) {
  const t = clamp((-z - 48) / 20)
  return t*t*(3-2*t)
}

export function createCoast(ctx: Context, ac: BaseAudioContext, output: AudioNode,
  noise: AudioBuffer, spatial: ReturnType<typeof listener>, _random: () => number) {
  const { sim } = ctx
  const tide = hullMotion.get(sim)
  // The quay screens the water beyond it. Local voices and the moon's
  // pull reach the listener through separate paths.
  const wall = ctx.story ? ac.createBiquadFilter() : null
  if (wall) {
    wall.type = 'highshelf'
    wall.frequency.value = 470
    wall.connect(output)
  }
  const destination = wall ?? output
  let lastStrength = -1
  const village = waterVoice(ac, output, noise, 'seaVillage', 5.86, .35, .72)
  const slot = waterVoice(ac, output, noise, undefined, .23, .06, .57)
  const pool = waterVoice(ac, output, noise, 'seaGate', 3.76, .077, .92)

  // Start at the original swells' phase at the common device rates.
  // The six offsets advance locally, independently of the footsteps,
  // wheel and boat variations. Other rates use the 48 kHz spacing.
  let phase = ac.sampleRate === 44100 ? 0xce35ae0a : ac.sampleRate === 96000 ? 0x2ad3fad2 : 0xae5bb38f
  const loops = new Set<AudioBufferSourceNode>()
  function voice(rate: number, resonance: number, time: number) {
    const offset = phase / 4294967296 * noise.duration
    phase = (Math.imul(phase, 1664525) + 1013904223) >>> 0

    function start() {
      const src = ac.createBufferSource(), filter = ac.createBiquadFilter()
      const amp = ac.createGain(), pan = ac.createStereoPanner()
      src.buffer = noise
      src.loop = true
      src.playbackRate.value = rate
      filter.type = 'bandpass'
      filter.Q.value = resonance
      amp.gain.value = 0
      src.connect(filter).connect(amp).connect(pan).connect(destination)
      src.onended = () => {
        loops.delete(src)
        src.disconnect()
        filter.disconnect()
        amp.disconnect()
        pan.disconnect()
      }
      loops.add(src)
      src.start(ac.currentTime, offset)
      return {src, filter, amp, pan, frequency: NaN, gain: NaN, azimuth: NaN}
    }
    let active: ReturnType<typeof start> | undefined
    function set(hz: number, gain: number, azimuth: number, drift?: number) {
      const now = ac.currentTime
      const v = active ??= start()
      if (drift !== undefined) v.src.playbackRate.setTargetAtTime(rate * (1 + drift), now, .38)
      if (v.frequency !== hz) v.filter.frequency.setTargetAtTime(v.frequency = hz, now, time)
      if (v.gain !== gain) v.amp.gain.setTargetAtTime(v.gain = gain, now, time)
      if (v.azimuth !== azimuth) v.pan.pan.setTargetAtTime(v.azimuth = azimuth, now, .08)
    }
    set.hush = () => {
      if (!active) return
      active.amp.gain.setTargetAtTime(0, ac.currentTime, .004)
      active.src.stop(ac.currentTime + .028)
      active = undefined
    }
    return set
  }

  const sea = [-1, 1].map(side => ({
    side, flank: roadX(-55) + 3 * side, wash: 0,
    rumble: voice(.61 + side * .071, .74, .19),
    spray: voice(.92 - side * .091, .69, .12),
    swash: voice(.74 - side * .061, .71, .112),
  }))
  const flight = outfall()
  let last = -1, done = false
  function interrupt() {
    last = -1
    for (const bank of sea) {
      bank.wash = 0
      bank.rumble.hush()
      bank.spray.hush()
      bank.swash.hush()
    }
    flight.reset()
    village.interrupt()
    slot.interrupt()
    pool.interrupt()
  }

  function update() {
    const t = sim.time
    if (done) return
    if (t < last) interrupt()
    if (last >= 0 && t - last < .032) return
    const dt = last < 0 ? 0 : t - last
    last = t
    const pos = ctx.camera.position
    const approach = ctx.story ? clamp((-pos.z + 2) / 60) : 0
    const shelter = clamp((approach - .63) / .37)
    const h = clamp((approach - .82) / .18)
    const strength = h * h * (3 - 2 * h)
    // Keep the shelf live across a chapter cut. Each changed target
    // starts now, easing from the current gain of the same filter.
    if (wall && strength !== lastStrength) {
      if (lastStrength < 0) wall.gain.value = -6 * strength
      else wall.gain.setTargetAtTime(-6 * strength, ac.currentTime, .16)
      lastStrength = strength
    }
    // Give the rope and collar a little space when the tide is working
    // hardest. The voice envelopes ease into this change over several frames.
    const inland = ctx.story ? shelterAtQuay(pos.z) : 0
    const story = ctx.story
    const focus = story?.stop === 'skiff' ? .72 : t - (story?.callAt ?? -10) < 1.32 ? .78 : 1
    // Leave room for local air behind the roofs. Keep the open road's
    // pressure and spray unchanged until the ear reaches the quay.
    const open = Math.sqrt(1 - .62 * inland * inland)
    const bank = -57 * approach
    for (const bankSound of sea) {
      const {side, flank, rumble, spray, swash} = bankSound
      const offshore = 19 * side
      const deep = sim.sample(offshore, -36)
      const velocity = clamp(Math.abs(deep.vz) / 1.5)
      const swell = .35 + .20 * Math.sin(t * 1.28 + side) +
        .11 * Math.sin(t * 1.91 + 2.4 * side) + .04 * Math.cos(t * .38) + .3 * crest(offshore, -36, t)
      const shore = spatial(side * 30, -19 + bank * .6)
      const weight = (.58 + .36 * clamp((sim.sea + 1) / 2.45) + .26 * velocity) * focus * open
      const azimuth = .58 * shore.pan + .34 * side
      // A slight pressure change carries each bank of low surf through
      // the noise at a different rate. Slow variation masks the loop.
      const wind = .016 * Math.sin(.53 * t + side) + .011 * Math.cos(.83 * t - side)
      // Each bank feels the long swell at a different time. The pressure
      // grows first, with brighter spray only near the top of a crest.
      const lift = tide?.rise.w ? breaker(tide.wave(offshore, -36), deep.depth) : 0
      // The quay shelters the ear from the outer banks. On the flood
      // the water reaches both sides of the last flight below the bell.
      let hit = 0, shorePan = azimuth
      if (strength && tide && tide.rise.x > .01) {
        const step = sim.sample(flank, -55)
        hit = strength * breaker(tide.wave(flank, -55), step.depth) * clamp(tide.rise.x * 1.5)
        if (hit) shorePan += .55 * hit * (spatial(flank, -55, step.surface).pan - azimuth)
      }
      if (hit || bankSound.wash) bankSound.wash = wash(bankSound.wash, hit, dt)
      const front = lift * focus * (1 - strength)
      const foam = front * lift
      const far = approach === 1 ? offshoreGain(ctx.camera.position, sim.sea, flank, side) : 1
      rumble(94 + 67 * swell + 31 * front + 68 * hit,
        weight * ((.189 + .173 * swell) * far + .228 * front + .23 * hit) * (1 - .21 * shelter - .20 * strength), shorePan, wind)
      spray(465 + 635 * swell + 230 * foam + 197 * bankSound.wash,
        weight * (((.018 + .059 * swell ** 2) * far + .032 * foam) * (1 - .45 * shelter) + .049 * bankSound.wash), shorePan)

      // Track the loudest strip of moving water from the step to each bank.
      let peak = 0, x = 0, z = 0
      for (let i = 0; i < 6; i++) {
        const pz = Math.max(-62, bank - .8 - 1.43 * i)
        const px = side * (.77 + .33 * i * i) + roadX(pz) * clamp(approach * 5)
        const sample = sim.sample(px, pz)
        const energy = shingle(sample) * (.67 + .49 * crest(px, pz, t))
        if (energy > peak) { peak = energy; x = px; z = pz }
      }
      const where = spatial(x, z)
      let hz = 735 + 840 * peak, level = peak * where.gain * .067 * focus * (1 - inland), pan = where.pan
      // The skiff moves through the west bank's swash. Keep that strip's
      // energy and let the leading shoulder carry it along the hull.
      const s = ctx.story
      if (side < 0 && s?.stop === 'skiff' && s.afloat && !s.secured && s.towSpeed) {
        const drive = hullWash(s.towSpeed)
        if (drive) {
          const boat = BOATS[2], along = -Math.sign(s.towSpeed) * .41 * boat.length
          const u = clamp(s.hauled / (.94 * .96))
          const yaw = boat.yaw - (Math.PI / 2 + boat.yaw) * u * u * (3 - 2 * u)
          const x = s.skiff.x + along * Math.sin(yaw), z = s.skiff.z + along * Math.cos(yaw)
          const place = spatial(x, z, s.skiff.y - .31)
          const edge = crest(x, z, t), spray = clamp((Math.abs(s.towSpeed) * towLength - 1.04) / 1.42)
          const wet = drive * (.091 + .044 * edge) * place.gain
          level = Math.hypot(level, wet)
          const share = (wet / level) ** 2
          hz += share * (360 + 284 * spray + 414 * edge - hz)
          pan += share * (place.pan - pan)
        }
      }
      swash(hz, level, pan)
    }

    // Wind crosses the clay pots above the last landing. Keep the air
    // outside the wall's shelf as the sea falls behind the roofs.
    if (inland > 0) {
      const west = spatial(6.734, -76.816, 10.311), east = spatial(24.52, -76.923, 9.51)
      const a = (.67 + .33 * breeze(t, 6.734)) * west.gain
      const b = (.67 + .33 * breeze(t, 24.52)) * east.gain
      const pressure = (a + b) * .5
      village.set(t, inland * (.049 + .116 * pressure), (west.pan * a + east.pan * b) / (a + b),
        2750 + 1450 * pressure, 315 + 180 * pressure, .981 + .035 * pressure)
    } else village.set(t, 0, 0, 0, 0, 1)

    const water = rush(sim.flow, sim.court - sim.sea)
    const spray = flight.update(sim, water)
    const x = ctx.gatePosition.x, z = ctx.gatePosition.z + Math.sign(spray.offset) * .62
    const outlet = spatial(x, z)
    const stream = sim.sample(x, z)
    const churn = clamp(Math.abs(stream.vz) / 3)
    const air = clamp(1 - stream.depth / 1.15)
    // The slot loads as soon as the blade moves. The lighter sheet is
    // heard only as it reaches the receiving side, even after closure.
    slot.set(t, .47 * water * outlet.gain, outlet.pan, 0,
      156 + 124 * churn + 67 * water, .92 + .12 * churn)
    const landing = ctx.gatePosition.z + spray.offset
    const impact = landing === z ? outlet : spatial(x, landing)
    pool.set(t, (.18 + .43 * air) * spray.level * impact.gain, impact.pan,
      1430 + 3980 * air + 670 * churn, 573 + 642 * air, .77 + .137 * churn + .112 * spray.level)
  }

  return {
    update, interrupt,
    reset() {
      interrupt()
      if (!ctx.controls.muted) update()
    },
    dispose() {
      done = true
      for (const source of loops) source.stop(ac.currentTime)
      loops.clear()
      village.dispose()
      slot.dispose()
      pool.dispose()
      wall?.disconnect()
    },
  }
}
