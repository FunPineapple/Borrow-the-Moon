import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Scene, ShaderMaterial } from 'three'
import { STEP, type Context } from '../../api'
import { advanceStory, aperture, pressLamp, opening, stations, train } from '../../story/state'
import { Batch } from '../batch'
import { landmarks } from '../landmarks'
import { clockwork, optic } from './phase'

function fixture() {
  const ctx = {
    scene: new Scene(), controls: { reduced: false }, sim: { time: 0 }, story: opening(), keeper: {z:-51}
  } as unknown as Context
  const drum = clockwork(ctx)
  function tick() {
    ctx.sim.time += STEP
    advanceStory(ctx, STEP)
    drum.update()
  }
  return { ctx, drum, tick }
}

test('The lighthouse, its beam and the water agree through ignition and a full turn', () => {
  const {ctx, drum, tick} = fixture()
  const sea = optic(ctx.scene)
  assert.equal(sea, drum.lamp)
  assert.notEqual(sea, optic(new Scene()))
  assert.equal(drum.orient(0).z, 0)
  ctx.story!.lit[1] = true
  let lastPower = 0
  let phase = 0
  for (let i = 0; i <= 16*60; i++) {
    tick()
    const {x,y,z,w} = drum.orient(ctx.sim.time)
    assert.equal(z, ctx.story!.beacon)
    assert(z >= lastPower && z <= 1)
    lastPower = z
    assert(Math.abs(Math.hypot(x,y)-1)<1e-12)
    assert.equal(x, Math.cos(w))
    assert.equal(y,-Math.sin(w))
    if (i===60) phase = w
    if (i===16*60) assert(Math.abs(phase-w-2*Math.PI)<1e-10)
  }
  assert.equal(sea.value.z,1)
  assert.equal(drum.orient(100), sea.value)
  ctx.controls.reduced = true
  const still = drum.orient(43).clone()
  assert(drum.orient(91).equals(still))
  ctx.story = opening()
  assert.equal(drum.orient(0).z,0)
})

test('The first sweep follows the lamp detent, independent of arrival time and draw schedule', () => {
  function run(wait:number, frames:number) {
    const {ctx, drum, tick} = fixture()
    ctx.sim.time += wait
    ctx.story!.lit[1] = true
    for (let i=0; i<234; i++) {
      tick()
      if (frames && i%frames===0) drum.orient(ctx.sim.time)
    }
    return drum.orient(ctx.sim.time)
  }
  const live = run(0,1)
  assert(live.clone().sub(run(79,2)).length() < 1e-10)
  assert(live.clone().sub(run(103,0)).length() < 1e-10)
})

test('Only the pilot glass answers each flash until the third reply releases the beam', () => {
  for (const quality of ['low','high'] as const) {
    const {ctx} = fixture()
    ctx.quality = quality
    const s = ctx.story!
    s.stop = 'beacon'
    s.lit[0] = true
    const render = landmarks(ctx, new Batch(quality === 'low'))
    const glass = ctx.scene.getObjectByName('Headland · beacon')
    const beam = ctx.scene.getObjectByName('Headland • revolving optic')
    assert(glass instanceof Mesh && glass.material instanceof ShaderMaterial && beam)
    const lamp = glass.material.uniforms.lamp.value
    const sea = optic(ctx.scene)
    const replies = new Set<number>()
    for (let i=0; i<3; i++) pressLamp(s)
    for (let i=0; i<300; i++) {
      ctx.sim.time += STEP
      advanceStory(ctx,STEP)
      render.update()
      render(ctx.sim.time)
      assert.equal(beam.visible, s.beacon > 0)
      assert.equal(sea.value.z, s.beacon)
      assert.equal(lamp.z, aperture(s))
      if (!s.shutter.sent && lamp.z > 0 && s.shutter.age <= .25) assert.equal(lamp.x, 0)
      assert.equal(glass.geometry.drawRange.count < glass.geometry.index.count, lamp.x < .0001)
      if (!s.lit[1] && lamp.y > .25) replies.add(s.shutter.sent)
    }
    assert.deepEqual([...replies], [0,1,2])
    assert.equal(lamp.x, 1)
    assert.equal(lamp.y, 0)
    render.dispose()
  }
})

