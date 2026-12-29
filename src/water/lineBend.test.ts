import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Vector4 } from 'three'
import { lineContact } from './lineContact'

test('the optical bend follows the sampled sweep and clears with the strand', () => {
  const levels = new Vector4(NaN, 1, 1, NaN)
  const pair = new Float32Array(6), bend = new Float32Array(12)
  for (const n of [30, 40]) {
    const rings = n === 30 ? [6, 10, 13, 18] : [8, 13, 17, 24]
    const path = new Float32Array(n * 3)
    for (let j = 1; j <= n; ++j) {
      path.set([j, 1 + j / 1024, -25 - j / 64], 3 * (j - 1))
    }
    let samples = 0
    lineContact(path, levels, pair, x => { ++samples; return x / 2048 }, bend)
    assert.equal(samples, n)
    assert.deepEqual([...bend], rings.flatMap(j => [j, -25 - j / 64, j / 2048]))
    assert.ok(pair[2] > 0)
    lineContact(undefined, levels, pair, undefined, bend)
    assert.ok(pair.every(x => x === 0) && bend.every(x => x === 0))
  }
})
