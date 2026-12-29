import test from 'node:test'
import assert from 'node:assert/strict'
import type { Context } from '../api'
import { opening, stations } from '../story/state'
import { createCall, mouthWhistle } from './call'
import { initialFoley } from './layers'
import { instruments } from './stations'
import { recorder } from './materials'
import { callPip } from '../interaction/whistle'
import { answerKnock } from '../interaction/knock'
import { knockDoor, IMPACT_DELAY } from '../terrain/address'
import { FIRST_LIGHT } from '../village/kitchen'
import { emptyDash } from '../village/reunion'
import { emptyFollow } from '../village/follow'
import { homecoming } from '../village/homecoming'

/** Track Web Audio's scheduled starts and stops, including voices which have
 * not sounded yet. No timers or audio hardware are needed for timing tests. */
function fixture() {
  let x = 4
  const seed = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296)
  const starts: number[] = [], pending = new Set<number>()
  const clips: AudioBuffer[] = []
  const rates: {from:number,to:number,at:number,tau:number}[] = []
  const param = {value:0, setTargetAtTime(){}}
  const node = () => {
    let scheduled = -1
    return {
      buffer: null as AudioBuffer | null,
      connect(target: AudioNode) {return target},
      gain: param, pan: param, Q: param, frequency: param,
      playbackRate: {
        value: 1,
        setTargetAtTime(to:number, at:number, tau:number) {
          rates.push({from:this.value,to,at,tau})
        },
      },
      start(time: number) { scheduled = time; clips.push(this.buffer!); starts.push(time); pending.add(time) },
      stop() { pending.delete(scheduled) },
    }
  }
  const ac = {
    currentTime: 2,
    createBuffer(_channels: number, length: number, sampleRate: number) {
      const data = new Float32Array(length)
      return { sampleRate, duration: length/sampleRate, getChannelData: () => data }
    },
    createBufferSource: node, createStereoPanner: node,
    createGain: node, createBiquadFilter: node,
  } as unknown as BaseAudioContext
  const noise = ac.createBuffer(1, 48000, 48000)
  const air = noise.getChannelData(0)
  for (let i = 0; i < air.length; i++) air[i] = seed() * 2 - 1
  const s = opening()
  const ctx = {story:s, sim:{time:4}, keeper:{z:0}, controls:{muted:false}} as Context
  const points: [number,number,number?][] = []
  const cue = createCall(ctx, ac, node() as unknown as AudioNode, noise, (x,z,y) => {
    points.push([x,z,y])
    return {pan:0,gain:1}
  }, seed)!
  return {cue, starts, pending, ctx, s, ac, noise, seed, points, rates, clips}
}

test('two distinct replies share the same cue lengths, reusing both pairs on repeat calls', async () => {
  await initialFoley
  const {cue, ctx, s, clips} = fixture()
  for (let i=0; i<3; i++) {
    ctx.sim.time += 2
    s.callAt = ctx.sim.time
    cue.update()
  }
  assert.deepEqual(clips.map(c => Math.round(1000*c.duration)), [385,231,174,385,231,174,385,231,174])
  for (const i of [1,2]) {
    const samples = clips[i].getChannelData(0)
    assert.notDeepEqual(samples, clips[i+3].getChannelData(0))
    assert.equal(clips[i], clips[i+6])
    assert.ok(samples.every(s => Math.abs(s) <= 1))
    assert.ok(Math.abs(samples[0])+Math.abs(samples[samples.length-1]) < .002)
  }
  cue.reset()
  s.callAt = ctx.sim.time += 2
  cue.update()
  assert.equal(clips[1],clips[10])
})

test('the whistle eases off before the pitch falls and leaves a short puff of air', () => {
  const {ac, noise} = fixture()
  const clip = mouthWhistle(ac, noise), data = clip.getChannelData(0)
  const rms = (start:number, end:number) => {
    const part = data.subarray(start * clip.sampleRate, end * clip.sampleRate)
    return Math.sqrt(part.reduce((sum,x) => sum + x*x, 0) / part.length)
  }
  const peak = rms(.123,.165), hold = rms(.208,.246), air = rms(.32,.36)
  assert.ok(peak > .3 && peak < .65)
  assert.ok(hold > .57*peak && hold < .9*peak)
  assert.ok(air > .04*peak && air < .26*peak)
  assert.ok(Math.abs(data[0]) + Math.abs(data[data.length - 1]) < .002)
  assert.deepEqual(mouthWhistle(ac,noise).getChannelData(0),data)
})

