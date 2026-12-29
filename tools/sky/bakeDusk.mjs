// Recreate the dusk environment from src/sky/bounce.ts. See dusk.md.
// node tools/sky/bakeDusk.mjs --verify
// node tools/sky/bakeDusk.mjs --output dusk-next.bin
import windowsChromeQA from '../windowsChromeQA.mjs'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { gzipSync, gunzipSync } from 'node:zlib'

const [mode='--verify',out,...extra]=process.argv.slice(2)
if(extra.length || !(mode==='--verify' && out===undefined || mode==='--output' && out))
  throw Error('Use --verify or --output <new file>')
const require=createRequire(import.meta.url)
const { chromium }=require('playwright')
const ts=require('typescript')
const three=dirname(require.resolve('three'))
const digest=data=>createHash('sha256').update(data).digest('hex')
const source=await readFile(new URL('../../src/sky/bounce.ts',import.meta.url),'utf8')
const atlas=new URL('../../public/sky/dusk.bin',import.meta.url)
const recipe=ts.transpileModule(source,{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},
  fileName:'bounce.ts',reportDiagnostics:true,
})
if(recipe.diagnostics?.length)throw Error(ts.flattenDiagnosticMessageText(recipe.diagnostics[0].messageText,'\n'))
// Playwright fulfills these module requests in memory. The browser never
// needs a running development server or any remote dependency.
const origin='http://127.0.0.1:47861'
const files=new Map([
  ['/',{contentType:'text/html',body:'<!doctype html><meta charset=utf-8><link rel="icon" href="data:,">'+
    '<script type="importmap">{"imports":{"three":"/three.module.js"}}</script>'}],
  ['/source.js',{contentType:'text/javascript',body:recipe.outputText}],
])
for(const name of ['three.module.js','three.core.js']) {
  files.set('/'+name,{contentType:'text/javascript',body:await readFile(join(three,name))})
}

