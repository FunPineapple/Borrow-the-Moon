import { Mesh, MeshLambertMaterial, Scene, Vector4, type Group } from 'three'

import type { Sim } from '../../api'
import { wetHistoryGLSL, wetMap } from '../../terrain/wetMap'
import { path, shelter, threshold } from '../hurricane'
import { revetment } from './revetment'
import { landingContact, landingGLSL } from './visitors'
import { comparePractical, lampShadows } from './practical'
import { optic } from '../lighthouse/phase'

// The dock and stair lamps have short throws. Each fragment sees at most
// one light on the market rim and two at the steps. The raised, bowl-shaped
// metalwork shades the foot of the post, with a soft penumbra between ribs.
const falloff=comparePractical+`
  varying vec3 quayPosition;
  uniform float quayLevel;
  uniform float answerTime;
  uniform vec3 landingFoot[8];
  vec3 lamplight(vec3 toLamp, vec3 N, vec3 eye, vec3 albedo, float gloss, float strength, float row) {
    float r2=dot(toLamp,toLamp);
    // The little lantern has faded completely at 3 m. Do not trace
    // the ten shadow taps for a contribution that will be zero.
    if(r2>32. || r2<.017 || (row==2. && r2>=9.)) return vec3(0.);
    vec3 L=toLamp*inversesqrt(r2);
    float incidence=dot(L,N);
    // Keep the vertex bounce on the back of a rail, but no direct light.
    if(incidence<=-.08) return vec3(0.);
    float facing=max(0.,incidence);
    float soft=max(.0,1.-r2*.03125);
    float dist=soft*soft*1.17/(.53+r2);
    // The atlas excludes the lantern itself. Project its frame in the
    // same local bearings as lamps.ts (.41 for oil, .228 for gas).
    bool oil=row==2.;
    vec2 axis=oil?vec2(.917121,.398609):vec2(.974120,.226030);
    float reach=length(toLamp.xz);
    vec2 unit=toLamp.xz/max(.001,reach);
    vec2 q=abs(mat2(axis,-axis.y,axis.x)*unit);
    float bar=oil?min(q.x,q.y):min(q.x,abs(.5*q.x-.866025*q.y));
    float rib=.51*(1.-smoothstep(.009,.171,bar));
    if(oil) rib=max(rib,.62*(1.-smoothstep(.026,.206,abs(unit.y))));

    // Project onto the nearest face of the hexagonal tray or round tank.
    // Compare the ray height at the lip against the flame's vertical span.
    // The penumbra widens as the receiving stone recedes from the iron.
    bool below=toLamp.y>0.;
    vec2 lip=oil?(below?vec2(.098,.122):vec2(.111,.116)):
      (below?vec2(.146,.166):vec2(.181,.171));
    float radial=reach*(oil?1.:max(q.x,.5*q.x+.866025*q.y));
    float margin=lip.y*radial-lip.x*abs(toLamp.y);
    float blur=.002+max(0.,radial-lip.x)*(oil?.051:.082);
    float opening=smoothstep(-blur,blur,margin);
    // The hood redirects a softer wash underneath the tray. Let the
    // inner edges of the frame catch the flame before projecting its bars.
    float wash=below?.19+.40*smoothstep(.14,.77,reach/max(.08,toLamp.y)):.07;
    float cone=mix(1.,mix(wash,1.-rib,opening),smoothstep(.05,.22,r2));
    float gain=smoothstep(-.08,.11,incidence)*smoothstep(.017,.032,r2);
    float attenuation=dist*cone*gain*strength*quayShadow(toLamp,N,facing,row);
    float sheen=dot(N,normalize(L+eye));
    float lengthened=clamp(sheen,0.,1.);
    float halfGloss=lengthened*lengthened;
    halfGloss*=halfGloss; halfGloss*=halfGloss;
    halfGloss*=halfGloss; halfGloss*=halfGloss;
    float reflected=mix(halfGloss*.18,halfGloss*halfGloss,gloss);
    float spec=reflected*mix(.16,2.15,gloss)*(.20+.80*facing);
    vec3 tint=oil?vec3(1.,.355,.095):vec3(1.,.414,.143);
    return tint*attenuation*(albedo*(.09+2.22*facing)+spec);
  }
`

