// The optional static page uses quoted, local paths. Follow the files it
// references so changes to the presentation never pull in stale exports.
import assert from 'node:assert/strict'
import { checkHistory } from './pages-history.mjs'

const repository = 'https://github.com/FunPineapple/Borrow-The-Moon'
const style = /^[\w-]+\.css$/
const script = /^[\w-]+\.js$/
const image = /^(?:media\/[\w-]+\.(?:jpe?g|png|webp|avif|gif)|history\/\d\d\.webp)$/
const movie = /^media\/[\w-]+\.mp4$/
const attr = (tag, key) => new RegExp('\\s' + key + '\\s*=\\s*(["\'])(.*?)\\1', 'i').exec(tag)?.[2]
const local = url => url?.replace(/^\.\//, '')

export function introductionFile(path) {
  return path === 'index.html' || path === 'history.json' ||
    [style, script, image, movie].some(pattern => pattern.test(path))
}

export function stageIntroduction(files, landingFirst) {
  checkIntroduction(files)
  if (!landingFirst) return files
  const routed = new Map(files)
  const html = files.get('index.html').toString().replace(
    /(<a\b[^>]*?\shref\s*=\s*)(["'])\.\.\/\2/gi, '$1$2./play/$2')
  routed.set('index.html', Buffer.from(html))
  checkIntroduction(routed, './play/')
  return routed
}

export function checkIntroduction(files, destination = '../') {
  const used = new Set()
  function need(url, ...types) {
    const file = local(url)
    assert(file && types.some(type => type.test(file)), 'Invalid introduction reference ' + url)
    assert(files.has(file), 'Missing introduction file ' + file)
    used.add(file)
    return file
  }
  const doc = files.get(need('index.html', /^index\.html$/)).toString().replace(/<!--[\s\S]*?-->/g, '')
  assert(!/<base\b/i.test(doc), 'Use paths relative to the introduction')
  let play = false
  for (const [, tag, body] of doc.matchAll(/(<a\b[^>]*>)([\s\S]*?)<\/a>/gi)) {
    const href = attr(tag, 'href')
    const label = attr(tag, 'aria-label') || body.replace(/<[^>]*>/g, ' ').trim()
    if (/^play(?:\s+(?:borrow the moon|again))?$/i.test(label)) {
      assert(href === destination, 'Play must lead to ' + destination)
      play = true
    } else if (href === repository) {
      // The source link opens on request only. Every resource used on
      // the page, including the mark itself, must still be local.
      const rel = new Set((attr(tag, 'rel') || '').toLowerCase().split(/\s+/))
      assert(attr(tag, 'target') === '_blank' && rel.has('noopener') && rel.has('noreferrer') && !rel.has('opener'),
        'Open the repository in a separate tab with noopener and noreferrer')
      assert(/\bgithub\b/i.test(label), 'Give the GitHub link an accessible name')
    } else if (!href?.startsWith('#') && href !== destination) need(href, image, movie)
  }
  assert(play, 'The introduction needs a Play link back to the game')
  for (const [, tag, body] of doc.matchAll(/(<video\b[^>]*>)([\s\S]*?)<\/video>/gi)) {
    if (!attr(tag, 'src') && !attr(tag, 'data-src')) {
      const source = body.match(/<source\b[^>]*>/i)?.[0]
      assert(source, 'Expected a video source')
      need(attr(source, 'src') || attr(source, 'data-src'), movie)
    }
  }
  for (const [tag, type] of doc.matchAll(/<(img|source|video)\b[^>]*>/gi)) {
    const video = type.toLowerCase() === 'video'
    const source = type.toLowerCase() === 'source'
    const paths = [attr(tag, 'src'), attr(tag, 'data-src')].filter(url => url !== undefined)
    const sets = [attr(tag, 'srcset'), attr(tag, 'data-srcset')].filter(url => url !== undefined)
    assert(paths.length || sets.length || video, 'Expected a local media source')
    for (const path of paths) {
      if (source) need(path, image, movie)
      else need(path, video ? movie : image)
    }
    for (const set of sets) for (const part of set.split(',')) need(part.trim().split(/\s+/)[0], image)
    for (const key of ['poster', 'data-poster']) {
      const url = attr(tag, key)
      if (url !== undefined) need(url, image)
    }
  }
  for (const [tag, type] of doc.matchAll(/<(link|script)\b[^>]*>/gi)) {
    const css = type.toLowerCase() === 'link'
    if (css) assert(attr(tag, 'rel') === 'stylesheet', 'Expected a stylesheet')
    const url = attr(tag, css ? 'href' : 'src')
    assert(!used.has(local(url)), 'Duplicate introduction dependency ' + url)
    need(url, css ? style : script)
  }

  function checkCSS(text) {
    const css = text.replace(/\/\*[\s\S]*?\*\//g, '')
    assert(!/@import\b/i.test(css), 'Link stylesheets from the introduction')
    for (const [, url] of css.matchAll(/url\(\s*["']?([^'")\s]+)["']?\s*\)/gi)) {
      if (!url.startsWith('#')) need(url, image)
    }
  }
  for (const [, css] of doc.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) checkCSS(css)

  // Follow literals in linked scripts without executing the page. Variable
  // frame names come from the checked history manifest, never a directory glob.
  for (const name of used) {
    if (style.test(name)) checkCSS(files.get(name).toString())
    if (script.test(name)) {
      const js = files.get(name).toString()
      for (const [, , url] of js.matchAll(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|(["'\x60])((?:\\.|(?!\1)[^\\\r\n])*)\1/g)) {
        if (!url) continue
        if (/^(?:\.\/)?(?:media|history)\//.test(url) && url !== 'history/') need(url, image, movie)
        else if (/^.+\.(?:jpe?g|png|webp|avif|gif|mp4)$/i.test(url)) need(url, image, movie)
        else if (/\.(?:js|json)$/i.test(url)) need(url, script, /^history\.json$/)
      }
    }
    if (name === 'history.json') for (const file of checkHistory(files)) used.add(file)
  }
  for (const name of files.keys()) assert(used.has(name), 'Unreferenced introduction file ' + name)
}
