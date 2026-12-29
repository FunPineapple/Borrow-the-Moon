import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { unzipSync } from 'fflate'
import { ART } from './artwork.mjs'
import { ART_FILE, DOWNLOADS, LICENSES, SOURCE, download } from './downloads.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const read = file => readFileSync(join(root, file))

test('Help offers the license and editable sources on a checkout without baked images', () => {
  assert.deepEqual(DOWNLOADS, ['Borrow-the-Moon-source.zip', 'Borrow-the-Moon-art.bin', 'LICENSES.txt'])
  const credits = download(root, LICENSES)
  for (const name of ['LICENSE', 'NOTICE', 'THIRD-PARTY-NOTICES.md', 'public/sky/NOTICE.txt']) {
    assert(credits.includes(read(name).toString().trimEnd()), 'Missing terms in ' + name)
  }
  assert.throws(() => download(root, '../package.json'), /Unknown download/)
  const files = unzipSync(download(root, SOURCE))
  const inventory = JSON.parse(read('tools/source-files.json'))
  for (const [dir, names] of Object.entries(inventory)) {
    for (const name of names) {
      const path = dir ? dir + '/' + name : name
      assert(files[path] && read(path).equals(files[path]), 'Source mismatch for ' + path)
      delete files[path]
    }
  }
  assert(Object.keys(files).every(name => /^upstream\/(three|vite)\//.test(name)))
  for (const name of ['three/build/three.module.js', 'three/src/renderers/WebGLRenderer.js', 'vite/package.json']) {
    assert(files['upstream/' + name]?.length, 'Missing library source ' + name)
  }
  const listed = new Set(inventory[''] ?? [])
  assert(!listed.has(ART_FILE) && !listed.has(SOURCE))
  for (const { path } of ART) {
    const slash = path.lastIndexOf('/')
    assert(!inventory['public/' + path.slice(0, slash)]?.includes(path.slice(slash + 1)), path)
  }
})
