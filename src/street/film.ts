import { pilotLights, pilotSweep } from '../story/pilots'
import { MeshStandardMaterial, ShaderChunk, Vector3, Vector4 } from 'three'
import type { BufferGeometry, Mesh, Object3D, ShaderMaterial } from 'three'
import type { Context } from '../api'
import { bightPath } from '../boats/moorings'
import { refugeHalf, roadX, roadY } from '../layout'
import { cloudLookup } from '../sky/weather'
import type { follow } from '../terrier/follow'
import { wetHistoryGLSL, wetMap } from '../terrain/wetMap'
import { apron } from '../water/apron'
import { apronField } from '../water/apronField'
import { fissureTexture, graniteTexture } from './granite'
import { bootTrail } from './tread'

const declarations = /* glsl */ `
varying vec3 vPaving;
varying vec4 vMasonry;
uniform sampler2D uGranite;
uniform sampler2D uFaults;
uniform vec4 uTide;
uniform float uTime;
uniform vec3 uOil;
uniform vec3 uKeeper;
uniform vec3 uMoon;
uniform vec4 uPrint[8];
uniform vec4 uPrintArea;
uniform vec4 uRoll[8];
uniform vec3 uSole[4];
uniform vec3 uPawPad[4];
uniform vec4 uPawTrack[8];
uniform vec4 uPilot[3];
uniform vec4 uCaster[28];
uniform int uCasterEnd;
uniform vec4 uKeepBound;
uniform vec4 uGangboard;
uniform vec3 uBight[9];

float oilBlock(vec3 from,vec3 run,vec3 halfSize,float invRange){
  // Signed gaps to the box axes and the cross-product axes. This
  // stays continuous even when a ray runs parallel to a stone edge.
  float bias=.002*invRange;
  vec3 d=abs(run);
  vec3 axes=abs(from+.5*run)-(.5-bias)*d-halfSize;
  vec3 crossGap=(abs(cross(from,run))-d.yzx*halfSize.zxy-d.zxy*halfSize.yzx-.00001)
                /(d.yzx+d.zxy+.0001);
  vec3 gap=max(axes,crossGap);
  float along=clamp(-dot(from,run)/max(.0001,dot(run,run)),bias,1.-bias);
  float soft=.009+.056*along;
  return 1.-smoothstep(-soft,soft,max(gap.x,max(gap.y,gap.z)));
}
` + wetHistoryGLSL + apronField

