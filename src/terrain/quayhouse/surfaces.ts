import {
  TextureLoader, MeshStandardMaterial, RepeatWrapping, LinearMipmapLinearFilter,
  ClampToEdgeWrapping, type DataTexture, type Texture,
} from 'three'
import { wetHistoryGLSL, wetMap } from '../wetMap'
import type { Context } from '../../api'

// Begin both requests together with the rest of the harbor. If a file is
// unavailable, retain a locally generated neutral material on that surface.
function packed(filename:string,tile:boolean) {
  const slot = {map:null as Texture|null,failed:false}
  if(typeof document!=='undefined') {
    const res=new TextureLoader().load(import.meta.env.BASE_URL+'quayhouse/'+filename,undefined,undefined,()=>{
      slot.failed=true
      slot.map?.dispose()
      slot.map=null
    })
    res.name='Net loft | '+filename
    res.wrapS=res.wrapT=tile?RepeatWrapping:ClampToEdgeWrapping
    res.anisotropy=4
    res.minFilter=LinearMipmapLinearFilter
    slot.map=res
  }
  return {
    uniform:(grit:DataTexture)=>({get value(){return slot.failed?grit:slot.map??grit}}),
    dispose:()=>slot.map?.dispose(),
  }
}
const stone=packed('granite.webp',true), pine=packed('blue-pine.webp',false)
export const graniteUniform=stone.uniform
type Ctx=Pick<Context,'sim'>