// Close to the dressed steps the old rendered-wall normal was casting
// very dark, single-quad shadows. A recut slab has much shallower pits.
// Preserve its larger stains and flecks of shell with a low relief profile.
const slab=`
  // Reuse the runoff channel only on the ironmonger's joinery. Pitted
  // iron and cast brass share a draw with turned wood.
  float hardware=surfaceID==3.?step(.5,runoff):0.;
  float brass=0., bright=0.;
  if(hardware>.5) {
    // This runs in map_fragment, before color_fragment multiplies in
    // the casting's linear colour. Keep the old finish on other ironwork.
    vec3 baseMetal=runoff<.95?vColor.rgb:diffuseColor.rgb;
    brass=smoothstep(.035,.22,baseMetal.r-baseMetal.b);
    float burnished=smoothstep(.035,.45,baseMetal.r);
    float oxide=smoothstep(-.03,.28,broad+.58*dust+.17*fine);
    bright=clamp(.15+.65*burnished+.21*brass-.43*oxide+.31*fine,.04,1.);
    vec3 patina=mix(vec3(.112,.047,.022),vec3(.052,.155,.116),brass);
    stain=vec3(.93+.42*dust+.19*fine+.36*broad-.32*pock);
    diffuseColor.rgb=mix(diffuseColor.rgb,patina,oxide*(.23+.22*pock));
    wearHeight=.00033*dust+.00016*fine+.00034*broad-.00017*pock;
  }
  float dressedStone=(1.-smoothstep(1.5,2.,surfaceID))*
    smoothstep(-76.4,-73.6,quayPosition.z)*(1.-smoothstep(4.05,4.65,quayPosition.y));
  float breakwater=smoothstep(4.,4.67,abs(quayPosition.x-15.45))+
    (1.-smoothstep(1.38,2.03,quayPosition.y));
  dressedStone*=1.-.37*clamp(breakwater,0.,1.);
  vec3 graniteColor=vec3(.888+.71*dust+.35*fine+.59*broad-.075*pock);
  graniteColor+=salt*vec3(.128,.128,.11);
  graniteColor-=crust*vec3(.038,.029,.011);
  stain=mix(stain,graniteColor,.79*dressedStone);
  wearHeight=mix(wearHeight,.00125*dust+.00044*fine+.0034*broad,dressedStone);
  // Restrict the finer stone treatment to the landing and flight.
  float tideSteps=float(surfaceID==1.)*
    (1.-smoothstep(4.32,4.5,abs(quayPosition.x-15.45)))*
    smoothstep(-73.32,-72.89,quayPosition.z)*(1.-smoothstep(-64.25,-63.97,quayPosition.z))*
    smoothstep(2.,2.076,quayPosition.y)*(1.-smoothstep(4.05,4.16,quayPosition.y));
  float gritBed=0., porous=0.;
  vec2 bedUV=vec2(quayPosition.x,quayPosition.z*.91+quayPosition.y*.82);
  // The atlas uses z as its horizontal axis on quay returns. Keeping the
  // tread projection on these faces collapsed the fine grain to a line.
  bool returnFace=p.x<0.;
  if(returnFace) bedUV=quayPosition.zy;
  vec2 uvX=dFdx(bedUV),uvY=dFdy(bedUV);
  // Cleft schist in the dry passage. The bedding plane runs on a bias
  // to the dressed edge. In the worn strip only the harder quartz is
  // still proud. Fade the thin veins before a pixel spans the joint.
  if(surfaceID>3.5&&quayPosition.z< -73.04&&quayPosition.z> -78.66&&
    abs(quayPosition.x-14.53)<3.75&&abs(quayPosition.y-4.06)<.014){
    vec2 q=quayPosition.xz;
    mat2 grain=mat2(.32,-.67,.24,.89);
    float vein=textureGrad(map,grain*q,grain*uvX,grain*uvY).b-.54;
    float strand=vein+.15*fine+.22*broad;
    float chip=smoothstep(.13,.34,-strand-.31*dust);
    float quartz=(1.-smoothstep(.003,.039,abs(strand-.129)))*smoothstep(-.14,.16,dust);
    float rust=smoothstep(.04,.25,broad+.44*vein-.18*fine);
    float path=1.-smoothstep(.24,1.13,abs(q.x-14.45+.39*broad));
    float fade=(1.-smoothstep(.011,.047,max(length(uvX),length(uvY))))*
      (1.-smoothstep(2.43,3.75,abs(q.x-14.53)));
    vec3 slate=vec3(.845+.74*vein+.57*dust+.63*fine+.36*broad-.17*chip+.12*path);
    slate+=vec3(.29,.253,.195)*quartz-rust*vec3(.026,.089,.132);
    stain=mix(stain,slate,.86*fade);
    wearHeight=mix(wearHeight,(.0021*strand+.0012*dust-.0009*chip)*(1.-.46*path)
        +.00055*quartz,fade);
  }
  if(tideSteps>0.){
    // Offset two samples of the wall's existing mineral field. A shallow
    // bump preserves the polish at the edge of each stone under close views.
    mat2 turn=mat2(.6,.8,-.8,.6)*.936;
    gritBed=textureGrad(map,turn*bedUV+vec2(.47,.79),turn*uvX,turn*uvY).b-.53;
    porous=textureGrad(map,bedUV*1.913+vec2(.15,.765),uvX*1.913,uvY*1.913).b-.53;
    float chippings=smoothstep(.18,.39,abs(gritBed+porous*.68+.22*dust));
    float freckles=gritBed*.42+porous*.57+broad*.19+dust*.083;
    float shell=smoothstep(.183,.342,freckles+.14*fine+.11*porous);
    stain*=1.+.72*tideSteps*clamp(freckles,-.32,.32);
    stain+=tideSteps*(.265*shell*vec3(1.,.94,.78)-.12*chippings);
    wearHeight+=tideSteps*(gritBed*.00056+porous*.00028+shell*.00034);
    // The forecourt mesh stores the joints near v=8 and the flagstones
    // near v=16. Both use the same mineral samples as the steps. At a
    // grazing angle the last grains merge back into the colour of the bed.
    if(p.y>6.){
      float bed=float(p.y<12.);
      float gritMix=clamp(.64*gritBed+.94*porous+.31*fine,-.38,.38);
      float lime=smoothstep(.11,.32,gritMix+.27*dust);
      float iron=smoothstep(.09,.29,deep-.53+.44*fine-.37*porous);
      float chip=smoothstep(.12,.31,-.79*gritBed-.43*porous+.39*dust);
      float vein=1.-smoothstep(.002,.033,abs(broad+.28*dust-.068+.046*fine));
      float line=vein*smoothstep(-.035,.24,dust+.37*gritBed);
      float pixel=max(length(uvX),length(uvY));
      float strength=tideSteps*(1.-smoothstep(.006,.029,pixel));
      vec3 stone=vec3(.26*gritMix+.109*lime-.078*chip+.067*line);
      stone-=iron*vec3(.016,.044,.065);
      vec3 jointColour=vec3(.89*gritMix+.18*lime-.26*chip)+.28*dust;
      stain+=strength*mix(stone,jointColour,bed);
      wearHeight+=strength*(.00045*gritBed+.00022*porous-.00018*chip+.0001*line)*(1.+1.37*bed);
    }

    if(returnFace && abs(quayPosition.x-15.45)>4.23) {
      // Freshly broken faces pick up grains of shell. Runnels carry a
      // little iron out of the cap and feed algae near the damp base.
      float run=streak-.53;
      float bloom=smoothstep(.13,.31,broad+.52*dust+.21*run+.20*fine);
      float drip=smoothstep(.03,.32,.9*run+.23*dust+.14*gritBed);
      float low=1.-smoothstep(2.1,3.68,quayPosition.y-.33*run+.19*dust);
      float deposit=smoothstep(.09,.34,fine*.56+gritBed*.64+run+broad*.7);
      float green=smoothstep(.07,.36,-run+.64*broad+.27*porous+.45*dust);
      vec3 wash=vec3(.124*bloom+.12*shell-.087*drip)
        -vec3(.04,.083,.139)*deposit-vec3(.24,.113,.347)*green*(.3+.7*low);
      stain+=tideSteps*(wash+.4*freckles-.21*chippings-.24*pock);
      wearHeight+=tideSteps*(.0011*gritBed+.00067*porous-.00073*pock+.00054*shell);
    }
  }
`

