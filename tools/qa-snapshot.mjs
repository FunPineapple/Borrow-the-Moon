import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

export const crossings = ['chrome', 'edge', 'firefox', 'webkit', 'phone', 'still', 'keyboard']
const scenarios = [...crossings, 'touch', 'sizes', 'recovery', 'classic', 'adverse', 'background', 'links', 'framing']

export function validatePlan({ requested, fixed, smoke }) {
  assert(Array.isArray(requested) && requested.length && requested.every(n => scenarios.includes(n)), 'Missing or unknown QA scenario')
  assert(new Set(requested).size === requested.length, 'Duplicate QA scenario in one run')
  assert(typeof fixed === 'boolean' && typeof smoke === 'boolean', 'Missing QA options')
}

// Sorted UTF-8 path, NUL, binary digest. Include unversioned assets as well as scripts.
export function treeHash(build) {
  const hash = createHash('sha256')
  const paths = Object.keys(build).map(path => Buffer.from(path)).sort(Buffer.compare)
  for (const path of paths) hash.update(path).update('\0').update(build[path.toString()].hash, 'hex')
  return hash.digest('hex')
}

// Match the hash and raw byte fields of the performance harness. Use the buffers
// actually served by this process, even if a build replaces dist during the run.
export function snapshot(files) {
  const build = Object.fromEntries([...files].map(([path, bytes]) => [path, {
    hash: createHash('sha256').update(bytes).digest('hex'), raw: bytes.length,
  }]))
  return { files: [...files.keys()], build, treeSha256: treeHash(build) }
}
