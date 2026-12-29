import test from 'node:test'
import assert from 'node:assert/strict'
import { embeddedFile } from './source'

test('notices keep literal markup, Unicode and the final newline as plain text', async () => {
  const notice = 'Copyright © 2026\n<author> & contributors\n'
  const file = embeddedFile('credits', id => {
    assert.equal(id, 'credits')
    return notice
  }, () => assert.fail('Unexpected art assembly'))
  assert.equal(file.type, 'text/plain;charset=utf-8')
  assert.equal(await file.text(), notice)
})

test('a wrapped source payload round-trips all byte values without reading art', async () => {
  const bytes = Buffer.from(Array.from({length:256}, (_,i) => i))
  const file = embeddedFile('source', id => {
    assert.equal(id, 'source-zip')
    return bytes.toString('base64').replace(/.{64}/g, '$&\n')
  }, () => assert.fail('Unexpected art assembly'))
  assert.equal(file.type, 'application/zip')
  assert.ok(bytes.equals(Buffer.from(await file.arrayBuffer())))
})

test('art is assembled once on request without reading the source archive', () => {
  let builds = 0
  const art = new Blob(['pack'])
  const file = embeddedFile('art', () => assert.fail('Unexpected script read'), () => {
    builds++
    return art
  })
  assert.equal(file, art)
  assert.equal(builds, 1)
})

test('incomplete standalone files cannot silently offer empty downloads', () => {
  assert.throws(() => embeddedFile('credits', () => '  '))
  assert.throws(() => embeddedFile('source', () => 'invalid!'))
  assert.throws(() => embeddedFile('art', () => ''))
  assert.throws(() => embeddedFile('art', () => '', () => new Blob()))
})
