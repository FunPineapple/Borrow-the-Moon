import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { shelfGeometry } from './shelf'
import { tidemarkGround } from './tidemark/ground'

// A blade laid over a narrow cell diagonal needs the actual rendered
// triangle, especially in the centimetre-deep mooring pools.
test('ground attachments meet both triangles of the scoured shelf', () => {
  const point = new Vector3(), corner = new Vector3()
  for (const low of [true, false]) {
    const g = shelfGeometry(low), ground = tidemarkGround(low)
    const p = g.getAttribute('position'), indices = g.index!.array
    let checks = 0
    for (let i = 0; i < indices.length; i += 3) {
      point.set(0, 0, 0)
      for (let k = 0; k < 3; k++) point.add(corner.fromBufferAttribute(p,indices[i+k]))
      point.multiplyScalar(1 / 3)
      const {x,y,z} = point
      if (x < -12 || x > 22 || z < -58 || z > 5) continue
      assert(Math.abs(ground.height(x,z) - y) < .00002)
      ++checks
    }
    assert(checks > 20000)
    g.dispose()
  }
})

test('the shelf records both convex banks and hollows at each sampling span', () => {
  for (const low of [true, false]) {
    const g = shelfGeometry(low)
    const a = g.getAttribute('color'), p = g.getAttribute('position')
    for (const channel of [1,2]) {
      let banks = 0, troughs = 0
      for (let i = 0; i < p.count; ++i) {
        const y = p.getY(i)
        if (y < -.94 || y > -.15 || Math.abs(p.getX(i)) > 12) continue
        const d = a.getComponent(i,channel)
        if (d < .3) ++banks
        if (d > .7) ++troughs
      }
      assert(banks > 100 && troughs > 100)
    }
    g.dispose()
  }
})
