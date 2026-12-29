import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MeshStandardMaterial, Raycaster, Scene, Vector3 } from 'three'
import type { Context } from '../../api'
import { bed, roadX, roadY } from '../../layout'
import { createSim } from '../../sim'
import { createRefuges } from '../refuges'

test('gangboard cleats follow the slope and leave space for both travellers', () => {
  // The keeper walks a continuous grade. A horizontal cleat would leave
  // daylight below one edge and obstruct the boot at the other.
  const ray = new Raycaster(new Vector3(), new Vector3(0,-1,0))
  for (const quality of ['high','low']) {
    const scene = new Scene()
    const ctx = {scene, sim:createSim(), quality} as unknown as Context
    const stone = new MeshStandardMaterial()
    const system = createRefuges(ctx, stone)
    try {
      scene.updateMatrixWorld(true)
      function above(x:number, z:number) {
        ray.ray.origin.set(x,4,z)
        const hit = ray.intersectObjects(scene.children)[0]
        assert(hit, 'missing support at ' + [x,z])
        return hit.point.y-bed(x,z)
      }
      for (const z of [-26,-41,-51]) {
        const count = Math.ceil((1.69-roadY(z))/(z===-41 ? .153 : .18))
        for (let i=0; i<count; i++) {
          const x = roadX(z)+.1+1.8*(i+.5)/count
          const front = above(x-.009,z), back = above(x+.009,z)
          assert(Math.abs(front-back)<.001, 'tilted cleat at ' + [x,z])
          assert(front>.025 && front<.06, 'cleat height at ' + [x,z])
          for (const side of [-.113,.113]) {
            const centre = roadX(z+side)+.1+1.8*(i+.5)/count
            assert(Math.abs(above(centre,z+side))<.06, 'obstructed passage at ' + [x,z])
          }
        }
      }
    } finally {
      system.dispose?.()
      stone.dispose()
    }
    assert.equal(scene.children.length,0)
  }
})
