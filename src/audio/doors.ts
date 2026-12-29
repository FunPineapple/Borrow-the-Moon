import { Vector3 } from 'three'
import type { Context } from '../api'
import { createFollow } from '../keeper/follow'
import { addressState, doorAnchors, lostPlate, IMPACT_DELAY, REPLY_GAP } from '../terrain/address'
import { emptyFollow, type Follow } from '../village/follow'
import type { Welcome } from '../village/homecoming'
import { recorder } from './materials'
import { shutterStops } from './shutterStops'
import { kitchenDoor } from './homeSound'

export type Play = (clip: AudioBuffer, x:number, z:number, volume:number, speed:number, delay?:number, floor?:number, height?:number) =>
  void | {source:AudioBufferSourceNode, envelope?:GainNode, panner?:StereoPannerNode}
type Steps = { left: AudioBuffer, sole: AudioBuffer, scrape?: () => AudioBuffer,
  heel?: (left:boolean) => AudioBuffer, turnover?: (left:boolean) => AudioBuffer }

function heel(steps:Steps,left:boolean) {
  return steps.heel?.(left) ?? (left ? steps.left : steps.sole)
}

// The left boot is already planted on the first tread at climb zero.
// Each bound of Pip's front paws lands between the two boots. In reverse
// the same swing ends on the lower stone, at the other end of its arc.
export function stairContact(foot: 'left' | 'right' | 'paw') {
  const paw = foot === 'paw', left = foot === 'left'
  const start = paw ? .16 : left ? .04 : .51
  const end = paw ? .84 : left ? .49 : .96
  let raised = -1
  function step(from: number, to: number) {
    if (from === to) return
    const up = to > from
    for (let n = left ? 1 : 0; n < 4; n++) {
      const joining = !n && foot === 'right'
      const low = joining ? .10 : n + start
      const high = joining ? .90 : n + end
      // A short reversal at the lip cannot stamp on the same spot twice.
      const mid = (low + high) / 2
      if (up ? from <= mid && to >= mid : from >= mid && to <= mid) raised = n
      if (raised !== n || !(up ? to >= high : to <= low)) continue
      raised = -1
      const level = up ? n + 1 : n
      return {level, up, x: paw ? 14.02 : 14.696 + (left ? -.16 : .115),
        z: !level ? -68.745 : (paw ? -69.155 : -69.145) - .344 * (level - 1),
        height: !level ? 2.101 : (paw ? 2.252 : 2.253) + .1625 * (level - 1)}
    }
  }
  step.reset = () => { raised = -1 }
  return step
}