const albedo = /* glsl */ `
vec3 p = vPaving;
bool basin = p.x>=.3 && p.x<=6.3 && p.z<=-7. && p.z>=-13.;
float level = p.z < -28. ? mix(uTide.x,uTide.y,smoothstep(-55.,-28.,p.z))
                         : mix(uTide.y,uTide.z,smoothstep(-28.,-7.,p.z));
float depth = (basin ? uTide.w : level) - p.y;
float family=abs(vMasonry.z);
// The open tide can run higher than the sheet between the two curbs.
// Use the same local surface for the film, the sky and the caustics.
float feed=0., memory=0., airAge=0.;
vec3 historyPoint=p;
if(max(uApronWeight,uApronAgeWeight)>0. && p.z> -6.6875 && p.z< -2.3125 &&
   (family<.15 || abs(family-.3)<.01 || abs(family-.65)<.01)){
  vec4 inlet=apronHistory(p.xz,4.*vMasonry.w-2.,feed,memory);
  float head=mix(depth,inlet.r-p.y,feed);
  // Once the global row has flooded, read the last exposed centimetre
  // for crowns still just above the incoming tongue. Leave higher bands
  // untouched. This is the only coordinate adjusted for the local head.
  historyPoint.y+=min(max(0.,depth-head),max(0.,depth+.01));
  depth=head;
  airAge=inlet.a;
}
vec2 trace=wetTrace(historyPoint,basin);
if(max(feed,memory)>0.){
  // A turn before the fronts meet can expose the entire nominal row
  // without ever washing its centre. Only replace conflicting ages on
  // the surveyed deck. A raised curb still uses its own height history.
  float road=.91+.81*(1.-smoothstep(0.,5.,-p.z))+.23*smoothstep(5.,7.,-p.z);
  float nearBed=1.-smoothstep(.012,.036,abs(p.y-road));
  float conflict=smoothstep(.25,1.,abs(airAge-trace.y))*smoothstep(.04,.25,airAge);
  vec2 drain=exp(-airAge/vec2(4.8,25.));
  float retained=dot(drain,vec2(.67,.33))*(1.-smoothstep(119.,120.,airAge));
  trace=mix(trace,vec2(retained,airAge),memory*nearBed*conflict);
  // Follow the actual chips. A cell wet at its low edge can still have
  // dry arrises, and mortar takes the first trace ahead of the crowns.
  trace=mix(trace,vec2(1.,0.),feed*smoothstep(-.006,.002,depth));
}
float wet = trace.x;
float covered=smoothstep(-.004,.052,depth);
float rim=vMasonry.x;
float identity=vMasonry.y;
float grout=step(.58,family)*(1.-step(.72,family));
float wrack=step(.8,family);
float stoneFace=(1.-grout)*(1.-wrack);
vec3 stoneDx=dFdx(p), stoneDy=dFdy(p);
vec3 N0 = normalize(cross(stoneDx,stoneDy));
vec3 w = pow(abs(N0),vec3(5.));
w /= max(.01, w.x+w.y+w.z);
vec2 offset=vec2(identity*7.7, identity*19.3);

bool courtStone=vMasonry.z<0.;
mat2 spin=mat2(.8,.6,-.6,.8);
vec2 axis=normalize(vec2(identity-.49,fract(identity*5.2)-.37));
vec2 quarryA,quarryB,quarryC,chipUV,pointUV,breakUV;

vec2 dips=fract(vec2(7.95,46.21)*identity)-.5;
vec2 strikeDip=vec2(.68,.86),crossDip=vec2(-.87,-.82)-dips.yx*vec2(.52,.24);
mat2 cutMatrix=mat2(axis.x,-.53*axis.y,axis.y,.53*axis.x);
mat2 crossMatrix=mat2(1.,.29,-.39,1.);
// Keep all six filtered lookups outside the conditional so adjacent
// fragments have defined derivatives at the boundary of every stone.
if(!courtStone) {
  vec2 detailUV=(w.y > max(w.x,w.z) ? p.xz : (w.z > w.x ? p.xy : p.zy))+offset;
  vec2 cutUV=mat2(axis,vec2(axis.y,-axis.x))*detailUV;
  quarryA=p.zy*.96+offset; quarryB=p.xz*.96+offset; quarryC=p.xy*.96+offset;
  chipUV=spin*detailUV*3.23; pointUV=mat2(.6,-.8,.8,.6)*detailUV*8.1;
  breakUV=cutUV*mix(.68,.99,identity);
}else{
  // Shear before turning the stone. Both axes now have a transverse
  // component on a vertical return, whatever the block's orientation.
  // Opposing dips keep the crease from stretching both beds at once.
  vec2 face=p.xz-vec2(3.,-10.);
  vec2 bedU=face+strikeDip*(p.y-1.66),bedV=face+crossDip*(p.y-1.66);
  vec2 plane=cutMatrix*bedU+vec2(.37,.86)*.66;
  vec2 through=crossMatrix*bedU+vec2(.54,-.68)*.66;
  vec2 crossbed=crossMatrix*bedV+vec2(.54,-.68)*.66;
  vec2 key=offset+fract(identity*vec2(31.71,83.32));
  quarryA=plane*vec2(.29,.49)+key;
  quarryB=crossbed*.712-key.yx;
  quarryC=plane*vec2(.57,1.66)+.15*through+key.yx;
  chipUV=spin*(crossbed+.43*(cutMatrix*bedV+vec2(.37,.86)*.66))*1.63+key;
  pointUV=plane*vec2(4.37,5.13)-key;
  breakUV=plane*vec2(.53,.92)+.21*through+key.yx;
}
vec4 sx=texture2D(uGranite,quarryA);
vec4 sy=texture2D(uGranite,quarryB);
vec4 sz=texture2D(uGranite,quarryC);
vec4 grain=texture2D(uGranite,chipUV);
vec4 crystal=texture2D(uGranite,pointUV);
vec4 fault=texture2D(uFaults,breakUV);
vec3 facet=inverseTransformDirection(normalize(vNormal),viewMatrix);
if(courtStone){
  // At a glancing chip retain the cross grain. The smooth normal
  // gives the transition, the triangle catches nearly edge-on cuts.
  mat2 dipAxes=mat2(strikeDip,crossDip);
  vec2 grainView=abs(facet.y-facet.xz*dipAxes);
  vec2 chipView=abs(N0.y-N0.xz*dipAxes);
  vec2 exposure=smoothstep(vec2(.13),vec2(.54),min(grainView,.16+1.7*chipView));
  const vec4 midRock=vec4(.5,.5,.53,.41);
  sx=mix(midRock,sx,exposure.x);
  sz=mix(midRock,sz,exposure.x);
  crystal=mix(midRock,crystal,exposure.x);
  sy=mix(midRock,sy,exposure.y);
  grain=mix(midRock,grain,exposure.y);
  // Mostly cemented hairlines. Leave open breaks to the actual
  // chipped silhouettes and the individual cuts across the crowns.
  float mineralVein=.18+.44*smoothstep(.37,.68,.74*sy.a+.26*grain.a);
  fault.rg=.5+(fault.rg-.5)*(.21+.29*mineralVein)*exposure.x;
  fault.ba*=vec2(mineralVein*(.4+.6*fault.b),.72)*exposure.x;
}
vec4 stone=courtStone ? .38*sx+.37*sy+.25*sz : sx*w.x+sy*w.y+sz*w.z;
float crack = fault.b * stoneFace * smoothstep(.12,.66,stone.b+.15*grain.b);
float quartz = fault.a * stoneFace * smoothstep(.21,.62,grain.b);
float mica=smoothstep(.75,.97,crystal.b)*smoothstep(.44,.7,grain.b);
float shade = clamp(.14+stone.b*.74+grain.b*.6+crystal.b*.34,.33,1.52);
float pits = clamp(.46*stone.a+.41*grain.a+.13*crystal.a + .36*crack,0.,1.);

// Warm felsic patches, colder exposed beds and the occasional pale
// split. Retain the vertex colour worn into each actual broken edge.
if(courtStone){
  float matrixTone=.57*sx.b+.43*sy.b;
  float bedding=sz.b+.34*(sy.a-.42);
  float lens=smoothstep(.48,.73,bedding)*smoothstep(.43,.66,matrixTone);
  float iron=smoothstep(.56,.78,sy.b+.21*(sx.a-.42))*(1.-lens);
  float flecksLight=smoothstep(.66,.85,crystal.b+.32*(grain.b-.53));
  float pock=1.-smoothstep(.16,.36,.63*grain.b+.37*sz.b);
  float lipWear=smoothstep(.09,.8,rim<.4 ? (rim-.08)/.22 : (.97-rim)/.46);
  float chalkEdge=lipWear*smoothstep(.39,.77,sz.a+.44*(grain.a-.42));
  float paleSplit=smoothstep(.08,.38,fault.a)*(.35+.65*matrixTone);
  shade=.882+.19*(matrixTone-.53)+.125*(bedding-.53)+.17*(grain.b-.53)
            +.108*flecksLight-.154*pock+.064*chalkEdge+.145*paleSplit;
  diffuseColor.rgb*=vec3(1.042,.989,.94)+vec3(.195,.109,.043)*lens
                   +vec3(.16,.047,-.064)*iron;
  crack=fault.b*(.44+.56*smoothstep(.32,.65,sy.a));
  quartz=fault.a*(.26+.44*lens);
  mica*=.35;
  // Local blue-grey stone in the run of warmer granite.
  float lum=dot(diffuseColor.rgb,vec3(.28,.61,.11));
  float grey=smoothstep(-.014,.012,diffuseColor.b-diffuseColor.r);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lum)*vec3(1.03,1.,.968),.37*grey);
  float flecks=crystal.b+crystal.a-.94;
  shade+=.37*flecks+.29*(grain.b+grain.a-.94);
  float rockGrain=smoothstep(.39,.72,sy.a-.17*sy.b+.28*grain.b);
  float seamStrength=smoothstep(.34,.69,grain.a+.14*(sz.b-.53));
  float edgeRock=1.-smoothstep(.19,.88,facet.y);
  shade+=.85*edgeRock*(.37*(sz.b-.53)+.31*(crystal.b-.53)+.32*(grain.b-.53)
                  +.24*(rockGrain-.48)+.21*flecks-.16*seamStrength);
  crack*=1.+.59*edgeRock;
  // Rain and dirt take the white edge off old breaks. A few harder
  // patches of grain survive and catch the grazing sky as the face turns.
  float shoulder=smoothstep(.39,.54,rim)*(1.-smoothstep(.58,.83,rim));
  float profileMask=smoothstep(.24,.62,family+.17*shoulder);
  float inclusion=smoothstep(.33,.76,sy.b+.24*(sz.b-.53)+.15*flecks);
  float brokenFace=shoulder*profileMask;
  diffuseColor.rgb*=1.-brokenFace*(.41-.31*inclusion-.13*flecks);
  shade+=brokenFace*(.47*(sy.b-.53)+.21*(grain.b-.53)+.42*flecks);
  quartz*=1.+.64*edgeRock;
}
float highStone = smoothstep(1.46,1.68,p.y)*(1.-smoothstep(3.,7.,abs(p.z)));
// The outer bevel drains first. Porous mortar and the low centres retain
// their shine as the pebbled surface loses its continuous water film.
float dish = smoothstep(.81,.97,rim) * smoothstep(.67,.9,identity);
float reservoir=clamp(.6*pits+.46*grout+.18*dish+.26*crack,0.,.98);
// A shallow skin separates into connected puddles, then dark patches.
// Water retained by a previous tide extends the lifetime of those lenses.
// Resolve the shallow hollows at the scale of a hand instead of one
// crystal. Individual grains still break the normal across the surface.
float runnel = textureLod(uGranite,p.xz*.22+vec2(.084,.71),2.48).a;

if(courtStone)runnel=mix(stone.a,runnel,smoothstep(.37,.84,facet.y));
float apron=(1.-smoothstep(5.2,12.6,-p.z))*(1.-covered);
// A riser blends into its worn tread across the cut bevel. Keep the
// road's distinct curb (.30) and masonry (.45) at their original values.
float crown=1.-smoothstep(.305,.444,family);
float slab=apron*crown;
float bed=mix(stone.a,.76*runnel+.24*identity,.73*slab);
reservoir=mix(reservoir,.6*bed+.18*dish+.26*crack,.62*slab);
float tableTop = smoothstep(.57,.92,facet.y);
float trough = clamp(.089+.29*reservoir+.47*runnel+.16*bed+.16*identity
                   -.13*(1.-rim)-.12*(1.-tableTop),.025,.91);
float puddleLife = .47+47.*trough*trough;
float fresh=1.-smoothstep(.4*puddleLife,puddleLife,trace.y);
float residue=smoothstep(.022,.31,wet);
float slick = fresh*residue*tableTop*(1.-wrack);
// Salt spray on the high apron settles in patches. Keep the dry crowns
// rough and chalky between the pits that still catch the low lantern.
float saltBed=smoothstep(.378,.644,.68*runnel+.28*bed+.17*pits+.11*identity-.19);
float mist=highStone*(.048+saltBed*(.16+.51*smoothstep(.3,.69,bed)));
float moisture = max(wet, mist);
float film = max(slick,clamp(moisture*(.61 + .82*reservoir + .53*moisture),0.,1.));
float pool = max(slick*smoothstep(.28,.61,trough),
                  smoothstep(.59,.77,film+reservoir*.55 + bed*.17 - .24)
                    *tableTop*(1.-wrack));
// On the slope down to the sill, the stone lightens as soon as the
// film separates. Intact pools and a second soaking hold their color.
float approach=smoothstep(0.,1.,min((-p.z-2.)/.52,(p.z+7.)/.68))
              *tableTop*(1.-step(.15,family))*(1.-smoothstep(-.052,0.,depth));
float airing=approach*(1.-smoothstep(.76,.91,wet));
float stain=wet*(1.+.5*trough*(1.-wet));
residue-=airing*max(0.,residue-max(slick,stain));
float hold=.42+.76*trough;
float damp=max(film,(hold-airing*max(0.,hold-1.))*residue);
// The rough crowns scatter more light as the last film leaves the grain.
float chalk=airing*(1.-smoothstep(.045,.69,film))*smoothstep(.39,.82,rim)*(1.-.73*crack);
float scoured=.63+.37*smoothstep(.21,.67,.53*stone.b+.31*(1.-bed)+.16*identity);
diffuseColor.rgb*=1.+vec3(.67,.57,.42)*chalk*scoured-vec3(.24,.21,.18)*approach*slick;
float strand = slick*(1.-covered)*stoneFace;

float cutUp=courtStone?mix(N0.y,facet.y,.63):N0.y;
float lipSide=1.-smoothstep(.34,.92,facet.y);
float wall = 1.-smoothstep(.08,.58,cutUp);
float openSky = (.042+.96*smoothstep(-.15,.84,cutUp)) * mix(.20,1.,smoothstep(.14,.73,rim));
float pier=smoothstep(.47,.505,family)*(1.-smoothstep(.515,.55,family));
openSky *= 1.-pier*.72*(1.-smoothstep(1.19,1.49,p.y));
float wrackLine=p.y-1.43+.049*(stone.b-.5)+.014*(grain.b-.5);
float bloom=wall*(1.-smoothstep(.003,.035,abs(wrackLine)))*smoothstep(.19,.59,grain.b);
float algae=wall*(1.-smoothstep(-.39,.1,wrackLine))*smoothstep(.46,.85,stone.a+.29*grain.a);
// Split the bright path of the moon across the upper setts. Salt spray
// scours the windward lips. Water sits in hollows and between grains.
float curb=smoothstep(.185,.294,family)*crown;
float tideBed=apron*grout*(1.-wall);
float lip=1.-smoothstep(.57,.78,rim);
float quartzGrain=0., ochre=0., grit=0., waterFilm=0.;
if(slab+tideBed>0.) {
  float rough=crystal.b-.51+.51*(grain.b-.51)+.23*(stone.b-.51);
  float outer=smoothstep(.38,.83,abs(vMasonry.w*2.-1.));
  float scars=clamp(.16+.4*lip+.46*curb+.31*outer,0.,1.);
  // Inclusions collect on broad, exposed shoulders. Keep the tiny facets in
  // the normal field and group the pale deposits outside the wet hollows.
  float shelf=smoothstep(.59,.83,.7*(1.-runnel)+.14*stone.b+.17*identity+.13*scars);
  float sliver=smoothstep(.195,.39,rough+.24*crystal.r-.108);
  quartzGrain=(.10*sliver+shelf*(.35+.13*sliver+.15*rough))*(.48+.51*scars+.21*pits);
  ochre=smoothstep(.124,.291,rough+.23*grain.r-.067)*smoothstep(.27,.6,stone.b+.24*pits);
  ochre*=.4+.51*shelf;
  float flecks=smoothstep(.12,.38,rough+.18*grain.a-.064);
  grit=.16*flecks+shelf*(.2+.41*flecks);
  float hollow=clamp(.26+.46*pool+.4*pits-.36*scars+.21*(identity-.5),0.,1.);
  waterFilm=slab*mix(.58,1.,hollow)*film;

  if(courtStone) {
    quartzGrain*=.125;
    grit*=.32;
    rough*=.45;
  }
  float wear=clamp(.37-.33*rough+.13*scars-.11*quartzGrain,.15,.61);
  float salt=smoothstep(.55,.93,grain.a+.35*(stone.a-.5));
  float leaf=curb*salt*smoothstep(.41,.82,stone.a+.22*crystal.b);
  diffuseColor.rgb*=1.-slab*vec3(wear*.99+.22*leaf,wear*.87+.11*leaf,wear*.72+.31*leaf);
}
float tread=0.;
if (abs(p.z-uKeeper.z)<7. && all(greaterThanEqual(p.xz,uPrintArea.xy)) &&
    all(lessThanEqual(p.xz,uPrintArea.zw)) && family<.22 && N0.y>.65 && depth<.012) {
  float lipWater=0.;
  for(int i=0; i<8; ++i) {
    vec4 foot=uPrint[i];
    vec2 d=p.xz-foot.xy;
    if (foot.w<=0. || dot(d,d)>.0361) continue;
    // A new wash erases the print, including where only half a stone
    // was covered. Both ages advance on the simulation clock.
    vec4 roll=uRoll[i];
    vec2 pressure=roll.xy*smoothstep(vec2(0.),vec2(.058),trace.y-roll.zw);
    float contact=(1.-smoothstep(-.012,.012,depth))*smoothstep(.46,.81,rim)*(1.-.91*crack);
    float sn=sin(foot.z), cs=cos(foot.z);
    vec2 uv=mat2(cs,sn,-sn,cs)*d;
    // The rubber bears on two pads, with daylight under the arch.
    // Leave water in the fissures and let the lower hollows fill first.
    uv+=.019*(stone.rg-.5);
    vec2 across=abs(uv.x)*vec2(17.24,14.71);
    vec2 along=abs(uv.y-vec2(.089,-.07))*vec2(21.74,15.15);
    vec2 pad=mix(sqrt(across*across+along*along),max(across,along),.46);
    float tooth=.51*(stone.b-.5)+.22*(grain.b-.5)+.17*(bed-.5);
    vec2 imprint=1.-smoothstep(vec2(.65),vec2(1.32),pad+tooth+(1.-pressure)*(.05+.32*trough));
    vec2 press=pressure*imprint;
    tread=max(tread,contact*max(press.x,press.y));
    vec2 ridge=press*(1.-imprint);
    lipWater=max(lipWater,contact*max(ridge.x,ridge.y));
  }
  if(tread+lipWater>0.) {
    // On an already slick stone the sole squeezes away the smooth
    // reflective skin. The stone stays dark and porous underneath.
    float slickness=smoothstep(.082,.53,film);
    float squeeze=smoothstep(0.,.64,tread)*slickness*(.765-.15*reservoir);
    float bank=lipWater*2.8*smoothstep(.37,.74,.53*stone.a+.47*bed);
    pool=mix(pool,1.,bank)*(1.-squeeze);
    strand=mix(strand,1.,bank)*(1.-squeeze);
    waterFilm*=1.-squeeze;
    // Rough exposed pores scatter the reflected image of the low sky.
    openSky*=1.-.22*squeeze;
    float carried=tread*(1.-slickness);
    damp=max(damp,.83*carried);
    film=mix(film,1.,max(bank,carried))*(1.-.84*squeeze);
  }
}
// The little pads only transfer water to the top faces of the setts.
// Resolve individual toes on the nearest mark, never over a deep joint.
if (uPawPad[0].y>-.1 && abs(p.z-uPawPad[0].z)<3. && family<.22 && N0.y>.65 && covered<1.) {
  vec4 stamp=vec4(0.);
  float nearest=.0036;
  for(int i=0;i<8;++i) {
    vec2 d=p.xz-uPawTrack[i].xy;
    float d2=dot(d,d);
    if(d2<nearest && uPawTrack[i].w>0.) {
      nearest=d2;
      stamp=vec4(d,uPawTrack[i].zw);
    }
  }
  if (stamp.w>0.) {
    float sn=sin(stamp.z), cs=cos(stamp.z);
    vec2 uv=mat2(cs,sn,-sn,cs)*stamp.xy;
    uv.x=abs(uv.x);
    float pad=length(vec2(uv.x-.004,uv.y-.012-.32*uv.x)*vec2(59.,68.));
    float toe=length((uv-vec2(.009,-.023))*vec2(129.,87.));
    float outer=length((uv-vec2(.024,-.010))*vec2(136.,96.));
    float printShape=1.-smoothstep(.66,1.24,min(pad,min(toe,outer))+.31*(grain.b-.5));
    float transfer=printShape*stamp.w*(1.-covered);
    diffuseColor.rgb*=1.-.32*transfer;
    film=mix(film,1.,transfer*(1.-covered));
    tread=max(tread,transfer);
  }
}
// The toeboard and the boot leather occlude both the sky and its reflection.
// Measure only along the road so the mask never shades the stairs themselves.
float occlusion=1.;
#ifdef SOFT_LAMP
  // Along a dressed joint the adjacent bevel occupies part of the sky.
  // The worn crown and the advancing tide keep their open reflection.
  float pocketShade=(1.-smoothstep(.41,.9,rim))*stoneFace*(1.-covered);
  occlusion*=1.-.18*pocketShade;
#endif
if (vMasonry.w>.44 && p.z< -6.36 && p.z> -56.6) {
  float dx = vMasonry.w*4.-2.;
  float dz = p.z> -14.5 ? min(abs(p.z+7.),abs(p.z+13.))-.13
                         : abs(p.z+16.+5.*floor((-p.z-16.)*.2+.5));
  float stair=smoothstep(-.092,.14,dx)*(1.-smoothstep(.22,1.62,dx));
  occlusion*=1.-.67*stair*(1.-smoothstep(.23,.48,dz));
}
vec3 delta=p-uKeeper;
if(dot(delta,delta)<1.){
  float shadeBoot=0.;
  for(int i=0;i<4;++i) {
    vec3 footGap=p-uSole[i];
    #ifdef SOFT_LAMP
      // The missing contact pass is most visible where the heel meets
      // a bright wet lip. Let light reach below the boot as it lifts.
      footGap.y*=1.5;
      shadeBoot+=exp(-dot(footGap,footGap)*72.);
    #else
      shadeBoot+=exp(-dot(footGap,footGap)*93.);
    #endif
  }
  #ifdef SOFT_LAMP
    openSky*=1.-min(.60,.34*shadeBoot);
  #endif
  occlusion*=(1.-.31*exp(-dot(delta,delta)*9.))*(1.-min(.86,.65*shadeBoot));
}
// Measure the actual gap to the rendered stone, including the worn bevel.
// The contact falls away as the leg swings up, revealing the wet glint.
vec3 pawRange=p-uPawPad[0];
if (dot(pawRange,pawRange)<.49) {
  float pawShade=0.;
  for(int i=0;i<4;++i) {
    vec3 gap=p-uPawPad[i];
    float proximity=1.-smoothstep(.009,.060,abs(gap.y));
    #ifdef SOFT_LAMP
      pawShade=max(pawShade,proximity*exp(-dot(gap.xz,gap.xz)*169.));
    #else
      pawShade=max(pawShade,proximity*exp(-dot(gap.xz,gap.xz)*355.));
    #endif
  }
  occlusion*=1.-.87*pawShade;
  openSky*=1.-.81*pawShade;
}
// Across the two landings and their return walls the short immersion
// at spring high water leaves a broken stain. Drain the raised grains
// first, preserving the live wetness field and the polished treads.
float dressed=0.;
if(family>.305 && family<.58 && (family<.48 || vMasonry.w>.1) && abs(p.z+10.)<6.) {
  dressed=1.-smoothstep(4.1,6.,abs(p.z+10.));
  // The wall direction codes leave an interval around the .15 header.
  if(abs(vMasonry.w-.15)<.02)dressed*=smoothstep(.305,.45,family);
  float head=p.y+.09*(stone.b-.5)+.045*(grain.a-.42);
  float dry=dressed*smoothstep(1.29,1.46,head)*smoothstep(.8,4.,trace.y);
  damp*=1.-dry;
  residue*=1.-dry;
  bloom*=1.-.81*dressed;
  algae*=1.-.64*dressed;
  shade+=dressed*.31*max(0.,1.-shade);
}
diffuseColor.rgb *= mix(shade,1.,wrack*.66)*mix(vec3(.98,1.,1.05),vec3(.33,.4,.51),damp);
diffuseColor.rgb *= 1.-residue*(1.-covered)*(.12+.36*damp)*stoneFace;
diffuseColor.rgb *= 1.-.27*tread;
diffuseColor.rgb *= mix(vec3(1.),vec3(.38,.46,.21),algae);
diffuseColor.rgb *= 1.-.22*stoneFace*(1.-smoothstep(.41,.9,rim))*(.38+.62*grain.a);
diffuseColor.rgb *= (1.-.68*crack)*mix(.63,1.,smoothstep(-.03,.66,cutUp));
diffuseColor.rgb += vec3(.17,.15,.116)*(bloom*.72+quartz*(.26+.38*grain.b)+mica*.23);
diffuseColor.rgb += slab*((vec3(.124,.115,.107)+vec3(.015,.017,.02)*highStone)*quartzGrain+vec3(.041,.024,.012)*ochre);
diffuseColor.rgb += tideBed*vec3(.083,.065,.033)*grit;
// Moving caustic tongues under the tide, projected onto the actual bed.
// Transmission and the water-column colour are handled by the water pass.
vec2 ray=p.xz - uMoon.xz*max(0.,depth)*.58;
vec2 t=vec2(.033,-.022)*uTime;
float caustic1=texture2D(uGranite,.39*ray+t).a;
float caustic2=texture2D(uGranite,.46*(spin*ray)-t*.78).b;
float bands=1.-smoothstep(.012,.09,abs(caustic1+caustic2-.98));
diffuseColor.rgb *= mix(vec3(1.),vec3(.77,.98,1.05)+vec3(.49,.77,.69)*bands,covered);
`

