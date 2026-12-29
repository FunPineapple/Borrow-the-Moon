import {
  Box3, Frustum, DepthTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4,
  PerspectiveCamera, Plane, UnsignedByteType, Vector3, Vector4,
  WebGLRenderTarget,
} from 'three'
import type { Context } from '../api'
import { COURT } from '../layout'

/**
 * A reflected frustum with an oblique near plane through the waterline.
 * The floodplain uses a single anchor elevation. The perched court receives
 * a second, cropped frustum only while its own water is visible and offset.
 */
export function mirror(ctx: Context, pool: boolean) {
  const {camera,scene,renderer}=ctx
  const eye=new PerspectiveCamera()
  const hdr=renderer.extensions.has('EXT_color_buffer_float') ||
            renderer.extensions.has('EXT_color_buffer_half_float')
  const low=ctx.quality==='low'
  // Rough mirror footprints use a small, explicitly chosen mip level.
  // Derivatives of perturbed UVs across a breaking wave would over-blur it.
  const image=new WebGLRenderTarget(1,1,{ type:hdr?HalfFloatType:UnsignedByteType,
    depthTexture:pool?null:new DepthTexture(1,1),
    generateMipmaps:!low, minFilter:low?LinearFilter:LinearMipmapLinearFilter })
  const matrix=new Matrix4()
  const view=new Vector3()
  const clip=new Vector4(), corner=new Vector4(), plane=new Plane()
  const v=new Vector3()
  const bounds=new Box3(), frustum=new Frustum()
  const size=pool?(low?160:ctx.quality==='capture'?720:420):(low?640:ctx.quality==='capture'?2304:1408)
  let valid=false
  function capture(level:number, worldFromClip?:Matrix4) {
    valid=false
    eye.position.copy(camera.position)
    eye.position.y=2*level-camera.position.y
    camera.getWorldDirection(view)
    view.y*=-1
    eye.lookAt(view.add(eye.position))
    eye.near=camera.near
    eye.far=camera.far
    eye.updateMatrixWorld()
    const proj=eye.projectionMatrix.copy(camera.projectionMatrix)
    let aspect=camera.aspect
    if(pool) {
      // A corner behind the camera used to request a full second mirror,
      // even with the entire basin below the phone's lower screen edge.
      // Include the 5.2 cm wave cap and a little more for mobile reuse.
      bounds.min.set(COURT.left-.16,level-.22,COURT.far-.16)
      bounds.max.set(COURT.right+.16,level+.22,COURT.near+.16)
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      if(!frustum.setFromProjectionMatrix(matrix).intersectsBox(bounds))return
      let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,front=0
      for (const x of [COURT.left,COURT.right]) for(const z of [COURT.far,COURT.near]) {
        v.set(x,level,z).applyMatrix4(eye.matrixWorldInverse)
        if(-v.z<eye.near)continue
        ++front
        v.applyMatrix4(proj)
        left=Math.min(left,v.x);right=Math.max(right,v.x)
        top=Math.max(top,v.y);bottom=Math.min(bottom,v.y)
      }
      if(!front)return
      // During a pass over the court, some corners can cross the eye plane.
      // Conservatively keep the full visible window until all are in front.
      if(front<4){left=bottom=-1;right=top=1}
      if(left>1.05||right< -1.05||bottom>1.05||top< -1.05)return
      left=Math.max(-1.05,left);bottom=Math.max(-1.05,bottom)
      top=Math.min(1.05,top);right=Math.min(1.05,right)
      const w=Math.max(.02,(right-left)*.58), h=Math.max(.02,(top-bottom)*.66)
      proj.elements[0]/=w; proj.elements[5]/=h
      proj.elements[8]=(proj.elements[8]+(right+left)*.5)/w
      proj.elements[9]=(proj.elements[9]+(top+bottom)*.5)/h
      // The crop can change every frame. Keep a fixed texture allocation
      // and encode its aspect in the projection, avoiding GPU reallocations.
      aspect=1.65
    }else{
      // Keep reflected objects just outside the picture available to tilted
      // facets. The returned matrix includes this guard band.
      proj.elements[0]*=.93
      proj.elements[5]*=.81
    }
    // A collapsed pane can briefly be a single pixel wide during rotation.
    image.setSize(Math.max(1,Math.round(size*Math.min(1,aspect))),
      Math.max(1,Math.round(size/Math.max(1,aspect))))
    plane.setComponents(0,1,0,-level+.028).applyMatrix4(eye.matrixWorldInverse)
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant)
    eye.projectionMatrixInverse.copy(proj).invert()
    corner.set(Math.sign(clip.x),Math.sign(clip.y),1,1).applyMatrix4(eye.projectionMatrixInverse)
    const denominator=corner.dot(clip)
    if(Math.abs(denominator)<1e-7)return
    clip.multiplyScalar(2/denominator)
    const m=proj.elements
    m[2]=clip.x; m[6]=clip.y; m[10]=clip.z+1; m[14]=clip.w
    eye.projectionMatrixInverse.copy(proj).invert()
    // Both transforms include the oblique near plane used by the depth
    // texture. Reuse the camera inverse, including on alternate-frame reuse.
    matrix.multiplyMatrices(proj,eye.matrixWorldInverse)
    worldFromClip?.multiplyMatrices(eye.matrixWorld,eye.projectionMatrixInverse)
    // Defer mip creation until Three has rendered the first level. Building
    // an empty pyramid on allocation forces Firefox to initialize it twice.
    image.texture.generateMipmaps=false
    renderer.setRenderTarget(image)
    image.texture.generateMipmaps=!low
    renderer.render(scene,eye)
    valid=true
  }
  function release(){
    valid=false
    image.dispose()
  }
  return {image,matrix,capture,release,get valid(){return valid}}
}
