import { Vector3 } from 'three'
import type { Context } from '../api'
import { berth } from '../story/state'
import { type Dash, runPoint } from '../village/reunion'
import { recorder } from './materials'
import { stairContact } from './doors'
import { layered, readCut } from './layers'
import { fieldTake } from './field'
import { pawContacts } from './paws'
import { petGestures } from './pet'

type Spatial = (x: number, z: number, height?: number) => { pan: number, gain: number }
type Point = { x: number, z: number, height?: number }
type Gait = { shake: number, speed: number, cycle: number, jump: number }

// Left minus right height in mm at the two foreprints on each stone
// (terrier/reunion highStone). Use one acoustic profile on all tiers.
const outward = [0,4,1,-1,-4,1,0,0,2, 0,0,0,-7,0,0,-7,0]
const inward = [-2,-9,-3,-4,4,-2,-1,-1,-1, 0,0,0,7,0,0,7,0]

// A palm catches in the coat, then a quieter breath escapes. Keep this
// separate from the double sniff when the boat first comes into view.
function brush(ac: BaseAudioContext, noise: AudioBuffer) {
  let state = 0x62727573
  const fur = recorder(ac, noise, () =>
    ((state = (Math.imul(state,1664525)+1013904223) >>> 0) / 4294967296))(.483)
  fur.scuff(.002, .023, .054, 1.18, 710)
  fur.scuff(.029, .026, .041, .58, 1670)
  fur.scuff(.072, .014, .028, .39, 1270)
  // Through the coat, just a trace of the same tag as on the boat.
  fur.ring(.084, 2186, .014, .022, .09)
  fur.scuff(.097, .025, .045, .49, 940)
  fur.scuff(.142, .066, .098, .99, 470)
  fur.scuff(.183, .047, .064, .31, 970)
  fur.scuff(.229, .05, .074, .31, 780)
  return fur.finish()
}

