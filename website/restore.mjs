// Run from the project root. No network access or third-party dependencies.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'

const article = ['highlights.css', 'highlights.js', 'history.css', 'history.js', 'history.json',
  'index.html', 'study.css', 'study.js']
const extras = ['README.md', 'media.json', 'restore.mjs']
const photos = ['gate.jpg', 'harbor.jpg', 'home.jpg', 'portrait.jpg', 'sluice.gif', 'sluice.jpg', 'sluice.mp4']
const exists = path => lstatSync(path, { throwIfNoEntry: false }) !== undefined

export function directory(path, entries) {
  assert(lstatSync(path).isDirectory() && !relative(path, realpathSync.native(path)),
    'Use an ordinary directory without links')
  if (entries) assert.deepEqual(readdirSync(path).sort(), [...entries].sort(), 'Check for missing or extra files')
}

function file(root, name, limit) {
  const path = join(root, name)
  const info = lstatSync(path)
  assert(info.isFile() && info.nlink === 1 && info.size > 0 && info.size <= limit, 'Invalid file ' + name)
  return path
}

export function text(root, name) {
  const bytes = readFileSync(file(root, name, 1024 ** 2))
  const value = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  assert(!/[\r\0]/.test(value) && bytes.equals(Buffer.from(value)), 'Use UTF-8 with LF in ' + name)
  return bytes
}

export function readArticle(root) {
  directory(root)
  return new Map(article.map(name => [name, text(root, name)]))
}

// Derive names independently of the release folder and media.json. No path
// supplied by either source is ever passed to a read or write operation.
function paths(page) {
  const { frames } = JSON.parse(page.get('history.json'))
  assert(Array.isArray(frames) && frames.length >= 38 && frames.length <= 99, 'Check the timeline length')
  // The opening totals are part of the HTML so even a slow or failed
  // catalogue request leaves an accurate overview before playback.
  const { cumulativeTokens, estimateCents } = frames.at(-1)
  assert(Number.isSafeInteger(cumulativeTokens) && Number.isSafeInteger(estimateCents))
  const tokens = cumulativeTokens.toLocaleString('en-US')
  const usd = (estimateCents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
  const html = page.get('index.html').toString()
  assert(html.includes('All ' + frames.length + ' checkpoints') &&
    html.includes('class="grand-units">' + tokens + '<') &&
    html.includes('class="grand-usd">' + usd + ' '), 'Update the opening totals to match history.json')
  const stills = frames.map(({ checkpoint, file }, index) => {
    const path = 'history/' + String(index + 1).padStart(2, '0') + '.webp'
    assert(checkpoint === index + 1 && file === path, 'Check the timeline entry for ' + path)
    return path
  })
  return [...stills, ...photos.map(name => 'media/' + name)]
}

export function media(root, page, compareText = false) {
  const names = paths(page)
  directory(root, [...article, 'history', 'media'])
  directory(join(root, 'history'), names.filter(n => n.startsWith('history/')).map(n => n.slice(8)))
  directory(join(root, 'media'), photos)
  for (const [name, bytes] of page) {
    const path = file(root, name, 1024 ** 2)
    if (compareText) assert(bytes.equals(readFileSync(path)), 'Changed article file ' + name)
  }
  const files = new Map()
  let total = 0
  for (const name of names) {
    const bytes = readFileSync(file(root, name, 25 * 1024 ** 2 - 1))
    total += bytes.length
    assert(total <= 96 * 1024 ** 2, 'Unexpected size for the companion media')
    files.set(name, bytes)
  }
  return files
}

export function inventory(files) {
  return [...files].map(([path, data]) => ({
    path, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex'),
  }))
}

function restore() {
  const { values } = parseArgs({ options: {
    from: { type: 'string' }, check: { type: 'boolean' }, 'check-source': { type: 'boolean' },
  } })
  assert(Object.keys(values).length === 1 && values.from !== '',
    'Use --from PATH/TO/about, --check or --check-source')
  const source = import.meta.dirname
  directory(source, [...article, ...extras])
  for (const name of ['README.md', 'restore.mjs']) text(source, name)
  const page = readArticle(source)
  const expected = JSON.parse(text(source, 'media.json'))
  const names = paths(page)
  assert(Array.isArray(expected) && expected.length === names.length, 'Check the media count')
  for (const [index, row] of expected.entries()) {
    assert.deepEqual(Object.keys(row).sort(), ['bytes', 'path', 'sha256'])
    assert(row.path === names[index] && Number.isSafeInteger(row.bytes) && row.bytes > 0 &&
      row.bytes < 25 * 1024 ** 2 && typeof row.sha256 === 'string' && /^[a-f0-9]{64}$/.test(row.sha256),
    'Check the media entry for ' + names[index])
  }
  if (values['check-source']) return console.log('Checked the article and', names.length, 'media entries.')

  function verified(root, compareText) {
    const files = media(root, page, compareText)
    const actual = inventory(files)
    for (const [index, row] of expected.entries()) {
      assert.deepEqual(actual[index], row, 'Use the matching release for ' + row.path)
    }
    return files
  }
  const cache = join(dirname(source), '.cache')
  const output = join(cache, 'about')
  if (exists(cache)) directory(cache)
  if (values.from) {
    const input = resolve(values.from)
    const destination = relative(input, output)
    assert(isAbsolute(destination) || destination.startsWith('..' + sep), 'Use a separate release folder')
    const files = verified(input, false)
    if (!exists(output)) {
      if (!exists(cache)) mkdirSync(cache)
      directory(cache)
      mkdirSync(output)
      for (const dir of ['history', 'media']) mkdirSync(join(output, dir))
      for (const [name, data] of [...page, ...files]) writeFileSync(join(output, name), data, { flag: 'wx' })
    }
  }
  verified(output, true)
  console.log('Verified .cache/about with', page.size + names.length, 'files.')
}

if (process.argv[1] && !relative(import.meta.filename, realpathSync.native(process.argv[1]))) restore()