// The logical keeper stays on the quay. Read the same footprints as his
// boots in the picture, once per landing, including in the offline mix.
function upperSteps(ctx: Context, walk: Welcome, steps: Steps, play: Play) {
  const before = {...walk.follow}, at = emptyFollow(), point = new Vector3()
  const live = new Set<AudioBufferSourceNode>()
  let low = false, gait: ReturnType<typeof createFollow> | undefined
  let armed = -1
  function interrupt() {
    for (const voice of live) voice.stop()
    live.clear()
    armed = -1
    Object.assign(before,walk.follow)
  }
  function plant() {
    armed = -1
    if (!gait || low !== (ctx.quality === 'low')) gait = createFollow(low = ctx.quality === 'low')
    const {support,shoes} = gait.pose(at,point)
    const left = support > 0, p = shoes[left ? 0 : 1]
    const step = Math.round(at.stride)
    const pace = (left ? .94 : 1.01) + .011 * ((step * 3) % 7)
    let load = at.pivot ? .038 : step === 16 || !step ? .052 : at.direction > 0 ? .067 : .074
    const dog = walk.dash
    if (dog?.active) {
      // Leave room for the little claws and the hand across the coat.
      const phase = dog.direction * dog.stride - (dog.stride <= 8 ? .73 : .80)
      if (dog.touch > 0 && dog.touch < .8) load *= .43
      else if (dog.running && Math.abs(phase - Math.round(phase)) < .28) load *= .66
    }
    // The supporter changes weight before placing the other boot. Vary
    // the shorter toe-first tread across successive pairs of risers.
    const toe = step%3===2 || (step%5===4 && at.direction>0)
    const brief = at.pivot ? at.turn<.5 ? steps.scrape?.() : steps.turnover?.(left)
      : toe ? steps.turnover?.(left) : undefined
    load *= .87 + .022 * ((step * 5) % 7)
    const voice = play(brief ?? heel(steps,left),p.x,p.z,load,pace,0,0,p.y-.080)
    if (voice) {
      const {source} = voice
      live.add(source)
      source.addEventListener('ended', () => live.delete(source), {once:true})
    }
  }
  function travel(from: number, to: number) {
    const dir = to > from ? 1 : -1
    const start = dir > 0 ? Math.floor(from) : Math.ceil(from)
    for (let n=start; (to-n)*dir>0; n+=dir) {
      if ((from-n)*dir < .5 && (to-n)*dir >= .5) armed = n+dir
      if (armed !== n+dir || (to-n)*dir < .91) continue
      at.active = at.moving = true
      at.direction = dir
      at.homeTurn = dir < 0 && n === 1
      at.stride = n + dir*.91
      at.pivot = false
      at.turn = 0
      plant()
    }
  }
  function pivot(frame: Follow, from: number, to: number) {
    // Only the two longer weight transfers of the four short shuffles.
    for (let end=.482; end<1; end+=.5) {
      if (from < end-.107 && to >= end-.107) armed = end
      if (armed !== end || to < end) continue
      Object.assign(at,frame)
      at.turn = end
      plant()
    }
  }
  function update(audible: boolean) {
    const f = walk.follow
    if (!f.active && !before.active && !live.size) return
    if (!audible || !ctx.keeper.home || Math.abs(f.stride-before.stride) >= 1 ||
        (!f.active && before.active && !before.homeTurn)) return interrupt()
    // The next draw can already be in another turn, or on the next
    // tread. Finish the first turn before testing the new swing.
    const same = before.pivot && f.pivot && f.turn >= before.turn
    if (before.pivot && !same) pivot(before,before.turn,1)
    if (f.pivot) pivot(f,same ? before.turn : 0,f.turn)
    // Reversing on the very first step needs no turn. A sparse draw
    // can span the landing and the start of that backward step.
    if (f.homeTurn && !before.homeTurn && before.direction > 0 && before.stride < 1) {
      travel(before.stride,1)
      travel(1,f.stride)
    } else if (f.stride !== before.stride) travel(before.stride,f.stride)
    Object.assign(before,f)
  }
  return {update,interrupt}
}

