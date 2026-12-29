import assert from 'node:assert/strict'
import test from 'node:test'
import { WetField } from './history'

const cells = 256 * 65

test('whole-pixel fills agree with unaligned writes across the two-minute boundary', () => {
  const field = new WetField()
  const aligned = new Uint8Array(4 * cells + 8).fill(97)
  const bytes = new Uint8Array(4 * cells + 2)
  const a = aligned.subarray(4, -4), b = bytes.subarray(1, -1)
  field.reset({ outer: 2, mid: 1.5, near: 1.2, court: 0 })
  field.advance({ outer: -2, mid: .1, near: 2, court: -1 }, 1, 1)
  field.advance({ outer: -.4, mid: -.8, near: 2, court: 1.7 }, 2, 1)
  for (const now of [2, 120 - 2 ** -46, 120, 120.5, 121, 121.7, 122, 400]) {
    a.fill(23)
    b.fill(93)
    field.write(a, now)
    field.write(b, now)
    for (let j = 0; j < a.length; ++j) {
      if (a[j] !== b[j]) assert.fail('RGBA mismatch at ' + now + 's, byte ' + j)
    }
    for (let i = 0; i < 4; ++i) assert.ok(aligned[i] === 97 && aligned.at(-i - 1) === 97)
  }
})

test('unaligned R and RGBA retain the same drying film and crest history', () => {
  const field = new WetField()
  const red = new Uint8Array(cells + 2).fill(73)
  const rgba = new Uint8Array(4 * cells + 2).fill(91)
  const a = new Float32Array(32), b = new Float32Array(32)
  const samples: number[][] = []
  for (let tick = 0; tick <= 127; ++tick) {
    const now = tick / 60
    const h = { outer: Math.cos(now * 4), mid: Math.sin(now * 5), near: .8 - now, court: tick % 31 / 16 - 1 }
    if (tick === 0) field.reset(h)
    else field.advance(h, now, 1 / 60)
    samples.push([h.outer, h.mid, h.near, now])
    if (![0, 1, 17, 106, 127].includes(tick)) continue
    field.write(red.subarray(1, -1), now, a)
    field.write(rgba.subarray(1, -1), now, b)
    assert.ok(red[0] === 73 && red.at(-1) === 73 && rgba[0] === 91 && rgba.at(-1) === 91)
    for (let j = 0; j < 32; ++j) {
      const sample = samples[Math.max(0, tick - 15 * Math.floor(j / 4))]
      assert.equal(a[j], Math.fround(sample[j % 4]))
      assert.equal(b[j], a[j])
    }
    for (let i = 0; i < cells; ++i) {
      const p = 1 + 4 * i, age = field.age(i, now)
      const exact = 255 * field.wetness(i, age)
      const decoded = rgba[p] + (rgba[p + 1] - 128) / 254
      const elapsed = rgba[p + 2] * 256 + rgba[p + 3]
      // Half a green step plus the lookup's interpolation error.
      if (red[1 + i] !== rgba[p] || rgba[p] !== Math.round(exact) ||
          Math.abs(decoded - exact) > .0025 || Math.abs(elapsed - age * 510) > .500001) {
        assert.fail('Wetness mismatch at tick ' + tick + ', cell ' + i)
      }
    }
  }
})

test('a half-byte crossing between samples follows the continuous drying curve', () => {
  const field = new WetField()
  field.reset({ outer: 1, mid: 1, near: 1, court: 1 })
  field.advance({ outer: 0, mid: 0, near: 0, court: 1 }, 1 / 120, 1 / 120)
  const slot = field.index(-55, 1, false) // exposed exactly at time zero
  const red = new Uint8Array(cells), rgba = new Uint8Array(4 * cells)
  // The chord between the first two samples lies above both targets.
  for (const [target, byte, residual] of [[254.50002, 255, 1], [254.49998, 254, 255]]) {
    let lo = 1 / 120, hi = 1 / 60
    for (let i = 0; i < 40; ++i) {
      const age = (lo + hi) / 2
      if (field.wetness(slot, age) * 255 > target) lo = age
      else hi = age
    }
    assert.ok(Math.abs(field.wetness(slot, hi) * 255 - target) < 1e-9)
    field.write(red, hi)
    field.write(rgba, hi)
    assert.equal(red[slot], byte)
    assert.equal(rgba[4 * slot], byte)
    assert.equal(rgba[4 * slot + 1], residual)
  }
  for (const age of [120 - 2 ** -46, 120]) {
    field.write(red, age)
    assert.equal(red[slot], Math.round(255 * field.wetness(slot, age)))
  }
})