async function capture() {
  const T=await import('/three.module.js')
  const {duskBounce}=await import('/source.js')
  if(T.REVISION!=='180'||new Uint8Array(new Uint16Array([1]).buffer)[0]!==1)
    throw Error('Expected Three r180 and little-endian words')
  const w=336,h=128, renderer=new T.WebGLRenderer({antialias:false})
  renderer.setSize(16,16,false)
  const gl=renderer.getContext()
  if(!gl.getExtension('EXT_color_buffer_float'))throw Error('Float readback unavailable')
  const names=gl.getExtension('WEBGL_debug_renderer_info')
  const gpu=names&&gl.getParameter(names.UNMASKED_RENDERER_WEBGL)
  const check=stage=>{
    const error=gl.getError()
    if(error!==gl.NO_ERROR||gl.isContextLost())throw Error(stage+' GL '+error)
  }
  const src=duskBounce()
  if(src.image.width!==128||src.image.height!==64)throw Error('Unexpected source dimensions')
  const generator=new T.PMREMGenerator(renderer)
  renderer.info.autoReset=false
  renderer.info.reset()
  const target=generator.fromEquirectangular(src)
  const draws=renderer.info.render.calls, links=renderer.info.programs.length
  check('filter')
  const tex=target.texture
  if(target.width!==w||target.height!==h||tex.type!==T.HalfFloatType||
    tex.format!==T.RGBAFormat||tex.mapping!==T.CubeUVReflectionMapping||
    tex.colorSpace!==T.LinearSRGBColorSpace||tex.magFilter!==T.LinearFilter||
    tex.minFilter!==T.LinearFilter||tex.generateMipmaps||tex.flipY)
    throw Error('Unexpected PMREM texture descriptor')
  function read(rt) {
    renderer.setRenderTarget(rt)
    const f=new Float32Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.FLOAT,f)
    check('read')
    renderer.setRenderTarget(null)
    const words=new Uint16Array(f.length)
    for(let i=0;i<f.length;i++){
      const v=f[i]
      if(!Number.isFinite(v)||v<0||v>1.02)throw Error('Irradiance out of range at '+i)
      words[i]=T.DataUtils.toHalfFloat(v)
      if(T.DataUtils.fromHalfFloat(words[i])!==v)throw Error('Lossy readback at '+i)
    }
    return words
  }
  const words=read(target)
  if(draws!==15||!words[0]||!words[1]||!words[2])throw Error('Incomplete PMREM, draws '+draws)
  const repeat=generator.fromEquirectangular(src)
  const second=read(repeat)
  for(let i=0;i<words.length;i++)if(words[i]!==second[i])throw Error('Nondeterministic word '+i)
  repeat.dispose()
  const map=new T.DataTexture(words,w,h,T.RGBAFormat,T.HalfFloatType)
  map.mapping=T.CubeUVReflectionMapping
  map.colorSpace=T.LinearSRGBColorSpace
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  // Compare real Standard shaders at different view angles, smooth chrome
  // through broad matte responses. A completely black result is invalid.
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(28,3,.1,24)
  const shape=new T.SphereGeometry(.37,32,20)
  for(let k=0;k<7;k++){
    const mat=new T.MeshStandardMaterial({metalness:k===6?0:1,roughness:[0,.12,.23,.36,.52,.79,1][k]})
    const mesh=new T.Mesh(shape,mat)
    mesh.position.x=(k-3)*.81
    scene.add(mesh)
  }
  const probe=new T.WebGLRenderTarget(288,96)
  const a=new Uint8Array(288*96*4), b=new Uint8Array(a.length)
  function render(env,output) {
    scene.environment=env
    renderer.setRenderTarget(probe)
    renderer.render(scene,camera)
    renderer.readRenderTargetPixels(probe,0,0,288,96,output)
    check('chrome')
  }
  let bright=0,checked=0
  for(const x of [-2.3,-.71,0,.56,2.25]){
    camera.position.set(x,.27*x,4.7)
    camera.lookAt(0,0,0)
    render(tex,a)
    const count=renderer.info.programs.length
    render(map,b)
    if(renderer.info.programs.length!==count)throw Error('Unexpected shader permutation')
    for(let i=0;i<a.length;i+=4) {
      if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])throw Error('Chrome mismatch at '+i/4)
      if(a[i]+a[i+1]+a[i+2]>20)bright++
      checked++
    }
  }
  if(bright<5000)throw Error('Dark probe')
  function base64(data) {
    const bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength)
    let s=''
    for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192))
    return btoa(s)
  }
  const result={gpu,draws,links,checked,bright,words:base64(words),src:base64(src.image.data)}
  renderer.setRenderTarget(null)
  for(const child of scene.children)child.material.dispose()
  shape.dispose()
  probe.dispose()
  map.dispose()
  target.dispose()
  generator.dispose()
  src.dispose()
  renderer.dispose()
  return result
}

const browser=await chromium.launch(windowsChromeQA({channel:'chrome',headless:true}))
try {
  const page=await browser.newPage({viewport:{width:320,height:180}})
  const errors=[]
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,250))})
  page.on('pageerror',e=>errors.push(String(e).slice(0,250)))
  await page.route('**/*',route=>{
    const url=new URL(route.request().url()), file=files.get(url.pathname)
    if(url.origin!==origin||!file)return route.abort()
    return route.fulfill(file)
  })
  await page.goto(origin+'/')
  const {words,src,...proof}=await page.evaluate(capture)
  if(errors.length)throw Error(errors.slice(0,2).join(' / '))
  const raw=Buffer.from(words,'base64')
  if(raw.length!==344064)throw Error('Unexpected payload length')
  const file=mode==='--verify' ? await readFile(atlas) : gzipSync(raw,{level:9})
  const reference=gunzipSync(file,{maxOutputLength:raw.length})
  if(!reference.equals(raw))
    throw Error('Dusk atlas differs on '+proof.gpu+'. Captured SHA-256 '+digest(raw)+', stored '+digest(reference))
  if(mode==='--output')await writeFile(out,file,{flag:'wx'})
  console.log(JSON.stringify({mode,...proof,chrome:browser.version(),node:process.version,
    dimensions:[336,128],rawBytes:raw.length,gzipBytes:file.length,
    sourceRGBA:digest(Buffer.from(src,'base64')),raw:digest(raw),gzip:digest(file)}))
} finally {await browser.close()}
