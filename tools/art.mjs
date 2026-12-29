// The default setup and all pack operations use Node alone. Rendering
// requires the explicit --bake command. See docs/ART.md for prerequisites.
import { spawnSync } from 'node:child_process'
import { lstatSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ART, ART_PACK, checkArt, importArt, installBake, packArt, writeAtomic } from './artwork.mjs'
import { renderRooms } from './rooms/render.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = join(root, 'public')
const pack = join(root, ART_PACK.path)
const usage = 'node tools/art.mjs [--from PATH | --pack | --check | --bake [cpu|sky|rooms]]'

function bake(group) {
  process.chdir(root)
  mkdirSync('.cache', { recursive: true })
  if (!lstatSync('.cache').isDirectory()) throw Error('Expected a local .cache directory')
  const staging = mkdtempSync(join(root, '.cache', 'art-'))
  const env = { ...process.env, MOON_ART_DIR: staging }
  function run(command, args) {
    const result = spawnSync(command, args, { env, stdio: 'inherit', windowsHide: true })
    if (result.error) throw result.error
    if (result.status !== 0) throw Error(command + ' failed (' + (result.signal || result.status) + ')')
  }
  console.log('Rendering ' + group + ' artwork in ' + staging)
  try {
    if (group === 'all' || group === 'cpu') {
      run(process.execPath, ['tools/quayhouse/bake.mjs'])
      run(process.execPath, ['tools/village/bake.mjs'])
      run(process.execPath, ['--import', 'tsx', 'tools/village/lamps/bake.ts'])
      run(process.execPath, ['--import', 'tsx', 'tools/village/ambient/bake.ts'])
    }
    if (group === 'all' || group === 'sky') {
      run(process.execPath, ['tools/sky/stratus.mjs'])
      run(process.execPath, ['tools/sky/bakeDusk.mjs', '--output', join(staging, 'sky', 'dusk.bin')])
    }
    if (group === 'all' || group === 'rooms') renderRooms(staging, run)
    installBake(staging, output, group)
  } catch (error) {
    console.error('Candidate files kept for review in ' + staging)
    throw error
  }
  rmSync(staging, { recursive: true, force: true })
  console.log('Installed matching ' + group + ' artwork.')
}

const [mode, arg, ...extra] = process.argv.slice(2)
try {
  if (extra.length) throw Error(usage)
  if (mode === undefined) {
    // Fill gaps without undoing a local material or lighting experiment.
    importArt(pack, output, true)
  } else if (mode === '--from' && arg) {
    importArt(resolve(arg), output)
    console.log('Installed ' + ART.length + ' verified maps.')
  } else if (mode === '--pack' && arg === undefined) {
    writeAtomic(pack, packArt(output))
    console.log(ART_PACK.path, ART_PACK.bytes, ART_PACK.sha256)
  } else if (mode === '--check' && arg === undefined) {
    checkArt(output)
    console.log('Verified ' + ART.length + ' release maps.')
  } else if (mode === '--bake' && [undefined, 'cpu', 'sky', 'rooms'].includes(arg)) {
    bake(arg ?? 'all')
  } else if (mode === '--help' && arg === undefined) {
    console.log(usage)
  } else {
    throw Error(usage)
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
