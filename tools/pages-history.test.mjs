import assert from 'node:assert/strict'
import test from 'node:test'
import { checkHistory } from './pages-history.mjs'

// Just enough of a 16 by 9 VP8L header to exercise the staging validator.
function check(change) {
  const files = new Map()
  const still = Buffer.from('5249464616000000574542505650384c060000002f0f00020000', 'hex')
  still.writeUInt32LE(still.length - 8, 4)
  const frames = Array.from({ length: 40 }, (_, i) => {
    const checkpoint = i + 1
    const file = 'history/' + String(checkpoint).padStart(2, '0') + '.webp'
    files.set(file, still)
    return { file, checkpoint, label: 'Harbour', alt: 'A boat at rest.', cumulativeTokens: checkpoint * 4000,
      cachedTokens: checkpoint * 3000, estimateCents: checkpoint * 20, sinceCents: 20 }
  })
  change(frames)
  files.set('history.json', Buffer.from(JSON.stringify({ frames, note: 'Hypothetical API equivalent in USD.' })))
  return checkHistory(files)
}

test('time-lapse accepts older counts and independently rounded USD estimates', () => {
  assert.equal(check(frames => { frames[4].sinceCents++ }).length, 40)
  assert.equal(check(frames => { for (const f of frames) { delete f.estimateCents; delete f.sinceCents } }).length, 40)
})

test('time-lapse rejects incomplete, decreasing and inconsistent estimates', () => {
  for (const change of [
    f => { delete f[20].sinceCents },
    f => { f[22].estimateCents = -1 },
    f => { f[21].estimateCents = f[20].estimateCents - 1; f[21].sinceCents = 0 },
    f => { f[34].cachedTokens = null },
    f => { f[15].sinceCents += 2 },
    f => { f[0].sinceCents++ },
  ]) assert.throws(() => check(change), /hypothetical API estimate/)
})

test('the three categories count each token once and reconcile after rounding', () => {
  const complete = frames => frames.forEach(f => Object.assign(f, {
    uncachedInputTokens: 700 * f.checkpoint, outputTokens: 300 * f.checkpoint,
    cachedInputCents: f.checkpoint, uncachedInputCents: 8 * f.checkpoint, outputCents: 11 * f.checkpoint,
  }))
  assert.equal(check(complete).length, 40)
  for (const change of [
    f => { f[0].uncachedInputTokens += f[0].cachedTokens },
    f => { delete f[4].outputCents },
    f => { f[39].cachedInputCents += 2 },
    f => { f[30].outputCents -= 12; f[30].uncachedInputCents += 12 },
  ]) assert.throws(() => check(frames => { complete(frames); change(frames) }), /Check cached input/)
})