function textures(record: ReturnType<typeof recorder>, seed: () => number) {
  const hemp = record(.23)
  // Broad pressure against a damp line, even if the recording has
  // yet to arrive. Overlap the pulls through one continuous grip.
  hemp.scuff(0, .026, .072, 1.18, 458)
  hemp.scuff(.043, .03, .046, .32, 1020)
  for (let i = 0; i < 9; i++) {
    const nip = seed(), load = .39 + .61 * nip
    const t = .013 * i + .009 * nip + (i < 4 ? 0 : .015)
    hemp.scuff(t, .021, .033, .38 * load, 445 + 268 * nip)
    hemp.scuff(t, .026, .046, .21 * load, 790 + 323 * nip)
  }
  const cargo = record(.31)
  cargo.ring(.004, 92, .036, .63, .08)
  cargo.scuff(.008, .005, .04, .82, 610)
  cargo.ring(.059, 232, .016, .26, .13)
  cargo.scuff(.061, .01, .033, .51, 918)
  const dock = record(.37)
  dock.scuff(0, .004, .024, 1.27, 940)
  dock.ring(0, 107, .029, .72, .16)
  dock.ring(.006, 335, .018, .35, .16)
  dock.ring(.071, 157, .027, .28, .12)
  dock.scuff(.074, .005, .059, .62, 989)

  const tags = record(.22)
  for (const t of [0, .036, .058]) {
    const strike = t ? .58 : 1
    tags.scuff(t, .001, .008, .54 * strike, 6720)
    tags.ring(t, t ? 2608 : 2186, .023, .32 * strike, .04)
    tags.ring(t, t ? 4780 : 5390, .014, .2 * strike, .08)
  }
  function paws(wet: boolean) {
    const pair = record(.16)
    for (const t of [0, .039]) {
      // On dry stone the soft pad spreads the load before a claw
      // brushes the face. Water supplies its own sharper attack.
      pair.ring(t, t ? 252 : 206, wet ? .009 : .014, wet ? .34 : .4, .23)
      pair.scuff(t, wet ? .001 : .002, wet ? .009 : .013, 1.4, wet ? 1520 : 1010)
      pair.scuff(t + .006, .001, .004, wet ? .93 : .54, wet ? 5100 : 3300)
      if (wet) pair.scuff(t + .016, .004, .019, 1.12, 3370)
    }
    return pair.finish()
  }
  const fleece = record(.86)
  // The coat twists with the torso at 38 rad/s for about .45 s after
  // the first visible shiver. A damp ear folds back just after each turn.
  const turns = [.34,.84,1,.89,.69,.22]
  for (let i = 0; i < turns.length; i++) {
    const fold = seed(), load = turns[i], t = i * Math.PI / 38 + .008 * fold
    const ear = t + .014 + .021 * fold
    fleece.scuff(t, .015, .058, 2.12 * load, 455 + 426 * fold)
    fleece.scuff(ear, .007, .019, (.41 + .31 * fold) * load, 1320 + 790 * fold)
    if (i === 1 || i === 4) fleece.ring(ear + .01, i === 1 ? 2608 : 2186, .014, .071 * load, .09)
    else fleece.ring(ear, 242 + 105 * fold, .009, .075 * load, .42)
  }
  // Spray settles on the paving after the coat is still. Keep the
  // same ten groups of four draws so the next harbor voice is unchanged.
  for (const t of [.199,.286,.431,.55]) {
    const drop = seed(), at = t + .048 * drop, weight = 1 - t
    fleece.scuff(at, .017, .053, .49 * weight, 3940)
    fleece.scuff(at + .046, .001, .006, .34 * weight, 5920)
    fleece.ring(at + .047, 1020 + 720 * drop, .005, .047 * weight, .31)
  }
  const snuffle = record(.46)
  // A double intake of breath when the terrier notices the keeper.
  for (const t of [0, .14]) {
    snuffle.scuff(t, .021, .038, 1.82, t ? 940 : 1140)
    snuffle.scuff(t + .014, .02, .05, .61, 3210)
    snuffle.ring(t + .064, 342, .009, .12, .3)
  }
  return { hemp: hemp.finish(), cargo: cargo.finish(), dock: dock.finish(), tags: tags.finish(),
    dry: paws(false), wet: paws(true), fleece: fleece.finish(), snuffle: snuffle.finish() }
}