test('the pressure change falls inside each voice, including the two delayed replies', () => {
  const {cue, starts, rates, ctx, s} = fixture()
  s.callAt = ctx.sim.time
  cue.update()
  assert.deepEqual(starts, [2,2.56,2.87])
  assert.equal(rates.length, 3)
  rates.forEach(({from,to,at,tau}, i) => {
    assert.ok(Number.isFinite(from+to+at+tau))
    assert.ok(Math.min(from,to) > .92 && Math.max(from,to) < 1.08)
    assert.ok(Math.abs((from+to)/2-1) <= (i ? .03 : .02))
    assert.ok(tau > 0 && at > starts[i] && at+tau < starts[i]+[.385,.231,.174][i])
  })
})

test('both replies travel uphill with Pip while the whistle stays on the fourth tread', () => {
  const {cue, starts, ctx, s, ac, points} = fixture()
  Object.assign(ctx.keeper,{x:14.696,y:2.101,z:-68.745,home:true})
  const dash = Object.assign(emptyDash(), {active:true, stride:8})
  Object.assign(ctx,{scene:{userData:{entrance:{climb:4,dash}}}})
  s.pet.set(14.02,2.1,-68.755)
  s.rescued = true
  s.callAt = ctx.sim.time
  cue.update()
  const [keeper, first, second] = points.slice(-3)
  assert.ok(Math.abs(keeper[1]+70.177) < .001 && Math.abs(keeper[2]!-4.2405) < .001)
  assert.deepEqual(first, second)
  assert.ok(Math.abs(first[1]+72.994) < .001 && Math.abs(first[2]!-4.44) < .001)
  function move(dt: number) {
    ctx.sim.time += dt
    Object.assign(ac,{currentTime:ac.currentTime + dt})
    cue.update()
    return points.slice(-3)
  }
  dash.stride = 16
  const [same, a, b] = move(.56)
  assert.deepEqual(same, keeper)
  assert.deepEqual(a,b)
  assert.ok(a[1] < -77.7 && a[2]! > 4.4)
  dash.active = false
  const [, lower] = move(.1)
  assert.ok(Math.abs(lower[1]+70.187) < .001 && Math.abs(lower[2]!-3.1295) < .001)
  ctx.controls.reduced = true
  assert.deepEqual(move(.1)[2], [s.pet.x,s.pet.z,undefined])
  cue.reset()
  const last = points.length
  move(.1)
  assert.equal(points.length,last)
  assert.deepEqual(starts,[2,2.56,2.87])
})

test('whistle schedules two replies from one audio clock and cancels on interruption', () => {
  const {cue, starts, pending, ctx, s} = fixture()
  s.callAt = ctx.sim.time
  cue.update()
  cue.update()
  assert.deepEqual(starts, [2, 2.56, 2.87])
  cue.interrupt()
  cue.update()
  assert.equal(pending.size, 0)
  assert.equal(starts.length, 3)
  ctx.sim.time += 2
  s.callAt = ctx.sim.time
  cue.update()
  assert.equal(starts.length, 6)
  ctx.controls.muted = true
  cue.update()
  assert.equal(pending.size, 0)
})

