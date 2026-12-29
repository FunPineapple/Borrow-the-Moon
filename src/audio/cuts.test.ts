import assert from 'node:assert/strict'
import test from 'node:test'
import { cuts, readCut } from './cuts'

test('the mono takes decode inside their sample bounds with quiet edges', () => {
  for (const key of Object.keys(cuts) as (keyof typeof cuts)[]) {
    const n = cuts[key].length / 2
    const limit = key === 'sniff' ? .46 * 22050 :
      key === 'nuzzle' ? .37 * 22050 : key === 'clapper' ? .4 * 22050 : 5954
    assert.ok(n > 0 && n % 2 === 0 && n <= limit)
    assert.equal(readCut(key),n)
    const buffer = new Float32Array(n + 1)
    buffer[n] = 2
    assert.equal(readCut(key,buffer),n)
    assert.equal(buffer[0],0)
    assert.equal(buffer[n-1],0)
    assert.equal(buffer[n],2)
    const samples = buffer.subarray(0,n)
    assert.ok(samples.every(x => x >= -1 && x < 1))
    assert.ok(samples.some(x => Math.abs(x) > .01))
    const prefix = new Float32Array(513)
    assert.equal(readCut(key,prefix),prefix.length)
    assert.ok(prefix.every((v,i) => v === buffer[i]))
  }
})
