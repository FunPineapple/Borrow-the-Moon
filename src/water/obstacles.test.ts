import assert from 'node:assert/strict'
import test from 'node:test'
import { BoxGeometry, Group, InstancedMesh, LinearFilter, Matrix4, Mesh } from 'three'
import { rockResponse } from './obstacles'

test('rock atlas follows the tide through a slot and isolates the folded coast from the jetty', () => {
  const scene = new Group()
  function granite(x: number, y: number, width: number, depth: number) {
    const rock = new Mesh(new BoxGeometry(width, 2, depth))
    rock.name = 'Tern Head · granite and gorse'
    rock.position.set(x, y, -61.5)
    scene.add(rock)
  }
  granite(-.75, -1, 1, 3)
  granite(.75, .5, 1, 3)
  granite(13, 0, 4, 1)
  granite(42, 0, 4, 3)

  const shelves = new InstancedMesh(new BoxGeometry(3, 2, .4), undefined, 1)
  shelves.name = 'Salt shelves'
  shelves.position.set(.1, 0, 4.8)
  shelves.rotation.y = Math.PI / 2
  shelves.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, 2))
  scene.add(shelves)

  const chart = rockResponse(scene)
  const { width, height, depth, data } = chart.image
  assert.ok(width === 232 && height === 128 && depth === 13)
  assert.ok(chart.minFilter === LinearFilter && chart.magFilter === LinearFilter)
  function at(u: number, v: number, cut = 4) {
    const i = 4 * ((cut * height + v) * width + u)
    return { x: data[i]-128, z: data[i+1]-128, axis: data[i+2]-128, twist: data[i+3]-128 }
  }
  function clear(u: number, v: number) {
    const { x, z, axis, twist } = at(u, v)
    assert.ok(x === 0 && z === 0 && axis === 0 && twist === 0, `unexpected rock at ${u},${v}`)
  }

  // Four water cells between x = ±.25. The two normals share a doubled angle.
  assert.ok(at(63,32).x > 0 && at(64,32).x < 0)
  assert.ok(at(63,32).axis > 100 && at(64,32).axis > 100)
  assert.ok(at(64,32,0).x > 0) // below the right ledge
  assert.ok(at(63,32,6).x < 0) // above the left ledge
  clear(64, 54)

  // The z-facing wall crosses the fold at x = 13, fading on both margins.
  assert.ok(at(165,36).axis < -120 && at(2,100).axis < -120)
  for (const gain of [-at(166,36).axis, -at(1,100).axis]) assert.ok(gain > 60 && gain < 65)
  clear(167, 36)
  clear(0, 100)
  clear(230, 96) // clipping at x = 42 creates no face
  clear(169, 32) // the clipped rock cannot cast into the jetty
  const edge = at(190, 32) // rotated shelf ends at x = 2.3
  assert.ok(edge.x > 0 && edge.z === 0 && edge.axis > 120)
  chart.dispose()
})