const bump = /* glsl */ `
vec2 bumps = (.42*stone.rg+.39*grain.rg+.19*crystal.rg)-.5 + (fault.rg-.5)*.35;
vec3 ripple = vec3(bumps.x, .0, bumps.y)*w.y
            + vec3(.0,bumps.y,bumps.x)*w.x + vec3(bumps.x,bumps.y,.0)*w.z;
// Both flights and the wall returns were dressed from the same stock.
// On the headers and risers the mason's cuts occupy opposite ends of
// the rim channel. The road wall has a recessed bed behind its shoulder.

if(courtStone){
  // Relief follows the actual bedding and the fracture. Take out
  // the slope through the plane of the receiving chipped surface.
  vec2 beddingSlope=(.27*(sz.rg-.5)+.20*(crystal.rg-.5)+.39*(fault.rg-.5))*cutMatrix;
  vec2 gritSlope=.22*(grain.rg-.5)*spin*(crossMatrix+.43*cutMatrix);
  vec3 rockSlope=vec3(beddingSlope.x+gritSlope.x,dot(beddingSlope,strikeDip)+dot(gritSlope,crossDip),beddingSlope.y+gritSlope.y);
  ripple=(rockSlope-facet*dot(rockSlope,facet))*(1.+.68*lipSide);
  ripple+=.15*lipSide*(N0-facet*dot(N0,facet));
  float deposit=p.y+.13*(stone.a-.42)+.049*(grain.b-.53);
  float highEdge=1.-smoothstep(.006,.078,abs(deposit-1.426));
  float drying=max(highEdge,.64*(1.-smoothstep(.006,.066,abs(deposit-1.14))));
  float salt=smoothstep(.34,.72,pits+.11*identity)*drying*dressed;
  diffuseColor.rgb+=vec3(.069,.063,.052)*salt*(1.-.7*damp)*(1.-algae);
}else if(dressed>0.) {
  float cut=abs(vMasonry.w-.15)<.02 ? (rim<.4 ? (rim-.08)/.22 : (.97-rim)/.46)
                           : smoothstep(.22,.49,rim)*(1.-smoothstep(.56,.9,rim));
  float wear=smoothstep(.22,.93,cut+.31*(grain.a-.42)+.23*(stone.b-.53));
  float size2=dot(stoneDx,stoneDx)+dot(stoneDy,stoneDy);
  float detail=1.-smoothstep(.000024,.00024,size2);
  // The broken lip shows pale feldspar. A scattering of short punch
  // marks survives on the dressed shoulders, interrupted by softer pits.
  float fleck=smoothstep(.46,.73,.58*stone.b+.29*grain.b+.21*crystal.a);
  vec3 chisel=vec3(.94-.43*identity,.44-.65*identity,.61+.29*identity);
  float stroke=fract(dot(chisel,p)*(47.+18.*identity)+.44*stone.a+.15*grain.a)-.5;
  float nick=wear*(1.-smoothstep(.04,.27,abs(stroke)))*detail*fleck;
  float chip=wear*(.12+.88*fleck)*(.54+.46*detail);
  // Salt dries in the pores along the old pool head. Keep the darker
  // water stains in the sheltered bed and the open fracture itself.
  float mark=p.y+.13*(stone.a-.42)+.051*(grain.b-.53);
  float tideSalt=1.-smoothstep(.008,.079,abs(mark-1.426));
  float salt=max(tideSalt,.57*(1.-smoothstep(.006,.083,abs(mark-1.14))))
             *smoothstep(.32,.68,pits+.22*wear+.082*identity);
  float silt=smoothstep(.29,.71,pits+.19*crack)*(1.-wear)*residue;
  vec3 rock=diffuseColor.rgb*(1.04+.16*chip-.29*nick);
  rock*=mix(vec3(1.),vec3(.81,.87,.72),silt);
  rock+=vec3(.097,.085,.067)*(.74*chip+1.12*salt)*(1.-.6*damp)*(1.-.94*crack)*(1.-.7*algae);
  diffuseColor.rgb=mix(diffuseColor.rgb,rock,dressed);
  // Return the stored relief gradients to the axes of their source
  // planes. Project onto the carved face so the chip catches light on
  // the same side as its grain, even as a corner turns away from us.
  vec2 slope=.39*(grain.rg-.5)*spin
             +.19*(crystal.rg-.5)*mat2(.6,-.8,.8,.6)
             +.35*(fault.rg-.5)*mat2(axis,vec2(axis.y,-axis.x));
  vec3 relief=w.y>max(w.x,w.z) ? vec3(slope.x,0.,slope.y)
                              : (w.z>w.x ? vec3(slope,0.) : vec3(0.,slope.y,slope.x));
  relief+=.42*(w.x*vec3(0.,sx.g-.5,sx.r-.5)+w.y*vec3(sy.r-.5,0.,sy.g-.5)
               +w.z*vec3(sz.rg-.5,0.));
  relief-=chisel*(1.21*stroke*nick);
  relief-=facet*dot(relief,facet);
  ripple=mix(ripple,relief*(.86+.34*detail+.31*wear),dressed);
}
normal=normalize(normal + mat3(viewMatrix)*ripple*mix(.94,.42,film));
normal=normalize(mix(normal,mat3(viewMatrix)*vec3(0.,1.,0.),pool*(.41+.16*strand)));
`

