import test from 'node:test'
import assert from 'node:assert/strict'
import {STEP} from '../api'
import {createSim} from '../sim'
import {advanceWindlass} from '../sim/windlass'
import {rackEvents, rackSounds} from './rack'

const tooth = (1.4855 - .178 * 4) / 1.5

test('the windlass keeps its six cue lengths and reserves twelve shared noise draws', () => {
  let draws = 0, buffers = 0
  const ac = {
    createBuffer(_channels: number, length: number, rate: number) {
      buffers++
      const pcm = new Float32Array(length)
      return {duration:length / rate, getChannelData:() => pcm}
    },
  } as unknown as BaseAudioContext
  const noise = ac.createBuffer(1, 1021, 22050)
  const white = noise.getChannelData(0)
  for (let i = 0; i < white.length; i++) white[i] = Math.sin(i * i)
  const {bite, tooth, stop, slide} = rackSounds(ac, noise, () => ++draws / 13)
  assert.equal(draws, 12)
  assert.equal(buffers, 1 + 6)
  const clips = [bite, ...tooth, stop, slide]
  assert.deepEqual(clips.map(c => Math.round(c.duration * 1000)), [575,124,124,124,449,810])
  for (const clip of clips) {
    const pcm = clip.getChannelData(0)
    assert.ok(pcm.every(x => Math.abs(x) <= 1))
    assert.ok(pcm.some(x => Math.abs(x) > .95))
  }
})

function fixture(gate = 0, gateByHand = true) {
  const g = {time:0, gate, gateTarget:gate, gateVelocity:0, gateByHand, court:1.14, sea:-.94}
  const strikes: string[] = []
  const rack = rackEvents(g, e => strikes.push(e))
  function step(target: number) {
    g.gateTarget = target
    advanceWindlass(g, 1/60, g.court - g.sea)
    g.time += 1/60
  }
  return {g, rack, strikes, step}
}

test('finger tremor cannot start a slide or strike at either stop or over a tooth', () => {
  for (const origin of [0, 1, tooth]) {
    const {step, rack, strikes} = fixture(origin)
    for (let i = 0; i < 180; i++) {
      step(Math.max(0, Math.min(1, origin + .0059 * Math.sin(i * .65))))
      assert.equal(rack.update(), false)
    }
    assert.deepEqual(strikes, [])
  }
})

test('tap and hand drive bite on actual movement and seat once in either direction', () => {
  for (const hand of [false, true]) {
    const {g, rack, strikes, step} = fixture(0, hand)
    for (const target of [1, 0]) {
      strikes.length = 0
      g.gateTarget = target
      assert.equal(rack.update(), false)
      assert.deepEqual(strikes, [])
      step(target)
      assert.equal(rack.update(), true)
      assert.equal(rack.update(), true)
      assert.deepEqual(strikes, ['bite'])
      for (let i = 0; i < 100; i++) { step(target); rack.update() }
      assert.equal(g.gate, target)
      assert.deepEqual(strikes.filter(s => s !== 'pawl'), ['bite', 'seat'])
      assert.ok(strikes.length > 2)
    }
  }
})

test('wear colours the same rack crossings and leaves room for the stop', () => {
  function sweep(up: boolean, head: number) {
    const {g} = fixture(up ? 0 : 1)
    g.court = g.sea + head
    g.gateTarget = up ? 1 : 0
    let tick = 0
    const hits: {event:string, tick:number, force:number, rate:number}[] = []
    const rack = rackEvents(g, (event, _, force, rate) => hits.push({event,tick,force,rate}))
    // A uniform one-second sweep isolates the tooth profile from changes
    // in hand velocity, acceleration, braking and water pressure.
    for (tick = 1; tick <= 100; tick++) {
      g.time = tick / 100
      g.gate = up ? tick / 100 : (100 - tick) / 100
      g.gateVelocity = tick === 100 ? 0 : up ? 1 : -1
      rack.update()
      rack.update()
    }
    assert.deepEqual(hits.filter(h => h.event !== 'pawl').map(h => [h.event,h.tick]),
      [['bite',1],['seat',100]])
    const pawls = hits.filter(h => h.event === 'pawl')
    assert.deepEqual(pawls.map(h => h.tick), up ? [16,28,40,52,64,76,88] : [13,25,37,49,61,73,85])
    const levels = pawls.map(h => h.force)
    assert.ok(Math.min(...levels) > 0 && Math.max(...levels) > 2.5 * Math.min(...levels))
    assert.ok(new Set(pawls.map(h => h.rate)).size >= 5)
    assert.ok(levels.at(-1)! < hits.at(-1)!.force * .25)
    return pawls
  }
  for (const up of [true,false]) {
    const dry = sweep(up,0), wet = sweep(up,2)
    assert.deepEqual(wet,sweep(up,2))
    wet.forEach((hit,i) => {
      assert.ok(hit.force > dry[i].force)
      assert.ok(hit.rate < dry[i].rate)
    })
  }
})

