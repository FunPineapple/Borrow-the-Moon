import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector4 } from 'three'
import { lineContact } from './lineContact'

const flat = new Vector4(NaN, 0, 0, NaN)

test('both crossings interpolate signed gaps on the graded tide', () => {
  // One quarter of the reach has risen 5/32, not 1/4.
  const levels = new Vector4(NaN, 0, 1, NaN)
  const path = new Float32Array([0,.5,-28, 4,-.34375,-22.75, 8,1,-17.5])
  const pair = new Float32Array(6)
  lineContact(path, levels, pair)
  assert.deepEqual([...pair], [2,-25.375,1, 6,-20.125,0])
})

test('the deepest ring controls the shallow span independently of contact visibility', () => {
  const path = new Float32Array([7,0,-27, 8,0,-26, 9,-.02,-25, 10,0,-24])
  const pair = new Float32Array(6)
  for (const [depth, weight] of [[.05,1], [.165,.5], [.28,0]]) {
    path[4] = -depth
    lineContact(path, flat, pair)
    assert.deepEqual([...pair.slice(0,5)], [7,-27,1, 10,-24])
    assert.ok(Math.abs(pair[5] - weight) < 1e-6)
  }
})

test('a single crossing on the final span or exactly at the tail occupies both slots', () => {
  const path = new Float32Array([7,-1,-27, 8,-.75,-26, 10,.25,-25])
  const pair = new Float32Array(6)
  lineContact(path, flat, pair)
  assert.deepEqual([...pair], [9.5,-25.25,1, 9.5,-25.25,0])
  path[7] = 0
  lineContact(path, flat, pair)
  assert.deepEqual([...pair], [10,-25,1, 10,-25,0])
})

test('extra dips keep the first and last contacts in line order', () => {
  const pair = new Float32Array(6)
  const path = new Float32Array([9,0,-25, 8,-1,-25, 7,1,-25, 6,-1,-25])
  lineContact(path, flat, pair)
  assert.deepEqual([...pair], [9,-25,1, 6.5,-25,0])
})

test('a grazing ring fades continuously above or below water, then clears', () => {
  const pair = new Float32Array(6)
  for (const side of [-1, 1]) {
    const path = new Float32Array([7,side,-27, 8,0,-26, 9,side,-25])
    for (const gap of [0, .014, .041, .068]) {
      path[4] = side * gap
      lineContact(path, flat, pair)
      if (gap === .068) {
        assert.ok(pair.every(v => v === 0))
      } else {
        assert.deepEqual([...pair], [8,-26,pair[2], 8,-26,side > 0 ? 1 : 0])
        assert.ok(Math.abs(pair[2] - (gap === .041 ? .5 : 1)) < 1e-6)
      }
    }
  }
})

test('an absent or empty return clears both previous contacts', () => {
  const pair = new Float32Array(6)
  for (const path of [undefined, new Float32Array(0)]) {
    pair.fill(1)
    lineContact(path, flat, pair)
    assert.ok(pair.every(v => v === 0))
  }
})