// Only the hurricane lamp is a point light. Clip its rays to the actual
// surface, so a lifted foot leaves light under the toe and the step in
// front of the boot doesn't receive a shadow from behind it.
const lantern = /* glsl */ `
vec3 towardLamp=uOil-p;
float lampDistance=length(towardLamp);
vec3 lampDir=towardLamp/max(.05,lampDistance);
// Measure the gap between the working end and the wet pavers. Keep the
// narrow lantern shadow while the hemp lifts out of its contact shade.
float lineBlock=0.;
if(abs(p.z+25.8)<1.1 && abs(p.x-8.8)<1.3 && p.y<.56) {
  // Split at the curb. Bound both runs by the live centres, even when
  // the rope folds. Allow 23 cm down the ray and 10 cm across it.
  float curbX=max(max(uBight[0].x,uBight[1].x),max(uBight[2].x,uBight[3].x));
  float runZ=min(min(uBight[3].z,uBight[4].z),min(min(uBight[5].z,uBight[6].z),min(uBight[7].z,uBight[8].z)));
  float pad=lampDistance<.23 ? .59 : .252;
  int first=p.x>curbX+pad ? 3 : 0;
  int end=p.z<runZ-pad ? 3 : 8;
  float nearest=.0036;
  for(int i=first;i<end;i++) {
    vec3 d=uBight[i]-p, axis=uBight[i+1]-uBight[i];
    vec3 gap=d+axis*clamp(-dot(d,axis)/max(.0001,dot(axis,axis)),0.,1.);
    float gap2=dot(gap,gap);
    nearest=min(nearest,gap2);
    if(lampDistance>=4.5 || (lampDistance>=.23 && gap2>.07)) continue;
    float a=dot(d,lampDir), b=dot(axis,lampDir);
    vec3 h=d-lampDir*a, side=axis-lampDir*b;
    float u=clamp(-dot(side,h)/max(.00001,dot(side,side)),0.,1.);
    float t=a+b*u;
    float fade=smoothstep(0.,.012,t)*(1.-smoothstep(.09,.23,t));
    float soft=.014+.071*max(0.,t)/max(.05,lampDistance);
    lineBlock=max(lineBlock,fade*smoothstep(-soft,soft,.015-length(h+u*side))*min(1.,.015/soft));
  }
  occlusion*=1.-.58*(1.-smoothstep(.0003,.0036,nearest));
}
float oilVisibility=1.;
if(lampDistance<4.5) {
  vec3 beam=-lampDir;
  float block=lineBlock;
  float invRange=1./max(.05,lampDistance);
  int casterEnd=uCasterEnd;
  int keeperEnd=casterEnd>14 ? casterEnd-14 : casterEnd;
  int firstCaster=min(dot(beam.xz,uKeepBound.xy),dot(beam.xz,uKeepBound.zw))<0. ? keeperEnd : 0;
  // Pip's seven sections come last, after up to seven for the keeper.
  // Include the widest penumbra in the 58 cm bound around his ribcage.
  if(casterEnd>14 && lampDistance>=.05) {
    vec3 chest=uCaster[keeperEnd].xyz+.133*uCaster[keeperEnd+1].xyz;
    vec3 miss=chest-beam*clamp(dot(chest,beam),0.,lampDistance);
    if(dot(miss,miss)>.3364) casterEnd=keeperEnd;
  }
  for(int j=firstCaster;j<casterEnd;j+=2) {
    vec4 a=uCaster[j], b=uCaster[j+1];
    // Closest points on a finite capsule axis and the flame-to-stone ray.
    float ab=dot(a.xyz,b.xyz), ar=dot(a.xyz,beam), br=dot(b.xyz,beam);
    float s=clamp((br*ar-ab)/max(.00001,1.-br*br),0.,b.w);
    float t=clamp(ar+s*br,0.,lampDistance);
    s=clamp(br*t-ab,0.,b.w);
    float gap=length(a.xyz+s*b.xyz-t*beam);
    // A broad glass flame softens the far edge. Thin fur only eclipses
    // part of it. Combine overlapping sections without double shading.
    float edge=.013+.076*(1.-t*invRange);
    block=max(block,smoothstep(-edge,edge,a.w-gap)*min(1.,a.w/edge));
  }
  if(abs(uOil.z-uGangboard.z)<4.95) {
    // Shear the sloping planks and their stringers into a box. Test the
    // full depth, including the low edge when the flame passes beneath it.
    vec3 from=p-uGangboard.xyz, run=towardLamp;
    float rise=(1.69-uGangboard.y)/1.8;
    from.x-=uGangboard.w*from.z;
    run.x-=uGangboard.w*run.z;
    from.y-=rise*from.x;
    run.y-=rise*run.x;
    from-=vec3(.9,-.0805,0.);
    vec3 halfSize=vec3(.9,.1145,.355);
    block=max(block,oilBlock(from,run,halfSize,invRange));
  }
  oilVisibility-=.91*block*(1.-smoothstep(2.3,4.5,lampDistance));
}
// A chipped lip and the weed attached to it inherit the exposure of
// the whole wall. The fourth masonry byte stores the transverse slope
// for each side. Include its rounding error in the flame's penumbra.
if (abs(family-.45)<.01 && abs(vMasonry.w-.15)>.02) {
  float east=step(.2,vMasonry.w);
  float span=mix(.0525,.095,east);
  float slope=(vMasonry.w-mix(.0625,.32,east))*(1.6/span);
  float outside=(towardLamp.x+slope*towardLamp.z)*(2.*east-1.);
  if(vMasonry.w<.005)outside=towardLamp.z;
  float soft=.078+abs(towardLamp.z)*(1.6/(510.*span));
  oilVisibility*=smoothstep(-soft,soft,outside);
}
// The headers of both stone stairs turn with the bend. Shear each
// ray into that frame for the dressed stone and the recessed lime bed.
if (family>.49 && family<.67 && p.y<1.48 && abs(p.z+10.)<3.67) {
  float farSide=step(p.z,-10.);
  float dz=p.z+7.+farSide*6.;
  if(abs(dz)<.67) {
    float slope=mix(.366667,.565,farSide);
    vec3 from=vec3(p.x-mix(1.65,3.6,farSide)+slope*dz-1.94,p.y+.08,dz);
    vec3 run=towardLamp;
    run.x+=slope*run.z;
    float cover=oilBlock(from,run,vec3(.691,1.363,.423),1./max(.05,lampDistance));
    oilVisibility*=1.-cover*(1.-smoothstep(1.26,1.36,p.y));
    // The recessed lime under the third stone sits above the starter.
    // The slab itself shields it when the keeper holds the flame inland.
    if(abs(family-.65)<.001 && abs(vMasonry.w-.15)<.0003 && p.y>1.1)
      oilVisibility*=1.-oilBlock(from+vec3(.715,-1.473,0.),run,
                                 vec3(.209,.072,.421),1./max(.05,lampDistance));
  }
}
// Only the lunar key casts a directional shadow. Retain its filtered
// visibility for the wet film, with full exposure outside map coverage.
float moonVisibility=1.;
`

