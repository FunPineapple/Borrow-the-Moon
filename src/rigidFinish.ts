import type { MeshStandardMaterial, Vector4 } from 'three'

const unlit=new Float32Array(12)

/** Untextured, vertex-coloured rigid parts. The lantern and gulls use
 * the full Standard response without the castings' local weathering.
 * This selector is uniform over a draw, including for derivatives. */
export function rigidFinish(mat:MeshStandardMaterial,kind:'plain'|'casting',pilots?:Vector4[]){
  if(kind==='plain')Object.assign(mat,{defaultAttributeValues:{alloy:[0]}})
  mat.customProgramCacheKey=()=>'rigid-casting-v1'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uCasting={value:kind==='casting'}
    shader.uniforms.uPilot={value:pilots??unlit}
    const vary='varying vec3 vCasting; varying float vAlloy, vPilot;\n'
    shader.vertexShader=vary+'attribute float alloy; uniform vec4 uPilot[3];\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      vCasting=position;
      vAlloy=alloy;
      vPilot=0.;
      // The first latch trips before either of the others. Only the three
      // fixtures and the flexing rope have a live set of pilot positions.
      if(uPilot[0].w>0.){
        vec3 atPilot=(modelMatrix*vec4(position,1.)).xyz;
        // The light fades out at 90 cm, short of either midpoint.
        vec4 bulb=2.*atPilot.z>uPilot[0].z+uPilot[1].z ? uPilot[0] :
          (2.*atPilot.z>uPilot[1].z+uPilot[2].z ? uPilot[1] : uPilot[2]);
        vec3 L=bulb.xyz-atPilot;
        float r2=dot(L,L);
        // Project the near edge of the glass onto the socket or eave.
        // Its rolled lip shades the post while the fork clears the rim.
        float reach=.078+.092*(length(L.xz)-.078)/max(abs(L.y),.092);
        float visible=smoothstep(.084,.13,reach)*(1.-smoothstep(.45,.81,r2));
        float incident=dot(mat3(modelMatrix)*normal,L)*inversesqrt(max(.005,r2));
        vPilot=bulb.w*visible*max(0.,.16+.84*incident)*(.089/(.068+r2));
      }`)
    shader.fragmentShader=vary+`
      uniform bool uCasting;
      float hash(vec3 p) {
        p = fract(p * .1031); p += dot(p,p.zyx+31.32);
        return fract((p.x + p.z)*p.y);
      }
      float fleck(vec3 p) {
        vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        vec2 x=vec2(0.,1.);
        return mix(mix(mix(hash(i),hash(i+x.yxx),f.x),mix(hash(i+x.xyx),hash(i+x.yyx),f.x),f.y),
          mix(mix(hash(i+x.xxy),hash(i+x.yxy),f.x),mix(hash(i+x.xyy),hash(i+x.yyy),f.x),f.y),f.z);
      }
    `+shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(uCasting){
        vec3 pCast = (vAlloy < -1.5?vCasting.yxz:vCasting) * vec3(1.,vAlloy < -.5 ? .085 : 1.,1.);
        // A casting needs five noise octaves. Timber also needs a
        // broad ripple, warped fibres and pits. Keep the sampling
        // loop bounded by the material so each call can reuse one hash.
        vec3 board=vAlloy < -1.5?vCasting.yxz:vCasting;
        float layer[8];
        float ripple=0.;
        int octaves=vAlloy < -1. ? 8 : 5;
        for(int i=0;i<octaves;i++){
          vec3 at;
          if(i==0)at=pCast*27.2;
          else if(i==1)at=pCast*91.1;
          else if(i==2)at=pCast*8.;
          else if(i==3)at=vCasting*vec3(91.,147.,99.);
          else if(i==4)at=vCasting*246.;
          else if(i==5)at=board*vec3(12.,2.35,12.);
          else if(i==6)at=board*vec3(156.,18.,156.)+ripple*1.43;
          else at=board*vec3(228.,112.,228.);
          layer[i]=fleck(at);
          if(i==5)ripple=layer[i]-.5;
        }
        float pock = layer[0]*.65 + layer[1]*.35;
        float salt = smoothstep(.59,.85,pock)*smoothstep(.27,.7,layer[2]);
        diffuseColor.rgb *= .66 + .69*pock;
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.034,.133,.106),salt*.88*max(0.,vAlloy));
        // The peened iron and enamel share the same pitting as the
        // bronze. A salt-crusted recess stays matte below a bright lip.
        float metal=smoothstep(.12,.62,vAlloy);
        float footprint=length(fwidth(vCasting));
        float resolution=1.-smoothstep(.0034,.016,footprint);
        float scour=(layer[3]-.5)*resolution;
        float nick=(layer[4]-.5)*(1.-smoothstep(.0017,.0072,footprint));
        float verdigris=smoothstep(.216,.53,.44*salt+.36*scour+.34*nick)*metal;
        float chip=smoothstep(.23,.43,.57*scour-.73*nick);
        float paint=smoothstep(.07,.29,vAlloy)*(1.-smoothstep(.37,.59,vAlloy));
        vec3 worn=diffuseColor.rgb*max(.53,1.+.33*scour+.39*nick-.27*verdigris);
        worn=mix(worn,vec3(.028,.126,.115),verdigris*.69);
        worn=mix(worn,vec3(.195,.104,.05),paint*chip*.61);
        diffuseColor.rgb=mix(diffuseColor.rgb,worn,max(metal,paint));
        // The bell pull turns with its crank. Wind the yarn locally
        // around each bundle and bind the end in waxed sail twine.
        float cordRelief=0., threadGain=0.;
        if(vAlloy<-.55 && vAlloy>-.73) {
          bool bound=vAlloy<-.64;
          float h=-vCasting.y;
          float angle=atan(vCasting.z,vCasting.x);
          float ply=bound ? h*1332.+angle : angle*24.-h*636.;
          float nap=layer[4]-.5, dust=layer[3]-.5;
          float thread=cos(ply+.53*dust+1.7*nap+.67*(pock-.5));
          float crease=.5-.5*thread;
          crease*=crease;
          float resolve=1.-smoothstep(.0016,.0049,footprint);
          float tar=smoothstep(.52,.78,pock+.34*dust);
          float rub=smoothstep(.19,.43,dust+.62*nap);
          float turn=bound ? .29 : .19;
          diffuseColor.rgb*=max(.39,.95+resolve*(turn*(.35-crease)+.58*nap)+.58*scour-.32*tar);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.237,.117),
            resolution*rub*(bound?.49:.23));
          cordRelief=.00039*dust+.00035*nap-.00032*crease;
          threadGain=resolve;
        }
        // Weathered stock. Values below -1 mark vertical timbers, below
        // -1.5 the crossbeams. Annual rings follow the pith onto cut ends.
        if(vAlloy < -1.) {
          bool crossbeam=vAlloy < -1.5;
          float core=crossbeam?(board.x>.5?.754:board.x<-.35?-2.18:-.025):sign(board.x)*.505;
          vec2 saw=board.xz-vec2(core-.047,.033);
          saw+=vec2(.024*ripple+.006*(pock-.5),.014*ripple);
          vec2 knot=board.xy-(board.x<0.?vec2(-.529,.114):vec2(.526,-1.443));
          knot.y*=.68;
          float width=length(fwidth(board));
          float grain=1.-smoothstep(.004,.02,width);
          float pitDist=length(knot+vec2(.006*ripple,.003*pock));
          float burl=(crossbeam?0.:1.-smoothstep(.016,.061,pitDist));
          saw.x+=burl*knot.y*.42;
          float growth=length(saw)*465.+2.1*ripple;
          float bark=(1.-smoothstep(.88,3.14,fwidth(growth)))*sin(growth);
          float fibre=(layer[6]-.5)*(.42+.58*grain);
          float pit=(layer[7]-.5)*grain;
          float tarnish=crossbeam?0.:1.-smoothstep(-2.1,-1.1,board.y+.4*ripple+.18*fibre);
          float stripe=.986+.27*ripple+.46*fibre+.078*bark+.497*(pock-.5)+.28*pit;
          stripe*=1.-burl*(.16+.4*(1.-smoothstep(.01,.023,pitDist))+.13*sin(414.*pitDist)*grain);
          float worn=smoothstep(.49,.91,.473+.34*ripple+.4*fibre+.25*pit+.075*salt);
          vec3 oak=mix(vec3(.186,.102,.066),vec3(.231,.158,.095),worn);
          diffuseColor.rgb=oak*max(.39,stripe)*mix(vec3(1.),vec3(.4,.52,.61),tarnish);
        }
        roughnessFactor = clamp(.8 - .566*vAlloy + .18*(.5-pock) + .32*salt + metal*(.19*verdigris+.138*nick),.21,.91);
        metalnessFactor = max(.0,vAlloy*.82-.52*salt-.49*verdigris);
        // Height gradients are local to the casting as the gimbals swing.
        float relief=resolution*(.00044*scour+.00038*nick-.00051*verdigris+.00032*chip);
        if(vAlloy<-.55 && vAlloy>-.73) relief=cordRelief;
        vec3 l=cross(dFdy(-vViewPosition),normal), u=cross(normal,dFdx(-vViewPosition));
        float det=dot(dFdx(-vViewPosition),l);
        vec3 bump=(l*dFdx(relief)+u*dFdy(relief))*sign(det)/max(.000000016,abs(det));
        normal=normalize(normal-(metal+threadGain)*bump*inversesqrt(1.+10.*dot(bump,bump)));
        vec3 eye=normalize(vViewPosition);
        vec3 ray=reflect(-eye,normal)*mat3(viewMatrix);
        float graze=1.-max(0.,dot(normal,eye));
        float horizon=1.-smoothstep(.01,.35,abs(ray.y-.088));
        vec3 tint=mix(vec3(.028,.038,.069),vec3(.092,.084,.147),smoothstep(-.17,.32,ray.y));
        tint+=vec3(.32,.2,.128)*horizon*(.59+.5*pock);
        totalEmissiveRadiance+=tint*(graze*graze*.74+.078)*metalnessFactor;
        totalEmissiveRadiance+=vec3(1.,.409,.095)*vPilot*(diffuseColor.rgb+.025+.14*metalnessFactor);
      }
      `)
  }
  return mat
}
