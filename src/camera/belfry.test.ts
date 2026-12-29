import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import type { Context } from '../api'
import { roadX, roadY } from '../layout'
import { warningBell } from '../story/bell'
import { opening } from '../story/state'
import harborCamera from './index'
import { orbit, track } from './track'

test('the moving and still approaches keep the pair clear of the belfry', () => {
  const root = new Group(), metal = new MeshStandardMaterial()
  const story = opening()
  const bell = warningBell(root, metal, true, story)
  const ray = new Raycaster(), aim = new Vector3()
  story.pull = story.bell = 1
  function clear(s: number, eye: { x: number, y: number, z: number }) {
    ray.ray.origin.set(eye.x, eye.y, eye.z)
    for (const [z, offset, height] of [[-s,0,1.64],[-s,0,1.08],[.6-s,-.54,.28]]) {
      aim.set(roadX(z) + offset, roadY(z) + height, z).sub(ray.ray.origin)
      ray.far = aim.length()
      ray.ray.direction.copy(aim).normalize()
      const hit = ray.intersectObject(root, true)[0]
      assert.ok(!hit, `Blocked at ${s} m, height ${height} m by ${hit?.object.name}`)
    }
  }
  // The physical stock swings through the frame. Follow the road as the
  // keeper walks about 60 cm ahead of the dolly mark, with Pip just behind.
  try {
    for (let i = 1; i <= 276; ++i) {
      bell.update!(1/60)
      if (i < 120 || i % 12 !== 0) continue
      bell.render!(1/60, 1)
      root.updateMatrixWorld(true)
      const s = 61 + (i - 40) / 40
      const base = track(s, 390/844, 0)
      clear(s + .6, orbit(base, 0, 0, s + base.z))
    }
    for (const aspect of [390/844, 1, 16/9]) {
      const camera = new PerspectiveCamera(44, aspect, .075, 650)
      const keeper = { z: -61 }
      const rig = harborCamera({
        camera, keeper, story, controls: { yaw: 0, pitch: 0, zoom: 1, reduced: true },
        canvas: Object.assign(new EventTarget(), { dataset: {} }),
      } as unknown as Context)
      let plate: number[] | undefined
      for (const s of [63.6, 65, 66.5, 68.6]) {
        keeper.z = -s
        rig.render!(1/60, 1)
        const pose = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements]
        plate ??= pose
        assert.deepEqual(pose, plate)
        clear(s, camera.position)
      }
      rig.dispose?.()
    }
  } finally {
    root.traverse(o => { if (o instanceof Mesh) o.geometry.dispose() })
    metal.dispose()
  }
})