const shine = /* glsl */ `
// Grazing sky, moon and lantern remain in the reflection even when their
// sources leave the view frustum. The bevel's own normal breaks each streak.
vec3 toEye=cameraPosition-p;
vec3 eye=normalize(toEye);
vec3 n=inverseTransformDirection(normal,viewMatrix);
vec3 reflected=reflect(-eye,n);
float gloss=clamp(.067-.031*highStone+film*.88+.18*pool,.0,1.);
float grazing=pow(1.-clamp(dot(n,eye),.0,1.),3.);
float exposed=1.-covered;
float paint=gloss*(.53+mix(stone.a,bed,slab*.62)*.72)*(1.-.15*highStone)*exposed*(1.-.52*crack)*openSky;
// At a distance the wet film takes over the stone's sharp reflection.
float exposedSetts=(1.-smoothstep(.37,.45,family))*exposed;
float farSetts=smoothstep(9.,31.,length(toEye))*exposedSetts;
float wetGain=sqrt(film);
float farFilm=farSetts*wetGain;
float keyShare=1.-.76*farFilm*smoothstep(2.5,5.,lampDistance);
// The water in a hollow stays smooth while the porous joints scatter
// the bright core. Blue carries little of the flame's gold reflection.
float pocket=smoothstep(.26,.66,.32*trough+.68*runnel);
// Where the withdrawing tide leaves a continuous film, the grains
// below it lose their separate reflection of the moon. Open pools
// return the bright core. Crowns broken by pores scatter a wider band.
float skin=strand*exposedSetts*(1.-apron)*(.4+.6*smoothstep(.04,.47,grazing));
float chain=smoothstep(.55,.87,pocket+.27*(identity-.5)+.42*(grain.a-.5)-.35*crack);
float glare=keyShare*totalSpecular.b*wetGain*(exposedSetts+grout*exposed)*(1.-apron);
// As a stair wets, the water surface carries the reflection of the moon.
// Its first broken sheen recovers over the grains as the wash recedes.
float treadTop=step(.15,family)*(crown-curb);
float foamContact=max(smoothstep(-.010,-.004,depth),1.-smoothstep(.025,.22,trace.y));
float specularShare=keyShare/(1.+(1.85-.79*pocket+1.72*grout)*glare
  +7.*keyShare*totalSpecular.b*foamContact*treadTop);
outgoingLight = totalDiffuse + totalSpecular * (1.-.86*skin) * mix(vec3(.51,.43,.41),vec3(.228,.191,.167),highStone)
                *(1.-.84*covered)*(.17+.83*openSky)*specularShare
                *(1.-slab*film*.52*smoothstep(.14,.48,bed));
if(slab+tideBed>0.) {
  float onEdge=curb*.84+lip*.48;
  float sheen=.43+.64*pool+.31*identity+.58*ochre-.34*onEdge;
  float glancing=clamp(sheen+.45*(grain.a-.45),.115,1.21);
  paint*=1.-slab*(1.-glancing);
  outgoingLight*=1.-slab*(.038+.108*onEdge-.13*(grain.a-.45));
  float skyEdge=slab*lip*(1.-.96*wall);
  float edgeGlow=grit*(tideBed*.82+skyEdge*.79);
  outgoingLight+=vec3(.14,.088,.047)*edgeGlow*(.16+.84*stone.b);
  outgoingLight+=vec3(.019,.017,.018)*(tideBed+skyEdge)*(.4+.76*stone.b);
}
float sunset=exp(-6.*abs(reflected.y-.035));
vec2 bearing=normalize(reflected.xz);
float halo=pow(max(dot(bearing,normalize(uMoon.xz)),0.),24.);
float cover=0., twilight=0.;
#ifdef SKY_IRRADIANCE
  // Filter cloud opacity over the luminous disc, including its wind drift.
  // The same sky texture is already resident for the atmosphere pass.
  float footprint=float(textureSize(cloudTransfer,0).x)*.013;
  cover=textureLod(cloudTransfer,cloudUV(uMoon),log2(max(1.,footprint))).g*humidity(uMoon.y);
  twilight=uSkyDusk;
#endif
float transmission=1.-.57*cover;
// A nearby silhouette obscures the small, bright image much more than
// the diffuse halo in the sky. The lantern has its own visibility.
float moonCore=.18+.82*moonVisibility;
float moonHalo=.66+.34*moonVisibility;
// In the distance the broad sky streak and the clear skin below share
// one reflection. Reserve the brightest patches for the connected hollows.
float skyShare=1.-farFilm*(.78-.56*pocket);
float skyPaint=paint*skyShare*(1.-.78*skin);
// As adjacent grains merge, let the broad band below carry the moon.
// Otherwise facing the moon adds the same glint on three scales.
float glintShare=skyShare*(.31+.69*specularShare);
float moonPaint=skyPaint*glintShare;
vec3 reflectedSky=mix(vec3(.083,.086,.18),vec3(.51,.24,.35), sunset);
// The cool sky above the strait reaches the turned cheeks through the
// open end of the court. The dark wet surface glances back more light
// over the shoulder of a stone than under a bed or inside a joint.
if(dressed>0.) {
  float cheek=abs(vMasonry.w-.15)<.02 ? .56+.44*abs(facet.x) : .64*smoothstep(.22,.72,rim);
  float opening=smoothstep(-.51,.41,n.y+.16*n.x+.06)*(.62+.38*grain.b);
  float glancing=smoothstep(-.65,.29,reflected.y);
  float lobe=.58+.42*glancing+wetGain*(.69*grazing+.45*glancing-.18);
  float sky=dressed*cheek*opening*lobe*(1.-.87*covered)*(1.-.69*crack);
  outgoingLight+=vec3(.023,.039,.068)*sky*(1.-.31*twilight)*transmission;
}
outgoingLight += reflectedSky*skyPaint*(.055+grazing*.76);
outgoingLight += vec3(1.,.63,.41)*moonPaint*grazing*halo*sunset*.55*transmission*moonHalo;
float pearl=pow(max(0.,dot(reflected,uMoon)),mix(44.,156.,film))*moonCore;
outgoingLight += vec3(1.1,.69,.50)*pearl*moonPaint*mix(.18,1.33,grazing)*transmission;
// The wet normal already levels out in the pools. Recover the slope
// of each crown on its draining shoulders so the band breaks at a joint.
float wash=farSetts*smoothstep(.25,.86,N0.y)*smoothstep(.21,.77,rim);
if(wash>.001) {
  vec3 pooledNormal=normalize(mix(facet,n,.24+.60*pocket));
  vec3 rayOut=reflect(-eye,pooledNormal);
  float rimLight=pow(1.-clamp(eye.y,.0,1.),4.);
  float horizon=exp(-5.*abs(rayOut.y-.082));
  float veil=pow(max(0.,dot(rayOut,uMoon)),17.);
  float moistureGain=.055+.81*wetGain+.12*pool;
  float grainBreak=(.51+.14*identity+.78*pocket)*(1.-.61*crack);
  vec3 westernSky=mix(vec3(.112,.161,.28),vec3(.448,.624,.976),horizon);
  // The worn shoulder can catch the warm limb of the moon. Use the
  // continuous crown slope here so grains cannot light up in isolation.
  float shoulder=smoothstep(-.015,.069,dot(facet.xz,uMoon.xz+.53*eye.xz));
  vec3 glow=mix(vec3(.94,.81,.72),vec3(.49,.72,1.),twilight);
  glow+=vec3(1.48,.81,.17)*shoulder*(1.-.47*twilight);
  vec3 silver=westernSky*(1.-.15*cover-.19*twilight)+glow*veil*(1.-.45*veil)*(.42+(.94+.23*curb)*horizon)*transmission*moonHalo;
  float room=1./(1.+1.3*dot(outgoingLight,vec3(.213,.715,.072)));
  outgoingLight+=silver*wash*moistureGain*grainBreak*room*(.077+.44*rimLight);
}
float facing=max(0.,dot(bearing,normalize(lampDir.xz)));
float lampGap=abs(lampDir.y-reflected.y);
float matchLamp=pow(facing,96.)*exp(-4.2*lampGap);
float lamp=pow(max(0.,dot(reflected,lampDir)),74.)+matchLamp*.64;
float spread=(1./(1.+lampDistance*lampDistance*.75))*smoothstep(-.06,.10,towardLamp.y);
outgoingLight += vec3(1.,.4,.067)*spread*oilVisibility*(lamp*paint*4.72+.032*gloss);
// Windblown spray keeps the upper landing glossy. A narrow lantern streak
// catches its pooled hollows and splits at the dry lips of the setts.
if(highStone>.001 && family<.4) {
  float wetFace=highStone*paint;
  float sparkle=.088+1.83*smoothstep(.41,.8,bed*.45+stone.a*.38+grain.a*.17);
  float skyBand=pow(halo,3.75)*exp(-3.6*abs(reflected.y-.1))*transmission*moonCore;
  float oilBand=pow(facing,144.)*exp(-1.65*lampGap);
  #ifdef SOFT_LAMP
    oilBand*=.8;
  #endif
  float oilSpread=sqrt(spread)*oilVisibility;
  float glint=sparkle*(skyBand*1.14+oilBand*oilSpread*3.9);
  // Even the bare crowns catch the moon at grazing angles. Keep a
  // sparse scattering lobe around the brighter spray-filled pockets.
  float mineral=highStone*openSky*(.32+1.14*grit+.31*grain.a)*(1.-.66*saltBed);
  outgoingLight+=vec3(.47,.326,.242)*mineral*(skyBand*1.44+pearl*1.05*transmission);
  // The low flame picks up in wind-sheltered hollows. Follow its plane
  // all the way from the lamp to the eye, broken by the stone's grain.
  vec2 sight=cameraPosition.xz-uOil.xz;
  float span=max(.1,length(sight));
  vec2 heading=sight/span;
  float along=-dot(towardLamp.xz,heading);
  float across=dot(towardLamp.xz,vec2(heading.y,-heading.x));
  float q=clamp(along/span,0.,1.);
  float width=.045+.115*q*(1.-q)*span;
  float reach=1.-.5*smoothstep(0.,.63,lampGap);
  float glintDistance=across/width+.45*(grain.b-.51)+.36*bumps.x;
  float stripe=exp(-2.26*glintDistance*glintDistance)*smoothstep(.06,.61,along);
  float toe=.021+.39*smoothstep(.29,.79,.44*bed+.27*stone.a+.21*grain.a+.24*pits);
  float meniscus=(.51+.87*pool+.84*ochre+.94*grain.a)*max(waterFilm,slab*toe)*openSky;
  float oil=meniscus*reach*stripe*oilSpread*(1.-smoothstep(.69,.99,q))*highStone;
  float strength=mix(8.1,17.5,smoothstep(1.98,5.4,lampDistance));
  oil*=smoothstep(.0,.55,towardLamp.y)*(1.-smoothstep(8.2,13.,lampDistance));
  #ifdef SOFT_LAMP
    if(moonDisplay) {
      // The broad oil band and the narrow streak catch the same flame.
      // Roll off their combined crest before ACES clips the red channel.
      // The hottest facets tend towards pale amber. Leave the sky alone.
      float band=sparkle*oilBand*oilSpread*3.9;
      float hot=max(0.,oil*strength*1.46+wetFace*band*1.14-1.);
      float roll=hot*hot/((hot+1.)*(hot+.76+.73*grain.b+.17*bed));
      oil*=1.-roll;
      glint-=band*roll;
      outgoingLight+=vec3(0.,.53,.27)*roll;
    }
  #endif
  outgoingLight+=vec3(1.,.271,.025)*oil*strength*1.46;
  outgoingLight+=vec3(1.,.337,.078)*wetFace*glint*1.14;
  outgoingLight+=vec3(.38,.24,.185)*wetFace*(.033+.16*grazing+.08*pool)*sparkle;
  outgoingLight+=vec3(.026,.017,.012)*highStone*max(0.,dot(n,vec3(-.31,.65,-.62)))*openSky;
}
// The damp bed darkens in proportion to absorbed water. The unbroken
// skin on top reflects a smoother, much paler patch of sky. A narrow rim
// catches the light as the film separates over the grain of each sett.
if(strand>.001){
  float sheen = strand*openSky*(1.-.86*crack);
  vec3 sheet=normalize(mix(n,vec3(0.,1.,0.),(.27+.12*runnel)*pool));
  vec3 skyRay=reflect(-eye,sheet);
  float edge = 4.*fresh*(1.-fresh);
  float shelter = .17+.74*pool+.17*reservoir;
  float mottling = .12+.77*bed+.43*grain.a+.21*identity;
  vec3 upper = mix(vec3(.166,.236,.394),vec3(.04,.067,.142),twilight);
  float horizon = exp(-6.*abs(skyRay.y-.055));
  vec3 sky = mix(upper,vec3(.77,.48,.36), (1.-twilight)*horizon);
  #ifdef SKY_IRRADIANCE
    vec3 cap=textureLod(cloudTransfer,cloudUV(skyRay),2.7).rgb;
    sky*=1.-.61*cap.g;
    sky+=vec3(.34,.24,.21)*cap.r*cap.r*(1.-twilight);
  #endif
  float glint = pow(max(0.,dot(skyRay,uMoon)),mix(48.,152.,skin))*transmission*glintShare*moonCore;
  float shimmer = abs(grain.r-.5)+abs(grain.g-.5);
  float chip = smoothstep(.28,.77,bed+.32*grain.a+.07*crystal.r);
  float bead = smoothstep(.174,.41,shimmer)*(.06+edge*.18)*chip*(1.-slab*.54);
  float fresnel = (.151+.36*grazing)*skyShare;
  vec3 glow = mix(vec3(1.,.72,.62),vec3(.67,.82,1.),twilight);
  vec3 layer = (sky+glow*glint*.81)*(fresnel+bead*.7)*mottling*shelter*mix(1.,.25+1.04*chain,skin);
  float lipCatch = max(0.,-dot(-eye.xz,bumps));
  float fleck=smoothstep(.56,.92,.68*bed+.42*grain.a+.21*crystal.b);
  layer += vec3(1.,.39,.08)*spread*oilVisibility*(lamp*1.6+.54*bead+.24*edge*fleck);
  layer += glow*(.61*bead*(.24+glint))*(.24+fleck);
  float meniscus = edge*(.1+.67*shimmer+2.1*lipCatch);
  layer += glow*meniscus*(.13+.34*glint)*(1.-.52*twilight);
  layer += sky*(.08+.43*bead)*chip;
  // Thin the reflected horizon between direct glints. Keep the moving
  // rim, beads, slivers of lantern light and the moon's reflection intact.
  float sparkle=max(glint,max(pearl,lamp*spread*oilVisibility));
  float offGlint=approach*(1.-smoothstep(.035,.41,sparkle));
  outgoingLight-=vec3(.21,.026,.053)*sunset*skyPaint*(.76*grazing)*offGlint*strand;
  layer-=sky*(fresnel*mottling*shelter+.08*chip)*vec3(.61,.49,.39)*offGlint;
  outgoingLight+=sheen*layer;
}
// A short reflection rolls down one bank of a joint after the ebb.
if(trace.y<1.2 && depth<-.006 && p.z< -3. && p.z> -6.8) {
  float reach=smoothstep(0.,1.,min(min((-p.z-3.)/1.05,(p.z+6.8)/.82),
                           (1.03-abs(4.*vMasonry.w-2.))/.15));
  float basinFill=.79*runnel+.21*bed;
  float fall=smoothstep(.08,.55+.65*basinFill,trace.y);
  float h=clamp((rim+.26*fall-.37)*(3.42-.84*basinFill),0.,1.);
  float bank=smoothstep(.034,.295,dot(facet.xz,eye.xz+.25*uMoon.xz));
  float joint=.13*grout*tableTop+(1.-step(.15,family))*smoothstep(.21,.41,rim)*bank*h*(1.-h)*4.;
  float poolEdge=smoothstep(.41,.71,basinFill-.14*fall)*smoothstep(.006,.072,min(-depth,.44*trace.y));
  float held=joint*reach*poolEdge*(1.-fall)*smoothstep(.58,.91,wet)*(1.-smoothstep(0.,.10,tread));
  vec3 light=mix(reflectedSky,vec3(.44,.49,.55),.58)*transmission*(1.-.57*twilight);
  outgoingLight+=held*max(vec3(0.),light*(1.11+.63*grazing+.88*pearl)-.64*outgoingLight);
}
// Keep isolated mid-course highlights from washing out the stepping stones.
${pilotSweep}
float peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
outgoingLight/=1.+.34*max(0.,peak-.36)*(1.-smoothstep(.39,.5,family))*(1.-highStone);
outgoingLight *= occlusion;
`

