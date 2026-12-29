import {
  DepthStencilFormat, DepthTexture, UnsignedInt248Type,
  WebGLRenderTarget, type WebGLRenderer,
} from 'three'

/** Reuse one target in drawing order. Water reads the opaque scene first.
 * The beam and contact shade then need the displaced tide in the depth
 * attachment. Each resolve must match the canvas's packed 24/8 format. */
export function depthCapture(renderer:WebGLRenderer) {
  const gl=renderer.getContext() as WebGL2RenderingContext
  const bits=gl.getParameter(gl.DEPTH_BITS)
  const stencil=gl.getParameter(gl.STENCIL_BITS)===8
  const supported=stencil && bits===24
  let available=supported, opaque=supported, probe=true, checkOpaque=true
  const depth=new DepthTexture(1,1,UnsignedInt248Type)
  depth.format=DepthStencilFormat
  const frame=new WebGLRenderTarget(1,1,{
    depthTexture:depth,stencilBuffer:stencil,
  })
  // Water reads our RGBA8 attachment during submission. After the depth
  // resolve, grading can overwrite it once, before the next opaque blit.
  const scratch=frame.texture
  let stage:'idle'|'open'|'captured'|'resolved'='idle'
  frame.addEventListener('dispose',()=>{stage='idle'})
  function release(){
    frame.dispose()
    probe=checkOpaque=true
    available=opaque=supported
  }
  function copy(color:boolean) {
    const expected=stage===(color ? 'open' : 'captured')
    stage='idle'
    if(!(color ? opaque : available) || renderer.getRenderTarget())return false
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    if(!w||!h)return false
    const sameSize=frame.width===w && frame.height===h
    frame.setSize(w,h)
    renderer.setRenderTarget(frame)
    // Keep Three's draw target and read the default buffer. Unbind
    // both before sampling the result in the next draw.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null)
    const bits=gl.DEPTH_BUFFER_BIT | (color ? gl.COLOR_BUFFER_BIT : 0)
    gl.blitFramebuffer(0,0,w,h,0,0,w,h,bits,gl.NEAREST)
    renderer.setRenderTarget(null)
    // Some drivers can resolve depth alone but reject a combined blit.
    if(color ? checkOpaque : probe){
      if(color)checkOpaque=false
      else probe=false
      if(gl.getError()!==gl.NO_ERROR){
        if(color)opaque=false
        else available=false
        if(!available&&!opaque)frame.dispose()
        return false
      }
    }
    if(expected && (color || sameSize))stage=color ? 'captured' : 'resolved'
    return true
  }
  renderer.domElement.addEventListener('webglcontextlost',release)
  return {
    get available(){return available},
    stencil,
    beginFrame(){stage='open'},
    captureOpaque:()=>copy(true) ? frame : null,
    resolve:()=>copy(false) ? depth : null,
    takeColor(view:DepthTexture|null){
      const ready=stage==='resolved'
      stage='idle'
      if(!ready || view!==depth || renderer.getRenderTarget() ||
         frame.texture!==scratch || frame.depthTexture!==depth ||
         scratch.renderTarget!==frame || depth.renderTarget!==frame)return null
      const {width,height}=frame
      return scratch.image.width===width && scratch.image.height===height &&
        depth.image.width===width && depth.image.height===height ? scratch : null
    },
    dispose(){
      renderer.domElement.removeEventListener('webglcontextlost',release)
      release()
    },
  }
}
