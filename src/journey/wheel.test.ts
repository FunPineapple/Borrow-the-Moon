import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import harborCamera from '../camera'
import { gestures, nudge } from '../interaction/gestures'
import { COURT, roadX } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { WHEEL_X, WHEEL_Y, WHEEL_Z, handwheels, windlass } from '../street/gatePose'
import journey from './index'
import { getShelter } from './safety'

function crossing(reduced = false) {
  const width = reduced ? 390 : 1366, height = reduced ? 844 : 768
  const camera = new PerspectiveCamera(44, width / height, .075, 650)
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: width, clientHeight: height, style: {}, dataset: {} as Record<string, string>,
    getBoundingClientRect: () => ({left:0, top:0, width, height}),
    focus() {}, setPointerCapture() {}, hasPointerCapture: () => false,
  })
  const sim = createSim()
  const ctx = {
    sim, camera, canvas, keeper: {}, story: opening(), controls: {yaw:0, pitch:0, zoom:1, reduced},
    moonPosition: new Vector3(0, 200, 0), moonRadius: 1,
  } as unknown as Context
  const k = ctx.keeper, route = journey(ctx), rig = harborCamera(ctx), hand = windlass(sim)
  handwheels.set(ctx, hand)
  const events = new AbortController()
  gestures(ctx, events.signal, () => assert.fail('unexpected tap'))
  function send(type: string, lift = 0) {
    const p = new Vector3(WHEEL_X, WHEEL_Y, WHEEL_Z).project(camera)
    canvas.dispatchEvent(Object.assign(new Event(type), {
      button: 0, pointerId: 1, pointerType: reduced ? 'touch' : 'mouse',
      clientX: width * (1 + p.x) / 2, clientY: height * (1 - p.y) / 2 - lift,
    }))
    if (type === 'pointerdown') assert.ok(hand.held && canvas.dataset.dragging === 'gate')
  }
  function ticks(n: number) {
    for (let i = 0; i < n; ++i) {
      const { x, y, z } = k
      sim.step(STEP)
      route.update!(STEP)
      hand.update()
      hand.show(1)
      rig.render!(STEP, 1)
      assert.ok(Math.hypot(k.x - x, k.z - z) <= 5 * STEP && Math.abs(k.y - y) < .21)
      assert.ok(sim.sample(k.x, k.z).depth < .26)
    }
  }
  function dispose() {
    events.abort()
    rig.dispose!()
    handwheels.delete(ctx)
  }
  sim.moon = 1
  ticks(720)
  assert.ok(k.waiting)
  return {ctx, sim, k, camera, ticks, send, dispose}
}

for (const reduced of [false, true]) test('a held wheel can reverse on a dry court, reduced ' + reduced, () => {
  const {sim, k, camera, ticks, send, dispose} = crossing(reduced)
  try {
    const z = k.z, pose = camera.matrixWorld.clone(), lens = camera.projectionMatrix.clone()
    send('pointerdown')
    send('pointermove', 100)
    ticks(600)
    assert.equal(sim.sample(roadX(-10), -10).depth, 0)
    assert.ok(!k.waiting && k.raise < .01 && !k.speed, 'rest the lantern after the drain')
    assert.equal(k.z, z)
    send('pointermove')
    ticks(90)
    assert.equal(sim.gate, 0)
    assert.equal(k.z, z)
    assert.ok(camera.matrixWorld.equals(pose) && camera.projectionMatrix.equals(lens))
    send('pointerup')
    ticks(2)
    assert.ok(k.z < z && k.speed < .2, 'depart from rest as soon as the dry crossing is released')
  } finally { dispose() }
})

test('an alarm outranks the grip, and lost capture frees the dry crossing', () => {
  const {sim, k, ticks, send, dispose} = crossing()
  try {
    const z = k.z
    send('pointerdown')
    send('pointermove', 100)
    ticks(480)
    sim.moon = 0
    ticks(600)
    assert.equal(getShelter(k), COURT.near)
    sim.moon = 1
    ticks(960)
    assert.equal(k.z, z)
    send('lostpointercapture')
    ticks(2)
    assert.ok(k.z < z)
  } finally { dispose() }
})

test('cancel a partial pull, finish by key, then catch the wheel mid-crossing', () => {
  const {ctx, sim, k, ticks, send, dispose} = crossing()
  try {
    send('pointerdown')
    send('pointermove', 12)
    ticks(20)
    send('pointercancel')
    assert.ok(sim.gateTarget > 0 && sim.gateTarget < .5 && k.waiting)
    nudge(ctx, ']', 1)
    for (let i = 0; i < 600 && k.z > -8.3; ++i) ticks(1)
    assert.ok(k.z <= -8.3)
    const start = k.z
    send('pointerdown')
    ticks(420)
    const rest = k.z
    assert.ok(rest < start && rest > start - .6 && k.speed === 0)
    send('pointercancel')
    ticks(1)
    assert.ok(k.z < rest)
  } finally { dispose() }
})
