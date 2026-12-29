// Run after importing the release art with node --test tools/artwork.test.mjs.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { ART, ART_PACK, checkArt, checkPack, importArt, installBake, packArt } from './artwork.mjs'

const source = fileURLToPath(new URL('../public/', import.meta.url))

function scratch(t) {
  const folder = mkdtempSync(join(tmpdir(), 'moon-art-test-'))
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 3 }))
  return folder
}

test('pack and directory imports restore exactly the 12 procedural maps', t => {
  const folder = scratch(t)
  const pack = join(folder, ART_PACK.path)
  const artwork = join(folder, 'public')
  const data = packArt(source)
  assert.equal(data.length, ART_PACK.bytes)
  assert.equal(new Set(ART.map(file => file.path)).size, 12)
  writeFileSync(pack, data)
  importArt(pack, artwork)
  checkArt(artwork)
  assert.ok(!existsSync(join(artwork, 'sky', 'lunar.bin')))
  const first = join(artwork, ART[0].path)
  const last = join(artwork, ART.at(-1).path)
  writeFileSync(first, 'edited')
  writeFileSync(last, '')
  importArt(pack, artwork, true)
  assert.equal(readFileSync(first, 'utf8'), 'edited')
  assert.equal(readFileSync(last).length, ART.at(-1).bytes)
  assert.throws(() => checkArt(artwork), /size/)
  importArt(source, artwork)
  assert.ok(packArt(artwork).equals(data))
  importArt(join(folder, 'absent'), artwork, true)
})

test('damaged inputs and blocked destinations fail before replacing any files', t => {
  const folder = scratch(t)
  const pack = join(folder, ART_PACK.path)
  const artwork = join(folder, 'public')
  const first = join(artwork, ART[0].path)
  const data = packArt(source)
  assert.throws(() => importArt(pack, artwork, true), /Missing artwork/)
  assert.throws(() => checkPack(data.subarray(0, -1)), /mismatch/)
  assert.throws(() => checkPack(Buffer.concat([data, Buffer.alloc(1)])), /mismatch/)
  data[data.length - 1] ^= 1
  writeFileSync(pack, data)
  assert.throws(() => importArt(pack, artwork), /mismatch/)
  assert.ok(!existsSync(artwork))
  mkdirSync(join(artwork, 'village'), { recursive: true })
  writeFileSync(join(artwork, 'village', 'rooms'), 'occupied')
  assert.throws(() => importArt(source, artwork), /directory/)
  assert.ok(!existsSync(first))
})

test('independent recipe groups reconstruct the same release pack', t => {
  const folder = scratch(t)
  assert.throws(() => installBake(source, folder, 'unknown'), /Unknown artwork group/)
  for (const group of ['cpu', 'rooms', 'sky']) installBake(source, folder, group)
  assert.ok(packArt(folder).equals(packArt(source)))
  const final = join(folder, ART.at(-1).path)
  const changed = readFileSync(final)
  changed[0] ^= 1
  writeFileSync(final, changed)
  const output = join(folder, 'candidate')
  assert.throws(() => installBake(folder, output, 'all'), /mismatch/)
  assert.throws(() => importArt(folder, output), /mismatch/)
  assert.ok(!existsSync(output))
})
