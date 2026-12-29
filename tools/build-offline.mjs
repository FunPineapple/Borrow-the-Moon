// node tools/build-offline.mjs [--check [--receipt]] [output.html]
// Build in memory without replacing existing files. --check compares an
// HTML file with a fresh build. Only --receipt also reads the hosted site.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, normalizePath } from 'vite'
import { treeHash } from './qa-snapshot.mjs'
import { ART, packArt } from './artwork.mjs'
import { notices } from './downloads.mjs'
import { sourceZip } from './source-archive.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const args = process.argv.slice(2)
const check = args[0] === '--check'
if (check) args.shift()
const receipt = check && args[0] === '--receipt'
if (receipt) args.shift()
if (args.length > 1 || (args.length && !/^[^-].*\.html$/i.test(args[0]))) {
  throw new Error('Usage: node tools/build-offline.mjs [--check [--receipt]] [output.html]')
}
const out = args.length ? resolve(args[0]) : join(root, 'Borrow-the-Moon.html')
if (check && !existsSync(out)) throw new Error('Missing offline file. Build it first.')
if (!check && existsSync(out)) throw new Error('Output already exists. Choose another filename or use --check.')

// The project's existing URL expressions cover both graphics tiers. Retain
// their selection and give each loader an embedded URL,
// leaving the browser's fetch, Worker and Three.js APIs untouched.
const paths = new Map([
  ['sky/weather.ts', "'sky/' + name"],
  ['sky/moon.ts', "'sky/'+file"],
  ['sky/prefilter.ts', "'sky/dusk.bin'"],
  ['terrain/quayhouse/surfaces.ts', "'quayhouse/'+filename"],
  ['village/batch.ts', "'village/saltwork.webp'"],
  ['village/roomAtlas.ts', "'village/rooms/'+(low?'low':'high')+'.webp'"],
  ['village/ambient/index.ts', "'village/ambient/'+(low?'low':'high')+'.bin'"],
  ['village/cliffs/practical.ts', "'village/lamps/'+(low?'low':'high')+'.bin'"],
])
const src = normalizePath(join(root, 'src')) + '/'
const converted = new Set()
const worker = 'water/chart-request.ts'
const plugin = {
  name: 'borrow-the-moon-offline',
  enforce: 'pre',
  config(config) {
    const output = config.build.rollupOptions.output
    delete output.manualChunks
    output.inlineDynamicImports = true
  },
  transform(code, id) {
    if (!id.startsWith(src) || !id.endsWith('.ts')) return
    const file = id.slice(src.length)
    if (file === worker) {
      const constructor = "new Worker(new URL('./chart-worker.ts',import.meta.url),{type:'module'})"
      assert(code.includes(constructor), 'Review offline chart worker')
      converted.add(file)
      code = "import ChartWorker from './chart-worker.ts?worker&inline'\n" +
        code.replace(constructor, 'new ChartWorker()')
    }
    assert(!/new\s+Worker\s*\(/.test(code), 'Review worker in ' + file)
    if (!paths.has(file)) {
      assert(!code.includes('BASE_URL'), 'Review asset URL in ' + file)
      return file === worker ? code : undefined
    }
    const key = paths.get(file)
    const prefix = /(?:\(import\.meta\.env\?\.BASE_URL\?\?'\.\/'\)|import\.meta\.env\.BASE_URL)\s*\+\s*/
    const match = code.match(prefix)
    assert(match && code.includes(match[0] + key), 'Review offline asset in ' + file)
    const embedded = code.replace(match[0] + key, "document.getElementById('pack/'+(" + key + ")).textContent")
    assert(!embedded.includes('BASE_URL'), 'Additional URL in ' + file)
    converted.add(file)
    return embedded
  },
}
const result = await build({
  root, publicDir: false, logLevel: 'error', plugins: [plugin],
  build: { write: false, modulePreload: false, cssCodeSplit: false },
})
assert.equal(converted.size, paths.size + 1)
const files = result.output
const entry = files.find(x => x.type === 'chunk' && x.isEntry)
const css = files.find(x => x.fileName.endsWith('.css'))
const page = files.find(x => x.fileName === 'index.html')
const credits = files.find(x => x.fileName === 'THIRD-PARTY-LICENSES.md')
assert(entry && css && page && credits && files.length === 4,
  'Review offline output files ' + files.map(x => x.fileName).join(', '))
assert(!entry.imports.length && !entry.dynamicImports.length && !entry.referencedFiles.length,
  'Additional module or asset required')
assert(!/<\/script\b/i.test(entry.code) && !/<\/style\b/i.test(css.source))

// Hosted pages can preload files. All those bytes are in this document.
// Only drop resource hints. Every real dependency must be accounted for.
const shell = page.source
  .replace(/<link\b[^>]*\srel\s*=\s*["'](?:modulepreload|preload)["'][^>]*>/gi, '')
  .replace(/<script type="module"[^>]* src="([^"]+)"><\/script>/, (_, src) => {
    assert.equal(src, './' + entry.fileName)
    return ''
  })
  .replace(/<link rel="stylesheet"[^>]* href="([^"]+)"[^>]*>/, (_, href) => {
    assert.equal(href, './' + css.fileName)
    return '<style>' + css.source + '</style>'
  })