test('The headland works until the bend, then goes dark without lighting either relay', () => {
  const {ctx, drum, tick} = fixture()
  ctx.keeper.z = 0
  const s = ctx.story!
  const start = drum.orient(0).clone()
  assert(start.z > 0 && start.z < 1)
  assert(start.x > 0 && start.y > 0)
  for (let i=0; i<60; i++) tick()
  const moving = drum.orient(ctx.sim.time)
  assert(moving.w !== start.w && Math.abs(moving.w-start.w) < 2*Math.PI/15)
  s.rescued = true
  ctx.keeper.z = -34.44
  for (let i=0; i<120; i++) {
    tick()
    assert(drum.orient(ctx.sim.time).z > 0)
  }

  const power: number[] = []
  for (let i=0; i<=70; i++) {
    ctx.keeper.z = -34.45 - 1.55*i/70
    tick()
    power.push(drum.orient(ctx.sim.time).z)
  }
  assert(power.every(p => p >= 0 && p < 1))
  const changes = power.slice(1).map((p,i) => p-power[i]).filter(d => Math.abs(d) > .001)
  const directions = changes.map(Math.sign).filter((v,i,a) => v !== a[i-1])
  assert.deepEqual(directions, [-1, 1, -1])
  assert(power.some(p => p > 0 && p < power[0]*.5))
  assert.equal(power.at(-1), 0)
  assert.equal(s.beacon, 0)
  assert.deepEqual(s.lit, [false, false])

  // A retreat or a return to this point must never reverse the outage.
  for (const z of [-34.45,-34,-26,-36,-51]) {
    ctx.keeper.z = z
    tick()
    assert.equal(drum.orient(ctx.sim.time).z, 0)
  }
  for (const [i, stop] of (['signal', 'beacon'] as const).entries()) {
    s.stop = stop
    ctx.keeper.z = stations[i].z
    if (i === 0) train(s, 0, stations[1])
    else for (let j=0; j<3; j++) pressLamp(s)
    const ticks = i === 0 ? 16 : 192
    for (let j=0; j<ticks; j++) {
      tick()
      assert.equal(drum.orient(ctx.sim.time).z, s.beacon)
    }
    assert(s.lit[i])
    if (i === 0) assert.equal(s.beacon, 0)
  }
  assert(s.beacon > 0)
  Object.assign(s, opening(s))
  ctx.sim.time = ctx.keeper.z = 0
  assert(drum.orient(0).equals(start))
})

test('Sparse rendering preserves the same outage at the bend', () => {
  function approach(draw: boolean) {
    const {ctx, drum, tick} = fixture()
    ctx.story!.rescued = true
    const samples = []
    for (let i=0; i<=90; i++) {
      ctx.keeper.z = Math.max(-36, -34.2-i*.022)
      tick()
      if (i%15===0) samples.push(drum.orient(ctx.sim.time).clone())
      else if (draw) drum.orient(ctx.sim.time)
    }
    return samples
  }
  assert.deepEqual(approach(false), approach(true))
})

test('Reduced motion holds the early sweep still, and classic keeps its original drive', () => {
  const {ctx, drum, tick} = fixture()
  ctx.keeper.z = 0
  ctx.controls.reduced = true
  const bearing = drum.orient(0).w
  assert.equal(drum.orient(8).w, bearing)
  assert(drum.orient(0).z > 0)
  ctx.story!.rescued = true
  let power = 1
  for (let i=0; i<=70; i++) {
    ctx.keeper.z = -34.45 - 1.55*i/70
    tick()
    const next = drum.orient(ctx.sim.time)
    if (next.z > 0) assert.equal(next.w, bearing)
    assert(next.z <= power + 1e-4)
    power = next.z
  }
  assert.equal(power, 0)
  ctx.story = undefined
  ctx.controls.reduced = false
  const classic = drum.orient(0).clone()
  assert.equal(classic.z, 1)
  assert.equal(classic.w, -.42)
  assert(Math.abs(drum.orient(36).w - classic.w - 2*Math.PI) < 1e-10)
})
