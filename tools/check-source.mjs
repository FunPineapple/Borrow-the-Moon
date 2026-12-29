// Exercise the checkout on a machine without a browser, Blender or prepared maps.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
process.chdir(root)
const requiresMaps = new Set([
  'src/sky/prefilter.test.ts',
  'src/village/cliffs/practicalStream.test.ts',
  'src/village/roomMapping.test.ts',
  'tests/mapPacking.test.ts',
  'tests/practical.test.ts',
  'tools/artwork.test.mjs',
])
const suites = ['src', 'tests', 'tools'].flatMap(dir =>
  readdirSync(dir, { recursive: true }).map(file => dir + '/' + file.replaceAll('\\', '/'))
).filter(file => /\.(?:test|spec)\.(?:ts|mjs)$/.test(file)).sort()

for (const file of requiresMaps) assert(suites.includes(file), 'Check map suite list for ' + file)
const selected = suites.filter(file => !requiresMaps.has(file))
assert(selected.length > 0, 'Missing tests')
console.log('Running ' + selected.length + ' suites from source. Run npm test with maps for all ' + suites.length + '.')
const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-concurrency=4', ...selected],
  { stdio: 'inherit', windowsHide: true })
if (result.error) throw result.error
process.exitCode = result.status ?? 1
