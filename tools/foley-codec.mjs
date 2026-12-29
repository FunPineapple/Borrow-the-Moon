/** Analysis for the four-band-split 24 kHz effects. The matching inverse
 * lives in src/audio/field/cuts.ts. Run this only when editing a sound. */
import assert from 'node:assert/strict'

function transform(input) {
  const n = (input.length + 511) & ~511
  const x = new Float64Array(n)
  x.set(input)
  for (let i = input.length; i < n; i++) x[i] = x[Math.max(0, 2 * input.length - i - 2)]
  function lift(stride, offset, gain) {
    const half = stride >>> 1
    const last = n - half
    if (!offset) x[0] += (gain * 2) * x[half]
    else x[last] += (gain * 2) * x[last - half]
    for (let i = offset || stride; i < last; i += stride) x[i] += gain * (x[i - half] + x[i + half])
  }
  for (let stride = 2; stride <= 16; stride *= 2) {
    const half = stride >>> 1
    lift(stride, half, -1.586134342059924)
    lift(stride, 0, -.052980118572961)
    lift(stride, half, .882911075530934)
    lift(stride, 0, .443506852043971)
  }
  return x
}

const K = 1.1496043988602418
const bands = [ [16, 0, K ** 4], [16, 8, K ** 2], [8, 4, K], [4, 2, 1], [2, 1, 1 / K] ]

// Scale is independent per group. Search the nearby representable gains
// for the smallest squared residual, without allowing any clipped peaks.
// The decoder receives the chosen gain at no extra cost.
function scaleFor(x, {start, stride, width, lo, hi}) {
  const range = 1 << (width - 1)
  const target = Math.max(-lo / (range + .49999), hi / (range - .50001))
  const upper = Math.max(0, Math.min(4095, Math.floor(128 * (4 - Math.log2(target)))))
  let best = Infinity, exponent = upper
  for (let code = upper; code >= Math.max(0, upper - 14); code--) {
    const step = 2 ** (4 - code / 128), scale = 1 / step
    let error = 0
    for (let i = start; i < start + 32 * stride; i += stride) {
      const diff = x[i] - step * Math.round(x[i] * scale)
      error += diff * diff
      if (error >= best) break
    }
    if (error < best) { best = error; exponent = code }
  }
  return exponent
}

// Optimize width across the simultaneous subbands. Reserve precision in
// quiet groups so the clatter of a boot cannot erase the air behind it.
function allocate(groups, bits, masking) {
  let total = 0
  const active = groups.filter(g => g.peak)
  if (!active.length) return
  for (const g of active) {
    g.cost = Math.log2(g.peak * g.norm) - masking * Math.log2(g.rms * g.norm)
    total += g.cost
  }
  const budget = Math.round((bits - .5) * active.length)
  let used = 0
  for (const g of active) {
    g.target = bits - .5 + g.cost - total / active.length
    g.width = Math.min(14, Math.max(3, Math.round(g.target)))
    used += g.width
  }
  while (used !== budget) {
    const dir = used > budget ? -1 : 1
    let best, score = -Infinity
    for (const g of active) {
      if (dir < 0 ? g.width === 3 : g.width === 14) continue
      const priority = (g.target - g.width) * dir
      if (priority > score) { best = g; score = priority }
    }
    assert(best)
    best.width += dir
    used += dir
  }
}

export function encode(input, bits, masking = .5) {
  assert(Number.isFinite(bits) && bits >= 4 && bits <= 12)
  assert(input.length > 0 && input.length <= 180 * 24000)
  const x = transform(input)
  const raw = Buffer.allocUnsafe(7 + 2 * x.length)
  raw.writeUIntLE(input.length, 0, 3)
  raw.writeInt16LE(Math.round(input[0] * 32768), 3)
  raw.writeInt16LE(Math.round(input.at(-1) * 32768), 5)
  let p = 7
  for (let base = 0; base < x.length; base += 512) {
    const groups = []
    for (const [stride, offset, norm] of bands) {
      for (let start = base + offset; start < base + 512; start += 32 * stride) {
        let lo = 0, hi = 0, e = 0
        for (let i = start; i < start + 32 * stride; i += stride) {
          const v = x[i]
          lo = Math.min(lo, v)
          hi = Math.max(hi, v)
          e += v * v
        }
        groups.push({start, stride, norm, lo, hi, peak: Math.max(-lo, hi), rms: Math.sqrt(e / 32), width: 0})
      }
    }
    allocate(groups, bits, masking)
    for (const group of groups) {
      const {start, stride, width} = group
      if (!width) { p = raw.writeUInt16LE(0, p); continue }
      const range = 1 << (width - 1)
      const exponent = scaleFor(x, group)
      const scale = 2 ** (exponent / 128 - 4)
      p = raw.writeUInt16LE((exponent << 4) | width, p)
      let word = 0, have = 0
      for (let i = start; i < start + 32 * stride; i += stride) {
        const v = Math.max(-range, Math.min(range - 1, Math.round(x[i] * scale)))
        word |= (v & (2 * range - 1)) << have
        have += width
        if (have >= 16) {
          p = raw.writeUInt16LE(word & 65535, p)
          word >>>= 16
          have -= 16
        }
      }
    }
  }
  return raw.subarray(0, p)
}