export function createRescue(ctx: Context, ac: BaseAudioContext, output: AudioNode,
  noise: AudioBuffer, spatial: Spatial, seed: () => number) {
  const story = ctx.story
  if (!story) return { update(_dt: number) {}, reset() {}, interrupt() {}, dispose() {} }
  const clips = textures(recorder(ac, noise, seed), seed)
  // A conservative peak table prevents a quiet fabric tail from masking
  // the next impact. Keep the peak of all remaining samples per 20 ms bin.
  const tails = new Map<AudioBuffer, Float32Array>()
  function measure(clip: AudioBuffer) {
    const d = clip.getChannelData(0), rate = clip.sampleRate
    const bins = new Float32Array(Math.ceil(clip.duration * 50))
    let peak = 0
    for (let i = d.length - 1; i >= 0; --i) {
      peak = Math.max(peak, Math.abs(d[i]))
      bins[Math.floor(i * 50 / rate)] = peak
    }
    tails.set(clip, bins)
    return clip
  }
  for (const clip of Object.values(clips)) measure(clip)
  const rigging = new Set<AudioBuffer>()
  function rig(key: string, dry: AudioBuffer) {
    return layered(() => {
      const take = fieldTake(key)
      if (!take) {
        rigging.add(dry)
        return dry
      }
      const clip = ac.createBuffer(1, take.length, 24000)
      clip.getChannelData(0).set(take)
      rigging.add(clip)
      return measure(clip)
    })
  }
  const gripLine = rig('craftGrip', clips.hemp)
  const payOut = rig('craftSlip', clips.hemp)
  const slideHand = rig('craftReturn', clips.hemp)
  const cargo = rig('craftCargo', clips.cargo)
  const dock = rig('craftDock', clips.dock)
  // Blend into a fresh buffer on first contact. If the optional takes
  // arrive during a greeting, leave the sounding breath undisturbed.
  function nose(base: AudioBuffer, key: 'sniff' | 'nuzzle', offset: number, mix: number) {
    if (!readCut) return base
    const data = base.getChannelData(0)
    const clip = ac.createBuffer(1, data.length, base.sampleRate)
    const out = clip.getChannelData(0)
    const start = Math.round(offset * base.sampleRate)
    readCut(key, out.subarray(start))
    for (let i=0; i<out.length; i++) {
      const amount = mix * Math.min(1, Math.max(0, (i-start)/460))
      out[i] = data[i] + amount*(out[i]-data[i])
    }
    return measure(clip)
  }
  const sniff = layered(() => nose(clips.snuffle, 'sniff', 0, .81))
  const pet = petGestures(ac,clips,measure)
  const fur = layered(() => nose(measure(pet.stroke() ?? brush(ac,noise)), 'nuzzle', .104, .42))
  const paw = pawContacts(ac, clips, measure)
  // Let the small recorded contacts carry beside the boot. A landing has
  // its own strong impact, and a missing recording keeps the old balance.
  const strideGain = (pair:AudioBuffer) => pair === clips.dry || pair === clips.wet ? 1 : 1.82
  const active = new Map<AudioBufferSourceNode, (time: number) => number>()

  function play(clip: AudioBuffer, p: Point, volume: number, pitch: number, floor = .51, first = 1, second = first, claw = first) {
    if (active.size >= 7) return
    const { pan, gain } = spatial(p.x, p.z, p.height)
    // The player can jerk the rope repeatedly. Bound the whole rescue bus,
    // including tails of earlier strokes and simultaneous paws and tags.
    let room = .254
    const now = ac.currentTime
    for (const remaining of active.values()) room -= remaining(now)
    const level = Math.min(room, volume * Math.max(floor, gain))
    if (level < .009) return
    const src = ac.createBufferSource(), amp = ac.createGain(), stereo = ac.createStereoPanner()
    src.buffer = clip
    src.playbackRate.value = pitch
    // These weights only attenuate. Keep the full peak reservation above.
    // Ease between impacts in the original pair, before the second at
    // 39 ms or the tag's rebound at 36 ms. No additional source or timer.
    amp.gain.value = level * first
    if (claw !== first) amp.gain.setTargetAtTime(level * claw, now + .004 / pitch, .0009 / pitch)
    if (claw !== second) amp.gain.setTargetAtTime(level * second, now + .013 / pitch, .0045 / pitch)
    stereo.pan.value = pan
    src.connect(amp).connect(stereo).connect(output)
    const peaks = tails.get(clip)!
    active.set(src, time => level * (peaks[Math.floor((time - now) * pitch * 50)] ?? 0))
    src.onended = () => {
      if (src === dashPaw) dashPaw = undefined
      if (src === contact) contact = undefined
      active.delete(src)
      src.disconnect()
      amp.disconnect()
      stereo.disconnect()
    }
    src.start(now)
    return src
  }

  // Earlier recordings contain the two travels but no tow measurements.
  const s = story
  const gait = (): Gait | undefined => ctx.scene.userData.terrier?.b
  let hand = 0, travel = 0, line = 0, reach = .036, lastMotion = -1
  let lastPull = -1, lastGrip = -1, fibre = .5
  let origin = 0, shift = 0, peak = 0, shifted = -1
  let greeted = false, tied = false, landed = false, launched = false, shaken = false
  let foot = 0, lastHand = -1, lastLoad = -1, lastPaw = -1, lastTag = -1
  const entrance = ctx.scene.userData.entrance as {climb:number, dash?:Dash} | undefined
  const bound = stairContact('paw')
  let tread = 0, lastDraw = 0
  const stone = new Vector3()
  let dashPaw: AudioBufferSourceNode | undefined, stride = 0, armed = -1
  let contact: AudioBufferSourceNode | undefined, ready = false
  function quietLine() {
    hand = s.haul
    travel = s.hauled
    line = shift = peak = 0
    // A long draw while parked is still rest. Only a pending load or
    // moving hull needs the settling interval after a cut.
    lastMotion = hand === travel && !s.towSpeed ? -1 : ctx.sim.time
    lastPull = lastGrip = -1
    fibre = .5
  }
  function interrupt() {
    if (!tied && s.stop === 'skiff') {
      quietLine()
      for (const src of active.keys()) {
        if (src.buffer && rigging.has(src.buffer)) src.stop()
      }
    }
    if (dashPaw && active.delete(dashPaw)) dashPaw.stop()
    if (contact && active.delete(contact)) contact.stop()
    contact = undefined
    ready = false
    dashPaw = undefined
    armed = -1
    stride = entrance?.dash?.stride ?? 0
  }
  // The turn waits for a planted stride. Follow travel, even when the
  // animation has already changed direction by the time we draw.
  function run(next: number, now: number) {
    const dir = next > stride ? 1 : -1
    const start = dir > 0 ? Math.floor(stride) : Math.ceil(stride)
    for (let n = start; (next - n) * dir > 0; n += dir) {
      const target = n + dir, terrace = Math.min(n, target) >= 8
      const from = (stride - n) * dir, to = (next - n) * dir
      if (from < .5 && to >= .5) armed = target
      // One dry pair at the leading forepaw. Leave the softer hind
      // contacts to the picture. The longer market strides land later.
      if (armed !== target || to < (terrace ? .80 : .73)) continue
      armed = -1
      if (now - lastPaw <= .095) continue
      const yaw = runPoint(target, stone)
      const grain = (7 * target) % 11
      const pitch = (terrace ? 1.03 : .95) + .009 * grain
      const weight = target === 16 ? .023 : (dir > 0 ? .027 : .031) + .002 * (target % 3)
      // The higher stone takes more of the landing. Each way round the
      // claw can brush the nosing where the step is worn or the dog turns.
      const lean = (dir > 0 ? outward : inward)[target] / 9
      const lead = (1 - .026 * grain) * (1 + .61 * Math.min(0, lean))
      const trail = (.47 + .038 * grain) * (1 - .53 * Math.max(0, lean))
      const toe = terrace ? lead : lead * Math.min(1, .24 + 1.56 * Math.abs(yaw) + 1.26 * Math.abs(lean))
      dashPaw?.stop()
      const pair = paw(target + (dir > 0 ? 0 : 2))
      dashPaw = play(pair, {x: stone.x, z: stone.z, height: stone.y}, weight * strideGain(pair), pitch, 0, lead, trail, toe)
      ready = target === 16
      lastPaw = now
    }
    stride = next
  }
  function stop() {
    for (const src of active.keys()) src.stop()
    active.clear()
  }
  function reset() {
    stop()
    interrupt()
    quietLine()
    reach = .036
    greeted = s.stop === 'skiff' || s.secured
    tied = s.secured
    landed = s.rescued
    const dog = gait()
    launched = landed || !!dog?.jump
    shaken = landed
    foot = Math.floor((dog?.cycle ?? 0) / Math.PI)
    tread = entrance?.climb ?? 0
    bound.reset()
    lastDraw = ctx.sim.time
    lastHand = lastLoad = lastPaw = lastTag = -1
  }
  reset()
  function update(_dt: number) {
    if (ctx.controls.muted) {
      reset()
      return
    }
    const now = ac.currentTime
    const dog = gait()
    if (!greeted && s.stop === 'skiff') {
      greeted = true
      play(pet.greet(), s.pet, .113, 1)
      play(sniff(), s.pet, .112, .94)
    }
    // Haul input can increase tension on a grounded skiff, but the cargo
    // only shifts once the hull actually slides across the water.
    if (!tied && s.stop === 'skiff' && (ctx.sim.time < lastDraw || ctx.sim.time - lastDraw >= .21)) quietLine()
    const from = travel
    const pull = Math.abs(s.haul - hand), drift = Math.abs(s.hauled - from)
    line += pull
    hand = s.haul
    travel = s.hauled
    if (s.secured && !tied) {
      play(dock(), s.skiff, .201, .95)
      tied = true
    } else if (!tied && s.stop === 'skiff') {
      const speed = s.towSpeed
      const strain = s.towTension ?? Math.min(1, 2.7 * Math.abs(hand - travel))
      // The first tug catches straight away at the cleat. Keep sampling
      // fibres along a continuous drag, even when the rope is running free.
      const catchLine = reach === .036 || ctx.sim.time - lastPull > .16
      if (pull) lastPull = ctx.sim.time
      if (pull && line >= reach && now - lastHand >= .205) {
        const grip = seed(), force = reach === .036 ? 1 : .62 + .36 * grip
        fibre = grip
        // A new command may catch just after the soft return has passed.
        if ((catchLine || !s.afloat || speed === undefined) && now - lastGrip >= .12) {
          const lineSound = hand < travel ? payOut() : gripLine()
          play(lineSound, berth, (.085 + .036 * strain) * force, .87 + .08 * strain + .16 * grip, .68)
          lastGrip = now
        }
        reach = .121 + .128 * grip
        lastHand = now
        line = 0
      }
      // Each draw of keeper/haul ends at .65 of a stroke. The hand
      // loosens on the shorter return. Lead its fastest slide by ~60 ms.
      if (!ctx.controls.reduced && s.afloat && drift && Math.abs(speed) > .07 &&
          speed * (travel - from) > 0 && now - lastGrip >= .205 && ctx.sim.time - s.callAt > .81) {
        const scale = 3.65 / .94, edge = speed > 0 ? .727 : .507
        const stroke = Math.floor(travel * scale - edge)
        if (Math.floor(from * scale - edge) !== stroke && (ctx.scene.userData.keeperHaul?.grip ?? 1) > .8) {
          const pace = Math.min(1, Math.abs(speed) / .412)
          const grain = (fibre + .618 * (stroke + 1)) % 1
          const lineSound = speed < 0 || stroke % 2 ? payOut() : slideHand()
          play(lineSound, berth, (.033 + .034 * pace) * (.79 + .25 * grain),
            .88 + .15 * pace + .12 * grain, .68)
          lastGrip = now
        }
      }
      // Reserve the original variation when the hull first stirs. Wait
      // for about 35 mm of actual travel before the gear hits the thwart.
      if (drift > .0001) {
        if (ctx.sim.time - lastMotion > .21 && now - lastLoad > .53) {
          origin = from
          shift = .76 + .19 * seed()
          lastLoad = now
        }
        lastMotion = ctx.sim.time
      }
      const moved = travel - origin
      if (shift && (speed === undefined || Math.abs(moved) >= .006 && speed * moved > 0)) {
        const load = speed === undefined ? 0 : strain
        play(cargo(), s.skiff, .11 + .029 * load, shift - .04 * load, .59)
        shift = 0
        shifted = now
        peak = Math.abs(speed ?? 0)
      }
      // A partial stroke can settle back against the thwart. Leave the
      // last stroke to the separate contact with the dock.
      if (peak && speed !== undefined) {
        peak = Math.max(peak, Math.abs(speed))
        if (Math.abs(speed) <= .045 && peak >= .18) {
          if (hand < .94 && s.afloat && Math.abs(hand - travel) < .02 && now - shifted > .53)
            play(cargo(), s.skiff, .056, 1.04, .59)
          peak = 0
        }
      }
      if (!speed || ctx.sim.time - lastMotion > .21) shift = peak = 0
    }
    if (!launched && !landed && dog && dog.jump > 0 && dog.jump < 1) {
      play(pet.leap(), s.pet, .11, .96)
      launched = true
    }
    const step = Math.floor((dog?.cycle ?? 0) / Math.PI)
    const arrival = s.rescued && !landed
    const dash = entrance?.dash
    const trot = !dash?.active && dog && dog.speed > .19 && step !== foot && now - lastPaw > .095
    if (s.rescued && (arrival || trot)) {
      const sample = ctx.sim.sample(s.pet.x, s.pet.z)
      const clip = paw(arrival ? 0 : step, sample.depth > .002 || sample.wetness > .62)
      if (arrival) {
        play(clip, s.pet, .166, .84, .59)
        play(pet.settle(), s.pet, .067, .88 + seed() * .18, .26)
        lastTag = now
      } else {
        // Lighten the first pad under a landing boot. Reuse the pitch
        // draws for the weight transfer and for the tag swinging back.
        const pads = step % 2 ? .028 : .03, roll = seed()
        const drive = .76 + .24 * Math.min(1, (dog?.speed ?? 0) / 2.75)
        const k = ctx.keeper
        const boot = Math.abs(k.speed) > .09 ? Math.max(0, 1 - 3 * Math.abs(Math.sin(k.stride))) : 0
        play(clip, s.pet, pads * strideGain(clip), .9 + roll * .25, .24,
          drive * (1 - .31 * roll - .37 * boot), drive * (.48 + .48 * roll))
        if (step % 4 === 0 && now - lastTag > .74) {
          // A glancing strike on the collar also has a weaker rebound.
          const swing = seed(), strike = drive * (.13 + .87 * swing * swing)
          play(pet.stride(step,swing), s.pet, .021, .88 + swing * .18, .26,
            strike, strike * (.93 - .58 * roll))
          lastTag = now
        }
      }
      lastPaw = now
      landed = true
    }
    foot = step
    const climb = entrance?.climb ?? 0
    const continuous = landed && !ctx.controls.reduced && ctx.sim.time >= lastDraw && ctx.sim.time - lastDraw < .21
    if (continuous && climb !== tread) {
      const at = bound(tread, climb)
      if (at && now - lastPaw > .095) {
        const pad = at.level ? at : {x:s.pet.x, z:s.pet.z, height:s.pet.y}
        const pair = paw(at.level + (at.up ? 4 : 6))
        play(pair, pad, (at.up ? .031 : .036) * strideGain(pair), .96 + .048 * ((at.level + 1) % 3))
        lastPaw = now
      }
    } else if (climb !== tread) bound.reset()
    if (dash?.active || stride || dashPaw || contact) {
      if (!continuous || !dash?.active || Math.abs(dash.stride - stride) >= 1) interrupt()
      else if (dash.stride !== stride) run(dash.stride, now)
      // Only the first stroke following an actual arrival. A hand can
      // move again during a whistle without replaying the greeting.
      if (ready && dash) {
        if (dash.retreat || dash.pivot) ready = false
        else if (dash.pat >= .86) {
          ready = false
          if (ctx.sim.time - s.callAt > 1.12) {
            runPoint(16, stone)
            contact = play(fur(), {x:stone.x, z:stone.z, height:stone.y + .46}, .056, 1, 0, .88)
          }
        }
      }
    }
    tread = climb
    lastDraw = ctx.sim.time
    if (landed && !shaken && dog && dog.shake > .045) {
      const shake = pet.shake()
      play(shake, s.pet, shake === clips.fleece ? .083 : .140, 1, .63)
      shaken = true
    }
  }
  return { update, reset, interrupt, dispose: stop }
}
