import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import type { Context } from '../api'
import harborCamera from '../camera'
import { roadX } from '../layout'
import { createSim } from '../sim'
import { opening, stations } from '../story/state'
import { moonArc, moonSize } from './arc'

const aspects = [390/844, .72, 1, 4/3, 16/9, 21/9]
const reaches = [0, .35, .72, 1]

function crossing(aspect: number, reduced = false) {
  const camera = new PerspectiveCamera(44, aspect, .075, 650)
  const sim = createSim()
  sim.moon = 1
  const ctx = {
    camera, sim, story: opening(),
    canvas: Object.assign(new EventTarget(), { dataset: {} }),
    controls: { yaw: 0, pitch: 0, zoom: 1, reduced },
    keeper: { x: roadX(-51), z: -51, home: false },
  } as unknown as Context
  const rig = harborCamera(ctx)
  rig.render?.(30, 1)
  const point = (t: number) => moonArc(ctx, t, new Vector3())
  const bearing = (t: number) => point(t).sub(camera.position).normalize()
  function step() {
    sim.step(1/60)
    rig.update?.(1/60)
    rig.render?.(1/60, 1)
  }
  return { ctx, camera, sim, rig, point, bearing, step }
}

test('the signal, bell, landing and both tides share one sky at every reach', () => {
  for (const aspect of aspects) for (const reduced of [false, true]) {
    const { ctx, camera, sim, rig, point, bearing, step } = crossing(aspect, reduced)
    const sky = reaches.map(bearing)
    const startX = point(1).project(camera).x
    function advance(frames: number) {
      for (let i = 0; i < frames; ++i) {
        step()
        for (let j = 0; j < reaches.length; ++j) {
          assert(sky[j].distanceTo(bearing(reaches[j])) < 1e-10,
            'moon moved against the stars at ' + aspect + ', z=' + ctx.keeper.z)
        }
      }
    }
    for (const z of [-54, -56, -59, -61, -64, -68.7]) {
      Object.assign(ctx.keeper, { x: roadX(z), z, home: z === -68.7 })
      advance(145)
    }
    advance(180)
    assert(point(1).project(camera).x > startX + .3, 'the pan must carry the disc across the frame')
    const quay = camera.position.clone()
    sim.moon = 0
    advance(550)
    assert(camera.position.z > quay.z + 18)
    const lamp = stations[2]
    for (const y of [lamp.y, 20.8]) {
      const p = new Vector3(lamp.x, y, lamp.z).project(camera)
      assert(Math.max(Math.abs(p.x), Math.abs(p.y)) < .94 && Math.abs(p.z) < 1,
        'closing lighthouse clipped at ' + aspect)
    }
    sim.moon = 1
    advance(740)
    assert(camera.position.distanceTo(quay) < 1e-6)
    rig.dispose?.()
  }
})

test('the whole moon stays in frame on the harbor crane, including a reversal', () => {
  for (const aspect of aspects) {
    const { ctx, camera, rig, point, bearing, step } = crossing(aspect)
    Object.assign(ctx.keeper, { x: roadX(-68.7), z: -68.7, home: true })
    rig.render?.(30, 1)
    let previous = bearing(1)
    function pan(event: string, frames: number) {
      ctx.canvas.dispatchEvent(new Event(event))
      for (let i = 0; i < frames; ++i) {
        step()
        const now = bearing(1)
        assert(previous.distanceTo(now) < .003, 'discontinuous lunar bearing')
        previous = now
        for (const t of reaches) {
          const v = point(t)
          const depth = -v.clone().applyMatrix4(camera.matrixWorldInverse).z
          const radius = moonSize(ctx) * camera.projectionMatrix.elements[5] / depth
          v.project(camera)
          assert(Math.abs(v.x) + radius/aspect < 1 && Math.abs(v.y) + radius < 1,
            'clipped disc on ' + event + ' at ' + aspect)
        }
      }
    }
    pan('center-view', 300)
    pan('follow-view', 120)
    pan('center-view', 60)
    pan('follow-view', 300)
    rig.dispose?.()
  }
})
