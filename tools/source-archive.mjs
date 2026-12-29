// node tools/source-archive.mjs [--check] [Borrow-the-Moon-source.zip]
// The same inputs drive the web download and the self-contained document.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { zipSync } from 'fflate'

const project = fileURLToPath(new URL('../', import.meta.url))
const inventory = 'tools/source-files.json'
const digest = data => createHash('sha256').update(data).digest('hex')
const roots = [
  '.gitattributes', '.gitignore', 'LICENSE', 'NOTICE', 'README.md', 'DEPENDENCIES.md',
  'THIRD-PARTY-NOTICES.md', 'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts',
]
const required = [
  ...roots, inventory, '.github/workflows/check.yml', 'src/main.ts', 'tools/source-archive.mjs', 'tools/rooms/assets.json',
  'public/sky/lunar.bin', 'public/sky/lunar-low.bin', 'public/sky/NOTICE.txt', 'upstream/README.md',
]
const sources = /^(?:src|tests|docs|tools)\/.*\.(?:[cm]?[jt]sx?|py|json|md|css|svg|html|txt|glsl|sh)$/
const ignores = new Set(['.git', 'node_modules', 'private', 'dist', 'dist-pages', '__pycache__',
  'room-output', 'room-eaves', 'room-packed'])

// These editable upstream files are absent from the packages or need their
// own notice. See upstream/README.md for their origins and the update steps.
const supplied = {
  'three/LICENSE': 'bfe119ea4fd413f5f7ca3fcd63adb0c4a073ed39daa2fe7d3e6b769e21272601',
  'three/utils/build/rollup.config.js': '649fde2f588655b5ffc6fd3e4583406068dc4b389891ac89a0ea843105ca5639',
  'vite/LICENSE': '692057af3d664cbb79ac38293eb50aa3c4987f8182e2a440136e59e08f1b4a54',
  'vite/packages/vite/src/node/plugins/importAnalysisBuild.ts': '3339d6765a46b9c6093e5bb3ac6955dfbdf775a8799054a1b756211fb9161d5b',
  'vite/packages/vite/src/node/plugins/modulePreloadPolyfill.ts': '5b5e7909c0ca30f239ce1c3f35d21706d6e2508a3c1e1f4a5a364b7932be4836',
  'vite/packages/vite/src/node/plugins/worker.ts': '30c3cc7f7fae92aae324a47374f6d6666ed8d9cbe939ebb74ef2c207b720677a',
}
const installedTree = 'b27693773e1f62bc05afe89737224193e85cb67a25028b7b44b0b6a0af6127db'
const packages = {
  three: ['0.180.0', 'sha512-o+qycAMZrh+TsE01GqWUxUIKR1AL0S8pq7zDkYOQw8GqfX8b8VoCKYUoHbhiX5j+7hr8XsuHDVU6+gkQJQKg9w=='],
  vite: ['7.3.8', 'sha512-3tTi78MAKhVk9h+YZVXMQ8POmneJuE97QUPAWtJghHzhH7BAyiqQOC2KZh1DWOsu/USB2cRXhznPByaabvYXfw=='],
  fflate: ['0.8.4', 'sha512-31zLjOeUJqsPvFbeH42HtJbWsD1yuoqmx8qkBr34rC7FbWbN8R8wdFydoXLcT2zM+LjOdXZxUQ6e7lcub5vuoQ=='],
}

function portable(name) {
  assert(/^[\w-][\w.-]*$/.test(name) && !name.endsWith('.') && !ignores.has(name.toLowerCase()) &&
    !/^(?:aux|con|prn|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name), 'Invalid source name ' + name)
}

