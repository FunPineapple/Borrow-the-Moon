import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { opening, SCRATCH_AT } from '../story/state'
import harborCamera from './index'

function setup(aspect = 16/9, home = true) {
  const camera = new PerspectiveCamera(44, aspect, .075, 650)
  const story = opening()
  const ctx = {
    story, camera, canvas: Object.assign(new EventTarget(), { dataset: {} }),
    controls: { yaw: 0, pitch: 0, zoom: 1, reduced: false },
    keeper: { x: 14.685, y: 2.1, z: home ? -68.7 : -26, home },
    sim: { time: 80, moon: 1, sea: -.94 },
  } as unknown as Context
  const rig = harborCamera(ctx)
  function frames(n: number) {
    for (let i = 0; i < n; i++) {
      ctx.sim.time += STEP
      rig.update?.(STEP)
      rig.render?.(STEP, 1)
    }
  }
  const call = () => { story.callAt = ctx.sim.time }
  const pose = () => [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements]
  rig.update?.(STEP)
  rig.render?.(30, 1)
  return { ctx, camera, call, frames, pose, rig }
}

test('a whistle at home brings both faces closer and settles back after the pat', () => {
  for (const aspect of [390/844, 1, 4/3, 16/9, 21/9]) {
    const { camera, call, frames, pose } = setup(aspect)
    const start = pose()
    const keeper = new Vector3(14.685, 3.2, -68.7)
    const pet = new Vector3(14.106, 2.55, -68.37)
    const spacing = () => keeper.clone().project(camera).distanceTo(pet.clone().project(camera))
    const initial = spacing()
    call()
    frames(97)
    assert(spacing() > 1.4 * initial)
    for (const p of [keeper, pet, new Vector3(13.6, 2.1, -68.1)]) {
      p.project(camera)
      assert(Math.abs(p.x) < .94 && Math.abs(p.y) < .94 && Math.abs(p.z) < 1)
    }
    const contact = pose()
    frames(40)
    assert.deepEqual(pose(), contact)
    frames(80)
    assert.deepEqual(pose(), start)
  }
})

test('dragging holds the entire lens and repeated calls never skip the return', () => {
  const { ctx, camera, call, frames, pose } = setup()
  const start = pose()
  call()
  frames(97)
  const contact = pose()
  ctx.canvas.dataset.dragging = 'moon'
  frames(230)
  assert.deepEqual(pose(), contact)
  delete ctx.canvas.dataset.dragging
  for (let i = 0; i < 320; i++) {
    if (i === 33 || i === 80) call()
    const previous = camera.position.clone()
    frames(1)
    assert(previous.distanceTo(camera.position) < .1)
  }
  assert.deepEqual(pose(), start)
})

test('lingering on the steps keeps the original close view until the hand leaves', () => {
  for (const aspect of [390 / 844, 16 / 9]) {
    for (const pointer of [false, true]) {
      const { ctx, call, frames, pose, camera } = setup(aspect)
      const start = pose()
      const story = ctx.story!
      if (pointer) ctx.canvas.dataset.dragging = 'scratch'
      call()
      frames(110)
      const near = pose()
      assert.notDeepEqual(near, start)
      for (let i = 1; i <= 420; i++) {
        story.scratch = i * STEP
        frames(1)
        assert.deepEqual(pose(), near)
      }
      delete ctx.canvas.dataset.dragging
      for (let i = 0; i < 120; i++) {
        const previous = camera.position.clone()
        frames(1)
        assert(previous.distanceTo(camera.position) < .1)
      }
      assert.deepEqual(pose(), start)
    }
  }
})

test('the greeting respects manual framing, reduced motion and the final flood', () => {
  for (const mode of ['yaw', 'pitch', 'zoom', 'locked', 'reduced', 'flood']) {
    const { ctx, call, frames, pose, rig } = setup()
    if (mode === 'locked') ctx.canvas.dispatchEvent(new Event('center-view'))
    if (mode === 'reduced') ctx.controls.reduced = true
    if (mode === 'flood') ctx.sim.moon = 0
    if (mode === 'yaw' || mode === 'pitch' || mode === 'zoom') ctx.controls[mode] += .1
    rig.render?.(30, 1)
    const view = pose()
    call()
    frames(97)
    assert.deepEqual(pose(), view, mode)
  }
})

test('a finger returning to the raised paw keeps the approach continuous at slow frame rates', () => {
  for (const aspect of [390 / 844, 16 / 9]) {
    for (const stride of [1, 4, 6]) {
      for (const first of [72, 96, 112]) {
        const { ctx, call, frames, pose, rig } = setup(aspect)
        const base = pose()
        const story = ctx.story!
        call()
        frames(first)
        ctx.canvas.dataset.dragging = 'pet'
        const draw = (n: number) => {
          for (let i = 0; i < n; i++) {
            ctx.sim.time += STEP
            rig.update?.(STEP)
          }
          rig.render?.(n * STEP, 1)
        }
        for (let i = 0; i < 18; i += stride) draw(Math.min(18 - i, stride))
        const reached = pose()
        assert.notDeepEqual(reached, base)
        ctx.canvas.dataset.dragging = 'scratch'
        for (let i = 0; i < 180; i += stride) {
          story.scratch = Math.max(0, ctx.sim.time + stride * STEP - story.callAt - SCRATCH_AT)
          draw(stride)
          assert.deepEqual(pose(), reached)
        }
        delete ctx.canvas.dataset.dragging
        frames(125)
        assert.deepEqual(pose(), base)
      }
    }
  }
})

test('a call made on the road does not affect the skiff shot or carry over to arrival', () => {
  const { ctx, call, frames, pose, rig } = setup(16/9, false)
  const boat = pose()
  call()
  frames(32)
  assert.deepEqual(pose(), boat)
  ctx.keeper.home = true
  ctx.keeper.z = -68.7
  frames(1)
  rig.render?.(30, 1)
  const arrival = pose()
  frames(200)
  assert.deepEqual(pose(), arrival)
})
