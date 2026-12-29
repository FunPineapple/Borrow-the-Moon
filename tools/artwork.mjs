// Release artwork in pack order. Paths are relative to public/ and dist/.
// Each file is already encoded for the browser. Concatenating the bytes
// keeps the pack small and avoids interpreting filenames from an archive.
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

export const ART = [
  ['quayhouse/blue-pine.webp', 400704, '26c9fb3326f90b80a4dcc87edd712ec4695c47f5936f13777257a49ad4e47386'],
  ['quayhouse/granite.webp', 311926, 'f50b6598bd8e8c9ca44d8d97b402a7f71325da061f9e50481fe5290bbd8ad087'],
  ['sky/dusk.bin', 78875, '3a4bc046c6053b3838bcadec78c426e077abe24b8269c49618bca2937c54521a'],
  ['sky/stratus-low.webp', 253712, '52cc7c1614f8688b4549bb86041e15458b82c5fb1235fc49008ab889a44afa5d'],
  ['sky/stratus.webp', 1079062, '730ec02602cd3e290f99fb0b34347fb017851067c5b138b192fbf2136e8cd307'],
  ['village/ambient/high.bin', 331211, '8baf5d9d632fe5890ef4b2404b256844e55c1feb04a561bf56eb397fced07d1c'],
  ['village/ambient/low.bin', 140286, '388a25a3eaa4f4f2d60a738b88b73c0b2754c34de137a5ab3adb5b5d49edfe95'],
  ['village/lamps/high.bin', 450369, '7cb648334d1100a7a83dfe7c8985dc93498229b16b2633127ca5bb69fba892cf'],
  ['village/lamps/low.bin', 145825, '9d1c01453f7e55111c850b509b3a9760ae1150ed86d1d1dca335c9cdd4b4c561'],
  ['village/rooms/high.webp', 154584, 'c2d41d3c6ad7584f26892e0781f05b0d6915a920137210d9172c2b3a47824d07'],
  ['village/rooms/low.webp', 54678, 'cc46889ecfdfd09e3cd9dff7dd0644dca65a0024dcaae13600339c9b7f62ab95'],
  ['village/saltwork.webp', 331138, 'd8f03b7909472d784c5004f53b7b583e4b9e9027a1b623af3fe48e706f25b563'],
].map(([path, bytes, sha256]) => ({ path, bytes, sha256 }))

export const ART_PACK = {
  path: 'Borrow-the-Moon-art.bin',
  bytes: 3732370,
  sha256: '3532eb036c4a21aec1e72d742c86c918b28e5c98091d024b2fcd185b38ed3d09',
}

// Individual recipes normally work on public/. The batch runner stages
// everything separately so a failed bake leaves the current game playable.
export function artOutput(relative) {
  const folder = process.env.MOON_ART_DIR
  if (folder === undefined) return new URL('../public/' + relative, import.meta.url)
  if (!isAbsolute(folder)) throw Error('MOON_ART_DIR must be an absolute path')
  return new URL(relative, pathToFileURL(folder + sep))
}

function verify(file, data) {
  if (data.length !== file.bytes || createHash('sha256').update(data).digest('hex') !== file.sha256) {
    throw Error('Release artwork mismatch in ' + file.path)
  }
}

function read(file, path) {
  const entry = lstatSync(path)
  if (!entry.isFile() || entry.size !== file.bytes) throw Error('Wrong type or size for ' + file.path)
  const data = readFileSync(path)
  verify(file, data)
  return data
}

export function checkPack(data) {
  verify(ART_PACK, data)
}

export function packArt(folder) {
  const data = Buffer.concat(ART.map(file => read(file, join(folder, file.path))))
  checkPack(data)
  return data
}

export function checkArt(folder) {
  packArt(folder)
}

// Validate every destination before making changes. Never follow a link
// through a generated directory into an unrelated worktree.
function missing(folder) {
  return ART.filter(file => {
    let directory = folder
    const parts = file.path.split('/')
    for (const part of ['', ...parts.slice(0, -1)]) {
      directory = join(directory, part)
      const entry = lstatSync(directory, { throwIfNoEntry: false })
      if (entry && !entry.isDirectory()) throw Error('Expected a directory at ' + directory)
    }
    const target = lstatSync(join(folder, file.path), { throwIfNoEntry: false })
    if (target && !target.isFile()) throw Error('Expected a file at ' + file.path)
    return !target || !target.size
  })
}

export function writeAtomic(path, data) {
  const temporary = path + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(temporary, data, { flag: 'wx' })
    renameSync(temporary, path)
  } finally {
    rmSync(temporary, { force: true })
  }
}

function install(folder, file, data) {
  const path = join(folder, file.path)
  mkdirSync(dirname(path), { recursive: true })
  writeAtomic(path, data)
}

// Select by recipe, never by a path supplied by the caller. Check every
// candidate before replacing even one file.
export function installBake(source, folder, group) {
  const files = ART.filter(file => {
    const recipe = file.path.startsWith('sky/') ? 'sky' :
      file.path.startsWith('village/rooms/') ? 'rooms' : 'cpu'
    return group === 'all' || group === recipe
  })
  if (!files.length) throw Error('Unknown artwork group ' + group)
  missing(folder)
  const data = files.map(file => read(file, join(source, file.path)))
  files.forEach((file, i) => install(folder, file, data[i]))
}

// Import only exact release bytes. A failed source check writes nothing.
export function importArt(source, folder, onlyMissing = false) {
  const files = missing(folder)
  if (onlyMissing && !files.length) return
  const input = lstatSync(source, { throwIfNoEntry: false })
  if (!input) throw Error('Missing artwork. Place ' + ART_PACK.path +
    ' at the project root, run npm run art -- --from PATH or see docs/ART.md to rebuild.')
  const data = input.isDirectory() ? packArt(source) : read(ART_PACK, source)
  let offset = 0
  for (const file of ART) {
    const part = data.subarray(offset, offset + file.bytes)
    offset += file.bytes
    if (!onlyMissing || files.includes(file)) install(folder, file, part)
  }
}
