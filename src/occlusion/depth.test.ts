import assert from 'node:assert/strict'
import test from 'node:test'
import { LinearFilter, NearestFilter, RGBAFormat, type WebGLRenderer, type WebGLRenderTarget } from 'three'
import { depthCapture } from './depth'

function canvasCopy(depthBits=24,stencilBits=8) {
  const canvas=new EventTarget()
  const blits:number[]=[]
  const state={bound:null as WebGLRenderTarget|null,error:0,checks:0}
  const gl={
    DEPTH_BITS:1, STENCIL_BITS:2, DEPTH_BUFFER_BIT:4, COLOR_BUFFER_BIT:8,
    NO_ERROR:0, READ_FRAMEBUFFER:9, NEAREST:10,
    drawingBufferWidth:640, drawingBufferHeight:480,
    getParameter(k:number){return k===1?depthBits:stencilBits},
    bindFramebuffer(point:number,value:unknown) {
      assert.ok(state.bound&&point===gl.READ_FRAMEBUFFER&&value===null)
    },
    blitFramebuffer(...args:number[]){
      const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
      assert.ok(state.bound?.width===w&&state.bound.height===h)
      assert.deepEqual(args.slice(0,8),[0,0,w,h,0,0,w,h])
      assert.equal(args[9],gl.NEAREST)
      blits.push(args[8])
    },
    getError() {
      state.checks++
      const e=state.error
      state.error=0
      return e
    },
  }
  const renderer={
    domElement:canvas,
    getContext:()=>gl,
    getRenderTarget:()=>state.bound,
    setRenderTarget:(t:WebGLRenderTarget|null)=>{state.bound=t},
  } as unknown as WebGLRenderer
  return {copy:depthCapture(renderer),canvas,blits,state,gl}
}

test('water reads the paired opaque buffers before contact and signal read the tide',()=>{
  const {copy,gl,state,blits}=canvasCopy()
  const first=copy.captureOpaque()!
  assert.ok(first&&first.texture.format===RGBAFormat&&first.texture.minFilter===LinearFilter)
  assert.ok(first.depthTexture?.minFilter===NearestFilter)
  assert.ok(!first.texture.generateMipmaps&&copy.resolve()===first.depthTexture&&!state.bound)
  gl.drawingBufferWidth=1200
  assert.ok(copy.captureOpaque()===first&&copy.resolve()===first.depthTexture)
  assert.equal(first.width,1200)
  assert.deepEqual(blits,[12,4,12,4])
  assert.equal(state.checks,2)
  let freed=0
  first.addEventListener('dispose',()=>{freed++})
  copy.dispose()
  assert.equal(freed,1)
})

test('unsupported or empty drawing buffers and offscreen mirrors skip canvas resolves',()=>{
  for(const [d,s] of [[24,0],[16,8],[0,0]]){
    const {copy,blits}=canvasCopy(d,s)
    assert.ok(!copy.available&&!copy.resolve()&&!copy.captureOpaque()&&!blits.length)
    copy.dispose()
  }
  const {copy,state,blits,gl}=canvasCopy()
  gl.drawingBufferWidth=0
  assert.ok(!copy.captureOpaque()&&!copy.resolve())
  gl.drawingBufferWidth=640
  const other={} as WebGLRenderTarget
  state.bound=other
  assert.ok(!copy.captureOpaque()&&!copy.resolve()&&state.bound===other&&!blits.length)
  copy.dispose()
})

test('unsupported combined resolves retain contact depth and retry after context restoration',()=>{
  const {copy,canvas,blits,state}=canvasCopy()
  state.error=1
  assert.ok(!copy.captureOpaque()&&copy.available)
  assert.ok(copy.resolve()&&!copy.captureOpaque()&&!state.bound)
  canvas.dispatchEvent(new Event('webglcontextlost'))
  assert.ok(copy.captureOpaque()&&copy.resolve())
  assert.deepEqual(blits,[12,4,12,4])
  assert.equal(state.checks,4)
  copy.dispose()
})