const wash=`
  // Salt and fine damp mineral films survive in the stone hollows long
  // after the ebb. The upper steps receive spray but never flood.
  vec3 P=quayPosition;
  // The vertex sky bake cannot resolve the narrow gaps under the fixed
  // ironwork and step. Leave the moon, lamps and open door light alone.
  if(vViewPosition.z<22. && (surfaceID==0. || surfaceID==4.) && abs(P.x-14.56)<4. &&
     P.z< -74.8 && P.z> -83.25 && P.y>4.04 && P.y<7.6) {
    float cover=0.;
    if(P.z< -77.45) {
      // The stone infill behind the last schist flags meets the same
      // angled plinth. Use the cottage frame on both sides of the joint.
      vec3 wall=(intoKitchen*vec4(P,1.)).xyz-vec3(1.4762,-3.2,0.);
      if(upright<.1 && abs(P.y-4.06)<.016) {
        vec2 base=max(abs(wall.xz+vec2(0.,1.92))-vec2(2.474,1.977),0.);
        vec2 stepGap=max(abs(wall.xz-vec2(0.,.2895))-vec2(.54,.3085),0.);
        float gap=min(dot(base,base),2.25*dot(stepGap,stepGap));
        cover=.54*(1.-smoothstep(0.,.0056,gap))+.30*(1.-smoothstep(0.,.1024,gap));
      } else if(surfaceID==0. && upright>.9 && abs(wall.z-.014)<.003) {
        // The dripstones and hood block a wider angle of sky below
        // their noses. Neither moving leaf leaves a fixed silhouette.
        float u=abs(abs(wall.x)-1.4762);
        float v=abs(abs(wall.y-2.205)-.995);
        float lip=abs(abs(wall.y-1.565)-.995);
        vec2 reveal=max(vec2(u-.442,v-.518),0.);
        vec2 sill=max(vec2(u-.478,.67*lip),0.);
        vec2 jamb=max(vec2(abs(wall.x)-.499,abs(wall.y-1.088)-.8725),0.);
        vec2 hood=max(vec2(abs(wall.x)-.59,.62*abs(wall.y-2.238)),0.);
        float gap=min(min(dot(reveal,reveal),dot(sill,sill)),min(dot(jamb,jamb),dot(hood,hood)));
        float pipe=1.-smoothstep(.032,.167,abs(wall.x-2.303));
        cover=max(.45*pipe,.64*(1.-smoothstep(0.,.0156,gap)));
      }
    } else if(surfaceID==4. && abs(P.y-4.06)<.016) {
      // The foot rings of the sailmaker's cask and the clay bowl.
      vec3 pot=P.x<14.5?vec3(11.46,-75.62,.322):vec3(17.65,-76.5,.261);
      float rim=length(P.xz-pot.xy)-pot.z;
      cover=.73*(1.-smoothstep(-.01,.137,rim));
    }
    // Ease back to the vertex transfer before the details become tiny.
    reflectedLight.indirectDiffuse*=1.-cover*(1.-smoothstep(10.,22.,vViewPosition.z));
  }
  if(P.z>-78.4 && P.y<6.25 && P.x<34.){
    vec3 N=normalize(normal*mat3(viewMatrix));
    vec3 eye=normalize(cameraPosition-P);
    float courtyard=1.-smoothstep(-72.,-62.,P.z);
    float wetShelf=1.-smoothstep(1.2,1.74,P.y+fine*.16);
    float freshShelf=1.-smoothstep(quayLevel-.12,quayLevel+.27,P.y+broad*.11);
    float spray=clamp(.21+.65*(1.-smoothstep(1.92,4.53,P.y))+.16*courtyard,0.,1.);
    float puddle=smoothstep(.24,.74,spray+1.45*broad+.69*dust-.42*fine);
    float level=smoothstep(.39,.97,N.y);
    float film=clamp((.21+.62*puddle)*level+wetShelf*.34+freshShelf*.32,0.,1.);
    float residue=smoothstep(.46,.94,crust+.6*broad);
    float coverage=smoothstep(-78.4,-75.5,P.z)*(1.-smoothstep(5.06,6.25,P.y))*
      (1.-smoothstep(31.,34.,P.x));
    vec3 quayTint=vec3(1.)-vec3(.215,.185,.15)*film-vec3(.09,.081,.064)*wetShelf;
    quayTint-=vec3(.088,.113,.145)*residue*(.56+.44*wetShelf);
    float dx=abs(P.x-15.45)-3.82;
    float dz=P.z+68.426;
    float plinth=1.-smoothstep(.11,.253,length(vec2(dx,dz)));
    float base=1.-smoothstep(.017,.17,length(max(vec2(0.),abs(vec2(dx,dz))-vec2(.359,.341))));
    float occlusion=plinth*(1.-smoothstep(2.66,2.7,P.y))+base*(1.-smoothstep(2.11,2.26,P.y));
    occlusion+=smoothstep(3.42,3.74,P.y)*(1.-smoothstep(3.74,3.8,P.y))*
      (.64-.24*level)*clamp(breakwater,0.,1.);
    // Resolve each foot within the wider baked shadow of the cart,
    // fish stall and net. A seated tyre also hides the sky reflection.
    if((surfaceID==1. || surfaceID==4.) && vViewPosition.z<18. && abs(P.y-4.058)<.016) {
      bool cart=surfaceID==4., east=P.x>15.;
      vec2 q=P.xz-(cart?vec2(9.3,-74.65):east?vec2(22.54,-67.79):vec2(8.12,-66.494));
      if(abs(q.x)<2.16 && abs(q.y)<1.42) {
        vec2 axis=cart?vec2(.94924,-.31457):east?vec2(.97612,-.21725):vec2(.95938,.28212);
        q=mat2(axis,-axis.y,axis.x)*q;
        vec2 shoe=cart?vec2(q.x,abs(q.y))-vec2(.62,.47):
            abs(q)-(east?vec2(1.512,.474):vec2(1.007,.475));
        vec2 rim=cart?(vec2(q.x,abs(q.y))-vec2(-.39,.621))*vec2(.59,1.):
            east?abs(q-vec2(0.,.016))-vec2(1.725,.767):vec2(abs(q.x)-1.26,q.y+.604);
        float gap=min(dot(shoe,shoe),dot(rim,rim));
        float shade=(1.-smoothstep(.0015,.0256,gap))*(1.-smoothstep(10.,18.,vViewPosition.z));
        occlusion+=.86*shade;
        film*=1.-.46*shade;
      }
    }
    // The narrow shadow under the lip of the next tread is broken by
    // its staggered stones and fades out at the top of the flight.
    float flight=step(-73.062,P.z)*step(P.z,-69.017)*step(abs(P.x-15.45),4.44);
    float joint=fract((-P.z-69.017)*2.906977+fine*.046);
    float seam=smoothstep(.65,.99,joint)*flight*level;
    float fleck=0., polish=0., eroded=0., damp=0.;
    // Dry grit catches in the end joints. Salt blooms sit just above the
    // darker, sheltered seam. The crest receives no standing water.
    if(tideSteps>0.){
      float stairCourse=fract((-P.z-69.02)*2.906977+.036*fine+.049*gritBed);
      float treadZone=smoothstep(-73.25,-73.,P.z)*(1.-smoothstep(-69.04,-68.99,P.z));
      float lane=P.x-14.98-.22*sin(P.z*1.67);
      float boots=exp(-.91*lane*lane);
      float sprayReach=1.-smoothstep(2.29,3.94,P.y+.08*broad);
      eroded=treadZone*(1.-smoothstep(.015,.311,stairCourse))*level;
      float toe=1.-smoothstep(2.084,2.105,P.y+fine*.008);
      float sheltered=smoothstep(2.22,4.02,abs(P.x-15.45));
      float vein=1.-smoothstep(.004,.043,abs(broad-.09+dust*.41+porous*.22));
      fleck=clamp(1.12*dust+.56*fine+.86*gritBed+porous*.34,-.48,.49);
      float retaining=clamp(.25+.16*boots+.16*sheltered+.83*broad+fleck*.87,0.,1.);
      damp=sprayReach*smoothstep(.18,.769,retaining);
      polish=clamp((.18+.12*boots+.57*damp+.18*eroded)*level,0.,.89);
      float revised=mix(film,polish,tideSteps);
      quayTint+=vec3(.215,.185,.15)*(film-revised);
      film=revised;
      float bottom=1.-smoothstep(.024,.34,fract((P.y-2.096)/.1625+.02*fine));
      float returnLip=smoothstep(.49,.951,stairCourse)*level+.47*bottom*(1.-level);
      seam=mix(seam,treadZone*returnLip*(.85+1.05*fleck),tideSteps);
      float moss=sheltered*smoothstep(.04,.24,gritBed+broad+dust*.33);
      float saltEdge=vein*(.17+retaining)*(.23+sprayReach*.77);
      quayTint*=1.+tideSteps*(.04-.12*damp+.11*eroded+.116*saltEdge);
      quayTint-=tideSteps*moss*vec3(.174,.09,.255);
      occlusion+=tideSteps*(toe*.7+.38*sheltered*returnLip*treadZone)*(.86-.69*fleck);
      float exposed=treadZone*(1.-smoothstep(.075,.31,stairCourse));
      float edgeGain=.059+.34*gritBed+.5*fine+.41*dust+.39*porous;
      quayTint+=tideSteps*exposed*vec3(1.,.94,.83)*edgeGain;
      // Wet oak and grass rope leave darker prints in the porous granite.
      // Let the hollows and the open centre of each coil show through.
      if(P.y<2.14 && P.z>-67.67 && (P.x<12.88 || P.x>18.07)){
        vec2 coil;
        float solid;
        if(P.x<12.88){
          coil=P.xz-vec2(12.063,-66.065);
          coil=vec2(.966*coil.x-.12*coil.y,1.037*coil.y);
          solid=min(length(P.xz-vec2(11.70,-66.98))-.279,
                    length(P.xz-vec2(12.08,-64.362))-.224);
        }else{
          coil=P.xz-vec2(18.661,-64.48);
          coil*=vec2(1.17,1.34);
          solid=min(length(P.xz-vec2(19.248,-65.031)),
                    length(P.xz-vec2(19.487,-65.308)))-.094;
        }
        float ropeGap=abs(length(coil)-.235)-.155;
        float gap=min(ropeGap,solid)+.023*fleck;
        float weight=tideSteps*smoothstep(2.068,2.099,P.y);
        occlusion+=weight*(.86*(1.-smoothstep(-.018,.055,gap))+
                          .42*(1.-smoothstep(-.014,.135,gap+.017*gritBed)));
        float tideMark=1.-smoothstep(.018,.154,abs(gap)+.14*fleck);
        quayTint-=weight*tideMark*vec3(.13,.11,.067);
      }
      // The three ground creels sit on damp rings of darker granite.
      // Fade to a soft penumbra outside each slightly different footprint.
      if(P.x>17.4 && P.z>-67.2 && P.y<2.14){
        float gap=min(length(P.xz-vec2(18.56,-65.24))-.39,
                  min(length(P.xz-vec2(19.177,-65.97))-.36,
                      length(P.xz-vec2(18.31,-66.21))-.32));
        occlusion+=1.52*(1.-smoothstep(-.085,.164,gap+.022*fleck));
        float splash=1.-smoothstep(.008,.286,abs(gap)+.18*fleck);
        quayTint-=vec3(.142,.12,.066)*splash;
      }
    }
    // Small damp crescents collect around the feet of the three pots.
    if (flight>0.) {
      vec3 pot=P.x>15.?vec3(18.713,3.559,-71.945):
        P.z>-70.229?vec3(12.156,2.580,-69.899):vec3(12.175,2.908,-70.559);
      float radius=pot.x>15.? .135:pot.y<2.63? .116:.148;
      float mark=length(P.xz-pot.xz);
      float ground=1.-smoothstep(.021,.115,abs(P.y-pot.y));
      occlusion+=ground*(1.-smoothstep(radius*.83,radius*1.96,mark))*1.38;
      vec2 delta=P.xz-pot.xz;
      float fall=length(vec2(delta.x+(pot.x>15.?-.17:.3)*delta.y,
        .49*(delta.y+.155)))/radius;
      occlusion+=.94*(1.-smoothstep(.52,1.84,fall+.32*fleck))*
        (1.-smoothstep(.07,.23,abs(P.y-pot.y)));
      quayTint-=ground*(1.-smoothstep(.7*radius,2.21*radius,mark))*vec3(.12,.11,.08);
    }

    ${revetment}
    float foot=clamp(1.-.43*occlusion-.26*seam,.39,1.);
    vec3 weathering=mix(vec3(1.),quayTint*foot,coverage);
    reflectedLight.indirectDiffuse*=weathering;
    reflectedLight.directDiffuse*=weathering;
    vec3 towardEye=reflect(-eye,N);
    float graze=1.-max(.0,dot(N,eye));
    float fresnel=.052+.9*graze*graze*graze;
    vec3 skyTint=mix(vec3(.048,.052,.135),vec3(.134,.112,.199),smoothstep(-.3,.77,towardEye.y));
    float foggy=clamp(.79+.95*broad+1.38*dust+.73*fine,.19,1.54);
    vec3 glow=skyTint*fresnel*film*.73*foggy;
    // The shaded fronts stay matte. Glancing light picks out polished
    // lips and warm, broken highlights opposite the cottage windows.
    if(tideSteps>0. && level>0.) {
      vec3 ray=normalize(towardEye+vec3(.27*gritBed,.14*porous,0.));
      float windowGlow=0.;
      if(homeLight>0. && ray.z<-.18) {
        // Intersect the sightline with the actual tilted front wall.
        // The inverse transform includes the unequal cottage scales.
        vec3 local=(intoKitchen*vec4(P,1.)).xyz, dir=mat3(intoKitchen)*ray;
        vec2 glass=local.xy+dir.xy*((local.z-.188)/max(.15,-dir.z));
        // Two upper lights turn on in sequence. The kitchen lamps
        // arrive much later, the right one first. Each shines through
        // its own window even where their reflections overlap.
        vec2 up=homeLight*smoothstep(vec2(0.,.55),vec2(.48,1.03),vec2(answerTime));
        vec2 down=smoothstep(vec2(4.09,3.5),vec2(4.77,4.18),vec2(welcomeTime));
        down.x*=1.+2.35*kitchenLantern;
        vec2 wings=glass.x-vec2(.18,2.81);
        vec2 heights=glass.y+vec2(.08,1.99);
        float blur=.47+.046*local.z+.28*(1.-polish);
        vec4 delta=vec4(wings,heights);
        vec4 lobe=exp(-vec4(.96,.96,.46,.46)*delta*delta/(blur*blur));
        windowGlow=dot(lobe.xy,1.55*up*lobe.z+1.17*down*lobe.w)*smoothstep(.25,.68,-dir.z);
      }
      float mottled=clamp(.82+.53*fleck+.75*gritBed+.46*porous,.11,1.57);
      float shine=(.018+.046*graze+.312*fresnel)*mottled*(.15+.85*polish);
      float glimmer=(.3+.7*damp)*level;
      glow+=tideSteps*shine*(glimmer*vec3(.155,.179,.313)+
        windowGlow*glimmer*vec3(.87,.417,.115)+
        eroded*vec3(.127,.109,.18));
      // Project the two lower lamps onto rougher, wave-dampened patches.
      vec2 reflectedLamp=P.xz+ray.xz*((4.303-P.y)/max(.12,ray.y));
      vec2 glint=vec2(abs(reflectedLamp.x-15.45)-3.82,reflectedLamp.y+68.426);
      float ember=exp(-.92*glint.x*glint.x-.21*glint.y*glint.y);
      glow+=tideSteps*ember*level*(.15+.85*damp)*mottled*vec3(.052,.019,.006);
    }
    if(hardware>.5) {
      vec3 metal=mix(vec3(.68,.72,.78),vec3(1.,.714,.34),brass);
      vec3 F=mix(metal*(.17+.44*bright),vec3(1.),graze*graze*graze);
      float openSky=smoothstep(-.07,.56,towardEye.y);
      vec3 bounce=mix(vec3(.042,.028,.016),skyTint*1.34,openSky);
      float flank=.34+.66*smoothstep(-.35,.54,towardEye.x-.47*towardEye.z);
      glow=mix(glow,F*bounce*flank,.81);
      #if NUM_DIR_LIGHTS > 0
        // The first directional light is the moving, cloud-attenuated moon.
        vec3 moon=directionalLights[0].direction*mat3(viewMatrix);
        float alignment=clamp(dot(moon,towardEye),0.,1.);
        float glint=pow(alignment,17.+89.*bright);
        glow+=F*directionalLights[0].color*glint*(.066+.19*bright);
      #endif
      if(pier || grille) {
        glow+=F*vec3(.07,.091,.149)*(.18+.63*openSky)*(.61+1.16*bright)*film;
        film=.22+.35*bright+.42*film;
      } else film=.225+.7*bright;
      reflectedLight.directDiffuse*=.91-.19*bright;
      if(runoff<.95) {
        // The clean brass reflects more and scatters less than the oxide.
        // Only the thin returns turned towards the flame see its full width.
        diffuseColor.rgb*=(.16+.41*burnerFace)*(1.-.43*brass);
        film*=.42+.39*burnerFace;
      }
    }
    // Visit the two stair lights, the nearest market lamp and the
    // little lantern in that order. A variable span lets the driver
    // compile one copy of the shadow filter across all four sources.
    // At this distance in z alone, both stair lights exceed r² = 32.
    int firstLamp=P.x>5.9 && P.x<25. && P.z< -63. && P.z> -74.09 ? 0 : 2;
    int endLamp=P.z>-69.4 && P.y<5.72 ? (P.x>8.7 && P.x<14.8 ? 4 : 3) : 2;
    for(int lampId=firstLamp;lampId<endLamp;lampId++) {
      vec3 centre;
      float atlasRow, strength;
      if(lampId<2) {
        centre=vec3(lampId==0?11.63:19.27,4.303,-68.426);
        atlasRow=float(lampId);
        strength=1.88;
      } else if(lampId==2) {
        vec2 lamp=P.x<.405?vec2(-3.33,-63.96):P.x<7.4?vec2(4.14,-64.35):
          P.x<15.55?vec2(10.66,-64.21):P.x<24.06?vec2(20.44,-64.23):vec2(27.68,-64.07);
        centre=vec3(lamp.x,5.97,lamp.y);
        atlasRow=lamp.x==10.66?3.:lamp.x==20.44?4.:-1.;
        strength=1.71;
      } else {
        centre=vec3(11.715,3.232,-66.98);
        atlasRow=2.;
        strength=.58;
      }
      vec3 light=centre-P;
      vec3 spill=lamplight(light,N,eye,diffuseColor.rgb,film,strength,atlasRow);
      if(lampId==3)spill*=1.-smoothstep(2.56,9.,dot(light,light));
      glow+=spill;
    }
    ${landingGLSL}
    totalEmissiveRadiance+=glow*(foot*coverage);
  }
`

