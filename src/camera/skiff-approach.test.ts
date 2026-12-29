import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import type { Context } from '../api'
import { BOATS, roadX, roadY } from '../layout'
import { moonArc, moonSize } from '../sky/arc'
import { opening } from '../story/state'
import harborCamera from './index'

test('Pip clears the empty tender before the haul on a tall phone', () => {
  const w = 390, h = 844
  const camera = new PerspectiveCamera(44, w / h, .075, 650)
  const ctx = {
    camera, keeper: { z: 0 }, story: opening(), controls: { yaw: 0, pitch: 0, zoom: 1 },
    canvas: Object.assign(new EventTarget(), { dataset: {} }),
  } as unknown as Context
  const rig = harborCamera(ctx)
  // Resting poses on the first ebb. Pip sits on the after thwart.
  function stern(i: number, back: number, y: number) {
    const { x, z, yaw } = BOATS[i]
    return new Vector3(x - back * Math.sin(yaw), y, z - back * Math.cos(yaw)).project(camera)
  }
  try {
    for (const s of [17.37, 18, 18.75, 19.5, 20.3, 21, 22, 23, 24, 25, 26]) {
      ctx.keeper.z = -s
      rig.render!(30, 1)
      if (s <= 20.3) {
        const seat = stern(2, 1.28, .16), ear = stern(2, 1.28, .71)
        assert((ear.y - seat.y) * h / 2 > 12.5 && Math.abs(ear.x) < .75, 'Pip at ' + s)
        assert(stern(1, BOATS[1].length / 2, 0).x < -.95, 'empty tender at ' + s)
      }
      const z = -Math.min(26, s + .68)
      for (const point of [
        new Vector3(roadX(z), roadY(z) + 1.72, z),
        new Vector3(1.9, .1, -27.6), new Vector3(7.45, .7, -27.1),
      ]) {
        point.project(camera)
        assert(Math.abs(point.x) < .95 && Math.abs(point.y) < .95, 'keeper or line at ' + s)
      }
      for (const t of [0, .5, 1]) {
        const moon = moonArc(ctx, t, new Vector3()).applyMatrix4(camera.matrixWorldInverse)
        const radius = moonSize(ctx) * h * camera.projectionMatrix.elements[5] / (-2 * moon.z)
        moon.applyMatrix4(camera.projectionMatrix)
        assert(Math.min(w * (1 - Math.abs(moon.x)), h * (1 - Math.abs(moon.y))) / 2 > radius,
          'moon at ' + s)
      }
    }
  } finally {
    rig.dispose!()
  }
})
