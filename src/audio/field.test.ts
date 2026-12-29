import assert from 'node:assert/strict'
import test from 'node:test'
import { fieldLoop, fieldTake } from './field'
import { initialFoley, readCut } from './layers'

test('the harbor effects arrive with the short takes and each caller owns its samples', async () => {
  await initialFoley
  assert.equal(typeof readCut, 'function')
  for (const key of ['missing', 'toString', '__proto__']) assert.equal(fieldTake(key), undefined)
  for (const key of ['stepStone1', 'stepPaw1', 'craftBite', 'seaGate']) {
    const a = fieldTake(key)
    assert.ok(a && a.length > 0, key)
    assert.ok(a.every(x => x >= -1 && x < 1) && a.some(x => Math.abs(x) > .001), key)
    const start = a[0]
    a[0] = NaN
    const b = fieldTake(key)
    assert.ok(b && b.buffer !== a.buffer && b.length === a.length, key)
    assert.equal(b[0], start)
  }
})

test('the offline mixer can request the sluice and village in the same frame', async () => {
  await initialFoley
  for (const key of ['seaGate', 'seaVillage']) {
    const pcm = fieldLoop(key)
    assert.ok(pcm && pcm.length >= 24000, key)
  }
})