test('the whistle follows the keeper to the market and down again independent of the replies', () => {
  for (const quality of ['low','high'] as const) {
    const {cue, starts, ctx, s, ac, points} = fixture()
    const dash = Object.assign(emptyDash(),{active:true,stride:16})
    const follow = Object.assign(emptyFollow(),{active:true,stride:16})
    Object.assign(ctx.keeper,{x:14.696,y:2.101,z:-68.745,home:true})
    Object.assign(ctx,{quality,scene:{userData:{entrance:{climb:4,dash,follow}}}})
    s.rescued = true
    s.callAt = ctx.sim.time
    function move() {
      cue.update()
      ctx.sim.time += .05
      Object.assign(ac,{currentTime:ac.currentTime + .05})
      return points.slice(-3)
    }
    const [door, first, second] = move()
    assert.ok(Math.abs(door[0]-15.58)<.01 && Math.abs(door[1]+77.28)<.01)
    assert.ok(door[2]!>5.5 && door[2]!<5.65)
    assert.ok(first[1]<-77.7 && first[2]!<4.6)
    assert.deepEqual(first,second)
    follow.direction=-1
    follow.stride=7.5
    const [mid,pip] = move()
    assert.ok(mid[1]>-73 && mid[1]<-71 && mid[2]!<door[2]!)
    assert.deepEqual(pip,first)
    follow.pivot=true
    follow.stride=1
    follow.homeTurn=true
    follow.turn=.45
    const [turn] = move()
    assert.ok(turn[1]>-71 && turn[2]!<4.6)
    follow.active=false
    const [home] = move()
    assert.ok(Math.abs(home[1]+70.177)<.001)
    ctx.controls.reduced=true
    follow.active=true
    assert.deepEqual(move()[0],[ctx.keeper.x,ctx.keeper.z,undefined])
    assert.deepEqual(starts,[2,2.56,2.87])
    cue.dispose()
  }
})

test('first glimpse sounds once. Restored and muted gestures stay silent', () => {
  const {cue, starts, s, ctx} = fixture()
  ctx.keeper.z = -18.75
  cue.update()
  ctx.keeper.z = -16
  cue.update()
  ctx.keeper.z = -19
  cue.update()
  assert.equal(starts.length, 1)
  s.callAt = ctx.sim.time
  cue.reset()
  cue.update()
  ctx.controls.muted = true
  s.callAt = ++ctx.sim.time
  cue.update()
  ctx.controls.muted = false
  cue.update()
  assert.equal(starts.length, 1)
})

test('a greeting cannot overlap a recent call', () => {
  const {cue, starts, s, ctx} = fixture()
  s.callAt = ctx.sim.time
  cue.update()
  ctx.keeper.z = -18.76
  ctx.sim.time += .9
  cue.update()
  assert.equal(starts.length, 3)
})

test('each drum and its latch sound at the corresponding optical station', () => {
  const {ac, noise, seed} = fixture()
  const record = recorder(ac,noise,seed)
  const played: number[][] = []
  const emit = instruments(record, noise, (_clip,x,z) => played.push([x,z]), seed)
  for (const i of [0,1]) {
    emit('detent',i)
    emit('lock',i)
  }
  const points = stations.slice(0,2).map(p => [p.x,p.z])
  assert.deepEqual(played,[points[0],points[0],points[1],points[1]])
})

test('the delayed replies follow the pilot and the upper window during a turn', () => {
  const {ac, noise, seed} = fixture()
  const events: number[][] = []
  const emit = instruments(recorder(ac,noise,seed),noise,(clip,x,z,volume,rate,delay,floor,y,follow) => {
    assert.ok(follow && y !== undefined && delay !== undefined)
    events.push([x,y,z,delay,Math.round(clip.duration*1000)])
  },seed)
  emit('pilot',2)
  emit('answer',0)
  assert.deepEqual(events, [[...stations[2].toArray(),.18,307],[13.17,6.65,-79.24,.12,1180]])
})

test('one home whistle lights the door and the latch once, even at the first home tick', () => {
  for (const reduced of [false, true]) {
    const {cue, starts, ctx, s} = fixture()
    ctx.keeper.home = true
    ctx.keeper.z = -68.7
    ctx.controls.reduced = reduced
    assert(callPip(ctx))
    assert.equal(s.welcomeAt, ctx.sim.time)
    cue.update()
    assert.equal(starts.length, reduced ? 4 : 3)
    ctx.sim.time = s.welcomeAt + FIRST_LIGHT - .01
    cue.update()
    assert.equal(starts.length, reduced ? 4 : 3)
    ctx.sim.time += .02
    cue.update()
    assert.equal(starts.length, 4)
    assert.equal(starts[3], 2.055)
    const first = s.welcomeAt
    ctx.sim.time += 1
    assert(callPip(ctx))
    cue.update()
    ctx.sim.time += 3
    cue.update()
    assert.equal(starts.length, 7)
    assert.equal(s.welcomeAt, first)
    Object.assign(s, opening(s))
    cue.reset()
    assert(s.welcomeAt < 0)
    assert(callPip(ctx))
    cue.update()
    ctx.sim.time += 3
    cue.update()
    assert.equal(starts.length, 11)
  }
})

