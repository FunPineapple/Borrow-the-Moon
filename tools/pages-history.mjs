// The optional development timeline ships only local stills and their captions.
// Validate the exported headers here. Browser QA checks actual image decoding.
import assert from 'node:assert/strict'

// https://developers.google.com/speed/webp/docs/riff_container
// https://datatracker.ietf.org/doc/html/rfc6386#section-9.1
// https://developers.google.com/speed/webp/docs/webp_lossless_bitstream_specification
function checkStill(file, data) {
  const invalid = 'Expected a 16:9 WebP still at ' + file
  assert(data?.length >= 26 && data.toString('latin1', 0, 4) === 'RIFF' &&
    data.readUInt32LE(4) + 8 === data.length && data.toString('latin1', 8, 12) === 'WEBP', invalid)
  let width, height, canvas
  for (let offset = 12; offset < data.length;) {
    assert(offset + 8 <= data.length, invalid)
    const kind = data.toString('latin1', offset, offset + 4)
    const size = data.readUInt32LE(offset + 4)
    const from = offset + 8
    offset = from + size + (size % 2)
    assert(offset <= data.length && kind !== 'ANIM' && kind !== 'ANMF', invalid)
    if (kind === 'VP8X') {
      assert(from === 20 && size === 10 && !(data[from] & 2), invalid)
      canvas = [data.readUIntLE(from + 4, 3) + 1, data.readUIntLE(from + 7, 3) + 1]
    } else if (kind === 'VP8 ') {
      assert(!width && size > 10 && !(data[from] & 1) && data.readUIntBE(from + 3, 3) === 0x9d012a, invalid)
      width = data.readUInt16LE(from + 6) & 0x3fff
      height = data.readUInt16LE(from + 8) & 0x3fff
    } else if (kind === 'VP8L') {
      assert(!width && size > 5 && data[from] === 0x2f, invalid)
      const dimensions = data.readUInt32LE(from + 1)
      width = (dimensions & 0x3fff) + 1
      height = ((dimensions >>> 14) & 0x3fff) + 1
    }
  }
  assert(width && 9 * width === 16 * height, invalid)
  if (canvas) assert.deepEqual(canvas, [width, height], invalid)
}

export function checkHistory(files) {
  const json = files.get('history.json')
  assert(json, 'Missing history.json')
  const { frames, note } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(json))
  const text = value => typeof value === 'string' && value.trim().length > 0
  assert(text(note) && Array.isArray(frames) && frames.length >= 38 && frames.length <= 99,
    'Expected a history note and one frame for each checkpoint')
  const exported = [...files.keys()].filter(name => name.startsWith('history/'))
  assert(exported.length === frames.length, 'Unexpected number of history images')
  const categories = ['uncachedInputTokens', 'outputTokens', 'uncachedInputCents', 'cachedInputCents', 'outputCents']
  const breakdown = frames.some(frame => categories.some(key => key in frame))
  const estimates = breakdown || frames.some(frame => 'estimateCents' in frame || 'sinceCents' in frame)
  let previous = 0, previousCached = 0, previousEstimate = 0
  for (const [index, frame] of frames.entries()) {
    const { file, checkpoint, label, alt, cumulativeTokens, cachedTokens } = frame
    const expected = 'history/' + String(index + 1).padStart(2, '0') + '.webp'
    assert(checkpoint === index + 1 && file === expected && text(label) && text(alt),
      'Check the history entry for ' + expected)
    if (cumulativeTokens !== null) {
      assert(Number.isSafeInteger(cumulativeTokens) && cumulativeTokens >= previous,
        'Check the cumulative token count for ' + file)
      previous = cumulativeTokens
    }
    if (cachedTokens != null) {
      assert(Number.isSafeInteger(cachedTokens) && cachedTokens >= previousCached &&
        (cumulativeTokens === null || cachedTokens <= cumulativeTokens),
        'Check the cached token count for ' + file)
      previousCached = cachedTokens
    }
    if (estimates) {
      const { estimateCents, sinceCents } = frame
      // Running and interval amounts are rounded independently to the cent.
      assert(Number.isSafeInteger(cumulativeTokens) && Number.isSafeInteger(cachedTokens) &&
        Number.isSafeInteger(estimateCents) && estimateCents >= previousEstimate &&
        Number.isSafeInteger(sinceCents) && sinceCents >= 0 &&
        Math.abs(estimateCents - previousEstimate - sinceCents) <= (index ? 1 : 0),
        'Check the hypothetical API estimate for ' + file)
      previousEstimate = estimateCents
    }
    if (breakdown) {
      const prior = frames[index - 1]
      assert(categories.every(key => Number.isSafeInteger(frame[key]) && frame[key] >= (prior?.[key] ?? 0)) &&
        frame.uncachedInputTokens + cachedTokens + frame.outputTokens === cumulativeTokens &&
        Math.abs(frame.uncachedInputCents + frame.cachedInputCents + frame.outputCents - frame.estimateCents) <= 1,
        'Check cached input, uncached input and output for ' + file)
    }
    checkStill(file, files.get(file))
  }
  return frames.map(frame => frame.file)
}
