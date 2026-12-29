import type { Sim } from '../api'
import { recorder } from './materials'
import { fitContacts, gateImpulses } from './impacts'
import { readCut } from './layers'

type Gate = Pick<Sim, 'time' | 'gate' | 'gateTarget' | 'gateVelocity' | 'gateByHand' | 'court' | 'sea'>
type Stroke = 'bite' | 'seat' | 'pawl' | 'brake' | 'reverse'

export const RACK_SLACK = .007
export const GUIDE_SPEED = .018
const pitch = .089 / 1.5

/** The rack pitch is 89 mm, with a 1.5 m stroke. Every other tooth
 * reaches the spring catch. Its phase is fixed to the mechanism even on
 * a slow reverse. A fast hand can sweep several notches before it resets. */
const tooth = (lift: number) => Math.floor((lift * 1.5 - 1.4855) / (.089 * 2))
const clamp = (x: number) => Math.min(1, Math.max(0, x))
// From the sill up. Polished shoulders let the catch slip past quietly.
// Cross the same shoulder backwards and it still has the same wear.
const shoulder = [.42, .88, .34, .59, .23, .76, .47, .32]
const edge = [-.032, .046, .015, -.063, -.014, .027, -.048, .018]

export function rackEvents(g: Gate, strike: (event: Stroke, contact: number, volume: number, pitch: number) => void) {
  let last: number, origin: number, previous: number, lastTarget: number
  let stroke: number, peak: number, travel: number
  let moving: number, hit: number, take: number
  let leg: number, far: number, outgoing: number, turned: number
  let resting: boolean, seated: boolean
  function reset() {
    leg = far = last = origin = g.gate
    previous = g.time
    outgoing = travel = peak = 0
    turned = hit = take = -1
    seated = false
    // Audio may first unlock, or rejoin after suspension, mid-stroke.
    resting = Math.abs(g.gateVelocity) < GUIDE_SPEED
    stroke = resting ? 0 : Math.sign(g.gateVelocity)
    moving = resting ? -1 : g.time
    lastTarget = g.gateTarget
  }
  reset()
  function update(held?: boolean) {
    const {time, gate, gateVelocity, gateTarget} = g
    // A new finger can place and turn the rim between consecutive draws.
    // Unload a silent tooth when the previous hand lets go and the blade
    // is still. Measure the next pull from where that hand actually left it.
    if (seated && (!g.gateByHand || (held === false && !gateVelocity))) {
      origin = gate
      seated = false
    }
    if (time === previous) return !resting
    const firm = Math.abs(gateTarget - lastTarget) > 2.4 * (time - previous)
    previous = time
    const from = last
    last = gate
    const fixed = gateTarget === lastTarget
    lastTarget = gateTarget
    const delta = gate - from
    // A hand still on a seated rim has to unload one tooth before it
    // can strike again. A new grab or tap takes up on its first tick.
    const slack = seated ? pitch : RACK_SLACK
    const moves = delta !== 0 && (!resting || Math.abs(gate - origin) >= slack ||
      Math.abs(gateTarget - origin) >= slack)
    if (!stroke && !moves) return false
    const speed = Math.abs(gateVelocity)
    const end = gate === 0 || gate === 1
    const drive = clamp(speed * .62)
    const load = clamp(Math.abs(g.court - g.sea) * .48)
    const contact = tooth(gate)
    if (moves) {
      moving = time
      resting = false
      if (!stroke) {
        stroke = Math.sign(delta)
        leg = far = from
        if (time - take > .25 && time - hit > .072) {
          // A firm sweep loads the rack immediately. A short tentative
          // reversal grows from a light catch to full weight in one tooth.
          const force = seated && !firm ? clamp((Math.abs(gateTarget - origin) - pitch) / pitch) : 1
          strike('bite', contact, (.214 + .057 * load) * force, stroke > 0 ? .98 : .87)
          take = hit = time
        }
      }
      // On reversal the other pawl takes the moving load. Wait for the
      // rack to cross the play in both faces. Grabbing an interpolated
      // pose can move the rack backwards at zero speed.
      const inside = gate > .04 && gate < .948
      const back = (far - gate) * stroke
      if (!speed || back <= 0) {
        far = gate
        outgoing = drive
      } else if (back >= 2 * RACK_SLACK && gateVelocity * stroke < -GUIDE_SPEED) {
        if (inside && Math.abs(far - leg) >= pitch && time - hit > .04 && time - turned > .15) {
          strike('reverse', contact, .094 + .033 * load + .034 * outgoing, stroke > 0 ? .69 : .765)
          turned = hit = time
        }
        leg = far
        far = gate
        outgoing = drive
        stroke = -stroke
      }
      peak = Math.max(peak, drive)
      // Chattering around a stop cannot add up to a heavy landing.
      travel = Math.max(travel, Math.abs(gate - origin))
      if (inside && contact !== tooth(from) && time - hit > .067) {
        const index = Math.max(0, Math.min(7, 8 + contact + (delta < 0 ? 1 : 0)))
        const remaining = delta > 0 ? 1 - gate : gate
        // The guides take the weight near the stop. Preserve the crossing
        // even as it becomes a brush just before the heavy blade lands.
        const support = .38 + .62 * clamp((remaining - .07) / .19)
        const force = (.054 + .057 * drive + .012 * load) * shoulder[index] * support
        strike('pawl', contact, force, (delta > 0 ? 1.02 : .88) + edge[index] - .025 * load)
        hit = time
      }
    }
    // The final settling tick can fall between draws. Catch a steady
    // partial opening within the play, but leave the two stops exact.
    if (!resting && (!speed || (fixed && gateTarget > 0 && gateTarget < 1 &&
        Math.abs(gateTarget - gate) < RACK_SLACK))) {
      origin = gateTarget
      resting = true
    }
    if (resting && delta && gateTarget === origin) moving = time
    if (!end && time - moving <= .048) return !resting
    if (travel > (seated ? pitch : .023) && time - hit > .019) {
      if (end) strike('seat', contact, .153 + .14 * peak, gate ? 1.01 : .88)
      else strike('brake', contact, .054 + .059 * peak, .81)
      hit = time
    }
    if (!resting) origin = gate
    seated = end && g.gateByHand
    resting = true
    stroke = travel = peak = 0
    return false
  }
  return {update, reset}
}