test('mute and suspend discard a pending door reply, even across later calls', () => {
  for (const muted of [false, true]) {
    const {cue, starts, ctx} = fixture()
    ctx.keeper.home = true
    assert(callPip(ctx))
    cue.update()
    assert.equal(starts.length, 3)
    if (muted) {
      ctx.controls.muted = true
      cue.update()
      ctx.controls.muted = false
    } else cue.interrupt()
    ctx.sim.time += 5
    cue.update()
    assert.equal(starts.length, 3)
    assert(callPip(ctx))
    cue.update()
    ctx.sim.time += 5
    cue.update()
    assert.equal(starts.length, 6)
  }
})

test('one latch follows a knock even if Pip is called before, on or after impact', () => {
  for (const reduced of [false, true]) for (const tick of [6, 14, 32, 190]) {
    const {cue, starts, ctx, s, pending} = fixture()
    ctx.keeper.home = true
    ctx.controls.reduced = reduced
    const at = ctx.sim.time
    knockDoor(ctx, 13)
    for (let i = 0; i < 220; i++) {
      ctx.sim.time = at + i / 60
      answerKnock(ctx)
      cue.update()
      if (i === tick) {
        assert(callPip(ctx))
        cue.update()
      }
    }
    assert.equal(s.welcomeAt, at + Math.min(tick / 60, IMPACT_DELAY))
    assert.equal(starts.length, 4)
    assert.equal(starts.filter(t => t === 2.055).length, 1)
    assert(pending.has(2.055))
  }
})

test('interrupting a lifted ring or waiting latch clears the household reply', () => {
  for (const muted of [false, true]) for (const tick of [5, 20]) {
    const {cue, starts, ctx} = fixture()
    ctx.keeper.home = true
    knockDoor(ctx, 13)
    for (let i = 0; i < 220; i++) {
      ctx.sim.time = 4 + i / 60
      answerKnock(ctx)
      if (i === tick && !muted) cue.interrupt()
      ctx.controls.muted = i === tick && muted
      cue.update()
    }
    assert.equal(starts.length, 0)
  }
})

test('a fresh home whistle that wakes the device still gets a latch', () => {
  for (const fresh of [false, true]) {
    const {ctx, ac, noise, seed, starts} = fixture()
    ctx.keeper.home = true
    assert(callPip(ctx))
    const cue = createCall(ctx, ac, {} as AudioNode, noise, () => ({pan:0,gain:1}), seed,
      fresh ? -100 : ctx.story!.callAt)!
    cue.update()
    ctx.sim.time += 3
    cue.update()
    assert.equal(starts.length, fresh ? 4 : 0)
  }
})

test('only a door that stays shut answers the first home whistle with a latch', () => {
  for (const mode of ['closed', 'already open', 'opening', 'reclosed']) {
    const {ctx, cue, starts} = fixture()
    ctx.keeper.home = true
    const walk = homecoming(ctx)
    Object.assign(ctx, {scene: {userData: {entrance: walk}}})
    function ticks(count: number, moon: number) {
      ctx.sim.moon = moon
      for (let i = 0; i < count; i++) {
        ctx.sim.time += 1/60
        walk.update(1/60)
        cue.update()
      }
    }
    if (mode === 'already open') ticks(210, 0)
    assert.equal(walk.open === 1, mode === 'already open')
    assert.ok(callPip(ctx))
    cue.update()
    ticks(138, mode === 'closed' ? 1 : 0)
    assert.equal(walk.open > 0, mode !== 'closed')
    ticks(42, mode === 'closed' || mode === 'reclosed' ? 1 : 0)
    assert.equal(walk.open === 0, mode === 'closed' || mode === 'reclosed')
    assert.deepEqual(starts, mode === 'closed' ? [2, 2.56, 2.87, 2.055] : [2, 2.56, 2.87], mode)
  }
})
