import {
  Matrix4, type DepthTexture,
  type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three'
import { horizonLimit, makeHorizon } from './horizon'

// Use UV and depth relative to the far plane. Combining the matrices
// here preserves the tiny residual when a camera barely moves at all.
const imageToClip = new Matrix4().set(
  2,0,0,-1,
  0,2,0,-1,
  0,0,2, 1,
  0,0,0, 1,
)
const clipToImage = imageToClip.clone().invert()

// Work on the display-referred image. Let the moon and lamps shine through
// the shade and preserve blues in the dimmest corners.
export const shadeGLSL = /* glsl */ `
  uniform sampler2D shelterMap;
  uniform highp sampler2D shelterDepth;
  uniform vec4 lens;
  uniform float shelterStrength;
  float shelterDistance(float z){
    return lens.z / ((1.-z)+z*lens.w);
  }
  vec3 shelterTap(vec2 uv, vec2 reject, float falloff){
    // Fold the distance division into the bilateral weight. With
    // D = 1-z+z*near/far, the normalized distance difference is dz/D.
    float z=textureLod(shelterDepth,uv,0.).r;
    float D=(1.-z)+z*lens.w;
    float dz=(reject.x-z)*reject.y;
    float weight=falloff*(D*D/(D*D+dz*dz));
    vec2 sampleRG=textureLod(shelterMap,uv,0.).rg;
    return vec3(vec2(sampleRG.r,1.)*weight,sampleRG.g);
  }
  float shelterContact(vec2 uv, float center, float rawDepth, out vec4 support){
    support=vec4(0.);
    // The horizon fades to white at the cutoff. Beyond 72 filter radii
    // even eight darker neighbors contribute less than half an R8 step.
    float radius=max(.012,10.*texel.y*lens.y*center);
    if (center>=${horizonLimit}.+72.*radius) return 0.;
    // A bilateral 3 x 3 estimate at the same pixel centers as the trace.
    // Use the middle depth again for the air column and keep the original
    // eight-bit rounding without storing a second full-resolution map.
    vec2 reject=vec2(rawDepth,center*(1.-lens.w)/radius);
    vec2 x=vec2(texel.x,0.), y=vec2(0.,texel.y), d=vec2(texel.x,-texel.y);
    vec3 l=shelterTap(uv-x,reject,.88), r=shelterTap(uv+x,reject,.88);
    vec3 b=shelterTap(uv-y,reject,.88), t=shelterTap(uv+y,reject,.88);
    vec2 m=textureLod(shelterMap,uv,0.).rg;
    support=vec4(m.g,min(m.g,min(min(l.z,r.z),min(t.z,b.z))),
                 max(m.g,max(max(l.z,r.z),max(t.z,b.z))),.25*(l.z+r.z+t.z+b.z));
    vec2 sum=shelterTap(uv-texel,reject,.76).xy+b.xy
            +shelterTap(uv+d,reject,.76).xy+l.xy+vec2(m.r,1.)+r.xy
            +shelterTap(uv-d,reject,.76).xy+t.xy
            +shelterTap(uv+texel,reject,.76).xy;
    return 1.-floor((sum.x/sum.y)*255.+.5)/255.;
  }
  vec3 shadeSurface(vec3 color, float y, float contact) {
    float protect = smoothstep(.40,.92,max(y,color.r*.90));
    return color * (1. - vec3(1.03,1.,.88)*contact*shelterStrength*(1.-.78*protect));
  }
`

export function makeOcclusion(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const lastView = new Matrix4()
  let lastTick = NaN
  const uniforms = {
    shelterMap: { value: null as Texture | null },
    shelterDepth: { value: null as Texture | null },
    shelterStrength: { value: 0 },
    historyDelta: {value: new Matrix4()},
    historyMap: {value: null as Texture | null},
    historyReady: {value: false},
  }
  const horizon = makeHorizon(renderer)
  function clear() {
    lastTick = NaN
    uniforms.historyReady.value = false
    uniforms.historyMap.value = null
    uniforms.shelterMap.value = null
    uniforms.shelterDepth.value = null
    uniforms.shelterStrength.value = 0
  }
  function release() {
    horizon.release()
    clear()
  }
  renderer.domElement.addEventListener('webglcontextlost', release)

  return {
    uniforms, materials: horizon.materials, reset: clear,
    render(w: number, h: number, depth:DepthTexture|null, image:Texture|null=null, tick=NaN) {
      if(!depth){
        horizon.forget()
        clear()
        return
      }
      uniforms.shelterMap.value = horizon.render(depth, camera, w, h, image)
      const age=tick-lastTick
      uniforms.historyMap.value = horizon.previous
      uniforms.historyReady.value = !!horizon.previous && age>0 && age<=3
      if (image) {
        // Subtract the current image before uploading to float uniforms.
        // The vertex shader only needs the displacement at z = 1.
        const delta=uniforms.historyDelta.value
        delta.copy(lastView).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse).multiply(imageToClip)
        const m=delta.elements
        m[0]-=1
        m[5]-=1
        m[10]-=1
        m[15]-=1
        lastView.copy(clipToImage).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse)
      }
      lastTick = tick
      uniforms.shelterDepth.value = depth
      uniforms.shelterStrength.value = .56
      renderer.setRenderTarget(null)
    },
    dispose() {
      renderer.domElement.removeEventListener('webglcontextlost', release)
      release()
    },
  }
}