test('the opposite pawl takes the load after the blade reverses between teeth', () => {
  for (const stride of [1, 2, 3, 4]) for (const loaded of [false, true]) {
    const sim = createSim()
    sim.moon = loaded ? 1 : 0
    for (let i = 0; i < 513; i++) sim.step(STEP)
    let tick = 0
    const hits: {name: string, tick: number, level: number}[] = []
    const rack = rackEvents(sim, (name, _, level) => hits.push({name, tick, level}))
    for (tick = 1; tick <= 120; tick++) {
      sim.gateTarget = tick <= 24 ? 1 : 0
      sim.step(STEP)
      if (tick % stride === 0) {
        rack.update()
        rack.update()
      }
    }
    const contacts = hits.filter(h => h.name !== 'pawl')
    assert.deepEqual(contacts.map(h => h.name), ['bite', 'reverse', 'seat'])
    assert.equal(contacts[0].tick, stride)
    assert.equal(contacts[1].tick, 24 + stride * Math.ceil(3 / stride))
    assert.ok(loaded ? contacts[1].level > .145 : contacts[1].level < .14)
  }
})

test('two live turns of the rim catch once each without restarting the stroke', () => {
  const {step, rack, strikes} = fixture()
  for (let i = 0; i < 120; i++) {
    step(i < 20 || i >= 33 ? 1 : 0)
    rack.update()
  }
  assert.deepEqual(strikes.filter(s => s !== 'pawl'), ['bite', 'reverse', 'reverse', 'seat'])
})

test('a re-grip at the displayed pose and a reset during slack leave no pending catch', () => {
  for (const snap of [false, true]) {
    const {g, step, rack, strikes} = fixture()
    for (let i = 0; i < 20; i++) { step(1); rack.update() }
    if (snap) {
      g.gate -= .021
      g.gateVelocity = 0
      const held = g.gate
      for (let i = 0; i < 60; i++) { step(held); rack.update() }
    } else {
      step(0)
      rack.update()
      rack.reset()
      for (let i = 0; i < 60; i++) { step(0); rack.update() }
    }
    assert.ok(!strikes.includes('reverse'))
  }
})

test('an interrupted stroke cannot land or leave a delayed brake behind', () => {
  const {g, rack, strikes, step} = fixture()
  for (let i = 0; i < 10; i++) { step(1); rack.update() }
  g.gateTarget = g.gate
  g.gateVelocity = 0
  rack.reset()
  const count = strikes.length
  for (let i = 0; i < 90; i++) { step(g.gate); rack.update() }
  assert.equal(strikes.length, count)
  assert.ok(!strikes.includes('seat'))
})

test('unlock and resume join the guides without reloading a moving rack', () => {
  for (const reset of [false, true]) {
    const {g, rack, strikes, step} = fixture()
    for (let i = 0; i < 10; i++) step(1)
    const live = reset ? rack : rackEvents(g, e => strikes.push(e))
    if (reset) live.reset()
    assert.equal(live.update(), true)
    for (let i = 0; i < 80; i++) { step(1); live.update() }
    assert.deepEqual(strikes.filter(s => s !== 'pawl'), ['seat'])
  }
})

test('a held rim cannot rattle a seated gate but a fresh pull still takes up', () => {
  for (const end of [0, 1]) {
    const {g, rack, strikes, step} = fixture(1 - end)
    for (let i = 0; i < 90; i++) { step(end); rack.update() }
    assert.equal(strikes.at(-1), 'seat')
    const count = strikes.length
    for (let i = 0; i < 180; i++) {
      step(end + (1 - 2 * end) * .023 * (1 + Math.sin(i * .52)))
      assert.equal(rack.update(), false)
    }
    for (let i = 0; i < 30; i++) { step(end); rack.update() }
    assert.equal(strikes.length, count)
    g.gateByHand = false
    rack.update()
    g.gateByHand = true
    step(end ? .96 : .04)
    assert.equal(rack.update(), true)
    assert.equal(strikes.at(-1), 'bite')
  }
})

test('a new hand can take up inside one tooth before the next draw', () => {
  for (const end of [0,1]) for (const offset of [0,.02]) for (const draws of [0,1]) {
    const {g,rack,strikes,step} = fixture(1 - end)
    for (let i = 0; i < 100; i++) { step(end); rack.update(true) }
    const count = strikes.length
    const rest = end + (1 - 2 * end) * offset
    // The held finger and its residual travel are both silent.
    for (let i = 0; i < 30; i++) { step(rest); rack.update(i < 2 || !offset) }
    assert.equal(g.gate, rest)
    assert.equal(rack.update(false), false)
    assert.equal(strikes.length, count)
    g.gateByHand = false
    if (draws) rack.update(true)
    g.gateByHand = true
    step(rest + (1 - 2 * end) * .004)
    assert.equal(rack.update(true), false)
    step(end + (1 - 2 * end) * .05)
    assert.equal(rack.update(true), true)
    rack.update(true)
    assert.deepEqual(strikes.slice(count), ['bite'])
  }
})

test('a held tooth brakes once even when a slow draw misses the settling tick', () => {
  for (const interval of [1, 2, 3, 4]) for (let phase = 0; phase < interval; phase++) {
    const {g, rack, strikes, step} = fixture()
    let held = false
    for (let i = 0; i < 180; i++) {
      step(held ? tooth + .0059 * Math.sin(i * .65) : tooth)
      held ||= g.gate === tooth
      if (i % interval !== phase) continue
      const sliding = rack.update()
      if (held) assert.equal(sliding, false)
    }
    assert.ok(held)
    assert.deepEqual(strikes.filter(s => s !== 'pawl'), ['bite', 'brake'])
    assert.equal(strikes.at(-1), 'brake')
  }
})