/** Extend only the materials on this landing. Keep the village atlas and
 * window response, leaving the mainland's instances untouched. */
export function dressQuay(group:Group,level:{value:number},low:boolean,sim?:Sim) {
  const shadows=lampShadows(group,low)
  const visitors=landingContact(group)
  for(const part of ['stone','lime','schist','joinery']) {
    const object=group.getObjectByName('Headland · '+part)
    if(!(object instanceof Mesh) || !(object.material instanceof MeshLambertMaterial))continue
    const mat=object.material
    shadows.prepare(mat)
    if(part!=='joinery')visitors.prepare(mat)
    const original=mat.onBeforeCompile
    mat.onBeforeCompile=function(shader,renderer) {
      original.call(this,shader,renderer)
      shader.uniforms.quayLevel=level
      shader.uniforms.gallery=group.parent instanceof Scene ? optic(group.parent) : {value:new Vector4()}
      shader.uniforms.uWetHistory={value:sim && 'writeWetness' in sim ? wetMap(sim) : null}
      shader.uniforms.landingFoot=visitors.contact
      Object.assign(shader.uniforms,shadows.uniforms)
      shader.vertexShader='uniform vec4 gallery; varying vec3 quayPosition;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>',`
          #include <begin_vertex>
          quayPosition=position;
        `).replace('#include <project_vertex>',`
          // The low copper rim, astragals and balcony share the opaque
          // harbour mesh. Turn a pool of light through them with the lens.
          if(position.x>46.8 && position.y>17.68 && position.y<19.075) {
            vec3 r=position-vec3(48.4,18.46,-89.);
            float rad2=dot(r.xz,r.xz);
            float side=max(0.,dot(r.xz,gallery.xy)*inversesqrt(max(.01,rad2)));
            side*=side; side*=side; side*=side;
            float direct=max(0.,-dot(normal,normalize(r)));
            float belt=1.-smoothstep(.12,.78,abs(r.y));
            float light=(.122+.39*direct)*(.46+.54*belt);
            light+=(.46+.95*direct)*side*(.28+.72*belt);
            lampEnergy.x+=gallery.z*light;
          }
          #include <project_vertex>
        `)
      shader.fragmentShader=wetHistoryGLSL+falloff+shelter+shader.fragmentShader
        .replace('#include <lights_fragment_begin>',path)
        .replace('footfall+=1.9*orient*pool',threshold+'$&')
        .replace('diffuseColor.rgb*=clamp(stain',slab+'\n diffuseColor.rgb*=clamp(stain')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n'+wash)
    }
  }
  return shadows.dispose
}
