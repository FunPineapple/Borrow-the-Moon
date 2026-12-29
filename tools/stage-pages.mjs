// Prepare a static Cloudflare Pages root from dist/. No deployment or uploads.
// node tools/stage-pages.mjs [target-folder] [--about=folder] [--landing-first] [--check]
import assert from 'node:assert/strict'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { snapshot } from './qa-snapshot.mjs'
import { introductionFile, stageIntroduction } from './pages-intro.mjs'
import { DOWNLOADS } from './downloads.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const { values, positionals } = parseArgs({
  options: { about: { type: 'string' }, 'landing-first': { type: 'boolean' }, check: { type: 'boolean' } },
  allowPositionals: true,
})
assert(positionals.length <= 1, 'Expected a single output directory')
const dist = join(root, 'dist')
const output = positionals.length ? resolve(positionals[0]) : join(root, 'dist-pages')
const about = values.about && resolve(values.about)
const landingFirst = values['landing-first']
assert(!landingFirst || about, 'Provide --about with --landing-first')
const gameRoot = landingFirst ? 'play/' : ''
const introRoot = landingFirst ? '' : 'about/'
for (const source of [dist, about].filter(Boolean)) {
  assert(output !== source && !output.startsWith(source + sep), 'Keep the output outside its sources')
}

// The site is small. Take a snapshot of every input before touching the target,
// including hashed file names, both map tiers and the license notices.
function collect(folder, accept, prefix = '', files = new Map()) {
  assert(lstatSync(folder).isDirectory(), 'Expected a directory without links')
  for (const item of readdirSync(folder, { withFileTypes: true })) {
    const name = prefix + item.name
    const path = join(folder, item.name)
    assert(/^[\w-][\w.-]*$/.test(item.name) && name.split('/').length <= 5, 'Unexpected site path ' + name)
    if (item.isDirectory()) collect(path, accept, name + '/', files)
    else {
      assert(item.isFile() && accept(name), 'Unexpected site file ' + name)
      const stat = lstatSync(path)
      assert(stat.isFile() && stat.size < 25 * 1024 ** 2 && files.size < 200, 'Unexpected input size')
      files.set(name, readFileSync(path))
    }
  }
  return files
}

const hashed = /^assets\/[\w-]+-[\w-]{8}\.(?:js|css)$/
const game = collect(dist, name => hashed.test(name) || DOWNLOADS.includes(name) ||
  /^(?:index\.html|THIRD-PARTY-LICENSES\.md|sky\/NOTICE\.txt|(?:sky|quayhouse|village)\/[\w./-]+\.(?:bin|webp))$/.test(name))
for (const file of ['index.html', 'THIRD-PARTY-LICENSES.md', 'sky/NOTICE.txt', ...DOWNLOADS]) {
  assert(game.has(file), 'Missing ' + file)
}
const pages = new Map()
for (const [name, data] of game) pages.set(gameRoot + name, data)
if (about) {
  const extra = stageIntroduction(collect(about, introductionFile), landingFirst)
  for (const [name, data] of extra) pages.set(introRoot + name, data)
}

// Cache only URLs present in this release. A missing script must get a real
// 404 and must never inherit an immutable header from an /assets/* rule.
const rules = [...game.keys()].filter(name => hashed.test(name)).sort()
assert(rules.some(k => k.endsWith('.js')) && rules.length <= 100, 'Check generated asset names')
pages.set('_headers', Buffer.from(rules.map(name =>
  '/' + gameRoot + name + '\n  Cache-Control: public, max-age=31536000, immutable\n').join('\n')))
pages.set('404.html', Buffer.from(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#131d38">
<title>Page not found · Borrow the Moon</title>
<style>
  body{min-height:100vh;margin:0;display:grid;place-items:center;text-align:center;background:#131d38;color:#fff0d2;font:1.12rem/1.6 system-ui}
  main{padding:2rem}main::before{content:"";display:block;width:4rem;height:4rem;margin:auto;border-radius:50%;background:#ffe5af;box-shadow:0 0 4rem #efb37666}
  h1{font:normal clamp(2rem,8vw,4rem)/1.1 Georgia,serif}a{display:inline-block;padding:.75rem;color:#ffdb98;text-underline-offset:.25em}
</style>
<main><h1>Page not found</h1><a href="/">Return to Borrow the Moon</a></main>
</html>
`))

// Repeated use on an identical tree verifies it. A changed release needs a
// fresh directory, so stale hashed chunks cannot end up in the archive.
if (!values.check && !existsSync(output)) {
  mkdirSync(output)
  for (const [name, data] of pages) {
    const path = join(output, name)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, data, { flag: 'wx' })
  }
}
const actual = collect(output, name => pages.has(name))
assert(actual.size === pages.size, 'Incomplete site. Choose a fresh directory.')
for (const [name, data] of pages) {
  assert(data.equals(actual.get(name)), 'Site differs at ' + name + '. Choose a fresh directory.')
}
const receipt = snapshot(actual)
console.log(JSON.stringify({
  siteSha256: snapshot(game).treeSha256, treeSha256: receipt.treeSha256,
  files: Object.keys(receipt.build).sort().map(path => ({
    path, bytes: receipt.build[path].raw, sha256: receipt.build[path].hash,
  })),
}, null, 2))
