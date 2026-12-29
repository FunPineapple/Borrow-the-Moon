import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Triangle, Vector3 } from 'three'
import type { Context } from '../api'
import { createRefuges } from '../street/refuges'
import { opening } from '../story/state'
import harborCamera from './index'

for (const quality of ['low','high'] as const) test('orbit and Center ride over the handline behind the red cord on '+quality, () => {
  const scene = new Scene(), stone = new MeshStandardMaterial()
  const stairs = createRefuges({scene,quality} as Context,stone)
  try {
    const landing = scene.getObjectByName('Storm refuges • side stairs') as Mesh
    const p = landing.geometry.getAttribute('position'), ix = landing.geometry.index!.array
    const rail:Triangle[] = []
    for (let i=0; i<ix.length; i+=3) {
      if (Math.abs(p.getZ(ix[i])+41) > .6) continue
      if (Math.max(p.getY(ix[i]),p.getY(ix[i+1]),p.getY(ix[i+2])) < 1.72) continue
      const tri = new Triangle()
      tri.a.fromBufferAttribute(p,ix[i])
      tri.b.fromBufferAttribute(p,ix[i+1])
      tri.c.fromBufferAttribute(p,ix[i+2])
      rail.push(tri)
    }
    assert(rail.length)
    const near = new Vector3()
    for (const [aspect,s,pitch,yaw,still] of [
      [360/950,46.2,-.13,.144,0],[390/844,46,0,.17,0],[1,46,.22,.12,1],[320/568,46,.22,.15,0],
    ]) {
      const camera = new PerspectiveCamera(44,aspect,.075,650)
      const ctx = {
        camera, scene, keeper:{z:-s}, story:opening(), controls:{yaw,pitch,zoom:1,reduced:!!still},
        canvas:Object.assign(new EventTarget(),{dataset:{}}),
      } as unknown as Context
      const rig = harborCamera(ctx)
      function check(dt:number) {
        rig.render!(dt,1)
        for (const tri of rail) {
          tri.closestPointToPoint(camera.position,near)
          assert(near.distanceToSquared(camera.position) > .15**2, 'lens touched the rail at '+aspect)
        }
      }
      check(30)
      ctx.canvas.dispatchEvent(new Event('center-view'))
      for (let i=0; i<18; ++i) check(1/60)
      rig.dispose!()
    }
  } finally {
    stairs.dispose!()
    stone.dispose()
  }
})
