import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera } from 'three'
import { STEP, type Context } from '../api'
import { nudge } from '../interaction/gestures'
import { opening } from '../story/state'
import harborCamera from './index'
import { skyClock, skyRise } from './track'

function shot(aspect: number, distance: number) {
  const camera = new PerspectiveCamera(44, aspect, .075, 650)
  const ctx = {
    camera, keeper: { z: -distance }, story: opening(),
    controls: { yaw: 0, pitch: 0, zoom: 1 },
    canvas: Object.assign(new EventTarget(), { dataset: {} }),
  } as unknown as Context
  const rig = harborCamera(ctx)
  function draw(s: number, dt = STEP) {
    ctx.keeper.z = -s
    rig.render!(dt, 1)
  }
  const command = (name: string) => ctx.canvas.dispatchEvent(new Event(name + '-view'))
  draw(distance, 30)
  return { camera, ctx, rig, draw, command }
}

test('Follow before the first bend keeps the doorway still and glides to the wheel', () => {
  for (const aspect of [390/844, 1, 16/9]) for (const pinned of [false, true]) {
    const {camera, rig, draw, command} = shot(aspect, 2.6)
    const opening = camera.matrixWorld.clone()
    if (pinned) { command('center'); draw(2.6, 2) }
    command('follow')
    for (let i = 1; i <= 420; ++i) {
      const before = camera.position.clone()
      const s = Math.min(7.28, 2.6 + 1.6 * i * STEP)
      draw(s)
      if (s < 3.68) assert(camera.matrixWorld.equals(opening))
      assert(before.distanceTo(camera.position) < .1, 'skipped the first glide')
    }
    const gate = camera.matrixWorld.clone()
    assert(!gate.equals(opening))
    draw(7.28, 30)
    assert(gate.equals(camera.matrixWorld))
    rig.dispose!()
  }
})

test('releasing the moon after the first signal leaves the rescue at walking speed', () => {
  for (const aspect of [390/844, 4/3, 16/9, 21/9]) for (const follow of [false, true]) {
    const {camera, ctx, rig, draw, command} = shot(aspect, 26)
    Object.assign(ctx, {sim:{sea:-.94}})
    Object.assign(ctx.keeper, {x:8.1,y:.14})
    Object.assign(ctx.story!, {secured:true, rescued:true})
    draw(26, 4)
    const held = camera.matrixWorld.clone()
    ctx.canvas.dataset.dragging = 'moon'
    draw(37.5, 10)
    delete ctx.canvas.dataset.dragging
    if (follow) command('follow')
    draw(37.5, 0)
    assert(held.equals(camera.matrixWorld), 'skipped the rescue close-up on release')
    for (let i = 1; i <= 510; ++i) {
      const before = camera.position.clone()
      draw(Math.min(46, 37.5 + 1.6 * i * STEP))
      assert(before.distanceTo(camera.position) < .35, 'jumped ahead to the signal')
    }
    assert(skyClock.get(camera)! > 45)
    rig.dispose!()
  }
})

test('a moon hold during Follow cannot skip the walk from the signal to the cord', () => {
  for (const aspect of [390/844, 1, 16/9]) {
    const {camera, ctx, rig, draw, command} = shot(aspect, 36)
    command('center')
    draw(36, 4)
    command('follow')
    for (let i = 1; i <= 145; ++i) draw(36 + 1.6 * i * STEP)
    const held = camera.matrixWorld.clone(), rise = skyRise.get(camera)!
    ctx.canvas.dataset.dragging = 'moon'
    for (let i = 146; i <= 325; ++i) draw(36 + 1.6 * i * STEP)
    delete ctx.canvas.dataset.dragging
    draw(44.7, 0)
    assert(held.equals(camera.matrixWorld))
    assert.equal(skyRise.get(camera), rise)
    for (let i = 1; i <= 420; ++i) {
      const before = camera.position.clone(), evening = skyRise.get(camera)!
      draw(Math.min(46, 44.7 + 1.6 * i * STEP))
      assert(before.distanceTo(camera.position) < .35, 'jumped to the moving keeper')
      assert(Math.abs(skyRise.get(camera)! - evening) < .006, 'sky skipped ahead')
    }
    assert.equal(skyClock.get(camera), 46)
    rig.dispose!()
  }
})

test('a fresh turn and zoom on the last frame of Center or Follow use ordinary damping', () => {
  for (const aspect of [4/3, 21/9]) for (const command of ['center', 'follow']) {
    const moving = shot(aspect, 36)
    const target = command === 'center' ? 0 : 36
    const arrived = shot(aspect, target)
    Object.assign(moving.ctx.controls, {yaw:.45, pitch:.1, zoom:1.24})
    moving.draw(36, 2)
    moving.command(command)
    const duration = .8 + (36 - target) * .056
    moving.draw(36, duration - STEP / 2)
    const pose = moving.camera.matrixWorld.clone(), lens = moving.camera.projectionMatrix.clone()
    for (const key of ['d', 'w', '+']) {
      nudge(moving.ctx, key, .1)
      nudge(arrived.ctx, key, .1)
    }
    moving.draw(36, 0)
    assert(pose.equals(moving.camera.matrixWorld) && lens.equals(moving.camera.projectionMatrix))
    moving.draw(36)
    arrived.draw(target)
    assert(moving.camera.matrixWorld.equals(arrived.camera.matrixWorld))
    assert(moving.camera.projectionMatrix.equals(arrived.camera.projectionMatrix))
    moving.rig.dispose!()
    arrived.rig.dispose!()
  }
})
