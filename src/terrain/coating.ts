import type { DataTexture, MeshStandardMaterial } from 'three'
import { wetHistoryGLSL } from './wetMap'

type Coating = {kind:'pool';grit:DataTexture;wet:DataTexture}
  | {kind:'slate';grit:DataTexture}
  | {kind:'plain'}

/** All three surfaces are opaque, two-sided and coloured at the vertices.
 * Pick a finish for the entire draw, leaving the common lighting intact.
 * Only the pool stores its vertex colours with a square-root transfer. */
export function coatSurface(material:MeshStandardMaterial,finish:Coating) {
  material.customProgramCacheKey=()=> 'shore-coating-v1'
  material.onBeforeCompile=shader=>{
    shader.uniforms.uCoating={value:finish.kind==='pool'?1:finish.kind==='slate'?2:0}
    shader.uniforms.uGrain={value:finish.kind==='plain'?null:finish.grit}
    shader.uniforms.uWetHistory={value:finish.kind==='pool'?finish.wet:null}
    const vary='uniform int uCoating; varying vec3 vSurface;\n'
    shader.vertexShader=vary+shader.vertexShader
      .replace('#include <color_vertex>','#include <color_vertex>\n if(uCoating==1)vColor.rgb*=vColor.rgb;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\n vSurface=position;')
    // The stock roughness and normal are both available before lighting.
    // Save the local edge contribution to add after the shared BRDF.
    shader.fragmentShader=vary+'uniform sampler2D uGrain;\n'+wetHistoryGLSL+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 edgeLight=vec3(0.);
        if(uCoating==1){
          float skin=smoothstep(.071,.155,diffuseColor.r-diffuseColor.g*2.47);
          vec2 u=vSurface.xz+vSurface.y*vec2(.63,1.41)*(1.-skin);
          vec4 grain=texture2D(uGrain,u*3.85);
          vec4 tideFilm=texture2D(uGrain,u*1.37+vec2(.21,.565));
          vec4 pores=texture2D(uGrain,u*9.25-.17);
          vec2 visit=wetTrace(vSurface,false);
          float coat=1.-smoothstep(.1,2.4+8.7*grain.b,visit.y);
          float belt=mix(visit.x,smoothstep(.01,.5,visit.x),.59);
          float spray=wetHistory(vec3(vSurface.x,1.33,vSurface.z),false)*
            (1.-smoothstep(1.39,1.87,vSurface.y));
          float shell=smoothstep(.17,.32,diffuseColor.b+diffuseColor.g*.47)*(1.-skin);
          float speckle=smoothstep(.2,.76,grain.a+.41*tideFilm.a);
          float chalk=.24*shell+.072*skin;
          diffuseColor.rgb*=mix(.63+.7*grain.b+.35*(tideFilm.b-.5)+.18*speckle,1.,.38*skin);
          diffuseColor.rgb+=vec3(.92,.62,.4)*speckle*chalk;
          diffuseColor.rgb*=1.+(.43+.29*skin)*(pores.b-.5);
          diffuseColor.rgb+=vec3(.145,.086,.047)*skin*smoothstep(.22,.91,pores.a);
          diffuseColor.rgb*=1.-(.29+.13*shell-.17*skin)*belt;
          roughnessFactor=clamp(.36+.13*shell+.224*skin-.115*belt-.077*coat+.18*(tideFilm.b-.5),.21,.72);
          normal=normalize(normal+mat3(viewMatrix)*vec3(grain.rg-.5,tideFilm.r-.5)*
            (.28+.18*skin+.36*shell)+mat3(viewMatrix)*vec3(pores.rg-.5,0.)*(.31+.15*skin));
          float graze=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          edgeLight=skin*vec3(.081,.115,.148)*(.29+.71*spray+.34*coat)*graze*graze*(.68+.58*pores.b);
        }else if(uCoating==2){
          vec2 uvGear=vSurface.xy+vec2(.81,.36)*vSurface.z;
          vec4 fiber=texture2D(uGrain,uvGear*vec2(6.8,2.4));
          vec4 stain=texture2D(uGrain,uvGear*.92);
          diffuseColor.rgb*=.26+.67*stain.b+.55*fiber.b;
          diffuseColor.rgb+=vec3(.054,.051,.028)*smoothstep(.4,.81,stain.a*fiber.r);
          // The upper faces slope more gently than the boards beneath.
          // Keep the split stone out of the oak wash and the gable shade.
          float zenith=dot(normal,viewMatrix[1].xyz);
          bool slate=vSurface.y>6.23&&abs(zenith-.842)<.017;
          float eave=slate?0.:smoothstep(5.85,6.04,vSurface.y)*smoothstep(.121,.175,vSurface.z);
          vec4 ring=texture2D(uGrain,vSurface.xy*vec2(.32,6.6)+stain.rg*.029);
          diffuseColor.rgb*=mix(1.,.43+1.19*ring.b+.28*fiber.b,eave);
          vec2 wall=vSurface.zy-vec2(-2.435,4.15);
          float slope=8.16-vSurface.y-abs(wall.x)*.73;
          float eaves=1.-smoothstep(.12,.57,slope);
          float sill=length(max(vec2(0.),abs(vec2(abs(wall.x)-1.097,wall.y))-vec2(.39,.59)));
          if(!slate&&vSurface.x>.8&&vSurface.x<1.08){
            diffuseColor.rgb*=1.-.54*eaves;
            diffuseColor.rgb+=vec3(.11,.044,.009)*exp(-sill*6.);
          }
          if(slate)roughnessFactor=.968+.142*(stain.b-.52)+.074*(fiber.b-.55);
          else roughnessFactor-=.12*fiber.a;
          normal=normalize(normal+mat3(viewMatrix)*vec3(fiber.rg-.5,stain.g-.5)*.53);
          vec3 N=inverseTransformDirection(normal,viewMatrix);
          float lip=pow(max(0.,dot(N,normalize(vec3(.7,.28,-.61)))),7.);
          edgeLight=eave*(diffuseColor.rgb*vec3(.426,.304,.271)+
             vec3(.05,.035,.022)*lip*(.11+ring.b+.61*fiber.a));
        }
      `)
      .replace('#include <opaque_fragment>','outgoingLight+=edgeLight;\n#include <opaque_fragment>')
  }
}
