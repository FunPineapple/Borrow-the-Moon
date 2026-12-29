import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DepthTexture, FramebufferTexture, Matrix4, PerspectiveCamera, Vector4, type WebGLRenderer,
} from 'three'
import { makeOcclusion } from './index'

// Approximate 32-bit shader arithmetic on a fullscreen triangle. The
// actual rasterizer may use fused operations and a different interpolation
// order. Compare against an independent double-precision world projection.
const f = Math.fround
function interpolate(origin:number, right:number, top:number, u:number, v:number) {
  const dx=f(f(u*.5)*f(right-origin)), dy=f(f(v*.5)*f(top-origin))
  return f(f(origin+dx)+dy)
}

test('Far-plane displacement follows the old camera through pans, zooms and long sight lines', t => {
  let worst=0, still=0, rayError=0, points=0
  for (const [w,h,fov] of [[2048,1152,44],[1253,707,59],[687,1488,86]]) {
    const camera = new PerspectiveCamera(fov,w/h,.075,650)
    const renderer = {
      domElement:new EventTarget(), setRenderTarget() {}, render() {},
    } as unknown as WebGLRenderer
    const contact=makeOcclusion(renderer,camera)
    const image=new FramebufferTexture(w,h), depth=new DepthTexture(w,h)
    try {
      for (const movement of [0,.04,1,-1]) {
        camera.position.set(2,4.8,-38)
        camera.rotation.set(-.16,.53,.01)
        camera.zoom=1
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        const before=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
        contact.render(w,h,depth,image,10)
        camera.position.x+=.01*movement
        camera.position.z-=.014*movement
        camera.rotation.y+=.00175*movement
        camera.rotation.x+=.00038*movement
        camera.zoom+=.001*movement
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        contact.render(w,h,depth,image,11)
        assert.ok(contact.uniforms.historyReady.value,'valid exposure rejected')
        const m=contact.uniforms.historyDelta.value.elements.map(f)
        const e=camera.matrixWorld.elements
        const a=1/camera.projectionMatrix.elements[0], b=1/camera.projectionMatrix.elements[5]
        for(const x of [1,Math.floor(w*.33),w-3])for(const y of [1,Math.floor(h*.61),h-5]) {
          const u=(x+.5)/w, v=(y+.5)/h
          for(const k of [0,1,2]) {
            const aim=(s:number,r:number)=>e[k]*(2*s-1)*a+e[4+k]*(2*r-1)*b-e[8+k]
            const actual=interpolate(f(aim(0,0)),f(aim(2,0)),f(aim(0,2)),u,v)
            rayError=Math.max(rayError,Math.abs(actual-aim(u,v)))
          }
          for(const distance of [2.5,5,16,60,104.9,205,649.9]) {
            const nz=(1-camera.near/distance)/(1-camera.near/camera.far)
            const z=f(Math.round(nz*16777215)/16777215)
            const ref=new Vector4(2*u-1,2*v-1,2*z-1,1)
              .applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld).applyMatrix4(before)
            const delta=(k:number)=>{
              const a=m[12+k], b=f(2*m[k]+a), c=f(2*m[k+4]+a)
              return f(interpolate(a,b,c,u,v)+f((z-1)*m[k+8]))
            }
            const dw=delta(3), prevW=f(1+dw)
            const travel=(i:number,s:number,size:number)=>f(f(f(delta(i)-f(f(s)*dw))/prevW)/f(1/size))
            const dx=travel(0,u,w),dy=travel(1,v,h)
            if(!movement) still=Math.max(still,Math.abs(dx),Math.abs(dy))
            worst=Math.max(worst,
              Math.abs(f(x+dx)-((.5+.5*ref.x/ref.w)*w-.5)),
              Math.abs(f(y+dy)-((.5+.5*ref.y/ref.w)*h-.5)))
            points++
          }
        }
      }
    } finally {
      contact.dispose()
      image.dispose()
      depth.dispose()
    }
  }
  t.diagnostic(JSON.stringify({points,worst,still,rayError}))
  assert.ok(worst<.001 && still<.00001 && rayError<.000002,'projected coordinate drift')
})
