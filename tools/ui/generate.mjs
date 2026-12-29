// Read-only. From the game root after npm ci, print or check CSS declarations.
// The PNG codec comes with Playwright. For byte-for-byte reproduction use
// the version installed from the project lockfile by npm ci.
// node tools/ui/generate.mjs [--verify] [stem] [header] [panel]
// No selection means all three. Selecting panel includes its header.
// Selecting header without panel expects the original CSS panel gradient.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { PNG } = createRequire(import.meta.url)('playwright-core/lib/utilsBundle')
const args = process.argv.slice(2)
const verify = args[0] === '--verify'
if (verify) args.shift()
const names = ['stem', 'header', 'panel']
if (args.some(s => !names.includes(s))) throw Error('Use [--verify] [stem] [header] [panel]')
const selected = new Set(args.length ? args : names)
if (selected.has('panel')) selected.add('header')

function png(width, height, sample, filterType = -1) {
  const p = new PNG({width, height})
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    p.data.set(sample((x+.5)/width, (y+.5)/height, x), 4*(y*width+x))
  }
  const bytes = PNG.sync.write(p, {deflateLevel:9, deflateStrategy:0, filterType})
  if (!PNG.sync.read(bytes).data.equals(p.data)) throw Error('PNG round trip failed')
  return 'data:image/png;base64,' + bytes.toString('base64')
}

function stem(across) {
  // Three samples per CSS pixel. Subtract the fallback alpha of 12/255.
  const image = png(across ? 96 : 1, across ? 1 : 81, (_,v,x) => {
    const t = across ? (95.5-x)/96 : v
    const source = (255*(1-t)+92*t-12)/243
    return [255,224,172,Math.round(255*source)]
  }, across ? 1 : 2)
  return 'background:#ffe0ac0c url("'+image+'") center/100% 100% no-repeat'
}

function panel(weight) {
  // Sample the 155 degree ramp through 68%. The horizontal contribution is
  // W*tan(25 degrees)/(H+W*tan(25 degrees)) at a representative panel size.
  const data = png(40,32,(u,v) => {
    const t = Math.min(1,(u*weight+v*(1-weight))/.68)
    const first = 239*(1-t), last = 250*t, target = first+last
    // Solve source-over on the fallback #142136cc in premultiplied units.
    const alpha = (target-204)/(1-204/255)
    const mix = (a,b) => Math.round((a*first+b*last-b*(target-alpha))/alpha)
    return [mix(43,20),mix(48,33),mix(74,54),Math.round(alpha)]
  })
  // The local SVG clips the repeated tile at its edges. Keep the XML
  // namespace literal so the static asset audit can identify it.
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 32' preserveAspectRatio='none'>"+
    "<image width='40' height='32' preserveAspectRatio='none' href='"+data+"'/></svg>"
  return 'url("data:image/svg+xml,'+encodeURI(svg)+'")'
}

// Only inspect the requested source rules, including their media context.
function rules(name) {
  const file = new URL('../../src/interaction/'+name+'.css', import.meta.url)
  const css = readFileSync(file,'utf8').replace(/\/\*[\s\S]*?\*\//g,'')
  const stack = [], list = []
  for (const [,text,brace] of css.matchAll(/([^{}]*)([{}])/g)) {
    if (brace === '{') stack.push(text.trim().replace(/\s+/g,' '))
    else {
      if (text.trim()) list.push([stack.join(' | '),';'+text.replace(/\s+/g,'')+';'])
      stack.pop()
    }
  }
  return list
}
function emit(sheet, selector, declarations, media = '') {
  const block = selector+' { '+declarations+'; }'
  if (!verify) return console.log(media ? media+' { '+block+' }' : block)
  const key = media ? media+' | '+selector : selector
  const matches = sheet.filter(([path]) => path === key)
  if (matches.length !== 1 || !matches[0][1].includes(';'+declarations.replace(/\s+/g,'')+';'))
    throw Error('Unexpected CSS in '+key)
}
if (selected.has('stem')) {
  const guide = verify && rules('guide')
  emit(guide,'.guide-gate::after',stem(false))
  emit(guide,'.guide-gate[data-side=right]::after',stem(true))
}
if (selected.has('header')) {
  const help = verify && rules('help')
  const root = '.guide .tide-help'
  // A texel center falls at 90%. Keep the backing slightly translucent.
  const strip = png(1,205,(_,v) => [41,47,73,Math.round(255*Math.min(1,(1-v)/.1))])
  emit(help,root+' header','background: url("'+strip+'") center / 100% 100% no-repeat')
  emit(help,root+' header::before',"content: ''; position: absolute; inset: 2px 12px 10%; z-index: -1; "+
    'pointer-events: none; background: #292f49fe')
  if (selected.has('panel')) {
    emit(help,root,'background: #142136cc '+panel(.393)+' 0 0 / 100% 100%')
    emit(help,root,'background-image: '+panel(.23),'@media (max-width: 545px) and (orientation: portrait)')
    emit(help,root,'background-image: '+panel(.47),'@media(min-width: 546px) and (max-height: 430px)')
  } else if (verify) {
    emit(help,root,'background: linear-gradient(155deg, #2b304aef, #142136fa 68%)')
    if (help.some(([,body]) => body.includes('data:image/svg+xml'))) throw Error('Unexpected panel image')
  }
}
if (verify) console.log('Verified '+names.filter(s => selected.has(s)).join(', ')+'.')
