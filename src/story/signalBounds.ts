import type {PerspectiveCamera, Vector3, Vector4} from 'three'

/** Bound the rays that can contribute in scatter.ts without moving the
 * full-screen triangle. Inside the shaft the closest tested point lies
 * within sqrt(10.4) sigma of the axis. If it lies past an end, reaching a
 * contributing sample requires crossing that end in at most 2.53 sigma
 * of lateral travel. (.138, 1.008) * (sqrt(10.4) + 2.53) < (.86, 6).
 * The interpolated radii also cover the narrower surface spot. */
export function signalBounds(camera:PerspectiveCamera,lamp:Vector3,axis:Vector3,
                             view:Vector4,out:Vector4) {
  const m=camera.matrixWorld.elements, p=camera.projectionMatrix.elements
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity
  // Perspective preserves convexity in front of the eye. Enclose the
  // entire taper by the tangent slopes of its two bounding spheres.
  for(let i=0;i<2;i++) {
    const t=i*60, r=i?6:.86
    const a=lamp.x-m[12]+t*axis.x, b=lamp.y-m[13]+t*axis.y, c=lamp.z-m[14]+t*axis.z
    const x=m[0]*a+m[1]*b+m[2]*c, y=m[4]*a+m[5]*b+m[6]*c
    const z=-(m[8]*a+m[9]*b+m[10]*c)
    if(!(z>r+camera.near))return out.copy(view)
    const d=z*z-r*r
    const dx=r*Math.sqrt(d+x*x), dy=r*Math.sqrt(d+y*y)
    left=Math.min(left,(z*x-dx)/d)
    right=Math.max(right,(z*x+dx)/d)
    bottom=Math.min(bottom,(z*y-dy)/d)
    top=Math.max(top,(z*y+dy)/d)
  }
  // Match viewLens in shaftFragment. Leave a full derivative quad at
  // each edge, even on fractional-DPR or dynamically resized canvases.
  const x0=Math.max(0,Math.floor((1+p[0]*left)*view.z*.5)-2)
  const x1=Math.min(view.z,Math.ceil((1+p[0]*right)*view.z*.5)+2)
  const y0=Math.max(0,Math.floor((1+p[5]*bottom)*view.w*.5)-2)
  const y1=Math.min(view.w,Math.ceil((1+p[5]*top)*view.w*.5)+2)
  if(!Number.isFinite(x0+x1+y0+y1))return out.copy(view)
  if(x0>=x1||y0>=y1)return out.set(0,0,0,0)
  return out.set(view.x+x0,view.y+y0,x1-x0,y1-y0)
}
