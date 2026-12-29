// Compare one or more browser reports with the reproducible distribution audit.
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { crossings, treeHash, validatePlan } from './qa-snapshot.mjs'
import { verifyHomecoming } from './playtest.mjs'

const release = [
  'live:chrome', 'live:phone', 'live:keyboard', 'live:firefox', 'live:background', 'recovery',
  'fixed:firefox', 'fixed:edge', 'fixed:webkit', 'fixed:still', 'fixed:classic',
  'fixed:adverse', 'fixed:touch', 'fixed:sizes', 'fixed:framing', 'fixed:links',
]
function load(path) {
  const stat = statSync(path)
  assert(stat.isFile() && stat.size <= 4 * 1024 * 1024, 'Expected a small JSON report')
  return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
}

function verify(argv) {
  const { values, positionals: [audit, ...reports] } = parseArgs({ args: argv, allowPositionals: true,
    options: { release: { type: 'boolean' }, expect: { type: 'string' } } })
  assert(!!values.release !== (values.expect !== undefined) && audit && reports.length,
    'Use --release or --expect=live:chrome,fixed:touch followed by distribution.json and QA report(s)')
  const expected = values.release ? release : values.expect.split(',')
  const pending = new Set(expected)
  assert(pending.size === expected.length && !pending.has('') && reports.length <= pending.size,
    'Duplicate, empty or insufficient expected scenario labels')
  const manifest = load(audit)
  assert(manifest.reproducible === true && Array.isArray(manifest.changed) && !manifest.changed.length &&
    Array.isArray(manifest.files), 'Need a reproducible distribution audit')
  const build = Object.create(null)
  for (const { path, sha256, bytes } of manifest.files) {
    assert(typeof path === 'string' && path && !path.includes('\0') && !Object.hasOwn(build, path) &&
      typeof sha256 === 'string' && /^[a-f0-9]{64}$/.test(sha256) &&
      Number.isSafeInteger(bytes) && bytes >= 0, 'Invalid or duplicate distribution entry')
    build[path] = { hash: sha256, raw: bytes }
  }
  assert(build['index.html'], 'Missing audited index.html')
  const treeSha256 = treeHash(build)
  const paths = Object.keys(build)
  let checks = 0, warnings = 0
  for (const file of reports) {
    const r = load(file)
    validatePlan(r)
    assert(r.complete === true && !r.smoke && Array.isArray(r.tests) &&
      r.tests.length === r.requested.length, 'Rejected incomplete or smoke-only QA report')
    assert(Array.isArray(r.files) && r.files.length === paths.length && new Set(r.files).size === paths.length &&
      r.files.every(path => typeof path === 'string' && Object.hasOwn(build, path)) &&
      r.build && Object.keys(r.build).length === paths.length, 'QA file list differs from audit')
    for (const path of paths) {
      assert(r.build[path]?.hash === build[path].hash && r.build[path]?.raw === build[path].raw,
        'QA snapshot differs at ' + path.slice(0, 150))
    }
    assert(r.treeSha256 === treeSha256, 'QA tree digest differs from audit')
    for (const [i, t] of r.tests.entries()) {
      const name = r.requested[i]
      const route = crossings.includes(name)
      const live = name === 'background' || (route && !r.fixed)
      const mode = name === 'recovery' ? 'recovery' : live ? 'real time' : 'fixed simulation ticks'
      const label = name === 'recovery' ? name : (live ? 'live:' : 'fixed:') + name
      assert(t.name === name && t.timing === mode && pending.delete(label), 'Unexpected, duplicate or mistimed ' + label)
      assert(t.pass === true && !Object.hasOwn(t, 'failure') && Array.isArray(t.errors) && !t.errors.length &&
        Array.isArray(t.checks) && t.checks.length > 3 && t.checks.every(c => typeof c === 'string' && c.trim()) &&
        typeof t.version === 'string' && /^\d+(?:\.\d+){0,4}$/.test(t.version), 'Failed or incomplete ' + label)
      if (route) {
        assert(Array.isArray(t.route) && t.route.at(-1)?.name === 'ending', 'Missing ending for ' + label)
        verifyHomecoming(t, (ok, message) => assert(ok, label + ' ' + message))
      }
      assert(Array.isArray(t.warnings) && t.warnings.every(w => name === 'firefox' && typeof w === 'string' &&
        w.includes('execution of microtasks on this page was reordered')), 'Review browser warning in ' + label)
      checks += t.checks.length
      warnings += t.warnings.length
    }
  }
  assert(pending.size === 0, 'Missing scenarios ' + [...pending].join(', ').slice(0, 200))
  console.log(JSON.stringify({ treeSha256, files: paths.length, scenarios: expected.length, checks, warnings }))
}

try {
  verify(process.argv.slice(2))
} catch (error) {
  console.error('QA evidence failed. ' + error.message.slice(0, 260))
  process.exitCode = 1
}