const local = /* glsl */ `
  varying vec3 q;
  uniform sampler2D uGrit;
  uniform sampler2D uPorphyry;
  vec3 intoView(vec3 v) {
    return mat3(viewMatrix)*vec3(.020795*v.x+.999784*v.z,v.y,-.999784*v.x+.020795*v.z);
  }
  vec3 intoLoft(vec3 v) {
    vec3 n=inverseTransformDirection(v,viewMatrix);
    return vec3(.020795*n.x-.999784*n.z,n.y,.999784*n.x+.020795*n.z);
  }
  // The broad apricot band sits just above the open water. Grazing planes
  // catch its reflection as the lens travels through the doorway.
  float harborBounce(vec3 n) {
    return max(0.,dot(n,normalize(vec3(.71,.32,.62))));
  }
  vec3 skyBand(vec3 ray,float gloss) {
    float cloud=pow(max(0.,dot(ray,normalize(vec3(.53,.49,.73)))),5.);
    float horizon=pow(max(0.,dot(ray,normalize(vec3(.86,.09,.48)))),gloss);
    return vec3(.24,.31,.46)*cloud+vec3(1.,.615,.347)*horizon;
  }
`
function finish(ctx:Ctx|null,grit:DataTexture,kind:'masonry'|'pine'|'iron'|'glass',albedo:string,light:string,normal:string,rough:string,catchLight={value:0}) {
  const m=new MeshStandardMaterial({vertexColors:true,roughness:kind==='glass'?.42:.76,metalness:kind==='iron'?.39:0})
  const block=kind==='masonry'
  m.customProgramCacheKey=()=>block?'quayhouse-v4/masonry':'quayhouse-joinery'
  m.onBeforeCompile=shader=>{
    shader.uniforms.uGrit={value:grit}
    shader.uniforms.uPorphyry=stone.uniform(grit)
    if(ctx) shader.uniforms.uWetHistory={value:wetMap(ctx.sim)}
    else {
      shader.uniforms.uPine=pine.uniform(grit)
      shader.uniforms.uFinish={value:kind==='pine'?0:kind==='iron'?1:2}
      shader.uniforms.uPlateCatch=catchLight
    }
    shader.vertexShader=(block?'attribute vec2 cut; attribute float phase; varying vec3 vCut;\n':'')+
      'varying vec3 q;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nq=position;'+(block?'vCut=vec3(cut.x,cut.y*2.25,phase);':''))
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\n'+local+
        (block?wetHistoryGLSL+'varying vec3 vCut;':'uniform sampler2D uPine; uniform int uFinish; uniform float uPlateCatch;'))
      .replace('#include <color_fragment>','#include <color_fragment>\n'+albedo)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+rough)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+normal)
      .replace('#include <opaque_fragment>',light+'\n#include <opaque_fragment>')
  }
  if(kind==='masonry')m.addEventListener('dispose',stone.dispose)
  if(kind==='pine')m.addEventListener('dispose',pine.dispose)
  return m
}
export function masonryMaterial(ctx:Ctx,grit:DataTexture) {
  return finish(ctx,grit,'masonry',/* glsl */`
    vec3 wallNormal=intoLoft(normalize(vNormal));
    vec3 weights=wallNormal*wallNormal;
    weights*=weights;
    weights/=max(.01,dot(weights,vec3(1.)));
    vec3 tile=q*1.32+vCut.z*.263;
    vec4 fx=texture2D(uPorphyry,tile.zy);
    vec4 fy=texture2D(uPorphyry,tile.xz);
    vec4 fz=texture2D(uPorphyry,tile.xy);
    vec4 face=weights.x*fx+weights.y*fy+weights.z*fz;
    vec2 run=q.xy+vec2(.38,.89)*q.z;
    vec4 quarry=texture2D(uPorphyry,run*vec2(.55,.37));
    vec4 flint=texture2D(uGrit,run*3.47+vCut.z*.213);
    // A narrow vertical sample follows the down-face runnels. Stains
    // continue around the arris but stop where the block meets its bed.
    float path=q.x+q.z*.71+.026*quarry.a+.009*face.a;
    vec4 seepage=texture2D(uGrit,vec2(path,q.y*.204)*2.01+vCut.z*.17);
    float stream=seepage.b+.11*(flint.b-.5)+.09*(face.a-.45);
    float seep=smoothstep(.45,.77,stream);
    float upright=1.-abs(wallNormal.y);
    float stain=seep*upright*smoothstep(.03,.53,vCut.x+.46*quarry.a);
    float chips=clamp(vCut.x*.56+vCut.y+.25*(quarry.b-.5),0.,1.);
    float frost=smoothstep(.598,.801,face.b+.048*flint.a+.09*(quarry.b-.48));
    float crust=smoothstep(.35,.80,quarry.a*.68+face.a*.24+flint.b*.24);
    float lichen=crust*smoothstep(.18,.88,vCut.x*.62+wallNormal.y*.27+face.a*.57+flint.a*.09);
    // Loft-local positive x faces the sea. The lowest sill can be wet
    // while vertical jambs above it keep only spray and salt residue.
    float z=4.-.999784*q.x+.020795*q.z;
    float wet=wetHistory(vec3(0.,q.y,z),false)*(1.-smoothstep(1.55,1.65,q.y));
    float splash=1.-smoothstep(1.75,3.28,q.y+.31*quarry.b-.32*seep);
    float course=smoothstep(.03,.69,vCut.x+.36*chips+.11*flint.b);
    float damp=clamp(.13+wet+.48*splash+.28*lichen+.15*crust+.19*stain,0.,1.);
    float roughEdge=smoothstep(.41,.73,.53*face.b+.39*flint.b+.22*chips);
    float moss=smoothstep(.49,.89,lichen+.11*face.a+.29*splash+.062*roughEdge)*(.61+.39*splash);
    // Iron leaches down the damp central streak. Salt gathers in the
    // drying margins of those runs and under the chipped stone noses.
    float margin=1.-smoothstep(.018,.114,abs(stream-.579));
    float saltLine=course*splash*(1.-wet);
    float scale=saltLine*smoothstep(.38,.74,.49*margin*upright+.35*quarry.a+.31*chips+.16*face.a);
    float pore=1.-smoothstep(.212,.375,face.b+.24*(flint.b-.5));
    float glaze=smoothstep(.31,.74,.43*quarry.a+.34*face.b+.21*flint.b+.10*quarry.b);
    float patina=smoothstep(.21,.83,stain+.41*glaze+.12*seepage.a);
    float upward=max(0.,wallNormal.y);
    float film=clamp((damp+.12*upward)*(.29+.91*glaze),0.,1.);
    float shade=1.;
    bool gable=vCut.z>62.;
    float windowSpill=0.;
    float polish=0.;
    // Sunless reveals get most of their light from the open harbor.
    float cap=length(vec2(q.x,max(q.y-4.48,0.)));
    if(gable){
      vec2 opening=vec2(abs(q.y-4.15)-.76,min(abs(q.z+1.354),abs(q.z+3.548))-.56);
      windowSpill=exp(-length(max(opening,vec2(0.)))*3.);
      float shutters=length(max(opening-vec2(-.12,.39),vec2(0.)));
      shade=(.31+.43*smoothstep(.0,.14,shutters))*(.46+.54*smoothstep(.0,.36,5.67-q.y));
      shade*=.51+.49*smoothstep(1.86,2.25,q.y);
    }else{
      float lipShade=smoothstep(.89,1.12,cap+.06*face.a);
      shade*=mix(.28,1.,smoothstep(-.24,.105,q.z+.04*face.b));
      shade*=mix(.54+.46*lipShade,1.,smoothstep(.005,.13,q.z));
      shade*=mix(.69,1.,smoothstep(.0,.17,abs(q.y-4.412)+max(0.,q.z-.112)));
      shade*=.67+.33*smoothstep(.0,.094,abs(q.y-2.52)+max(0.,q.z-.105));
      shade*=.55+.45*smoothstep(.0,.39,5.92-q.y);
      // The baskets cast a broad occlusion ellipse across their landing.
      if(abs(q.y-1.921)<.148) {
        float pot=length((q.xz-vec2(1.34,.28))/vec2(.48,.52));
        float shelf=1.-smoothstep(.016,.148,abs(q.y-1.921));
        shade*=1.-.84*(1.-smoothstep(.33,1.04,pot))*shelf;
        // Keep a soft foot under the corks at the front edge of the stone.
        float cork=min(length(q.xz-vec2(1.226,.794))/.113,length(q.xz-vec2(1.461,.755))/.083);
        shade*=1.-shelf*(.84*exp(-cork*cork*2.15)+.145*exp(-cork*cork*.73));
        // Between the corks the light rope lies briefly on the flag.
        vec2 tail=q.xz-vec2(1.354,.854);
        vec2 lay=vec2(tail.x,tail.y+.21*tail.x)/vec2(.048,.023);
        shade*=1.-.84*shelf*exp(-dot(lay,lay));
      }
      // Fronds retain moisture in the worn grooves under the two jambs.
      if(q.y<3.33) {
        vec3 tuft=(q-vec3(-.947,2.532,.188))/vec3(.235,.411,.309);
        vec3 ledge=(q-vec3(-1.081,2.22,.57))/vec3(.255,.246,.44);
        vec3 edge=(q-vec3(.912,2.694,.127))/vec3(.161,.613,.142);
        float wrack=min(dot(tuft,tuft),min(dot(ledge,ledge),dot(edge,edge)));
        shade*=.34+.66*smoothstep(.06,1.03,wrack);
      }
      // The top landing starts at the recessed door between the jambs.
      // Each lower tread begins at the previous stone's projecting lip.
      if(q.z>-.16 && q.y<2.596 && abs(q.x)<1.06) {
        float tread=clamp(floor((q.z-.310)/.244)+1.,0.,3.);
        float start=tread<.5?mix(-.12,.094,smoothstep(.49,.59,abs(q.x))):.100+.244*tread;
        float heel=q.z-start;
        float top=2.52-.205*tread;
        float occlusion=(1.-smoothstep(.012,.15,heel))*(1.-smoothstep(.019,.068,abs(q.y-top)));
        float span=1.-smoothstep(.91,1.06,abs(q.x));
        shade*=1.-.58*occlusion*smoothstep(-.034,.0,heel)*span;
        // Mineral wash runs down the newly opened planes. Hold it in
        // the undercut and leave a broken pale line on the lower lip.
        float scar=span*smoothstep(.18,.60,vCut.y)*upright;
        float runnel=scar*smoothstep(.41,.68,stream);
        shade*=1.-.19*runnel-.11*scar*max(0.,-wallNormal.y);
        scale+=.42*scar*(1.-wet)*(1.-seep)*upward;
        // Foot traffic polishes short stretches just behind each nose.
        // The rougher ends, high threshold and creel apron stay dull.
        if(q.z>.39 && q.y>1.82){
          float travel=q.z-.253+.026*(quarry.a-.45);
          float stepNo=floor(travel/.244+.5);
          float offset=travel-.244*stepNo;
          float band=1.-smoothstep(.018,.122,abs(offset));
          // The walker changes feet. Broad areas of polished granite
          // catch the sky across the hollow, with grain at the margins.
          float foot=q.x+(stepNo==2.?-.113:.094)+.08*(quarry.a-.45);
          float walk=1.-smoothstep(.095,.58,abs(foot));
          polish=band*walk*upward*smoothstep(1.82,1.89,q.y);
          film=mix(film,.50+.36*quarry.a,.72*polish);
        }
      }
      // Follow the split cut into the buttress cap and two broken noses.
      // A single plane passes through both faces of each block. Grain
      // breaks up the pale side of the seam as it rolls over the edge.
      if(q.y>1.73 && q.y<2.34 && q.z>.12 && q.x<.65) {
        float plane=0., strength=0.;
        if(q.x<-1.01) {
          plane=.66*(q.x+1.275)+q.z-.407+.16*(q.y-2.20);
          strength=smoothstep(1.962,2.109,q.y)*(1.-smoothstep(-1.137,-1.01,q.x));
        }else if(q.z>.35 && q.z<.63 && q.y>2.13) {
          plane=q.x-.316-.64*(q.y-2.233)-.61*(q.z-.588);
          strength=.80*smoothstep(2.13,2.25,q.y)*smoothstep(.35,.423,q.z);
        }else if(q.z>.844 && q.y<1.93) {
          plane=q.x-.544+.73*(q.y-1.823)+.52*(q.z-1.076);
          strength=.57*smoothstep(1.73,1.87,q.y)*smoothstep(.844,.921,q.z);
        }
        if(strength>0. && abs(plane)<.068) {
          float split=plane+.012*(quarry.a-.5)+.008*(face.b-.5)+.004*(flint.b-.5);
          float seam=1.-smoothstep(.001,.012,abs(split));
          float vein=1.-smoothstep(.003,.027,abs(split-.014-.007*face.a));
          float quartz=smoothstep(.31,.74,quarry.a*.44+face.a*.57+.19*face.b);
          shade*=1.-strength*seam*(.21+.29*quartz);
          scale+=.35*strength*vein*quartz;
        }
      }
    }
    shade*=1.-.27*vCut.x;
    shade*=1.-.30*smoothstep(.55,1.,vCut.x)*smoothstep(.22,.97,-wallNormal.y);
    // Some lintels have been replaced with denser, cooler stone.
    float density=fract(vCut.z*.518);
    vec3 mineral=mix(vec3(.72,.808,.963),vec3(1.03,1.012,.99),.52*face.a+.54*density);
    mineral*=mix(vec3(1.),vec3(.81,.62,.46),stain*(.46+.42*course+.24*splash));
    mineral*=mix(vec3(1.),vec3(.91,.86,.72),smoothstep(.49,.79,quarry.a)*crust);
    shade*=1.-.32*pore;
    shade*=1.-.11*saltLine-.079*patina;
    diffuseColor.rgb*=mineral*(.492+1.03*face.b+.214*(quarry.b-.5)+.177*(flint.b-.5));
    diffuseColor.rgb*=mix(vec3(1.),vec3(.41,.633,.31),moss);
    diffuseColor.rgb+=vec3(.082,.077,.068)*frost*(.14+.87*chips);
    diffuseColor.rgb+=vec3(.142,.114,.084)*scale;
    diffuseColor.rgb*=shade*(1.-.43*damp);
  `, /* glsl */`
    vec3 rockN=intoLoft(normal);
    vec3 eye=intoLoft(normalize(vViewPosition));
    vec3 ray=reflect(-eye,rockN);
    float sheen=pow(max(0.,rockN.x),1.65)*(gable?.16:1.);
    float lip=chips*max(0.,rockN.y*.63+rockN.x*.69);
    float bounce=harborBounce(rockN);
    float access=gable?.09:smoothstep(-.148,.083,q.z+.078*face.b);
    access*=1.-.47*smoothstep(5.18,5.91,q.y);
    float grain=.77+.389*roughEdge+.181*flint.a;
    // Keep the sheltered inner faces dark and break up the edge of the
    // light on each cut with minute changes in the mineral surface.
    float reveal=(1.-smoothstep(.6,.69,cap))*smoothstep(-.19,.03,q.z)*smoothstep(2.51,2.61,q.y);
    outgoingLight+=diffuseColor.rgb*vec3(1.21,.838,.536)*(sheen+.6*lip+1.16*bounce*access*grain+.58*reveal);
    float glint=pow(max(0.,dot(rockN,normalize(vec3(.37,.21,.88)))),15.);
    outgoingLight+=vec3(.21,.112,.052)*glint*access*shade*(.3+damp)*(.19+chips+.29*frost);
    float fresnel=pow(1.-clamp(dot(eye,rockN),0.,1.),3.);
    vec3 wetSky=skyBand(ray,25.);
    outgoingLight+=wetSky*(.082+.41*film)*(.28+roughEdge+.79*fresnel)*access*shade;
    // Pooled water on the nearly horizontal treads sees the western sky
    // behind the viewer. A chipped vertical edge catches the opposite shore.
    float level=upward*upward*upward*upward*(1.-smoothstep(2.40,2.85,q.y));
    if(level>0.) {
      vec3 recess=skyBand(vec3(ray.x,ray.y*.67,abs(ray.z)),18.);
      outgoingLight+=recess*level*shade*film*(.083+.29*glaze+.48*fresnel+.46*polish);
    }
    // Damp minerals catch pinpoints from the warm interval below the
    // cloud bank, broad enough to remain stable through a camera move.
    float mica=pow(max(0.,dot(rockN,normalize(vec3(.56,.16,.81)))),24.);
    outgoingLight+=vec3(.55,.38,.256)*access*shade*mica*film*(.16+scale+.77*frost);
    outgoingLight+=vec3(.056,.065,.085)*film*(.21+.76*glaze+.65*frost)*level*shade;
    // Scatter cool light from the harbor into the shadowed stones at
    // the foot of the stairs. Leave their recessed bedding in shadow.
    if(q.y<1.91 && q.z>.93) {
      float toe=smoothstep(.93,1.23,q.z)*(1.-smoothstep(1.68,1.91,q.y));
      outgoingLight+=vec3(.027,.032,.043)*toe*shade*(.12+.92*face.b+.42*quarry.a)*max(0.,rockN.z);
    }
    // Preserve the saturated edge of a reflection at glancing incidence.
    // Let the mineral colour show through the quiet centre of a wet sill.
    vec3 excess=max(outgoingLight-vec3(.245-.067*polish),vec3(0.));
    outgoingLight-=level*.91*excess*excess/(.48+excess);
    outgoingLight+=vec3(.094,.031,.005)*windowSpill;
    float leak=exp(-abs(q.y-2.516)*38.-max(0.,q.z+.108)*13.)*(1.-smoothstep(.25,.56,abs(q.x)));
    outgoingLight+=vec3(.197,.071,.012)*leak*(.29+1.14*face.b);
  `, /* glsl */`
    vec3 dx=vec3(0.,fx.g-.49,fx.r-.49);
    vec3 dy=vec3(fy.r-.49,0.,fy.g-.49);
    vec3 dz=vec3(fz.rg-.49,0.);
    vec3 cutN=dx*weights.x+dy*weights.y+dz*weights.z;
    cutN*=.759+chips*.47+stain*.14;
    cutN+=vec3(seepage.r-.5,.0,seepage.g-.5)*.22*stain;
    cutN+=vec3(flint.rg-.5,flint.g-.5)*.23;
    normal=normalize(normal+intoView(cutN*(1.-.34*film*glaze-.38*polish)));
  `,`
    roughnessFactor=clamp(.77-.243*film-.08*damp+.11*(face.b-.5)+.072*upward*(1.-wet),.39,.91);
  `)
}

