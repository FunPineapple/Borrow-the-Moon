// npm run build && node tools/audit.mjs [--brotli] > private/manifest.json
// --fresh compares two in-memory source builds instead of checking dist.
// --self-test exercises the static leak checks without running a build.
import { strict as assert } from 'node:assert'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, constants, gunzipSync, gzipSync } from 'node:zlib'
import { tsImport } from 'tsx/esm/api'
import { build, version } from 'vite'
import { ART_FILE, DOWNLOADS, LICENSES, SOURCE, notices } from './downloads.mjs'
import { checkPack } from './artwork.mjs'

const { headerSize, restoreMap } = await tsImport('../src/mapPacking.ts', import.meta.url)
const root = fileURLToPath(new URL('../', import.meta.url))
const options = new Set(process.argv.slice(2))
for (const flag of options) {
  if (!['--fresh', '--brotli', '--self-test'].includes(flag)) {
    throw new Error('Usage: node tools/audit.mjs [--fresh] [--brotli] [--self-test]')
  }
}

// Check only literal references. Browser QA separately checks live network requests.
function inspect(name, data) {
  if (/(?:^|[\\/])(?:\.|private(?:[\\/]|$)|public(?:[\\/]|$)|node_modules[\\/])|\.(?:map|log|pem|key|bak)$/i.test(name)) {
    throw new Error('Non-release path in distribution')
  }
  if (/\.(?:png|jpe?g|avif|webp|woff2?|ktx2|mp3|ogg|wav|m4a|mp4|webm)$/i.test(name)) return
  // Gzip bytes can resemble drive-letter triples. For dusk, pin both the
  // complete file (including metadata) and the exact texture the game uses.
  // Inspect the unpacked text below, just as for a lamp atlas.
  if (name === 'sky/dusk.bin') {
    const size = 336 * 128 * 4 * 2
    const digest = bytes => createHash('sha256').update(bytes).digest('hex')
    if (digest(data) !== '3a4bc046c6053b3838bcadec78c426e077abe24b8269c49618bca2937c54521a') {
      throw new Error('Unknown dusk atlas file')
    }
    data = gunzipSync(data, { maxOutputLength: size })
    if (data.length !== size || digest(data) !== '997895ddca818a2adc90d60c28be5fb5fd980256c83ac8fd880d299b555b3be9') {
      throw new Error('Unexpected dusk atlas contents')
    }
  }
  // The compressed lamp atlas can coincidentally contain drive-letter triples.
  // Require the exact image layout and scan its uncompressed payload instead.
  if (/^village\/lamps\/(high|low)\.bin$/.test(name)) {
    const side = name.endsWith('high.bin') ? 256 : 128
    const expected = 8 + 6 * 4 * side * side * 2
    if (data[3] !== 0) throw new Error('Unexpected gzip metadata in lamp atlas')
    data = gunzipSync(data, { maxOutputLength: expected })
    if (data.length !== expected || data.readUInt32LE(0) !== 0x32504d4c || data.readUInt32LE(4) !== side) {
      throw new Error('Unexpected lamp depth format')
    }
  }
  const text = data.toString('utf8')
    .replace(/\\(?:u00|x)(2f|3a|5c)|%(2f|3a|5c)/gi, (_, a, b) => String.fromCharCode(parseInt(a || b, 16)))
    .replace(/\\\//g, '/')
  if (/\b[a-z]:[\\/]|file:\/|\/(?:home|users|tmp|var\/folders)\/|(?:^|[\s"'\x60(\\/])(?:private|public|node_modules)[\\/]|\b(?:localhost|127\.0\.0\.1)\b|sourceMappingURL=/i.test(text)) {
    throw new Error(`Local path or source map in ${name}`)
  }
  if (!/\.(?:[cm]?js|html?|css|svg|json|gltf|webmanifest|xml)$/i.test(name)) return
  // SVG, XHTML and XLink namespace identifiers are inert in these positions.
  const src = text.replace(/(?:xmlns(?::xlink)?\s*=|\bcreateElementNS\()\s*["']http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/(?:xhtml|xlink))["']/g, '')
  if (/(?:https?|wss?|ftps?):\/\/|(?:["'\x60]|url\(\s*|=\s*)\/\/[\w.\[]/i.test(src)) {
    throw new Error(`External URL in ${name}`)
  }
  if (/(?:\b(?:src|href|poster)\s*=|\b(?:url|fetch|import|URL|Worker)\s*\()\s*["'\x60]?\/(?![>])/i.test(src)) {
    throw new Error(`Origin-relative resource URL in ${name}`)
  }
}

function diskFiles(folder, prefix = '', files = new Map()) {
  if (!lstatSync(folder).isDirectory()) throw new Error('Expected regular dist directory')
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name)
    const name = prefix + entry.name
    if (entry.isDirectory()) diskFiles(path, name + '/', files)
    else if (entry.isFile()) files.set(name, readFileSync(path))
    else throw new Error('Links and special files are forbidden in dist')
  }
  return files
}

// A shared render pose once pulled the water and companions bundles
// into a cycle. Check the emitted static imports, including shared chunks.
function checkImports(chunks) {
  const edges = new Map(chunks.map(chunk => [chunk.fileName, chunk.imports]))
  const path = [], done = new Set()
  function visit(name) {
    if (done.has(name) || !edges.has(name)) return
    if (path.includes(name)) throw new Error('Circular chunk import: ' + [...path, name].join(' -> '))
    path.push(name)
    for (const target of edges.get(name)) visit(target)
    path.pop()
    done.add(name)
  }
  for (const name of edges.keys()) visit(name)
}

async function freshBuild() {
  // Independent Vite invocation with a unique output and cache scope. Rollup
  // keeps the entire temporary bundle in memory, so dist remains untouched.
  const temp = join(tmpdir(), 'moon-audit-' + randomUUID())
  const result = await build({
    root, logLevel: 'error', configLoader: 'runner', cacheDir: join(temp, 'cache'),
    build: { outDir: join(temp, 'bundle'), write: false, emptyOutDir: false },
  })
  // Vite normally copies public/ outside Rollup's output stage.
  const assets = join(root, 'public')
  const files = existsSync(assets) ? diskFiles(assets) : new Map()
  for (const output of [result].flat()) {
    checkImports(output.output.filter(item => item.type === 'chunk'))
    for (const item of output.output) {
      files.set(item.fileName, Buffer.from(item.type === 'chunk' ? item.code : item.source))
    }
  }
  return files
}

function check(files) {
  for (const name of DOWNLOADS) assert(files.has(name), 'Missing ' + name)
  checkPack(files.get(ART_FILE))
  // The exact ZIP, including source references and docs, must match the
  // fresh build below. It is a download, never a runtime resource.
  assert(files.get(SOURCE).readUInt32LE(0) === 0x04034b50, 'Invalid source archive')
  assert(files.get(LICENSES).toString() === notices(root, files.get('THIRD-PARTY-LICENSES.md').toString()),
    'Incomplete notices')
  for (const [name, data] of files) {
    if (name === SOURCE || name === ART_FILE) continue
    if (!/^(?:sky\/lunar(?:-low)?|village\/ambient\/(?:low|high))\.pack\.bin$/.test(name)) {
      inspect(name, data)
      continue
    }
    // Inspect the original in the normal pass. Verify its exact alternate
    // representation with the browser decoder, excluding gzip metadata.
    const original = files.get(name.replace('.pack.bin', '.bin'))
    if (!original || data[3] !== 0) throw new Error('Unexpected packed data in ' + name)
    const bytes = gunzipSync(data, { maxOutputLength: original.length + headerSize })
    const raw = restoreMap(bytes, name.startsWith('sky/') ? 'lunar' : 'ambient', name.endsWith('low.pack.bin'))
    if (!original.equals(raw)) throw new Error('Packed copy differs from ' + name)
  }
  for (const entry of ['index.html', 'THIRD-PARTY-LICENSES.md']) {
    if (!files.has(entry)) throw new Error('Missing ' + entry)
  }
  const upstreamLicenses = files.get('THIRD-PARTY-LICENSES.md').toString()
  for (const author of ['three.js authors', 'VoidZero Inc. and Vite contributors']) {
    if (!upstreamLicenses.includes(author)) throw new Error('Missing credit for ' + author)
  }
  for (const [, url] of files.get('index.html').toString().matchAll(/(?:href|src)=["']([^"']+)["']/gi)) {
    if (/^(?:data:|#)/i.test(url)) continue
    if (!files.has(url.split(/[?#]/)[0].replace(/^\.\//, ''))) throw new Error('Unresolved asset in index.html')
  }
}

function manifest(files) {
  const totals = {}
  const entries = [...files.keys()].sort().map(path => {
    const data = files.get(path)
    const sizes = { bytes: data.length, gzipBytes: gzipSync(data, { level: 9 }).length }
    if (options.has('--brotli')) {
      sizes.brotliBytes = brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length
    }
    for (const [key, size] of Object.entries(sizes)) totals[key] = (totals[key] || 0) + size
    return { path, sha256: createHash('sha256').update(data).digest('hex'), ...sizes }
  })
  return {
    source: options.has('--fresh') ? 'in-memory' : 'dist', node: process.version, vite: version,
    gzipLevel: 9, ...(options.has('--brotli') && { brotliQuality: 11 }), totals, files: entries,
  }
}

if (options.has('--self-test')) {
  const chunk = (fileName, ...imports) => ({ fileName, imports })
  checkImports([chunk('app', 'water', 'boats'), chunk('water', 'motion'), chunk('boats', 'motion'), chunk('motion')])
  assert.throws(() => checkImports([chunk('app', 'water'), chunk('water', 'companions'), chunk('companions', 'water')]),
    /Circular chunk import/)
  for (const text of ['fetch("https://example.invalid")', 'url(//cdn.invalid)', 'file:///x', 'private/log.md',
    'public/file', 'src="/asset.js"', 'C:\\dev\\game', '/home/test', 'https%3a%2f%2fx', 'fetch("http://www.w3.org/2000/svg")']) {
    assert.throws(() => inspect('test.js', text))
  }
  for (const name of ['assets/.env', 'dist/private/log.txt', 'public/a.png', 'a.js.map']) {
    assert.throws(() => inspect(name, ''))
  }
  inspect('test.js', 'document.createElementNS("http://www.w3.org/2000/svg","svg"); fetch("./assets/file")')
  assert.throws(() => inspect('village/lamps/high.bin', gzipSync('Not an atlas')))
  const sample = Buffer.alloc(8 + 6 * 4 * 128 * 128 * 2)
  sample.writeUInt32LE(0x32504d4c,0)
  sample.writeUInt32LE(128,4)
  inspect('village/lamps/low.bin', gzipSync(sample))
  sample.write('file:///developer',12)
  assert.throws(() => inspect('village/lamps/low.bin', gzipSync(sample)))
  const dusk = readFileSync(join(root, 'public/sky/dusk.bin'))
  inspect('sky/dusk.bin', dusk)
  const suspectDusk = Buffer.from(dusk)
  suspectDusk[4] ^= 1
  assert.throws(() => inspect('sky/dusk.bin', suspectDusk), /Unknown dusk atlas file/)
  assert.throws(() => inspect('sky/dusk.bin', gzipSync('file:///developer')), /Unknown dusk atlas file/)
  console.log('18 forbidden samples rejected and valid local samples accepted')
} else {
  const first = options.has('--fresh') ? await freshBuild() : diskFiles(join(root, 'dist'))
  check(first)
  const second = await freshBuild()
  check(second)
  const changed = [...new Set([...first.keys(), ...second.keys()])].filter(path => !second.has(path) || !first.get(path)?.equals(second.get(path)))
  const report = { ...manifest(first), reproducible: !changed.length, changed: changed.sort() }
  console.log(JSON.stringify(report, null, 2))
  if (changed.length) {
    console.error('Builds differ. Freeze edits and run npm run build before auditing dist.')
    process.exitCode = 1
  }
}
