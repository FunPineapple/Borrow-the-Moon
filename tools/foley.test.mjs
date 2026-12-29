import test from 'node:test'
import assert from 'node:assert/strict'
import { keys, edits, clip, pack, unpack, master } from './foley.mjs'

test('the editor restores and repacks every sound without changing playback bytes', () => {
  const fields = []
  assert.equal(keys.length, 104)
  for (const name of keys) {
    const voice = clip(name)
    if (voice.field) fields.push(name)
    const wav = unpack(voice)
    assert.equal(wav.length, 44 + voice.bytes)
    assert.equal(wav.readUInt16LE(22), name === 'inrush' ? 2 : 1)
    assert.equal(wav.readUInt32LE(24), voice.legacy ? 22050 : 24000)
    assert.ok(wav.subarray(44).some(x => x !== 0), 'Empty audio in ' + name)
    assert.ok(pack(voice, wav) === voice.text, 'Playback data changed for ' + name)
  }
  assert.equal(fields.length, 91)
  assert.deepEqual(Object.keys(edits()).sort(), fields.sort())
})

test('a new field edit preserves every sample including both loop endpoints', () => {
  const voice = clip('stepStone1')
  const wav = unpack(voice)
  wav.writeInt16LE(-32768, 44)
  wav.writeInt16LE(32767, 46)
  wav.writeInt16LE(-1, wav.length - 2)
  const original = Buffer.from(wav)
  const text = pack(voice, wav)
  const update = {...voice, text, raw: Buffer.from(text, 'base64')}
  const entry = master(voice, wav.subarray(44), text)
  assert.ok(unpack(update, entry).equals(original))
  assert.throws(() => unpack(update), /Master mismatch/)
  assert.throws(() => unpack(update, {...entry, sha256: 'wrong'}), /Master mismatch/)
  assert.ok(wav.equals(original))
})

test('bad names, leaks between clip types and malformed waves fail cleanly', () => {
  for (const key of ['constructor', '__proto__', '../stepWet1', 'spray0']) {
    assert.throws(() => clip(key), /Unknown clip/)
  }
  const stereo = clip('inrush')
  const wav = unpack(stereo)
  assert.throws(() => master(stereo, wav.subarray(44), stereo.text), /Only field/)
  const wrong = Buffer.from(wav)
  wrong.writeUInt16LE(1, 22)
  assert.throws(() => pack(stereo, wrong), /PCM format/)
  wrong.writeUInt16LE(2, 22)
  wrong.writeUInt32LE(22050, 24)
  assert.throws(() => pack(stereo, wrong), /PCM format/)
  assert.throws(() => pack(stereo, wav.subarray(0, -1)), /Invalid RIFF/)
  assert.throws(() => pack(stereo, unpack(clip('spray2'))), /PCM format/)
})