// Each live print is clipped to a 19 cm disc. Include one extra millimetre
// for rounding the world coordinates and the bounds to shader floats.
function printArea(area:Vector4,marks:readonly Vector4[]) {
  let left=Infinity,near=Infinity,right=-Infinity,far=-Infinity
  for(let i=0;i<marks.length;i++) {
    const m=marks[i]
    if(m.w<=0)continue
    left=Math.min(left,m.x)
    near=Math.min(near,m.y)
    right=Math.max(right,m.x)
    far=Math.max(far,m.y)
  }
  if(left>right)return area.set(1,1,-1,-1)
  return area.set(left-.191,near-.191,right+.191,far+.191)
}

// Bound the keeper's silhouette in azimuth around the lamp. Include the
// widest penumbra + 0.2 mm for float rounding. Zero planes accept all rays.
function keeperBounds(bound:Vector4,cast:Float32Array,end:number) {
  if(!end)return bound.set(0,0,0,0)
  const ref=Math.atan2(cast[2],cast[0])
  let lo=Infinity,hi=-Infinity
  for(let j=0;j<end*4;j+=8) {
    const r=cast[j+3]+.0892
    let x=cast[j],z=cast[j+2]
    for(let k=0;k<2;k++) {
      const d2=x*x+z*z
      if(d2<=r*r)return bound.set(0,0,0,0)
      let theta=Math.atan2(z,x)-ref
      if(theta>Math.PI)theta-=2*Math.PI
      if(theta<-Math.PI)theta+=2*Math.PI
      const pad=Math.asin(r/Math.sqrt(d2))
      lo=Math.min(lo,theta-pad)
      hi=Math.max(hi,theta+pad)
      x+=cast[j+4]*cast[j+7]
      z+=cast[j+6]*cast[j+7]
    }
  }
  if(hi-lo>=Math.PI)return bound.set(0,0,0,0)
  lo+=ref
  hi+=ref
  return bound.set(-Math.sin(lo),Math.cos(lo),Math.sin(hi),-Math.cos(hi))
}

