import {
  NearestFilter, RedFormat, RGFormat, ShaderMaterial, Vector2, WebGLRenderTarget,
  type DepthTexture, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// The composite can rule out distant contact beyond this view depth.
export const horizonLimit = 105

const common = {
  toneMapped: false, depthWrite: false, depthTest: false,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){
      vUv=uv;
      gl_Position=vec4(position.xy,0.,1.);
    }`,
}

const helpers = /* glsl */ `
  varying vec2 vUv;
  uniform highp sampler2D depths;
  uniform vec2 nf, px, focal;
  float distanceAt(vec2 uv){
    float z=textureLod(depths, uv, 0.).x;
    return nf.x / ((1.-z)+z*nf.y);
  }
`

/** Estimate the local horizon in eight staggered directions. Taps are
 * concentrated near the receiver to pick up even narrow stone joints. */
export function makeHorizon(renderer: WebGLRenderer) {
  let raw: WebGLRenderTarget | undefined, spare: WebGLRenderTarget | undefined
  const uniforms = {
    depths: {value: null as DepthTexture | null},
    frameImage: {value: null as Texture | null}, recordLight: {value: false},
    px: {value: new Vector2()}, focal: {value: new Vector2()}, nf: {value: new Vector2()},
  }
  const trace = new ShaderMaterial({
    ...common, uniforms,
    name: 'Angular shelter',
    fragmentShader: helpers + /* glsl */ `
      uniform sampler2D frameImage;
      uniform bool recordLight;
      vec3 here(vec2 uv){
        return vec3((2.*uv-1.)*focal,-1.)*distanceAt(uv);
      }
      vec3 slope(vec3 central, vec2 offset){
        // Extrapolate both slopes, preferring the more continuous surface
        // when the depth buffer crosses a silhouette or a flagstone lip.
        vec3 a=here(vUv+offset)-central;
        vec3 b=central-here(vUv-offset);
        float ea=abs(a.z-(here(vUv+2.*offset).z-central.z)*.5)+.075*abs(a.z);
        float eb=abs(b.z+(here(vUv-2.*offset).z-central.z)*.5)+.075*abs(b.z);
        return ea<eb?a:b;
      }
      float sampleAngle(vec2 uv, vec3 p, vec3 n, float bias){
        vec3 delta=here(uv)-p;
        float d2=dot(delta,delta);
        float angle=dot(delta,n)*inversesqrt(.000001+d2);
        float exposure=max(0.,angle-bias)*1.06;
        float contact=1./(1.+10.*d2);
        float shelter=max(0.,1.-d2*1.75);
        return exposure*(.44*contact+.56*shelter);
      }
      float occlusion(vec3 p){
        if (p.z<-${horizonLimit}.) return 1.;
        vec3 dx=slope(p,vec2(px.x,0.));
        vec3 dy=slope(p,vec2(0.,px.y));
        vec3 n=normalize(cross(dx,dy));
        // Project a 64 cm radius into pixels. Keep the rotation stable
        // across frames to prevent shimmer when the camera rests.
        float meters=-2.*p.z*focal.y*px.y;
        float span=clamp(.64/meters,5.,110.);
        float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float phi=.785398*dither;
        vec2 axis=vec2(cos(phi),sin(phi));
        float sum=0.;
        const mat2 nextDir=mat2(.70710678,.70710678,-.70710678,.70710678);
        for(int i=0;i<8;i++){
          float h=0.;
          float stagger=.4+.57*fract(dither+float(i)*.618034);
          for(int j=0;j<5;j++){
            float t=(float(j)+stagger)*.2;
            float r=1.15+t*t*(span-1.);
            vec2 off=floor(r*axis+.5)*px;
            h=max(h,sampleAngle(vUv+off,p,n,.102));
          }
          sum+=h;
          axis=nextDir*axis;
        }
        return max(.14,1.-sum*.219*(1.-smoothstep(60.,${horizonLimit}.,-p.z)));
      }
      void main(){
        vec3 p=here(vUv);
        float light=0.;
        if (recordLight) {
          // Reserve zero for the sky, near action and depth discontinuities.
          // The source already has a display transfer. Keep that encoding.
          float edge=fwidth(p.z);
          if (-p.z>2.5 && -p.z<${horizonLimit}. && edge<-.105*p.z) {
            vec3 rgb=texelFetch(frameImage,ivec2(gl_FragCoord.xy),0).rgb;
            light=dot(rgb,vec3(.213,.715,.072));
          }
        }
        gl_FragColor=vec4(occlusion(p),light,0.,1.);
      }
    `,
  })
  const quad = new FullScreenQuad(trace)
  function dropMaps(){
    raw?.dispose()
    spare?.dispose()
    raw=spare=undefined
    uniforms.frameImage.value=null
    uniforms.depths.value=null
  }
  return {
    materials: [trace],
    get previous() { return spare?.texture ?? null },
    forget() { if (raw?.texture.format===RGFormat) dropMaps() },
    render(depth: DepthTexture, camera: PerspectiveCamera, w: number, h: number, image: Texture|null): Texture {
      const format=image ? RGFormat : RedFormat
      if (raw && (raw.width!==w || raw.height!==h || raw.texture.format!==format)) dropMaps()
      const next=image ? spare : raw
      spare=image ? raw : undefined
      raw=next ?? new WebGLRenderTarget(w,h,{
        format, depthBuffer:false, minFilter:NearestFilter, magFilter:NearestFilter,
      })
      uniforms.frameImage.value=image
      uniforms.recordLight.value=!!image
      uniforms.depths.value = depth
      uniforms.nf.value.set(camera.near, camera.near / camera.far)
      uniforms.px.value.set(1 / w, 1 / h)
      const e = camera.projectionMatrix.elements
      uniforms.focal.value.set(1 / e[0], 1 / e[5])
      renderer.setRenderTarget(raw)
      quad.render(renderer)
      return raw.texture
    },
    release() {
      dropMaps()
      quad.dispose()
      trace.dispose()
    },
  }
}
