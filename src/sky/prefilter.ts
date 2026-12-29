import {
  CubeUVReflectionMapping, DataTexture, DefaultLoadingManager, HalfFloatType,
  LinearFilter, LinearSRGBColorSpace, REVISION, RGBAFormat, type Scene,
} from 'three'
import { duskBounce } from './bounce'

// Fixed r180 CubeUV layout for duskBounce's 32-pixel faces. These are
// little-endian, scene-linear half floats including the original gutters.
const width=336, height=128
const signature='997895ddca818a2adc90d60c28be5fb5fd980256c83ac8fd880d299b555b3be9'

export function duskWords(raw:ArrayBuffer,little=new Uint8Array(new Uint16Array([1]).buffer)[0]===1) {
  const words=new Uint16Array(raw)
  if(!little) {
    const data=new DataView(raw)
    for(let i=0;i<words.length;i++)words[i]=data.getUint16(2*i,true)
  }
  return words
}

/** Advertise the final layout during shader compilation. Keep the same
 * texture and CPU data across context restoration. If the atlas is absent
 * on first draw, use the original source for the lifetime of this scene. */
export function prepareDusk(scene:Scene, url=typeof document==='undefined' ? '' : (import.meta.env?.BASE_URL??'./')+'sky/dusk.bin') {
  if(!url || REVISION!=='180' || typeof DecompressionStream==='undefined' || !globalThis.crypto?.subtle) {
    scene.environment=duskBounce()
    return
  }
  const map=new DataTexture(null,width,height,RGBAFormat,HalfFloatType)
  map.name='Dusk irradiance'
  map.mapping=CubeUVReflectionMapping
  map.colorSpace=LinearSRGBColorSpace
  map.magFilter=map.minFilter=LinearFilter
  scene.environment=map
  const abort=new AbortController()
  let pending=true
  async function load() {
    DefaultLoadingManager.itemStart(url)
    try {
      const response=await fetch(url,{signal:abort.signal})
      if(!response.ok||!response.body||abort.signal.aborted)return
      const reader=response.body.pipeThrough(new DecompressionStream('gzip')).getReader()
      const bytes=new Uint8Array(width*height*8)
      let offset=0
      while(true){
        const {done,value}=await reader.read()
        if(done)break
        if(offset+value.length>bytes.length){await reader.cancel();return}
        bytes.set(value,offset)
        offset+=value.length
      }
      if(offset!==bytes.length || abort.signal.aborted)return
      const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))
      if(abort.signal.aborted || hash.some((b,i)=>b!==parseInt(signature.slice(2*i,2*i+2),16)))return
      map.image={data:duskWords(bytes.buffer),width,height}
      map.needsUpdate=true
      pending=false
    } catch {
      // Missing, stale or truncated assets all use the procedural sky.
    } finally {DefaultLoadingManager.itemEnd(url)}
  }
  void load()
  return {
    prepare() {
      if(!pending)return
      pending=false
      abort.abort()
      map.dispose()
      scene.environment=duskBounce()
    },
    cancel(){abort.abort()},
  }
}
