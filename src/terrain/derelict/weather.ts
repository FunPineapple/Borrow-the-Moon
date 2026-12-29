import { DoubleSide, MeshStandardMaterial, type DataTexture } from 'three'
import type { Context } from '../../api'
import { runoffGLSL } from '../tidemark/runoff'
import { wetHistoryGLSL, wetMap } from '../wetMap'
import { graniteUniform } from '../quayhouse/surfaces'

/** The same shingle and wetness history as the foreshore. Sample vertical
 * stone in three planes and the planking in its own local grain direction. */
export function saltStain(ctx:Pick<Context,'sim'>,grit:DataTexture,ghost={value:0},plate={value:0}){
  const mat=new MeshStandardMaterial({vertexColors:true,roughness:.72})
  mat.shadowSide=DoubleSide
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uWetHistory={value:wetMap(ctx.sim)}
    shader.uniforms.uGrit={value:grit}
    shader.uniforms.uLostPlate=ghost
    shader.uniforms.uPlateCatch=plate
    shader.uniforms.uGranite=graniteUniform(grit)
    shader.vertexShader='attribute vec4 ruin; varying vec3 saltP; varying vec4 cut;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nsaltP=position;cut=ruin;')
    shader.fragmentShader=wetHistoryGLSL+runoffGLSL+'\nvarying vec3 saltP; varying vec4 cut; uniform sampler2D uGrit, uGranite; uniform float uLostPlate, uPlateCatch;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        int kind=int(cut.x+.5);
        vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix);
        vec3 w=wn*wn; w*=w;w/=max(.01,dot(w,vec3(1.)));
        vec3 p=saltP*1.03;
        vec4 fx=texture2D(uGranite,p.zy),fy=texture2D(uGranite,p.xz),fz=texture2D(uGranite,p.xy);
        vec4 fine=fx*w.x+fy*w.y+fz*w.z;
        // Follow the course in its local direction. A purely world-space
        // diagonal map would turn into slashes on the angled doorway.
        vec2 bed=vec2(cut.z+.127*saltP.y+.138*saltP.z,
                      saltP.y+.397*saltP.x+.372*saltP.z);
        vec4 wear=texture2D(uGrit,bed*.413);
        vec4 flint=texture2D(uGrit,bed*3.738);
        float wall=1.-smoothstep(.09,.83,abs(wn.y));
        float seam=texture2D(uGrit,vec2(cut.z*1.72+.022*fine.b,
                       saltP.y*.172+.013*wear.b)).b;
        vec4 run=runOff(saltP,wall,clamp(.52*fine.a+.45*wear.b+.19*cut.y,0.,1.),seam);
        float wet=run.x;
        float y=saltP.y+.11*(fine.b-.5)+.18*(wear.b-.5);
        float splash=1.-smoothstep(-.55,.33,y);
        float tide=1.-smoothstep(.04,.41,abs(y-1.4));
        float chip=clamp(.72*cut.y+.53*wear.a+.43*fine.a,0.,1.);
        float algae=smoothstep(.45,.82,.41*wear.b+.38*fine.a+.23*splash+.24*chip+.14*max(0.,wn.y));
        float stain=smoothstep(.53,.87,.67*fine.b+.23*wear.b+.34*fine.a);
        float rough=.74-.23*wet-.071*splash;
        // Weathered courses retain a second, narrower tide line of salt.
        float shelf=1.-smoothstep(.024,.135,abs(y+.09*flint.r-1.441));
        float scale=smoothstep(.49,.77,.55*flint.b+.41*fine.b+.21*wear.a);
        float pinholes=1.-smoothstep(.23,.41,fine.b-.29*(flint.a-.31));
        float bloom=smoothstep(.51,.87,.51*fine.b+.38*flint.b+.36*wear.a);
        vec3 pigment=diffuseColor.rgb;
        if(kind==1||kind==6) {
          vec4 wood=texture2D(uGrit,cut.zw*(kind==6?vec2(.173,4.13):vec2(3.17,.198)));
          float sliver=smoothstep(.71,.84,.51*wood.b+.38*flint.b+.27*fine.b);
          float bare=smoothstep(.63,.86,wood.b+.24*wear.a+.11*splash);
          pigment=mix(pigment,vec3(.219,.152,.079),bare)*(.24+1.61*wood.b);
          pigment=mix(pigment,vec3(.181,.146,.097),.72*sliver);
          pigment+=vec3(.043,.047,.057)*bloom;
          if(kind==1&&abs(cut.z)<.64){
            float radius=length(vec2(cut.z,max(0.,cut.w-1.59)));
            pigment*=.51+.49*smoothstep(.02,.21,.58-radius);
            pigment*=.56+.44*smoothstep(.04,.113,min(abs(cut.w-.426),abs(cut.w-1.521)));
            vec2 pull=vec2(cut.z-.29,cut.w-.862);
            pigment*=.43+.57*smoothstep(.067,.165,length(pull)+.016*(flint.b-.5));
            vec2 plaque=abs(cut.zw-vec2(0.,1.8))-vec2(.156,.09);
            float memory=1.-smoothstep(.017,.066,length(max(plaque,vec2(0.)))+.034*(flint.g-.5));
            if(saltP.x<0.) {
              pigment=mix(pigment,vec3(.113,.192,.167)*(.36+.91*wood.b),.76*memory);
              // The old nail is bare. The light finds the patch protected
              // by the old sign and falls away across the grain around it.
              if(uLostPlate>0.&&dot(wn.xz,vec2(.839,.544))>.5){
                vec2 q=mat2(1.,.026,-.026,1.)*(cut.zw-vec2(-.008,1.799));
                vec2 edge=abs(q)-vec2(.143,.078);
                float rolled=length(max(edge,vec2(0.)))+min(0.,max(edge.x,edge.y))-.031;
                float worn=1.-smoothstep(.002,.034,abs(rolled+.044*(flint.r-.5)+.022*(fine.b-.5)));
                float pool=1.-smoothstep(.05,.41,length(q*vec2(.79,1.12)));
                float salt=smoothstep(.34,.60,.75*wood.b+.25*flint.b);
                float wash=(.079*pool+.075*memory+(.09+.42*salt)*worn)*(.21+.84*wood.b);
                totalEmissiveRadiance+=vec3(.9,.52,.23)*uLostPlate*wash*max(.16,1.+2.8*q.x-.93*q.y);
              }
            }else pigment*=1.-.48*memory;
          }
        }else if(kind==2) {
          pigment=mix(pigment,vec3(.221,.063,.022),stain);
          rough=.46+.22*stain;
        }else if(kind==0||kind==5) {
          pigment*=.085+1.56*fine.b+.33*wear.b+.33*(flint.g-.48);
          pigment*=mix(vec3(1.),vec3(.42,.56,.24),algae);
          float pin=abs(cut.z+.94+.026*(wear.g-.5));
          float drip=(1.-smoothstep(.016,.134,pin+.069*wear.a))*smoothstep(2.06,2.58,cut.w);
          pigment=mix(pigment,vec3(.129,.049,.018),.63*drip);
          pigment+=vec3(.125,.105,.082)*(.44*chip*stain+.23*tide+.64*smoothstep(.49,.79,fine.b));
          float rind=smoothstep(.31,.81,.62*algae+.43*chip+.43*tide);
          pigment*=1.-.27*cut.y-.34*pinholes;
          pigment+=vec3(.151,.141,.117)*scale*(.28+.45*shelf+.31*rind);
          pigment+=vec3(.104,.106,.081)*bloom*(.16+.84*chip);
          pigment*=1.-.19*seam*wall;
        }else if(kind==3)rough=.35;
        else if(kind==7){
          vec2 edge=abs((cut.zw-vec2(.014,1.799))*mat2(.994,-.112,.112,.994));
          float chipEdge=smoothstep(.062,.105,max(.58*edge.x,edge.y));
          float rust=smoothstep(.629,.839,flint.b+.16*wear.a+.17*chipEdge);
          pigment=mix(pigment,vec3(.184,.081,.043),.72*rust);
          rough=.37+.07*stain;
        }
        // Drained joints hold a darker vein below the former waterline.
        vec3 damp=kind==1?vec3(.412,.484,.54):kind==7?vec3(.85,.83,.79):vec3(.355,.404,.475);
        pigment *= mix(vec3(1.),damp,wet);
        pigment *= (1.-.18*splash)*(1.-.164*run.z);
        rough -= .215*run.y + .095*run.z;
        diffuseColor.rgb=pigment;
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(rough+.15*(fine.b-.5),.198,.88);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 dx=vec3(0.,fx.g-.494,fx.r-.494);
        vec3 dy=vec3(fy.r-.494,0.,fy.g-.494);
        vec3 dz=vec3(fz.rg-.494,0.);
        vec3 flake=w.x*dx+w.y*dy+w.z*dz+.239*(flint.rgb-.5);
        flake-=wn*dot(wn,flake);
        vec3 chisel=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));
        float hard=kind==0?.59:kind==5?.42:kind==7?.92:.39;
        float pitch=kind==7?.21:kind==1?.49:.87+.47*chip;
        normal=normalize(mix(normal,chisel,hard)+mat3(viewMatrix)*flake*pitch*(1.-.29*run.y));
      `)
      .replace('#include <opaque_fragment>',`
        vec3 facing=inverseTransformDirection(normal,viewMatrix);
        float rim=max(.0,dot(facing,normalize(vec3(-.65,.47,-.67))));
        float sheen=pow(max(.0,dot(facing,normalize(vec3(-.21,.85,.56)))),5.);
        float openSky=max(.0,dot(facing,normalize(vec3(.24,.77,.69))));
        float light=1.-.41*cut.y-.13*pinholes;
        outgoingLight+=diffuseColor.rgb*vec3(.59,.343,.183)*rim;
        outgoingLight+=diffuseColor.rgb*vec3(.334,.262,.219)*openSky*light;
        if(kind==7){
          outgoingLight+=diffuseColor.rgb*vec3(.628,.484,.309);
          outgoingLight+=vec3(1.48,.86,.295)*diffuseColor.r*uPlateCatch;
        }
        vec3 eye=normalize(cameraPosition-saltP);
        float mica=pow(max(0.,dot(facing,normalize(vec3(-.58,.72,.37)))),26.);
        outgoingLight+=vec3(.21,.141,.088)*mica*light*(.19+.64*scale+.43*bloom);
        float glint=pow(max(0.,dot(reflect(-eye,facing),normalize(vec3(-.86,.34,.29)))),12.);
        outgoingLight+=vec3(.188,.146,.114)*glint*(.13+.67*wet)*light;
        outgoingLight+=vec3(.047,.052,.075)*sheen*(wet+.22*splash);
        outgoingLight+=seepLight(facing,eye,run);
        vec3 spec=reflectedLight.directSpecular;
        outgoingLight-=wet*spec*(1.-1./(1.+1.93*spec));
        #include <opaque_fragment>
      `)
  }
  return mat
}