function archive(root) {
  const base = resolve(root)
  assert(!relative(base, realpathSync.native(base)), 'Use a project directory without links')
  const checked = new Set()
  function folder(dir) {
    const path = join(base, dir)
    if (!checked.has(dir)) {
      const parent = dir.lastIndexOf('/')
      if (parent !== -1) folder(dir.slice(0, parent))
      assert(lstatSync(path).isDirectory(), 'Expected a directory without links at ' + dir)
      checked.add(dir)
    }
    return path
  }
  function read(name) {
    const i = name.lastIndexOf('/')
    const path = join(folder(i < 0 ? '' : name.slice(0, i)), name.slice(i + 1))
    const info = lstatSync(path)
    assert(info.isFile() && info.nlink === 1 && info.size < 25 * 1024 ** 2, 'Unexpected source file ' + name)
    return readFileSync(path)
  }
  function walk(dir, inspect) {
    for (const entry of readdirSync(folder(dir), { withFileTypes: true })) {
      const name = dir + '/' + entry.name
      if (entry.name.startsWith('.') || ignores.has(entry.name.toLowerCase())) continue
      portable(entry.name)
      if (entry.isDirectory()) walk(name, inspect)
      else {
        assert(entry.isFile(), 'Unexpected link or special file ' + name)
        inspect(name)
      }
    }
  }

  // Only listed project files enter the archive. A new script or document
  // must also appear here, so a stale file list cannot silently drop it.
  const listing = read(inventory)
  const names = new Set()
  const folded = new Set()
  for (const [dir, files] of Object.entries(JSON.parse(listing))) {
    assert(Array.isArray(files) && files.length, 'Invalid inventory directory ' + dir)
    for (const file of files) {
      assert(typeof file === 'string' && !file.includes('/'), 'Expected a basename')
      const name = dir ? dir + '/' + file : file
      const special = required.includes(name) || name === 'CONTRIBUTING.md'
      if (!special) {
        name.split('/').forEach(portable)
        assert(sources.test(name) || /^docs\/licenses\/[\w-]+\/(?:LICENSE|NOTICE)$/.test(name) ||
          (name.startsWith('upstream/') && Object.hasOwn(supplied, name.slice(9))), 'Not source ' + name)
      }
      assert(!folded.has(name.toLowerCase()), 'Duplicate source path ' + name)
      folded.add(name.toLowerCase())
      names.add(name)
    }
  }
  for (const name of required) assert(names.has(name), 'Missing source entry ' + name)
  function listed(name) {
    assert(names.has(name), 'Add ' + name + ' to ' + inventory + ' or move it outside the source tree')
  }
  for (const dir of ['src', 'tests', 'tools', 'docs', '.github/workflows']) walk(dir, name => {
    if (!/\.(?:log|bak|tmp|pyc|pyo)$/i.test(name)) listed(name)
  })
  const input = /^[^.].*\.(?:[cm]?[jt]sx?|py|css|sh|md|json|glsl|wgsl)$/i
  for (const name of readdirSync(base)) if (input.test(name)) listed(name)
  walk('public', name => {
    if (input.test(name) || /\.html?$/i.test(name)) listed(name)
  })
  const files = new Map()
  for (const name of names) files.set(name, name === inventory ? listing : read(name))
  for (const [name, hash] of Object.entries(supplied)) {
    const file = 'upstream/' + name
    assert(files.has(file) && digest(files.get(file)) === hash, 'Check the upstream file ' + file)
  }

  // Never reuse library copies left over from extracting an older release.
  const lock = JSON.parse(files.get('package-lock.json')).packages
  const pkg = JSON.parse(files.get('package.json'))
  assert(pkg.devDependencies?.fflate, 'Declare the archive writer as a direct development dependency')
  assert.deepEqual(pkg.dependencies, lock[''].dependencies, 'Refresh the dependency lock')
  assert.deepEqual(pkg.devDependencies, lock[''].devDependencies, 'Refresh the development dependency lock')
  for (const [name, [version, integrity]] of Object.entries(packages)) {
    const key = 'node_modules/' + name
    const info = JSON.parse(read(key + '/package.json'))
    assert(lock[key]?.version === version && lock[key].integrity === integrity &&
      info.name === name && info.version === version, 'Check lock and installation for ' + name)
  }
  const bundled = [
    'three/package.json', 'three/build/three.core.js', 'three/build/three.module.js', 'vite/package.json',
    'three/examples/jsm/postprocessing/Pass.js', 'three/examples/jsm/geometries/RoundedBoxGeometry.js',
    'three/examples/jsm/utils/BufferGeometryUtils.js',
  ]
  // Exactly the 383 modules reachable from r180's WebGL module and core.
  // Keep unrelated WebGPU and shading-language sources out of this download.
  const webgl = ['', 'animation', 'animation/tracks', 'audio', 'cameras', 'core', 'extras',
    'extras/core', 'extras/curves', 'extras/lib', 'geometries', 'helpers', 'lights', 'loaders',
    'materials', 'math', 'math/interpolants', 'objects', 'renderers', 'renderers/shaders',
    'renderers/shaders/ShaderChunk', 'renderers/shaders/ShaderLib', 'renderers/webgl',
    'renderers/webxr', 'scenes', 'textures']
  for (const dir of webgl) {
    const path = dir ? 'three/src/' + dir : 'three/src'
    for (const name of readdirSync(folder('node_modules/' + path))) {
      if (!name.endsWith('.js') || /^(?:Three\.(?:TSL|WebGPU)|ClippingGroup\.)/.test(name)) continue
      portable(name)
      bundled.push(path + '/' + name)
    }
  }
  const tree = createHash('sha256')
  for (const name of bundled.sort()) {
    const key = 'upstream/' + name
    const data = read('node_modules/' + name)
    files.set(key, data)
    tree.update(key).update('\0').update(digest(data), 'hex')
  }
  assert(tree.digest('hex') === installedTree, 'Installed library source differs from the reviewed versions')

  // fflate writes local calendar fields. Use fixed components in every zone.
  const ordered = [...files.keys()].sort().map(name => [name, files.get(name)])
  const zip = zipSync(Object.fromEntries(ordered), {
    level: 9, mtime: new Date(2000, 0, 1, 12), os: 3, attrs: 0o100644 * 65536,
  })
  return { bytes: Buffer.from(zip.buffer, zip.byteOffset, zip.byteLength), count: files.size }
}

export function sourceZip(root = project) {
  return archive(root).bytes
}

if (process.argv[1] && existsSync(process.argv[1]) &&
    !relative(realpathSync.native(process.argv[1]), fileURLToPath(import.meta.url))) {
  const { values, positionals } = parseArgs({ options: { check: { type: 'boolean' } }, allowPositionals: true })
  assert(positionals.length <= 1, 'Expected one ZIP filename')
  const output = resolve(positionals[0] ?? join(project, 'Borrow-the-Moon-source.zip'))
  assert(/\.zip$/i.test(output) && !relative(dirname(output), realpathSync.native(dirname(output))),
    'Choose a ZIP in an existing directory without links')
  const { bytes, count } = archive(project)
  if (values.check) {
    const file = lstatSync(output)
    assert(file.isFile() && file.nlink === 1 && file.size === bytes.length && readFileSync(output).equals(bytes),
      'Source ZIP differs from a fresh build')
  } else writeFileSync(output, bytes, { flag: 'wx' })
  console.log(JSON.stringify({ file: basename(output), bytes: bytes.length, sha256: digest(bytes), files: count }))
}
