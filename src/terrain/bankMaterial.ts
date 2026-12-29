import type { DataTexture, MeshLambertMaterial } from 'three'
import type { Sim } from '../api'
import { graniteUniform } from './quayhouse/surfaces'
import { wetHistoryGLSL, wetMap } from './wetMap'

/** The stone, turf, strand and footpath share one draw. The mesh carries
 * packed colour including contact shade, turf cover, blade height and path. */
export function weatherBank(material:MeshLambertMaterial, grit:DataTexture, sim:Sim) {
  const wet=wetMap(sim)
  material.customProgramCacheKey=()=> 'mainland-granite'
  material.onBeforeCompile=shader=>{
    shader.uniforms.uGrit={value:grit}
    shader.uniforms.uGranite=graniteUniform(grit)
    shader.uniforms.uWetHistory={value:wet}
    shader.uniforms.uBankSea={get value(){return sim.sea}}
    const varying='varying vec3 bank, cover;\n'
    shader.vertexShader='attribute vec3 harborLamps;\n'+varying+shader.vertexShader
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb*=vColor.rgb;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nbank=position;cover=harborLamps;')
    shader.fragmentShader=varying+wetHistoryGLSL+/* glsl */`
      uniform sampler2D uGrit, uGranite;
      uniform float uBankSea;
      // The joint runs along (.38,.273,1) in the dipping bed y=.33z-.15x.
      // Columns take its two tangents and upward normal back to world axes.
      const mat3 bedFrame=mat3(.92825,-.23451,-.28871,
                              .14102, .94014,-.31025,
                              .34419, .24727, .90576);
    `+shader.fragmentShader
      .replace('#include <map_fragment>','')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        vec3 faceN=normal*mat3(viewMatrix);
        vec3 p=bank*bedFrame, bedN=faceN*bedFrame;
        // The true area of each projection vanishes at a grazing angle,
        // even on a rounded corner where the smooth normal points elsewhere.
        vec3 dpX=dFdx(p), dpY=dFdy(p);
        vec3 area=abs(cross(dpX,dpY));
        vec3 w=area*(.048+bedN*bedN);
        w/=max(1.e-12,dot(w,vec3(1.)));
        vec3 tile=p*vec3(.421,.531,.383);
        vec4 xRock=texture2D(uGranite,tile.zy);
        vec4 yRock=texture2D(uGranite,tile.xz*1.23+vec2(.21,.63));
        vec4 zRock=texture2D(uGranite,tile.xy+vec2(.46,.17));
        vec2 sampleBA=w.x*xRock.ba+w.y*yRock.ba+w.z*zRock.ba;
        float grain=sampleBA.x-.465, iron=sampleBA.y-.292;
        // A coarser field runs across the fractures. Fade its influence
        // where the face lies parallel to this fourth projection.
        vec2 wash=vec2(.7071*(p.x+p.z),.40825*(2.*p.y+p.z-p.x));
        float spread=smoothstep(.055,.34,abs(dot(bedN,vec3(.57735,.57735,-.57735))));
        vec2 mixBA=(texture2D(uGrit,wash*.183).ba-vec2(.494,.127))*spread;
        float broad=mixBA.x, chips=mixBA.y;

        // Strike joints and dipping beds cross several blocks at a time.
        // A fault tapers along its length, opens near the intertidal zone
        // and frays into mineral inclusions on either side of the dark core.
        float level=bank.y+.31*broad+.108*iron+.096*grain;
        float scour=1.-smoothstep(.93,1.88,level);
        vec2 cut=vec2(p.x+.122*p.y,p.y+.122*p.x-.11*p.z)*vec2(.551,.721);
        vec2 seed=fract(floor(cut)*vec2(.317,.719)+vec2(.43,.81));
        vec2 gap=fract(cut)-.24-.52*fract(seed*(seed+3.71));
        vec2 along=vec2(p.z+.42*p.y,p.x-.28*p.z)*vec2(.151,.119);
        vec2 reach=abs(fract(along+seed)-.5);
        gap+=vec2(.044,-.032)*broad+.008*iron+.012*grain+.213*reach*reach;
        vec2 fault=1.-smoothstep(vec2(.159),vec2(.403),reach+.108*broad-.08*iron);
        vec2 width=vec2(.012,.016)*(.83+.58*seed+.73*scour);
        vec2 pixel=.003+.55*fwidth(cut);
        vec2 core=1.-smoothstep(.17*width,width+pixel,abs(gap));
        vec2 seam=fault*core*min(vec2(1.),1.22*width/(pixel+.46*width));
        vec2 rimCut=fault*(1.-core)*(1.-smoothstep(width,3.5*width+pixel,abs(gap)));
        float rind=max(rimCut.x,rimCut.y);
        float split=max(seam.x,seam.y);
        float pore=1.-smoothstep(-.201,-.077,grain+.09*broad);
        float joint=clamp(split+.61*pore,0.,1.);
        // Light is lost where adjacent normals converge inside a fold.
        float bend=dot(dFdx(bedN),dpX)+dot(dFdy(bedN),dpY);
        float fold=clamp(-.14*bend/(dot(dpX,dpX)+dot(dpY,dpY)+1.e-7),0.,1.);

        // Row 63 is the near reach from z=-7 inland. The stone holds water
        // longer in a joint. Free water drains before the pores dry out.
        float wick=clamp(.39+.81*joint-.81*broad+.47*iron-.69*grain,0.,1.);
        float poreY=bank.y-clamp(.011+.157*wick+.064*chips,.002,.18);
        vec2 history=wetTrace(vec3(bank.x,poreY,bank.z),false);
        // Wind and spray feather the upper limit of saturation. Keep the
        // moving water's reflection locked to the measured surface.
        float cap=1.-smoothstep(1.204,1.49,poreY+.062*broad+.043*grain);
        float edge=bank.y-uBankSea+.054*grain+.081*broad;
        float washLine=1.-smoothstep(.012,.178,edge+.057-.116*wick);
        float soak=max(washLine,cap*smoothstep(.014,.62,history.x*(.86+.71*wick)));
        float skin=cap*(1.-smoothstep(.27,4.2+10.1*wick,history.y));
        float spray=1.-smoothstep(1.15,2.04,level-.17*wick);
        float seaweed=spray*smoothstep(-.071,.265,iron-.58*broad+.47*chips-.4*grain+.28*rind);
        float chalk=(1.-smoothstep(.01,.161,abs(level-1.491)))*
                    smoothstep(-.13,.28,grain+.56*chips+.5*broad+.27*iron);
        float lichen=(1.-spray)*smoothstep(.17,.53,iron+.58*broad+.39*chips-.45*grain);

        // Let the baked undercuts shade quartz, salt and growth as well as
        // the substrate. The broad green/brown mats break at the path edge.
        float blade=step(.25,cover.y);
        float path=smoothstep(.17,.78,cover.z+.24*grain+.21*chips);
        float turf=max(blade,(1.-path)*smoothstep(.236,.77,cover.x+.58*broad-.42*grain+.33*iron));
        float oxide=smoothstep(-.27,.38,iron+.54*broad-.46*grain);
        vec3 stone=mix(vec3(.81,.91,1.016),vec3(1.19,.95,.81),oxide);
        stone*=mix(vec3(1.),vec3(.65,.78,.37),lichen);
        stone*=mix(vec3(1.),vec3(.56,.683,.329),seaweed);
        stone*=1.-.185*spray;
        stone+=rind*mix(vec3(.29,.245,.17),vec3(-.136,-.092,-.112),scour);
        stone+=vec3(.58,.54,.44)*chalk;
        stone=mix(stone,vec3(1.061,1.03,.99)*(.98+.29*chips),path);
        vec3 sod=mix(vec3(.64,.924,.53),vec3(1.13,1.04,.81),
                     smoothstep(-.29,.36,broad+.73*iron+.37*grain));
        float shade=(1.-.763*joint*(1.-turf)*(1.-path))*(1.-.38*fold);
        float value=clamp(1.02+1.79*grain+.32*broad+.23*chips,.31,1.97);
        diffuseColor.rgb*=mix(stone,sod,turf)*shade*mix(value,1.,.78*blade+.17*path);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.45,.493,.55),soak);

        // Project each packed slope back to the stone, then remove its
        // component normal to the surface. A continuous film fills pits.
        vec3 slope=w.x*vec3(0.,xRock.g-.486,xRock.r-.486)
                  +w.y*vec3(yRock.r-.486,0.,yRock.g-.486)
                  +w.z*vec3(zRock.rg-.486,0.);
        slope.xy-=.135*sign(gap)*(seam+.36*rimCut)*(1.-turf)*(1.-path);
        slope-=bedN*dot(bedN,slope);
        vec3 rockN=normalize(faceN+(bedFrame*slope)*(1.83-.49*skin)*(1.-blade));
        normal=mat3(viewMatrix)*rockN;
      `)
      .replace('#include <opaque_fragment>', /* glsl */`
        // Weak warm grazing light from the open harbour. Only exposed,
        // freshly wetted facets reflect the sky or a pool of moonlight.
        float lip=max(.0,dot(rockN,normalize(vec3(.64,.42,-.67))));
        outgoingLight+=diffuseColor.rgb*vec3(.324,.206,.124)*(lip+.44*cover.y);
        // Thin stems transmit diffuse light, even on the shaded side.
        // Limit the contrast between the dark root and the pale tip.
        outgoingLight=mix(outgoingLight,diffuseColor.rgb*vec3(.711,.652,.548),.31*blade);
        float film=max(washLine,skin)*smoothstep(-.061,.018,edge);
        if(film>0.){
          vec3 ray=reflect(-geometryViewDir,normal);
          float skyY=dot(ray,viewMatrix[1].xyz);
          float rim=1.-clamp(dot(geometryViewDir,normal),0.,1.);
          float horizon=1.-smoothstep(.019,.28,abs(skyY-.093));
          vec3 sky=mix(vec3(.009,.014,.027),vec3(.118,.153,.236),smoothstep(-.31,.86,skyY));
          sky+=vec3(.134,.089,.073)*horizon;
          #if NUM_DIR_LIGHTS > 0
            float moon=pow(max(.0,dot(ray,directionalLights[0].direction)),48.);
            sky+=directionalLights[0].color*(.102*moon);
          #endif
          float access=smoothstep(.011,.139,vColor.g)*shade*(1.-.53*seaweed);
          float gloss=clamp(.53+1.41*grain-.37*broad+.48*iron,.09,1.);
          outgoingLight+=sky*access*gloss*(.26+1.13*rim*rim)*film;
        }
        #include <opaque_fragment>
      `)
  }
}