// The painted boards, fittings and glass all use the same loft coordinates.
// Select once per draw so all fragments take the same texture branches.
function joinery(grit:DataTexture,kind:'pine'|'iron'|'glass',catchLight?:{value:number}) {
  return finish(null,grit,kind,/* glsl */`
  vec4 paint, flake, scar;
  float scratch, stripped, shade, rust, pit, worn;
  bool oak, plate;
  if(uFinish==0){
    vec2 coords=(q.xy-vec2(-.57,2.52))/vec2(1.14,2.58);
    paint=texture2D(uPine,coords);
    vec4 grime=texture2D(uGrit,vec2(q.x*1.47,q.y*.21));
    // The lower pigment has been scrubbed by wet ropes. Chips above it
    // collect around the pull and the grain ribs beneath the old straps.
    flake=texture2D(uPorphyry,q.xy*vec2(2.24,.789));
    vec4 salt=texture2D(uGrit,q.xy*vec2(2.64,1.43));
    float tideLine=1.-smoothstep(2.63,3.22,q.y+.24*(grime.b-.5));
    vec2 hand=(q.xy-vec2(.188,3.68))/vec2(.26,.35);
    float touch=exp(-dot(hand,hand)*1.27);
    float wear=touch+.51*tideLine;
    scratch=smoothstep(.53,.79,.63*flake.a+.36*grime.b+.21*salt.a);
    float fleck=smoothstep(.625,.866,flake.b*.55+salt.b*.364+.22*paint.b+.17*scratch);
    stripped=smoothstep(.075,.72,paint.a+.39*wear*scratch+.18*scratch*fleck);
    float radius=length(vec2(q.x,max(0.,q.y-4.48)));
    float jamb=smoothstep(.007,.155,.573-radius);
    shade=(.30+.70*jamb)*(.47+.53*smoothstep(2.54,2.81,q.y));
    float strap=min(abs(q.y-2.945),abs(q.y-4.464));
    float hinge=(1.-smoothstep(.046,.084,strap))*(1.-smoothstep(.28,.43,q.x));
    // The shadow follows the lobes of the forging and the square heel
    // of the lock. Both stand clear of the dips between the boards.
    vec2 stamp=(q.xy-vec2(.191,3.837))/vec2(.10,.127);
    float r2=max(.001,dot(stamp,stamp));
    float pair=(stamp.x*stamp.x-stamp.y*stamp.y)/r2;
    float staple=sqrt(r2)-(.82+.30*pair*pair);
    float lock=length(max(vec2(0.),abs(q.xy-vec2(.191,3.543))-vec2(.026,.075)));
    float ring=abs(length(q.xy-vec2(.191,3.722))-.106);
    vec2 plate=(q.xy-vec2(.007,4.695))*mat2(.997,-.078,.078,.997);
    float signShadow=length(max(vec2(0.),abs(plate)-vec2(.127,.065)));
    shade*=.16+.84*smoothstep(-.09,.37,staple);
    shade*=.19+.81*smoothstep(.001,.034,lock);
    shade*=.63+.37*smoothstep(.01,.06,ring);
    shade*=.33+.67*smoothstep(.015,.060,signShadow);
    shade*=1.-.82*hinge;
    float tone=clamp(.075+1.79*paint.b+.371*(grime.b-.5)+.36*(flake.b-.5),.07,1.72);
    vec3 raw=mix(vec3(.13,.071,.036),vec3(.39,.271,.137),grime.b);
    float bleach=smoothstep(.323,.782,.58*grime.b+.27*salt.b+.19*flake.a+.31*wear);
    vec3 pigment=mix(diffuseColor.rgb*vec3(.76,.94,1.03),vec3(.205,.292,.312),.47*bleach);
    pigment+=vec3(.116,.121,.107)*fleck*(.2+.52*bleach);
    diffuseColor.rgb=mix(pigment,raw,stripped)*tone;
    // Rust trails follow the timber below the lower edges of the straps
    // and fan out at the older pin holes, especially beside the pull.
    float below=(q.y>3.65?4.464:2.945)-q.y;
    float shift=q.x+.026*(paint.b-.48);
    float pin=min(min(abs(shift+.151),abs(shift-.021)),min(abs(shift-.196),abs(shift-.336)));
    float trail=smoothstep(.0,.034,below)*(1.-smoothstep(.048,.327,below));
    float bleedRust=smoothstep(.48,.81,grime.b+.23*scratch+.23*(1.-smoothstep(.003,.026,pin)));
    bleedRust*=trail*(1.-smoothstep(.33,.41,q.x));
    float stain=abs(shift-.191+.007*(salt.b-.5));
    float drip=max(0.,1.-stain/.053)*smoothstep(3.142,3.491,q.y)*(1.-smoothstep(3.48,3.54,q.y));
    bleedRust+=.84*drip*smoothstep(.32,.67,paint.b+.48*grime.b);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.164,.055,.018),bleedRust*.62);
    diffuseColor.rgb*=1.-.19*tideLine;
    diffuseColor.rgb*=shade;
  }else if(uFinish==1){
    oak=q.z<-.178||(q.z<=-.0779&&length(vec2(q.x,max(0.,q.y-4.48)))>.529);
    plate=q.y>4.59&&abs(q.x)<.214&&!oak;
    vec2 st=oak?vec2(q.x*2.+q.z,q.y*.34):q.xy+q.z*vec2(.64,.93);
    // The pull swings about a horizontal axis. Its distance from the
    // pivot, like x, is unchanged through the stroke. Anchor the pits
    // and the polished heel in those coordinates on the entire fitting.
    bool pull=abs(q.x-.191)<.137 && q.y>3.443 && q.y<3.997;
    float arc=length(q.yz-vec2(3.8255,-.049));
    if(pull)st=vec2(q.x,3.8255-arc);
    scar=texture2D(uPorphyry,st*3.85);
    vec4 bloomScale=texture2D(uGrit,st*1.83);
    rust=smoothstep(.43,.77,scar.a*.45+bloomScale.b*.46+scar.b*.35);
    pit=smoothstep(.59,.8,scar.b);
    worn=pull?smoothstep(.084,.209,arc)*(1.-smoothstep(.231,.254,arc)):
      smoothstep(-.081,-.035,q.z)*(1.-smoothstep(3.66,3.815,q.y));
    float outerEdge=smoothstep(.064,.15,length((q.xy-vec2(.019,4.702))*vec2(1.,1.65)));
    rust=(oak?0.:plate?smoothstep(.72,1.,rust)*(.064+.74*outerEdge):rust)*(1.-.67*worn);
    float verdigris=smoothstep(pull?.485:.55,.76,scar.b*.52+bloomScale.b*.33+scar.a*.17)*(1.-worn);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.194,.064,.022),rust);
    if(!oak&&!plate)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.099,.168,.129),verdigris);
    diffuseColor.rgb*=.54+.83*scar.b-.12*pit;
    if(oak){
      float stop=length(vec2(q.x,max(0.,q.y-4.48)));
      float bevel=1.-smoothstep(.001,.009,abs(stop-.534));
      diffuseColor.rgb*=(.46+.83*(1.-smoothstep(.54,.575,stop))+.52*bevel);
    }
    if(plate)diffuseColor.rgb*=1.21;
  }
  `, /* glsl */`
  if(uFinish==0){
    float seam=exp(-abs(q.y-2.527)*91.)*(1.-smoothstep(.16,.57,abs(q.x)));
    outgoingLight+=vec3(.26,.091,.016)*seam*(.39+1.38*paint.b);
    vec3 boardN=intoLoft(normal);
    vec3 eye=intoLoft(normalize(vViewPosition));
    float bounce=harborBounce(boardN);
    float dry=.64+.86*paint.b;
    outgoingLight+=diffuseColor.rgb*vec3(.832,.516,.25)*bounce*dry;
    outgoingLight+=vec3(.029,.022,.016)*shade*(.047+paint.b)*max(0.,boardN.z);
    outgoingLight+=skyBand(reflect(-eye,boardN),21.)*shade*(.006+.011*paint.b)*(1.-.84*stripped);
    outgoingLight+=vec3(.026,.031,.043)*shade*max(.0,boardN.x)*(.55+paint.b);
  }else if(uFinish==1){
    vec3 ironN=intoLoft(normal);
    float lith=pow(max(0.,dot(ironN,normalize(vec3(1.,.61,.24)))),2.);
    float sky=pow(max(0.,dot(ironN,normalize(vec3(.31,.69,.51)))),5.);
    if(oak){
      outgoingLight+=vec3(.014,.008,.006)*(.35+.92*scar.b)*smoothstep(-.156,-.066,q.z);
    }else{
      vec3 ray=reflect(-intoLoft(normalize(vViewPosition)),ironN);
      float shine=(1.-rust*.84)*(1.-pit*.55);
      outgoingLight+=vec3(.248,.124,.069)*lith*(.27+scar.b)*shine;
      outgoingLight+=vec3(.17,.19,.24)*sky*(.66+.65*worn)*shine;
      outgoingLight+=diffuseColor.rgb*vec3(.77,.49,.26)*harborBounce(ironN);
      outgoingLight+=skyBand(ray,46.)*shine*(plate?.023:.083+.46*worn)*(.39+.83*scar.b);
      float strip=pow(max(0.,1.-abs(ray.y-.083)),28.)*smoothstep(-.33,.46,ray.x);
      outgoingLight+=vec3(1.08,.61,.316)*strip*shine*(.062+.87*worn)*(.44+.81*scar.b);
      if(plate){
        outgoingLight+=diffuseColor.rgb*.083;
        outgoingLight+=vec3(.65,.35,.114)*diffuseColor.r*uPlateCatch*(1.-smoothstep(4.79,4.82,q.y));
      }
    }
  }else{
    // The workshop and the glass share one opaque pass. Project the
    // sight line out from each fitting to the old glass at x=1.060.
    float bench=step(-2.43,q.z);
    vec2 room=q.zy-vec2(mix(-3.548,-1.354,bench),4.15);
    vec3 eye=intoLoft(normalize(vViewPosition));
    vec2 cut=room+eye.zy*((1.06-q.x)/max(.12,eye.x));
    vec2 cell=cut-vec2(.196*sign(cut.x),.403*floor(cut.y/.403+.5));
    vec4 seed=texture2D(uGrit,cut*vec2(.93,.41)+vec2(bench,.37));
    vec2 bow=cell*vec2(.096,.061)+.024*(seed.rg-.5);
    vec3 glass=normalize(vec3(1.,bow.y,bow.x));
    vec3 ray=reflect(-eye,glass);
    float grazing=1.-clamp(dot(eye,glass),0.,1.);
    float reflection=.078+.922*grazing*grazing*grazing*grazing*grazing;
    float mist=1./(1.+23.*abs(ray.y-.04));
    vec3 sky=vec3(.076,.126,.236)+mist*vec3(.36,.32,.371)+skyBand(ray,23.);
    // In the lower lights the reflected sky meets the water under
    // the slip. Widen the reflection where the glass rolls into putty.
    float stripe=1./(1.+164.*(ray.y+.163)*(ray.y+.163));
    sky+=vec3(.204,.279,.383)*stripe*(.57+.69*seed.b);
    float border=smoothstep(.138,.181,max(abs(cell.x),abs(cell.y)));
    sky*=1.-.46*border;
    // Both light pools follow the fixtures. Reserve the brightest
    // response for the mantle and preserve the dim hem of each shade.
    vec2 lamp=mix(vec2(.109,-.073),vec2(-.225,.28),bench);
    vec2 delta=room-lamp;
    float pool=.18+1.28/(1.+10.*dot(delta,delta));
    float ceiling=1.-.64*smoothstep(.3,.63,abs(room.y));
    float dim=1.-.58*smoothstep(.247,.421,abs(room.x));
    float fire=smoothstep(.55,.91,diffuseColor.b);
    vec3 lit=diffuseColor.rgb*vec3(1.57,.885,.58)*pool*ceiling*dim;
    lit+=vec3(1.31,.63,.073)*fire;
    float scatter=.047+.058*border+.067*pool;
    vec3 warm=vec3(1.,.41,.157)*pool*ceiling;
    outgoingLight=mix(mix(lit,warm,scatter)*(.97+.057*seed.b),sky,reflection+.045*(1.-reflection));
  }
  `,`
  if(uFinish==0){
    normal=normalize(normal+intoView(vec3((paint.rg-.49)*1.02+(flake.rg-.49)*.3*scratch,0.)));
  }else if(uFinish==1){
    normal=normalize(normal+intoView(vec3(scar.rg-.49,0.))*(.28+.48*rust));
  }
  `,`
  if(uFinish==0){
    roughnessFactor=clamp(.62+.19*stripped+.16*(paint.b-.5),.44,.89);
  }else if(uFinish==1){
    roughnessFactor=oak?.82:.37+.42*rust+.1*pit-.19*worn;
  }
  `,catchLight)
}

export function pineMaterial(_ctx:Ctx,grit:DataTexture) {
  return joinery(grit,'pine')
}
export function ironMaterial(_ctx:Ctx,grit:DataTexture,catchLight:{value:number}) {
  return joinery(grit,'iron',catchLight)
}
export function lamplight(grit:DataTexture) {
  return joinery(grit,'glass')
}