assert(shell.includes(css.source) && shell.includes('</body>'), 'Missing style or insertion point')
assert(!/<(?:script|base|iframe|object|embed)\b|\bsrcset\s*=|@import\b|\burl\((?!\s*["']?(?:data:|#))/i.test(shell),
  'Review offline HTML or CSS dependency')
// The icon is inline, the SVG refers to local fragments, and the recovery
// link reloads this same document. Do not allow another file reference.
const frame = shell.replace(/<a href=""/g, '<a')
assert(!/\b(?:src|href|poster)\s*=(?!\s*["'](?:data:|#))/i.test(frame), 'External HTML reference')
const js = entry.code.replace(/\bcreateElementNS\(["']http:\/\/www\.w3\.org\/(?:1999\/xhtml|2000\/svg)["']/g, '')
assert(!/(?:https?|wss?|file|ftps?):\/\/|\b(?:fetch|import|URL|Worker)\s*\(\s*["'](?!data:|blob:)/i.test(js),
  'Review literal resource URL in offline module')

const disk = join(root, 'public')
const required = [
  'quayhouse/blue-pine.webp', 'quayhouse/granite.webp',
  'sky/dusk.bin', 'sky/lunar-low.bin', 'sky/lunar.bin', 'sky/stratus-low.webp', 'sky/stratus.webp',
  'village/saltwork.webp', 'village/ambient/high.bin', 'village/ambient/low.bin',
  'village/lamps/high.bin', 'village/lamps/low.bin', 'village/rooms/high.webp', 'village/rooms/low.webp',
].sort()
function regularFiles(dir, prefix = '', files = []) {
  assert(lstatSync(dir).isDirectory(), 'Expected a regular directory')
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const name = prefix + item.name
    if (item.isDirectory()) regularFiles(join(dir, item.name), name + '/', files)
    else {
      assert(item.isFile(), 'Links and special files are not supported: ' + name)
      files.push(name)
    }
  }
  return files
}
const inventory = regularFiles(disk).sort()
assert.deepEqual(inventory, [...required, 'sky/NOTICE.txt'].sort(), 'Review public assets for both quality tiers')
const blocks = required.map(file => {
  const mime = file.endsWith('.bin') ? 'application/octet-stream' : 'image/webp'
  const data = readFileSync(join(disk, file)).toString('base64')
  return `<script type="application/octet-stream" id="pack/${file}">data:${mime};base64,${data}</script>`
})
const notice = notices(root, credits.source)
assert(!/<\/?script\b|<!--/i.test(notice), 'Unexpected script delimiter in notices')
blocks.push('<script type="text/plain" id="credits">' + notice + '</script>')
const zip = sourceZip(root)
blocks.push('<script type="application/octet-stream" id="source-zip">' + zip.toString('base64') + '</script>')
// Keep one copy of each map. Reassemble the pack only on a download gesture.
const packOrder = ART.map(file => file.path)
assert(packOrder.every(name => required.includes(name) && /^[\w./-]+$/.test(name)))
blocks.push(`<script>
globalThis.borrowMoonArtPack = function () {
  const parts = ${JSON.stringify(packOrder)}.map(function (name) {
    const encoded = document.getElementById('pack/' + name).textContent
    const raw = atob(encoded.slice(encoded.indexOf(',') + 1))
    const part = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) part[i] = raw.charCodeAt(i)
    return part
  })
  return new Blob(parts, { type: 'application/octet-stream' })
}
</script>`)
blocks.push('<script type="module">\n' + entry.code + '\n</script>')
const html = shell.replace('</body>', () => blocks.join('\n') + '\n</body>')

// Decode each emitted block and compare it with the unmodified source.
const remaining = new Set(required)
const embedded = new Map()
const packed = /<script type="application\/octet-stream" id="pack\/([^"]+)">data:([^;]+);base64,([A-Za-z0-9+/=]+)<\/script>/g
for (const [, file, mime, data] of html.matchAll(packed)) {
  assert(remaining.delete(file), 'Unexpected or duplicate map ' + file)
  assert.equal(mime, file.endsWith('.webp') ? 'image/webp' : 'application/octet-stream')
  const decoded = Buffer.from(data, 'base64')
  assert(decoded.equals(readFileSync(join(disk, file))), 'Map mismatch in ' + file)
  embedded.set(file, decoded)
}
assert(!remaining.size, 'Missing embedded maps ' + [...remaining].join(', '))
assert(Buffer.concat(packOrder.map(name => embedded.get(name))).equals(packArt(disk)), 'Embedded art pack mismatch')
assert(Buffer.from(html.split('id="source-zip">')[1].split('</script>')[0], 'base64').equals(zip),
  'Embedded source archive mismatch')

// Match the browser QA digest of every site file, including code and notices.
// Run tools/audit.mjs separately to verify dist/ against a fresh site build.
function siteDigest() {
  const dist = join(root, 'dist')
  const files = regularFiles(dist)
  assert(files.includes('index.html'), 'Missing dist/index.html')
  const missing = new Set(required)
  const hashes = Object.create(null)
  for (const file of files) {
    const path = join(dist, file)
    assert(lstatSync(path).nlink === 1, 'Unexpected hard link in dist/' + file)
    const data = readFileSync(path)
    if (missing.delete(file)) {
      assert(data.equals(readFileSync(join(disk, file))), 'Map mismatch in dist/' + file)
    }
    hashes[file] = { hash: createHash('sha256').update(data).digest('hex') }
  }
  assert(!missing.size, 'Missing site maps ' + [...missing].join(', '))
  return treeHash(hashes)
}

const bytes = Buffer.byteLength(html)
const sha256 = createHash('sha256').update(html).digest('hex')
if (check) {
  const info = lstatSync(out)
  assert(info.isFile() && info.size === bytes && readFileSync(out).equals(Buffer.from(html)),
    'Offline file differs from a fresh build')
} else {
  writeFileSync(out, html, { flag: 'wx' })
}
if (receipt) {
  console.log(JSON.stringify({ file: basename(out), bytes, sha256, siteSha256: siteDigest() }))
} else {
  console.log(check ? 'Verified' : 'Embedded', required.length, 'maps in', bytes, 'bytes')
  console.log('SHA-256', sha256)
}