/** One material for the road and its posts, with a shared history map. */
export function granite(ctx: Context) {
  const texture=graniteTexture()
  const faults=fissureTexture()
  const material = new MeshStandardMaterial({vertexColors:true,roughness:.65,metalness:.025})
  if(ctx.quality==='low') {
    material.customProgramCacheKey=()=>'twilight-granite-soft-lamp'
  }
  // Shared stair, pier and court meshes have no sett-specific attributes.
  Object.assign(material,{defaultAttributeValues:{masonry:[.78,.5,.51,0]}})
  material.name = 'Twilight granite | intertidal film'
  const keeper=new Vector3()
  const moon=new Vector3()
  const tide = new Vector4(1.46,1.46,1.46,1.46)
  const time = {value:0}
  const trail=bootTrail()
  const {prints,roll}=trail
  const printBound=new Vector4(1,1,-1,-1)
  const soles=Array.from({length:4},()=>new Vector3(0,-12,0))
  const ankles:Object3D[]=[]
  const toes:Object3D[]=[]
  const folds:Object3D[]=[]
  let coat:Object3D|undefined, barrel:Object3D|undefined, head:Object3D|undefined, tail:Object3D|undefined
  // Seven sections for the keeper, seven for the terrier. Pack each once
  // per pose as a flame-relative origin + radius and a unit axis + length.
  const cast=new Float32Array(28*4), end={value:0}
  const keepBound=new Vector4()
  // The three solid ramps use the common cross chord in createRefuges.
  // Only one can lie inside the lamp range at a time.
  const ramps=[-26,-41,-51].map(z=>{
    const h=refugeHalf(z), left=roadX(z-h), right=roadX(z+h)
    return new Vector4(.1+(left+right)*.5,roadY(z),z,(right-left)/(2*h))
  })
  const gangboard={value:ramps[0]}
  const bight:{value:Float32Array}={value:new Float32Array(27)}
  let locateBight=!!ctx.story
  const a=new Vector3(), b=new Vector3()
  function capsule(radius:number) {
    const j=end.value*4
    b.sub(a)
    const length=b.length()
    a.sub(ctx.keeper.lantern).toArray(cast,j)
    cast[j+3]=radius
    b.divideScalar(length||1).toArray(cast,j+4)
    cast[j+7]=length
    end.value+=2
  }
  const pads=Array.from({length:4},()=>new Vector3(0,-12,0))
  const tracks=Array.from({length:8},()=>new Vector4(0,0,0,0))
  const lastPlant=[-1,-1,-1,-1]
  let nextTrack=0
  // The animator runs after the street. Read the matrices at draw time, so
  // even an interpolated swinging heel lifts its shadow in the same frame.
  // The mirror and display passes share the same interpolated pose.
  let contactsDirty=true
  material.onBeforeRender=()=>{
    if (!contactsDirty) return
    contactsDirty=false
    // The walk ends on the quay. During the invitation his rendered
    // body and both boot shadows move up the stones together.
    const {houseClimb,keeperHome}=ctx.scene.userData
    if(houseClimb && keeperHome)keeper.copy(keeperHome)
    // The street can compile before the fleet exists. Bind the moving
    // centres at the first draw and share them across mirror passes.
    if(locateBight && ctx.scene.userData.belay) {
      bight.value=bightPath(ctx.scene) ?? bight.value
      locateBight=false
    }
    for(const ramp of ramps) if(Math.abs(ctx.keeper.lantern.z-ramp.z)<4.95) gangboard.value=ramp
    end.value=0
    if (!ankles.length) ctx.scene.getObjectByName('The keeper')?.traverse(joint=>{
      if(joint.name==='Ankle' && joint.type==='Group') ankles.push(joint)
      if(joint.name==='Coattails' && joint.type==='Group') {
        coat=joint
        // bindOilskin's four independent hem controls, front pair first.
        for(const child of joint.children) if(child.type==='Bone' && !child.name) folds.push(child)
      }
    })
    for (let i=0;i<Math.min(2,ankles.length);i++) {
      const foot=ankles[i].matrixWorld
      soles[i*2].set(0,-.08,.015).applyMatrix4(foot)
      soles[i*2+1].set(0,-.08,-.126).applyMatrix4(foot)
      a.setFromMatrixPosition(foot)
      b.setFromMatrixPosition(ankles[i].parent!.matrixWorld)
      capsule(.087)
      a.set(0,-.021,.014).applyMatrix4(foot)
      b.set(0,-.026,-.131).applyMatrix4(foot)
      capsule(.062)
      if(folds.length===4) {
        const x=i ? .108 : -.144
        a.set(x,-.258,-.065).applyMatrix4(folds[i].matrixWorld)
        b.set(x,-.256,.110).applyMatrix4(folds[i+2].matrixWorld)
        capsule(.16)
      }
    }
    if(coat) {
      a.set(-.025,-.205,.033).applyMatrix4(coat.matrixWorld)
      b.set(0,.089,0).applyMatrix4(coat.matrixWorld)
      capsule(.208)
    }
    keeperBounds(keepBound,cast,end.value)
    printArea(printBound,prints)
    // A jumping dog cuts into the pool of light before his paws touch.
    if (ctx.story && (ctx.story.rescued || ctx.scene.userData.terrier?.b.jump>0)) {
      if (!toes.length) ctx.scene.getObjectByName('The terrier')?.traverse(joint=>{
        if (/^Paw [0-3]$/.test(joint.name)) toes[Number(joint.name[4])]=joint
        if(joint.name==='Barrel') barrel=joint
        if(joint.name==='Lookout') head=joint
        if(joint.name==='Plume') tail=joint
      })
      if(ctx.story.rescued) toes.forEach((joint,i)=>pads[i].set(0,-.034,-.017).applyMatrix4(joint.matrixWorld))
      if(barrel && head && tail && toes.length===4 && ctx.story.pet.distanceToSquared(ctx.keeper.lantern)<31) {
        a.set(0,-.01,-.133).applyMatrix4(barrel.matrixWorld)
        b.set(0,0,.113).applyMatrix4(barrel.matrixWorld)
        capsule(.108)
        a.set(0,.046,-.018).applyMatrix4(head.matrixWorld)
        b.set(0,.06,-.114).applyMatrix4(head.matrixWorld)
        capsule(.104)
        a.set(0,.017,.026).applyMatrix4(tail.matrixWorld)
        b.set(0,.144,.076).applyMatrix4(tail.matrixWorld)
        capsule(.029)
        for(const joint of toes) {
          a.set(0,-.009,-.012).applyMatrix4(joint.matrixWorld)
          b.setFromMatrixPosition(joint.parent!.parent!.matrixWorld)
          capsule(.031)
        }
      }
    }
  }
  material.onBeforeCompile = shader => {
    if(ctx.quality==='low')shader.fragmentShader='#define SOFT_LAMP\n'+shader.fragmentShader
    const sky=ctx.scene.getObjectByName('Last light over the strait') as Mesh<BufferGeometry,ShaderMaterial>|undefined
    const weather=sky?.material.uniforms
    if(weather?.cloudTransfer && weather.drift && weather.dusk) {
      Object.assign(shader.uniforms,{
        cloudTransfer:weather.cloudTransfer, drift:weather.drift, uSkyDusk:weather.dusk,
      })
      shader.fragmentShader='#define SKY_IRRADIANCE\nuniform float uSkyDusk;\n'+cloudLookup+shader.fragmentShader
    }
    Object.assign(shader.uniforms,{
      ...apron(ctx.scene),
      uGranite:{value:texture}, uWetHistory:{value:wetMap(ctx.sim)}, uFaults:{value:faults},
      uTide:{value:tide},uTime:time,
      uOil:{value:ctx.keeper.lantern},uKeeper:{value:keeper},uMoon:{value:moon},
      uPrint:{value:prints},uPrintArea:{value:printBound},uRoll:{value:roll},uSole:{value:soles},
      uCaster:{value:cast},uCasterEnd:end,uKeepBound:{value:keepBound},
      uGangboard:gangboard,uBight:bight,
      uPawPad:{value:pads},uPawTrack:{value:tracks},
      uPilot:{value:pilotLights(ctx.story)},
    })
    shader.vertexShader='attribute vec4 masonry; varying vec4 vMasonry; varying vec3 vPaving;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`#include <project_vertex>
      vec4 positionWorld=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        positionWorld=instanceMatrix*positionWorld;
      #endif
      vMasonry=masonry;
      // Tag the court flights before interpolation. An 8-bit road curb
      // can cross .15 within a triangle, but cannot have this 16-bit tag.
      if(abs(masonry.w-.15)<.0001 && masonry.z>.16 && masonry.z<.57)
        vMasonry.z=-masonry.z;
      vPaving=(modelMatrix*positionWorld).xyz;`)
    shader.fragmentShader=declarations+shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n'+albedo)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor = clamp(mix(.79,.26,film)+(.24-.195*slab)*(grain.b-.5)-.13*pool+.15*crack+.38*covered+.11*wall
          +slab*(.019+.064*curb-.035*ochre),.14+.058*slab,.91);`)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+bump)
      .replace('#include <lights_fragment_begin>',lantern+ShaderChunk.lights_fragment_begin
        .replace('getPointLightInfo( pointLight, geometryPosition, directLight );',
          '$&\ndirectLight.color*=oilVisibility;')
        .replace(/directLight\.color \*= (.*getShadow\( directionalShadowMap.*;)/,
          'moonVisibility=$1\ndirectLight.color*=moonVisibility;'))
      .replace('#include <opaque_fragment>',shine+'\n#include <opaque_fragment>')
  }
  return {
    material,
    update(dt:number) {
      // Use the last completed simulation pose for each mid-stance print.
      // A reflection pass or a second draw of the same tick leaves no mark.
      const gait: ReturnType<typeof follow>['frames']['b'] | undefined=ctx.scene.userData.terrier?.b
      if (ctx.story?.rescued && gait) {
        for (const mark of tracks) mark.w=Math.max(0,mark.w-dt*.23)
        // The short backward braces at the cord do not follow the trot.
        if (gait.speed>.22 && !gait.jump && !(gait.pull>.23)) {
          const t=Math.max(0,Math.min(1,(gait.speed-1.85)/2.5))
          const run=t*t*(3-2*t)
          const {p,yaw,cycle}=gait
          const sin=Math.sin(yaw), cos=Math.cos(yaw)
          for(let i=0;i<4;i++) {
            const rear=i>1, left=i%2===0
            const diagonal=rear===left ? Math.PI : 0
            const bound=rear ? Math.PI+(left ? .26 : -.26) : left ? -.1 : .1
            const phase=(cycle+diagonal+(bound-diagonal)*run)/(2*Math.PI)
            const stride=Math.floor(phase)
            const travel=phase-stride-(.175-.065*run)
            if (Math.abs(travel)>.045 || stride<=lastPlant[i]) continue
            lastPlant[i]=stride
            const side=left ? -.066 : .066
            const reach=(rear ? .128 : -.128)-.017+travel*(.69+.49*run)
            const x=p.x+cos*side+sin*reach,z=p.z-sin*side+cos*reach
            const spot=ctx.sim.sample(x,z)
            if (spot.depth>.012 || spot.wetness<.08 || Math.abs(p.y-spot.bed)>.055) continue
            tracks[nextTrack].set(x,z,yaw,Math.min(1,spot.wetness*1.75))
            nextTrack=(nextTrack+1)%tracks.length
          }
        }
      }
      trail.update(ctx.scene.userData.keeperStep,ctx.sim,dt)
    },
    render(){
      contactsDirty=true
      wetMap(ctx.sim)
      const s=ctx.sim
      tide.set(s.sample(0,-55).surface,s.sample(0,-28).surface,s.sea,s.court)
      time.value=ctx.controls.reduced ? 0 : s.time
      keeper.set(ctx.keeper.x,ctx.keeper.y,ctx.keeper.z)
      moon.copy(ctx.moonPosition).sub(ctx.camera.position).normalize()
    },
    reset(){
      contactsDirty=true
      trail.reset()
      nextTrack=0
      lastPlant.fill(-1)
      pads.forEach(p=>p.set(0,-12,0))
      tracks.forEach(p=>p.set(0,0,0,0))
      wetMap(ctx.sim,true)
    },
    dispose(){ texture.dispose(); faults.dispose(); material.dispose() },
  }
}