// Seed each contact separately. Knocking at the net loft must not change
// any other voice or force this bank to be built at audio unlock.
function material(ac: BaseAudioContext, noise: AudioBuffer, id:'ring'|'knock'|'blue'|'answer'|'hinge'|'close') {
  let state = 17096 + id.charCodeAt(0)
  function seed() { return (state = (Math.imul(state,1664525)+1013904223) >>> 0)/4294967296 }
  const record = recorder(ac,noise,seed)
  if (id === 'ring') {
    const clip = record(.191)
    clip.scuff(0,.007,.019,1.2,1220)
    clip.ring(.015,1389,.022,.16,.13)
    clip.ring(.019,2410,.025,.09,.03)
    clip.scuff(.045,.016,.024,.54,3170)
    return clip.finish()
  }
  if (id === 'hinge') {
    // Uneven pressure on the pin. The frame flexes first, the hinge
    // turns and the sleeve brushes the board as it clears the jamb.
    const clip = record(.676)
    clip.scuff(.006,.007,.043,2.1,750)
    clip.ring(.014,134,.042,.47,.18)
    clip.ring(.023,284,.027,.32,.22)
    for (let t=.044; t<.43; t+=.009 + .019*seed()) {
      const load = Math.sin((t-.04)*7.8) * (.42 + .77*seed())
      const slip = .94 + .21*load + .061*seed()
      clip.ring(t,151*slip,.028,.86*load,.20)
      clip.ring(t,368*slip,.018,.49*load,.27)
      clip.ring(t,772*slip,.012,.18*load,.19)
    }
    clip.scuff(.027,.035,.163,2.17,860)
    clip.scuff(.278,.046,.093,1.2,1360)
    clip.scuff(.403,.054,.075,2.22,1050)
    clip.scuff(.455,.021,.062,.75,2060)
    clip.ring(.487,187,.024,.22,.24)
    return clip.finish()
  }
  // Long planks over a hollow room. A compact second contact is the
  // ring falling back onto its plate. There is no iron in the reply.
  const answer = id === 'answer', shut = id === 'close'
  const clip = record(answer ? .403 : shut ? .512 : .481)
  clip.ring(0,113,.042,.63,.072)
  clip.ring(.002,196,.036,answer ? 1 : 1.18,.11)
  clip.ring(.003,342,.023,.66,.19)
  if (answer) {
    // Two short, unevenly spaced modes carry the dry face of the plank.
    clip.ring(.004,589,.031,.95,.18)
    clip.ring(.004,1013,.026,.72,.20)
  } else {
    clip.ring(.004,571,.018,.44,.23)
    clip.ring(.004,846,.021,.21,.23)
  }
  clip.scuff(0,.0018,.013,3.4,1970)
  clip.scuff(.011,.003,.035,1.35,830)
  if (!answer) {
    clip.ring(.001,1389,.038,.21,.033)
    clip.ring(.002,2410,.066,.09,.046)
    if (id === 'blue') {
      // The heavy pull on No. 13 rebounds twice, 120 and 190 ms
      // after the strike. Keep both in the same recording at .96 speed.
      clip.ring(.115,227,.014,.19,.07)
      clip.ring(.116,1389,.032,.09,.11)
      clip.scuff(.115,.001,.009,1.08,2460)
      clip.ring(.182,1389,.019,.042,.12)
      clip.scuff(.182,.001,.006,.44,2240)
    } else {
      const t = shut ? .08 : .047
      clip.ring(t,227,.014,.19,.07)
      clip.ring(t+.003,1389,.037,.11,.11)
      clip.scuff(t,.001,.009,1.89,2460)
    }
  }
  return clip.finish()
}