// A wet timber guide colours continuous friction in broad bands. Keep
// the modes lossy so no sustained note emerges on a slow hand stroke.
function guideMode(frequency: number, loss: number) {
  const f = 2 * Math.sin(Math.PI * frequency / 22050)
  let low = 0, band = 0
  return (force: number) => {
    low += f * band
    band += f * (force - low - loss * band)
    return band
  }
}

function guideSlide(ac: BaseAudioContext, random: () => number, seed: () => number) {
  const clip = ac.createBuffer(1, Math.ceil(.81 * 22050), 22050)
  const p = clip.getChannelData(0)
  const rail = guideMode(154, .44), strap = guideMode(348, .53), grain = guideMode(683, .72)
  let pressure = .6, drag = 0, rest = 0, i = 0
  // Twelve changes of bearing pressure consume the original twelve
  // shared draws. The surface itself has the rack's private noise stream.
  const lap = 640
  for (let zone = 1; zone <= 12; zone++) {
    const load = .34 + .56 * seed()
    const end = Math.round((p.length + lap) * zone / 12)
    for (; i < end; i++) {
      pressure += .0026 * (load - pressure)
      drag += .21 * ((random() - .5) * pressure - drag)
      rest += .022 * (drag - rest)
      const force = drag - rest
      const x = rail(force) + .65 * strap(force) + .31 * grain(force)
      // Continue the filters past the seam, overlapping the start of the
      // turn. A slow pull can keep the blade moving through several loops.
      if (i < p.length) p[i] = x
      else {
        const j = i - p.length
        p[j] = x + (p[j] - x) * (j / lap)
      }
    }
  }
  let peak = .0001
  for (let i = 0; i < p.length; i++) peak = Math.max(peak, Math.abs(p[i]))
  for (let i = 0; i < p.length; i++) p[i] *= .97 / peak
  return clip
}

export function rackSounds(ac: BaseAudioContext, noise: AudioBuffer, seed: () => number) {
  let state = 0x536c7569
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
  const impacts = gateImpulses(recorder(ac, noise, random))
  const slide = guideSlide(ac, random, seed)
  let busyUntil = -1, fitted = false
  // The recording can arrive after unlock. Keep buffer identities for
  // interruption, and never change the PCM during a stroke. In audio
  // time the longest dry impact lasts .575 / (.87 - .031) < .69 s.
  function contacts() {
    if (!fitted) {
      const now = ac.currentTime ?? 0
      if (readCut && now >= busyUntil) {
        fitContacts(impacts)
        fitted = true
      } else busyUntil = now + .75
    }
    return impacts
  }
  return {
    get bite() { return contacts().bite },
    get tooth() { return contacts().tooth },
    get stop() { return contacts().stop },
    slide,
  }
}
