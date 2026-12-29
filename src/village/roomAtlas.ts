import { LinearFilter, LinearMipmapLinearFilter, LoadingManager, SRGBColorSpace, TextureLoader, type Texture } from 'three'
import { checkpoints } from '../story/checkpoints'

/** A direct chapter can open on the market. Keep that request, and fixed
 * captures, in the startup transaction. The normal crossing starts offshore. */
export function roomAtlas(low:boolean, nearby?:()=>boolean, start = checkpoints) {
  const browser=typeof document!=='undefined' && typeof document.createElementNS==='function'
  const live=browser && !start.fixed ? nearby : undefined
  const stream=!!live && !start.bookmark
  const map={value:null as Texture|null}, active={value:0}
  let texture:Texture|undefined
  let waiting=stream, frame:number|undefined
  function dispose() {
    waiting=false
    settle=0
    if(frame!==undefined)cancelAnimationFrame(frame)
    frame=undefined
    active.value=0
    map.value=null
    texture?.dispose()
    texture=undefined
  }
  // One terminal event per live atlas, including the physical wall fallback.
  function finish(loaded?:Texture) {
    if(!texture)return
    if(loaded) {
      map.value=loaded
      active.value=live?.()?0:1
    } else dispose()
    if(typeof window!=='undefined')window.performance.mark('moon-details')
  }
  // Decode the optional image while the player steers. Give the first
  // input two draws before uploading it. A stalled decoder cannot hold
  // an already loaded image for more than six draws or across a seek.
  let settle=0
  function stage(loaded:Texture) {
    const image=loaded.image as HTMLImageElement
    if(!stream || live?.() || !image.decode)return finish(loaded)
    settle=6
    const resume=()=>{settle=Math.min(settle,2)}
    image.decode().then(resume,resume)
  }
  function request() {
    frame=undefined
    if(waiting && document.hidden)return
    waiting=false
    const url=(import.meta.env?.BASE_URL??'./')+'village/rooms/'+(low?'low':'high')+'.webp'
    const loader=new TextureLoader(stream?new LoadingManager():undefined)
    texture=loader.load(url,loaded=>{
      // The browser may deliver a pending image after the village is gone.
      if(loaded!==texture)return
      const {naturalWidth:w,naturalHeight:h}=loaded.image as HTMLImageElement
      // Padding and gradient limits are calibrated for these two mip chains.
      if(w!==(low?512:1024) || w!==2*h)return finish()
      loaded.colorSpace=SRGBColorSpace
      loaded.generateMipmaps=true
      loaded.magFilter=LinearFilter
      loaded.minFilter=LinearMipmapLinearFilter
      loaded.anisotropy=low?1:4
      loaded.flipY=false
      loaded.premultiplyAlpha=false
      stage(loaded)
    },undefined,()=>finish())
  }
  if(browser && !waiting)request()
  function render(delta:number) {
    // Let the first playable frame paint before requesting the plates.
    if(waiting && frame===undefined && !document.hidden) {
      frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(request)})
    }
    if(settle && (live?.() || --settle===0)){
      settle=0
      finish(texture)
    }
    // Only a late delivery into a nearby chapter needs a dissolve. A seek
    // draws with a large delta, and must never skip the entire transition.
    if(map.value && active.value<1) {
      active.value=live?.()?Math.min(1,active.value+3*Math.min(delta,.05)):1
    }
  }
  return {map,active,render,dispose}
}
