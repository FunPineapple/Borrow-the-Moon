import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera } from 'three'
import { STEP, type Context } from '../api'
import harborCamera from '../camera'
import { skyPull } from '../camera/track'
import { opening } from '../story/state'
import { homecoming } from '../village/homecoming'
import { starTime } from './starTime'

function closing(aspect = 16/9) {
  const camera = new PerspectiveCamera(44, aspect, .075, 650)
  const ctx = {
    camera, scene: { userData: {} }, story: opening(),
    canvas: Object.assign(new EventTarget(), { dataset: {} }),
    controls: { yaw: 0, pitch: 0, zoom: 1, reduced: false },
    keeper: { x: 14.685, y: 2.1, z: -68.7, home: true },
    sim: { tick: 0, time: 0, moon: 1, sea: -.94, sample: () => ({depth: 0}) },
  } as unknown as Context
  const star = starTime(ctx), rig = harborCamera(ctx), walk = homecoming(ctx)
  ctx.scene.userData.entrance = walk
  const pull = () => skyPull.get(camera) ?? 0
  const { sim } = ctx
  function bookmark() {
    sim.tick = sim.time = 0
    sim.moon = 1
    walk.reset()
    rig.reset!()
    star.reset()
    rig.update!(STEP)
    rig.render!(30, 1) // Resolve the return bookmark without moving simulation time.
    assert.equal(star.sample(), -1)
    sim.moon = 0
  }
  function draw(ticks = 1) {
    for (let i = 0; i < ticks; i++) {
      sim.time = ++sim.tick * STEP
      rig.update!(STEP)
      walk.update(STEP)
    }
    rig.render!(ticks * STEP, 1)
    return star.sample()
  }
  function before(mark: number) {
    for (let i = 0; i < 1500 && pull() < mark; i++) assert.equal(draw(), -1)
    assert(pull() >= mark)
  }
  bookmark()
  return { ctx, sim, star, walk, rig, pull, draw, before, bookmark }
}

test('the recorded pullback and slow displays share one fixed-time meteor', () => {
  let onset = 0
  for (const [aspect, ticks] of [[16/9, 1], [390/844, 4], [1, 12]]) {
    const { sim, star, walk, rig, pull, draw } = closing(aspect)
    let start = 0, ended = false
    for (let i = 0; i < 1500; i += ticks) {
      const age = draw(ticks)
      assert.equal(star.sample(), age)
      if (age < 0) {
        if (start) {
          assert(sim.time - start >= 1.12 - 1e-8)
          ended = true
        }
        continue
      }
      assert(!ended && pull() < 1)
      if (!start) {
        assert(pull() >= .79 && age < ticks * STEP)
        assert(walk.dash.touch > 7 && walk.dash.touch + 1.12 < 11)
        start = sim.time - age
        if (!onset) onset = start
        assert(Math.abs(start - onset) < STEP)
      }
      assert(Math.abs(sim.time - start - age) < 1e-8)
      if (age > STEP) assert(Math.abs(star.sample(.5) - age + STEP/2) < 1e-8)
    }
    assert(ended && pull() === 1)
    rig.dispose!()
  }
})

test('a late release can reveal the star, then a held lens cannot freeze or replay it', () => {
  const { ctx, sim, rig, star, draw, before, bookmark } = closing()
  before(.77)
  ctx.canvas.dataset.dragging = 'moon'
  assert.equal(draw(300), -1)
  ctx.canvas.dataset.dragging = 'orbit'
  before(.805)
  delete ctx.canvas.dataset.dragging
  assert.equal(draw(), 0)
  ctx.canvas.dataset.dragging = 'moon'
  assert.equal(draw(30), .5)
  assert.equal(draw(38), -1)
  delete ctx.canvas.dataset.dragging
  sim.moon = 1
  for (let i = 0; i < 900; i++) assert.equal(draw(), -1)
  sim.moon = 0
  before(.9)
  bookmark()
  before(.78)
  assert(draw(12) >= 0)
  ctx.controls.reduced = true
  assert.equal(star.sample(), -1)
  ctx.controls.reduced = false
  assert.equal(draw(), -1)
  rig.dispose!()
})

test('retreat, deliberate orbit, centered view and reduced motion leave the sky quiet', () => {
  for (const mode of ['retreat', 'orbit', 'center', 'still']) {
    const { ctx, sim, rig, draw, before } = closing()
    if (mode === 'still') ctx.controls.reduced = true
    else {
      before(.78)
      if (mode === 'retreat') sim.moon = 1
      if (mode === 'orbit') ctx.controls.yaw = .18
      if (mode === 'center') ctx.canvas.dispatchEvent(new Event('center-view'))
    }
    for (let i = 0; i < 1500; i += 6) assert.equal(draw(6), -1)
    ctx.controls.yaw = 0
    assert.equal(draw(), -1)
    rig.dispose!()
  }
})
