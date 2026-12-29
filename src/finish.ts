import { Mesh, type DepthTexture, LinearMipmapLinearFilter, ShaderMaterial, Vector2, WebGLRenderTarget, type PerspectiveCamera, type Texture, type WebGLRenderer } from 'three'
import type { Context } from './api'
import { fallbackColor } from './fallbackColor'
import { airGLSL, seaAir } from './aerial'
import { makeOcclusion, shadeGLSL } from './occlusion'
import { lightHistoryGLSL } from './occlusion/lightHistory'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const common = {
  name: 'Harbor finish',
  toneMapped: false, depthTest: false, depthWrite: false,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0., 1.);
    }`,
}

/**
 * A two-pass photographic finish. The source is the final display transfer
 * after tone mapping, including the surface shaders and all transparency.
 * Copying it on-GPU avoids rendering the harbor again or changing blending.
 */
export function makeFinish(renderer: WebGLRenderer, camera: PerspectiveCamera) {
  const ao=makeOcclusion(renderer,camera)
  const air=seaAir()
  const size = new Vector2()
  const texel = {value: new Vector2()}
  const image = {value: null as Texture | null}
  const fallback = fallbackColor(renderer)
  let lastWidth = 0, lastHeight = 0
  const lights = new WebGLRenderTarget(1, 1, {
    depthBuffer:false, generateMipmaps:true, minFilter:LinearMipmapLinearFilter,
  })
  const prefilter = new ShaderMaterial({
    ...common, uniforms: { image },
    fragmentShader: /* glsl */ `
      uniform sampler2D image;
      void main() {
        // Gate the light before averaging. A thin reflection can cross
        // a cell boundary without losing its energy to a darker neighbour.
        ivec2 size=textureSize(image,0);
        ivec2 cells=(size+3)/4;
        vec2 span=vec2(size)/vec2(cells);
        vec2 start=floor(gl_FragCoord.xy)*span;
        ivec2 base=ivec2(start);
        vec2 lo=fract(start), hi=lo+span;
        // A fractional footprint may overlap a fifth pixel on either axis.
        ivec2 count=4+ivec2(lessThan(size,4*cells));
        vec4 sum=vec4(0.);
        for(int j=0;j<count.y;++j) {
          for(int i=0;i<count.x;++i) {
            ivec2 pixel=ivec2(i,j);
            vec2 p=vec2(pixel);
            vec2 cover=clamp(min(hi-p,p+1.-lo),0.,1.);
            vec3 c=texelFetch(image,min(base+pixel,size-1),0).rgb;
            float brilliance=dot(c,vec3(.57,.39,.04));
            float y=dot(c,vec3(.213,.715,.072));
            sum+=cover.x*cover.y*vec4(c*c*smoothstep(.615,.981,brilliance),y);
          }
        }
        gl_FragColor=sum/(span.x*span.y);
      }`,
  })
  const composite = new ShaderMaterial({
    ...common, uniforms: { image, texel, lights: {value: lights.texture}, ...ao.uniforms, ...air.uniforms },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 airRay, farDelta;
      uniform mat4 eyeToWorld, historyDelta;
      uniform vec4 lens;
      void main() {
        vUv = uv;
        airRay = mat3(eyeToWorld)*vec3((2.*uv-1.)*lens.xy,-1.);
        farDelta = (historyDelta*vec4(uv,0.,1.)).xyw;
        gl_Position = vec4(position.xy,0.,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 airRay, farDelta;
      uniform sampler2D image, lights;
      uniform vec2 texel;
      ${shadeGLSL}
      ${airGLSL}
      ${lightHistoryGLSL}
      void main() {
        vec3 c = texture2D(image,vUv).rgb;
        vec2 d = vUv - vec2(.5,.52);
        float y = dot(c,vec3(.213,.715,.072));
        float relief=0.;
        if (shelterStrength>0.) {
          float rawDepth=textureLod(shelterDepth,vUv,0.).r;
          float center=shelterDistance(rawDepth);
          // Estimate the height above the flags from the average rise
          // of the twelve steps between the quay and upper terrace.
          vec2 hitYZ=eyeToWorld[3].yz+center*airRay.yz;
          float deck=2.1+clamp((-69.013-hitYZ.y)*(.1625/.344),0.,1.95);
          relief=smoothstep(-.15,.40,hitYZ.x-deck)*(1.-smoothstep(7.,20.,center));
          vec4 support;
          float contact=shelterContact(vUv,center,rawDepth,support);
          if (historyReady) {
            c=settleLight(c,support,rawDepth,center);
            y=dot(c,vec3(.213,.715,.072));
          }
          // The far settlement sits beyond the keeper's plane of focus.
          // Exclude nearby action, the tide, offshore mist and open sky.
          float height=eyeToWorld[3].y+center*airRay.y;
          if(center>22. && center<184. && height>2.) {
            float range2=dot(airRay,airRay)*center*center;
            float weight=smoothstep(22.,45.,center)*smoothstep(2.,3.65,height)
                        *(1.-smoothstep(116.*116.,184.*184.,range2));
            // Estimate a defocus diameter in pixels at an 8 m focus.
            // A disk has variance d*d/16 along one axis. Four equal taps
            // one pixel from the centre have variance 1/2 on that axis.
            float diameter=.0058*(.125-1./center)/(texel.y*lens.y);
            float blend=min(.48,.125*diameter*diameter)*weight;
            vec2 dx=vec2(texel.x,0.),dy=vec2(0.,texel.y);
            // Use the same peak brightness at either end of a pair.
            // This redistributes a glint while dark joints keep their cut.
            mat4x3 points=mat4x3(
              textureLod(image,vUv+dx,0.).rgb, textureLod(image,vUv-dx,0.).rgb,
              textureLod(image,vUv+dy,0.).rgb, textureLod(image,vUv-dy,0.).rgb
            );
            vec3 response=vec3(.57,.39,.04);
            vec4 neighbor=response*points;
            float self=dot(response,c);
            vec4 bright=smoothstep(.27,.72,max(vec4(self),neighbor));
            c+=.25*blend*(points*bright-c*dot(bright,vec4(1.)));
            y=dot(c,vec3(.213,.715,.072));
          }
          c=throughAir(shadeSurface(c,y,contact),center);
        }
        // Equal energy per octave approximates an inverse-square glare
        // tail. Keep all five footprints centred on the source so a
        // moving point gives a single glint even at double resolution.
        float lod=max(0.,log2(.022/texel.y)-2.);
        vec4 wide=textureLod(lights,vUv,lod);
        vec3 scattering=.056*textureLod(lights,vUv,max(0.,lod-2.37)).rgb
                       +.15*textureLod(lights,vUv,max(0.,lod-1.07)).rgb
                       +.142*wide.rgb
                       +.132*textureLod(lights,vUv,lod+.94).rgb
                       +.126*textureLod(lights,vUv,lod+1.96).rgb;
        // Hold the colour of lamplight and the keeper's coat, letting
        // bright stone and spray approach silver. Work in display space
        // with the existing luminance pyramid to avoid another pass.
        float value=dot(c,vec3(.213,.715,.072));
        float mid=smoothstep(.06,.8,value);
        float warmth=smoothstep(.065,.36,c.r-c.b);
        float blue=smoothstep(.025,.28,c.b-c.r);
        float cool=blue*(1.-smoothstep(.18,.69,value));
        float signal=y-wide.a;
        float detail=clamp(signal,-.145,.145);
        float headroom=1.-max(c.r,max(c.g,c.b));
        c+=.052*min(detail,8.*headroom)*smoothstep(.04,.33,value);
        // Use the mean luminance in the glow mip to bring out nearby
        // relief. Ease off on dark surfaces and strong silhouettes.
        float shoulder=max(0.,1.-4.*signal*signal);
        float local=.78*relief*signal*shoulder*shoulder*smoothstep(.03,.19,value);
        // Drive most of the contrast from shared brightness so blue
        // shadows keep their red detail and warm lights hold their hue.
        c+=(.31*(value-.46)+.16*(c-.46)+local)*c*(1.-c);
        c+=vec3(.005,.012,.020)*(1.-smoothstep(.05,.38,value));
        c+=vec3(-.006,.024,-.003)*cool;
        c+=vec3(.028,.016,-.013)*mid*(1.-c);
        float saturation=1.04-(.12+.055*evening)*mid-.065*blue+.087*warmth;
        c=mix(vec3(dot(c,vec3(.213,.715,.072))),c,saturation);
        // Ease bright lamps into their glow without clipping the red
        // channel separately. A silver moon needs no warm shoulder.
        float knee=max(0.,c.r-.84);
        c*=1.-.94*warmth*knee*knee;
        c*=1.-.18*dot(d,d)*(1.-mid);
        c+=scattering*(1.-c);
        gl_FragColor = vec4(c,1.);
      }`,
  })
  const quad = new FullScreenQuad(prefilter)
  function releaseTargets(){
    fallback.release()
    image.value = null
    lastWidth = lastHeight = 0
    lights.dispose()
    prefilter.dispose()
    composite.dispose()
    quad.dispose()
  }
  renderer.domElement.addEventListener('webglcontextlost',releaseTargets)
  return {
    compile(contact: boolean) {
      // The full-screen shaders use no scene geometry or lighting. Queue
      // them during assembly so they can link before the first frame.
      const materials = [prefilter, composite]
      if (contact) materials.push(...ao.materials)
      renderer.compile(new Mesh(undefined, materials), camera)
    },
    reset: ao.reset,
    render(ctx: Context, depth:DepthTexture|null, borrowed?:Texture|null, alpha=1, native=true) {
      air.update(ctx)
      renderer.getDrawingBufferSize(size)
      const { x: width, y: height } = size
      if (lastWidth !== width || lastHeight !== height) {
        lastWidth = width
        lastHeight = height
        texel.value.set(1 / width, 1 / height)
        lights.setSize(Math.ceil(width / 4), Math.ceil(height / 4))
      }
      if (borrowed && depth?.renderTarget?.texture === borrowed && ctx.renderer === renderer &&
          borrowed.image.width === width && borrowed.image.height === height) {
        fallback.release()
        image.value = borrowed
      } else {
        image.value = fallback.get(width, height)
      }
      renderer.copyFramebufferToTexture(image.value)
      // A single prior exposure is useful at native density. Captures
      // and optically supersampled frames keep only the contact map.
      const keep=native && ctx.quality==='high' && width*height<=2048*1152
      ao.render(width,height,depth,keep ? image.value : null,ctx.sim.tick+alpha)
      quad.material = prefilter
      // Build the glow mips after the prefilter fills level zero.
      lights.texture.generateMipmaps = false
      renderer.setRenderTarget(lights)
      lights.texture.generateMipmaps = true
      quad.render(renderer)
      renderer.setRenderTarget(null)
      quad.material = composite
      quad.render(renderer)
    },
    dispose() {
      renderer.domElement.removeEventListener('webglcontextlost',releaseTargets)
      releaseTargets()
      ao.dispose()
    },
  }
}