export function doorSounds(ctx: Context, ac: BaseAudioContext, noise: AudioBuffer, steps: Steps, play: Play) {
  const {sim,controls} = ctx
  const shutters = shutterStops(ctx,ac,noise,play)
  const kitchen = kitchenDoor(ctx,ac,play)
  const state = addressState(sim)
  const walk = ctx.scene.userData.entrance as Welcome | undefined
  const cache = new Map<Parameters<typeof material>[2], AudioBuffer>()
  function clip(key: Parameters<typeof material>[2]) {
    let value = cache.get(key)
    if (!value) {
      value = material(ac,noise,key)
      cache.set(key,value)
    }
    return value
  }
  let before = sim.time - .001, lastLift = -Infinity, entry = walk?.entry ?? 0, grip = 0
  // A muted or interrupted exchange can't leave a disembodied answer
  // waiting for the first frame after sound resumes.
  let ignored = -Infinity, lift = walk?.apron ?? walk?.keeperStep ?? 0, tread = walk?.climb ?? 0
  const feet = {left:stairContact('left'), sole:stairContact('right')}
  const upper = walk?.follow && upperSteps(ctx,walk,steps,play)
  const latest = () => Math.max(state.twelve, state.thirteen, state.fourteen)
  function interrupt() {
    ignored = lastLift = latest()
    before = sim.time
    lift = walk?.apron ?? walk?.keeperStep ?? 0
    tread = walk?.climb ?? 0
    feet.left.reset()
    feet.sole.reset()
    upper?.interrupt()
    shutters.interrupt()
    entry = walk?.entry ?? 0
    kitchen.interrupt(entry)
  }
  function update() {
    const now = sim.time
    const start = latest()
    const next = walk?.entry ?? 0
    const audible = !controls.muted && now >= before
    if (!audible) ignored = start
    if (audible && start !== -Infinity && start !== ignored && now-start < 1.4) {
      const home = state.thirteen === start, east = state.fourteen === start
      const {x,y,z} = doorAnchors[home ? 13 : east ? 14 : 12].pull
      const passed = (t:number) => t > before+1e-8 && t <= now+1e-8 && now-t < .19
      const raised = start > lastLift && now-start < .13, hit = passed(start+IMPACT_DELAY)
      if (home) {
        // Vary the pressure of each hand on the ring without
        // consuming any of the seeds used by the rest of the harbor.
        if (start !== lastLift) grip = Math.sin(start * 22.1)
        if (raised) play(clip('ring'),x,z,.06+.011*grip,1.11+.064*grip,0,0,y)
        if (hit) play(clip('blue'),x,z,.226+.024*grip,.96+.021*grip,0,.67,y)
      } else {
        if (raised) play(clip('ring'),x,z,.045,east ? .9 : 1)
        if (hit) play(clip('knock'),x,z,.275,east ? .88 : 1.04,0,.67)
        // Carry the pair over landing hulls, just below the near strike's floor.
        const reply = state.replyAt, replyFloor = .60
        if (passed(reply)) play(clip('answer'),lostPlate.x,lostPlate.z,.234,1.14,0,replyFloor)
        if (passed(reply+REPLY_GAP)) play(clip('answer'),lostPlate.x,lostPlate.z,.19,1.06,0,replyFloor)
      }
    }
    const walking = audible && !controls.reduced && now-before < .21
    const continuous = walking && Math.abs(next-entry) < .21
    if (walk && continuous) kitchen.update(entry,next,walk.open)
    else kitchen.interrupt(next)
    if (continuous && next !== entry) {
      const x = 14.12, z = -78.88
      // Follow the actual door travel, including a mid-swing reversal.
      if (entry < .97 && next >= .97) kitchen.turn('homeHinge',()=>clip('hinge'),.116,1)
      if (entry < 2.15 && next >= 2.15) play(steps.left,x+.56,z+.09,.116,.93)
      if (entry < 2.50 && next >= 2.50) play(steps.sole,x+.79,z+.34,.108,1.03)
      if (entry > 1.96 && next <= 1.96) kitchen.turn('homeReturn',()=>clip('hinge'),.078,.9)
      if (entry > .85 && next <= .85) kitchen.turn('homeClose',()=>clip('close'),.154,.63)
    }
    // These are the keeper's actual contacts with the worn tread.
    // The walking phase is idle here. A cancelled step can miss it.
    const foot = walk?.apron ?? walk?.keeperStep ?? 0, climb = walk?.climb ?? 0
    if (walking && (foot !== lift || climb !== tread) && ctx.keeper.home) {
      const {x,z} = ctx.keeper
        if (lift < .91 && foot >= .91) play(heel(steps,true),x-.14,z-.43,.128,.99,0,0,2.253)
        if (lift > .06 && foot <= .06) play(heel(steps,true),x-.14,z,.083,.95,0,0,2.101)
      for (const side of ['left', 'sole'] as const) {
        const at = feet[side](tread, climb)
        if (!at) continue
        const lead = at.up === (side === 'left')
        const pace = (lead ? .94 : 1.02) + .017 * (at.level % 3)
          const short = at.up && (lead || at.level%2===0) ? steps.turnover?.(side==='left') : undefined
          play(short ?? heel(steps,side==='left'), at.x, at.z, lead ? .102 : .076, pace, 0, 0, at.height)
      }
    } else if (climb !== tread) {
      feet.left.reset()
      feet.sole.reset()
    }
    tread = climb
    lift = foot
    upper?.update(walking)
    if (ctx.story?.bell) shutters.update(before)
    before = now
    lastLift = start
    entry = next
  }
  return {update,interrupt,owns(buffer:AudioBuffer) {
    if (shutters.owns(buffer) || kitchen.owns(buffer)) return true
    for (const voice of cache.values()) if (voice === buffer) return true
    return false
  }}
}
