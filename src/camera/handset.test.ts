import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { roadX, roadY } from '../layout'
import { warningBell } from '../story/bell'
import { opening } from '../story/state'
import { track } from './track'

test('Pip clears the bell post before the bend and keeps room on the left of a phone', () => {
  const root = new Group(), metal = new MeshStandardMaterial()
  warningBell(root, metal, true, opening())
  root.updateMatrixWorld(true)
  const head = new Vector3(), ray = new Raycaster()
  try {
    for (const aspect of [360/950, 390/844, 320/568]) {
      const camera = new PerspectiveCamera(44, aspect, .075, 650)
      // The keeper walks about 60 cm ahead of the camera mark. Pip
      // trails by about the same distance, to the left of the coat.
      for (let i = 627; i <= 687; i++) {
        const s = i/10
        const p = track(s, aspect, 0)
        head.set(roadX(-s) - .54, roadY(-s) + .49, -s)
        camera.position.set(p.x, p.y, p.z)
        camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ')
        camera.fov = p.fov
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        ray.ray.origin.copy(camera.position)
        ray.ray.direction.subVectors(head, camera.position)
        ray.far = ray.ray.direction.length()
        ray.ray.direction.normalize()
        assert.equal(ray.intersectObject(root, true).length, 0, 'post at ' + s + ' m')
        assert(head.project(camera).x > -.82, 'left margin at ' + s + ' m')
      }
    }
  } finally {
    root.traverse(o => { if (o instanceof Mesh) o.geometry.dispose() })
    metal.dispose()
  }
})
