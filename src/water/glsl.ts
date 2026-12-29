import { seaSignal } from '../story/scatter'
import { REFUGES, roadX, seabed } from '../layout'
import { hullProjection } from '../boats/footprint'
import { cloudLookup } from '../sky/weather'
import { transmission } from './transmission'
import { inCourt } from './court'
import { receivingWater } from './receiver'
import { shoreline, tidalExchange } from './shoreline'
import { gravityWave } from './gravity'
import { apronField } from './apronField'

export const common=/*glsl*/`
uniform vec4 reaches;
uniform vec4 bounds;
uniform sampler2D floorMap;
uniform float tideTime;
uniform float flow;
uniform vec2 aperture;
uniform float bladeFoot, jetCover;
// Sample the covered part of a multisampled horizon pixel.
centroid varying vec3 vPoint;
centroid varying float vPool;
varying float vCrest;
varying float vCrown;
// Keep the channel survey and its local coordinates at the same
// interpolation point, even on partially covered MSAA pixels.
varying vec2 vGrid;
varying vec2 vRoute, vWall;
varying float vStage;
varying vec3 vTide;
${transmission}

${tidalExchange}

// When the blade clears a common waterline the short waves enter
// through the opening even with both road sills dry. Include the
// coarse grid's last stations under the guides, stopping at the wall.
float gatePass(vec2 p){
  vec2 q=abs(p-aperture);
  if(q.x>=.85 || q.y>=1.13)return .0;
  float lower=min(reaches.z,reaches.w);
  float wet=smoothstep(-.52,-.49,min(lower,bladeFoot));
  // A trough can clear the heel before a crest does. Use the still
  // heads for clearance and yield to the current jet as it covers.
  float clear=smoothstep(-.052,.0,bladeFoot-lower);
  float linked=1.-smoothstep(.02,.11,abs(reaches.z-reaches.w));
  float slot=(1.-smoothstep(.82,.85,q.x))*(1.-smoothstep(.30,1.13,q.y));
  return slot*wet*clear*linked*(1.-jetCover);
}

${shoreline}
${apronField}

// On the level course beside the skiff, displacement, slope and foam
// share one footprint. The moving face must not change its own gain.
float skiffSheet(float z,float offset,float head){
  if(z<= -31. || z>= -24. || offset>=1. || head>=.33 || head<= -.145)return .0;
  float ramp=smoothstep(-31.,-28.6,z)*(1.-smoothstep(-26.,-24.,z));
  float face=1.-smoothstep(.72,1.,offset);
  float sheet=smoothstep(-.145,-.048,head)*(1.-smoothstep(.065,.33,head));
  return ramp*face*sheet;
}

// The shoulders take a running wash before the crest can carry a wave.
// Return its heave fraction and its gradient away from the wall. Use the
// still head so a rising wave cannot grant itself extra clearance.
vec2 copingTransfer(vec4 coping,float head,float joined){
  float shallow=coping.w*smoothstep(-.135,-.052,head)*(1.-smoothstep(.0,.11,head));
  // At matching levels a steep crest can wash a little way over the
  // last dry few millimetres. A level difference leaves the spill in charge.
  float exchange=joined*joined;
  exchange*=exchange;
  shallow*=1.-.255*exchange*exchange;
  float u=clamp((abs(coping.z)-.060)/.33,.0,1.);
  return vec2(1.-shallow*(1.-u*u*(3.-2.*u)),shallow*u*(1.-u)*(6./.33));
}

float depthAt(vec2 xz,float y,float lod) {
  vec2 p=(xz+vec2(14.,74.))/vec2(48.,84.);
  vec2 k=abs(p-.5);
  float bottom=textureLod(floorMap,p,lod).r*5.-2.8;
  return y-mix(bottom,-4.,smoothstep(.46,.5,max(k.x,k.y)));
}
// One surge wraps over the outer bar. Its crest slows and folds against
// the shallows, and the back of the same pulse bleeds into spent foam.
vec3 breaker(vec2 p, float d) {
  float bar=p.x-9.+.35*p.y-2.*sin(.19*p.y);
  float zone=smoothstep(-60.,-50.,p.y)*(1.-smoothstep(-10.,-5.,p.y));
  float shallow=zone*(1.-smoothstep(.31,1.06,d))*smoothstep(.01,.15,d);
  float time=tideTime*1.32-.085*p.y+.21*sin(p.y*.87);
  float rim=bar+.74*sin(time)+.12*sin(2.1*p.y+time);
  return vec3(rim,shallow,.58+.42*cos(time));
}
`

// Continue the incoming crest over shallow paving. Leave the two rows
// straddling the foot of the opening grade at their normal height.
export const pavingRunup=/*glsl*/`
float openingGrade(float z){
  return smoothstep(-4.80,-3.65,z);
}
float pavingRunup(float z,float across,float head,float crest){
  float ramp=openingGrade(z)*(1.-smoothstep(-1.18,-.35,z));
  float face=1.-smoothstep(.72,1.,abs(across));
  float sheet=smoothstep(-.145,-.048,head)*(1.-smoothstep(.065,.23,head));
  return .018*crest*ramp*face*sheet;
}`

export const vertex=common+/*glsl*/`
attribute float pool;
attribute vec4 route;
${gravityWave}
${pavingRunup}
void main() {
  vGrid=position.xz;
  vCrown=position.y>.0?position.y:1.355;
  vRoute=route.xy*(1./2048.);
  vWall=route.zw*(1./8192.);
  vec2 p=position.xz;
  float through=tidalExchange();
  float height=mix(reaches.x,reaches.y,smoothstep(-55.,-28.,p.y));
  height=mix(height,reaches.z,smoothstep(-28.,-7.,p.y));
  float passage=gatePass(p);
  float sheltered=pool*(1.-passage);
  // Spread a small residual head across the apron. Keep the original
  // pool ownership and the narrow lip of a falling stream intact.
  float stagePool=pool;
  if(passage>.0)stagePool=mix(pool,1.-smoothstep(-.30,.30,p.y-aperture.y),passage);
  height=mix(height,reaches.w,stagePool);
  vStage=height;
  // The first sea stations sit only 20 mm outside the dressed edge.
  // Resolve their free-water depth beyond the 75 mm chart footprint.
  // Otherwise alternate rows straddle the wall and shear a rising wave.
  vec2 bottom=p;
  if(p.y>= -6.5 && p.y<= -3.125 && abs(vRoute.x)>1. && abs(vRoute.x)<1.04)
    bottom.x+=sign(vRoute.x)*.10;
  vec2 chart=shoreHeights(floorMap,bottom);
  float access=mix(waveAccess(vStage,chart.g),1.,max(pool,passage));
  if(access==.0)height=lastWater(height,chart.g,p);
  float d=height-chart.r;
  // The bed chart changes from court floor to outfall at the blade.
  // Both sides of a transmitted crest ride over the same stone invert.
  if(passage>.0)d=mix(d,height+.52,passage*(1.-smoothstep(.20,.32,abs(p.y-aperture.y))));
  float phase=p.y*2.6+p.x*.88+sin(p.x*1.18+p.y*.25)*.68-tideTime*2.55;
  float gust=sin(p.y*1.84-p.x*.44-tideTime*1.9);
  vCrest=sin(phase)+.34*gust;
  float chop=(sin(phase)+.55*gust+.29*sin(phase*1.77+gust))*.028;
  float incident=vCrest;
  vec4 coping=copingAt(p);
  Front bankFace=waveFront(p,vRoute,vWall,vStage,coping);
  float returnGain=bankFace.gain;
  if(returnGain>.0){
    vec3 q=waveImage(p-2.*bankFace.distanceToFace);
    float face=sin(q.x),breeze=sin(q.y);
    float heave=(face+.55*breeze+.29*sin(q.x*1.77+breeze))*.028;
    chop=mix(chop,heave,.5*returnGain);
    vCrest=mix(vCrest,face+.34*breeze,.5*returnGain);
  }
  float outer=1.-sheltered*(1.-through);
  float swell=chop*smoothstep(-.06,.59,d)*mix(.09,1.,outer)*(1.-smoothstep(45.,108.,-p.y));
  vTide=vec3(.0);
  if(surgeUp.w>.0 && pool==.0 && access>.0){
    vec3 wave=gravityAt(p,d,bankFace.distanceToFace,bankFace.orientation,returnGain);
    swell+=wave.z;
    vTide=wave*access;
  }
  if (p.y> -5. && p.y<.0 && abs(vRoute.x)<1.)
    swell+=pavingRunup(p.y,vRoute.x,vStage-vRoute.y,incident);
  swell+=.018*incident*skiffSheet(p.y,abs(vRoute.x),vStage-vRoute.y);
  // The last centimetres of a crest still run up a sloping beach after
  // the offshore swell has shoaled. Keep the perched basin independent.
  float runup=(1.-sheltered)*(1.-smoothstep(-.66,-.12,height))
      *smoothstep(-.39,-.026,d)*(1.-smoothstep(.01,.49,d));
  swell+=runup*(sin(phase)+.38*gust)*.019;
  if (p.x>7.) {
    vec3 br=breaker(p,d);
    swell+=.10*br.y*br.z*exp(-5.*br.x*br.x);
  }
  // The two faces run up independently. Any drop between them stays
  // inside the stone, where the separate spill sheet takes over.
  if(coping.w>.0)swell*=copingTransfer(coping,vStage-vCrown,through).x;
  // Behind the first curbs the water advances from the open joints.
  // Blend the two surfaces inside the stone, fading offshore heave
  // and its shading cues together while the road holds its own level.
  if(p.y> -6.6875 && p.y< -2.3125 && abs(vRoute.x)<1.){
    float hw=1.325+.4*smoothstep(-7.,-1.,p.y);
    float weight;
    float level=apronAt(p,vRoute.x*hw,weight).r;
    if(weight>.0){
      height=mix(height,level,weight);
      vStage=mix(vStage,level,weight);
      swell*=1.-weight;
      vCrest*=1.-weight;
      vTide*=1.-weight;
    }
  }
  // Reduce the apparent dip of the horizon to that of a distant sea. The
  // adjustment starts well beyond the island and all navigable ground.
  float farRing=smoothstep(210.,280.,length(cameraPosition.xz-p));
  vPoint=vec3(p.x,mix(height+swell*access,cameraPosition.y-.06,farRing),p.y);
  vPool=pool;
  gl_Position=projectionMatrix*viewMatrix*vec4(vPoint,1.);
}`

// Positions of the round shafts and pile pairs under the offshore
// landings. Both street builders set the pier 2.23 m off the centre.
const piers=REFUGES.filter(z=>z<=-16).map((z,i,all)=>{
  const near=i+1<all.length?`if(z>${(z+all[i+1])*.5}) `:''
  const x=roadX(z)+2.23
  return `${near}return vec3(${x.toFixed(4)},${z}.,${seabed(x,z).toFixed(4)});`
})
export const fragment=common+/*glsl*/`
uniform sampler2D floorColor, oceanSky, courtSky, waves, horizonDepth;
uniform sampler2D uShelfGrit;
uniform vec3 pearl, oilLight;
uniform float discAngle, mirrorLevel, dusk;
uniform mat4 oceanUV, courtUV;
uniform mat4 projectionMatrix;
uniform vec2 resolution;
uniform float ownMirror;
uniform vec4 plunge;
uniform vec4 surge;
uniform vec3 lineCrossings[2];
uniform vec3 lineBend[4];
${receivingWater}
${inCourt}
${hullProjection}
uniform vec4 headland;
${seaSignal}
uniform float diskFlux;
uniform vec2 diskShift;
${cloudLookup}

float peak(float x,float width){float d=x/width;return exp(-d*d);}

vec3 pierAt(float z){
  ${piers.join('\n  ')}
}

// Distance from either end of the refracted footprint to one short length
// of rope. Its signed height above the wave lets a lifted section clear.
float strandDistance(vec3 a,vec3 b,vec3 shift){
  vec3 span=a-b;
  float inv=1./max(.0001,dot(span,span));
  vec3 u=a-span*clamp(dot(a,span)*inv,.0,1.);
  vec3 moved=a+shift;
  vec3 v=moved-span*clamp(dot(moved,span)*inv,.0,1.);
  return min(dot(u,u),dot(v,v));
}

uniform highp sampler2D floorDepth;
uniform bool hasFloorDepth;
// Measure the receiver at the same pixel as its color. Eye Z alone
// cannot reject an occluder when a ray bends across a raised curb.
vec3 opaquePoint(vec2 uv){
  // Read the nearest packed sample and reconstruct its own texel center.
  // Subpixel disagreement with the color tap grows over the distant road.
  ivec2 pixel=ivec2(uv*resolution);
  float z=texelFetch(floorDepth,pixel,0).r;
  float range=projectionMatrix[3].z/(2.*z-1.+projectionMatrix[2].z);
  vec2 focal=vec2(projectionMatrix[0].x,projectionMatrix[1].y);
  vec2 center=(vec2(pixel)+.5)/resolution;
  vec3 ray=vec3((2.*center-1.+projectionMatrix[2].xy)/focal,-1.);
  return cameraPosition+(ray*mat3(viewMatrix))*range;
}
// Ease the outward displacement over the last three ray lengths. A
// clamp here stretches a single screen row through the nearest waves.
vec2 visibleFloor(vec2 s,vec2 bend){
  vec2 room=mix(s,1.-s,step(vec2(.0),bend))-.5/resolution;
  return s+bend*smoothstep(vec2(.0),max(3.*abs(bend),vec2(.00001)),room);
}
float practical(vec3 c){
  return max(.0,c.r-max(1.13*c.g,1.56*c.b)-.016)*smoothstep(.056,.195,c.r);
}
vec2 projectUV(mat4 tex,vec3 world){
  vec4 p=tex*vec4(world,1.);
  return .5+.5*p.xy/p.w;
}
// Approximate the sloping shoulders of the three tall slate outcrops.
// Each profile stores the centre and half-extents of a surveyed section.
float outcrop(vec2 p,vec4 profile,float skew){
  vec2 width=profile.zw;
  vec2 q=(p-profile.xy)/width;
  q.y=(q.y-skew*q.x)*inversesqrt(1.-skew*skew);
  return (length(q)-1.)*min(width.x,width.y);
}
float reefDistance(vec2 p,float height){
  float ebb=clamp((1.47-height)/.32,0.,1.);
  float low=clamp((1.15-height)/1.50,0.,1.);
  vec4 first=mix(vec4(2.312,4.657,.408,.504),vec4(2.324,4.65,.562,.539),ebb);
  vec4 second=mix(vec4(2.493,3.389,.444,.263),vec4(2.488,3.389,.546,.343),ebb);
  vec4 small=mix(vec4(1.959,4.017,.224,.117),vec4(1.958,4.034,.268,.163),ebb);
  float a=outcrop(p,mix(first,vec4(2.184,4.642,.69,.636),low),.12);
  float b=outcrop(p,mix(second,vec4(2.345,3.448,.67,.433),low),-.41);
  float c=outcrop(p,mix(small,vec4(1.903,4.041,.393,.24),low),.13);
  return min(a,min(b,c));
}
void main(){
  bool pool=vPool>.5;
  vec2 p=vPoint.xz;
  vec3 toEye=cameraPosition-vPoint;
  float distanceToEye=length(toEye);
  vec3 E=toEye/distanceToEye;
  vec2 s=gl_FragCoord.xy/resolution;
  vec2 chart=shoreHeights(floorMap,p);
  float d=vPoint.y-chart.r;
  float connection=tidalExchange();
  // Where the sea can pass under the blade, its slope spectrum and
  // reflected radiance follow the same opening as the displaced crests.
  float passage=gatePass(p);
  float shelter=vPool*(1.-connection)*(1.-passage);
  float held=pool?shelter:.0;
  if(held>.0){
    // Only the first two of the five treads can flood below 1.46 m.
    // Let waves and lantern light feel the water around each end stone.
    float x=1.325*vRoute.x;
    float stair=1.20875+.1375*(smoothstep(.49,.61,x)+smoothstep(.94,1.06,x));
    float landing=smoothstep(.035,.165,x)*(1.-smoothstep(2.57,2.73,x))
                 *smoothstep(2.395,2.635,abs(p.y+10.));
    float curb=vRoute.y+.068*smoothstep(.99,1.15,abs(x));
    float supportY=mix(curb,-.57,smoothstep(1.10,1.57,abs(x)));
    d=mix(d,vPoint.y-mix(supportY,stair,landing),held);
  }
  vec2 gate=p-aperture;
  // The surveyed channel drops just outside the court. Its chart
  // omits the 59 cm threshold that actually supports the water here.
  float sill=passage*(1.-smoothstep(.65,.77,abs(gate.x)));
  d=mix(d,vPoint.y+.52,sill*(1.-smoothstep(.27,.315,abs(gate.y))));
  float depth=max(.0,d);
  float t=tideTime;
  float current=0., draw=0.;
  vec2 source=gate;
  float landing=pool?receiverHistory[0].y:receiverHistory[0].x;
  bool receiving=landing>0.;
  float throat=.675+.44*abs(gate.y);
  // Downstream the disturbance only starts when the falling sheet hits.
  if(receiving && (pool || gate.y>=0.) && p.x<bounds.y){
    source.y-=pool?-landing:landing;
    float radius=length(source*vec2(1.11,.91));
    float charge=received(radius,pool);
    current=charge*exp(-.48*radius);
    draw=.76*charge*exp(-.51*radius)*(pool?1.:1.-smoothstep(.16,.85,gate.x));
  }
  // A returning tide can feed the opening while the last sea ripples
  // are still passing over it. Only their net drift carries foam.
  if(!pool && plunge.z<0. && flow<0. && gate.y>=0.){
    current-=min(1.,-flow*.16)*exp(-.34*length(gate));
    receiving=current>0.;
    current=abs(current);
  }
  // The upper pool remembers a change at the aperture until the wave
  // crosses the basin. A returning splash absorbs any remaining draw
  // locally, without snapping the rest of the water to a halt.
  float courtDraw=0., courtFlow=0., upstream=0.;
  vec4 course=vec4(0.);
  if(pool && (inletHistory[0].x>0. || inlet.y>0.)){
    course=approachToGate(gate);
    vec3 signal=courtCurrent(course.y);
    float radius=length(gate);
    float residual=1.-smoothstep(.0,.13,draw);
    courtDraw=signal.y*residual*(1.-smoothstep(3.35,5.93,radius))*smoothstep(.0,.08,depth);
    courtFlow=signal.z*residual*exp(-.34*radius);
    // The water accelerates toward the slot along the local streamline.
    upstream=course.y*(1.+.26*course.y);
    course.y=upstream+signal.x;
  }
  // Use the same converging and diverging streamlines as the local
  // velocity sampler. The right parapet shelters the sea beyond it.
  float slotWidth=smoothstep(.0,1.,1.6*(1.-abs(gate.x)/throat));
  slotWidth*=1.-smoothstep(.59,.85,gate.x);
  slotWidth*=1.-smoothstep(3.2,6.,abs(gate.y));
  current*=slotWidth;
  courtFlow*=slotWidth;
  float rollCurrent=current, slotDrift=0.;
  if(passage>.0){
    // At equal head the slot shares one signed drift on both banks.
    // Leave delayed rolls and feeding streaks on their own clocks as
    // they recede from the throat. Only live discharge advects it.
    slotDrift=passage*slotWidth*clamp(flow*.16,-1.,1.)*exp(-.34*length(gate));
    rollCurrent*=1.-passage;
    current=rollCurrent+abs(slotDrift);
    draw*=1.-passage;
    courtFlow*=1.-passage;
    courtDraw*=1.-passage;
  }
  float sea=1.-shelter;
  // Use the mean head, never the moving crest, to decide whether
  // waves can reach a hollow. Preserve the local discharge and rings.
  float access=pool?1.:mix(waveAccess(vStage,chart.g),1.,passage);
  float motion=max(access,smoothstep(.0,.18,current+draw));
  // Carry the transmitted footprint across both sides of the first apron
  // and into the court while the tide covers its sill.
  float support=depth, shoulderWeight=.0, apron=.0, joinedWeight=.0;
  float overDeck=vStage-vRoute.y;
  float deckOffset=abs(vRoute.x);
  float apronHalf=1.325+.4*smoothstep(-7.,-1.,p.y);
  float apronWeight;
  vec4 apronFlow=apronAt(p,vRoute.x*apronHalf,apronWeight);
  float apronFilmDepth=depth, onStone=.0;
  if(p.y>bounds.z && (p.y>bounds.w || connection>.0) && deckOffset<2.28 && overDeck>-.024){
    joinedWeight=connection;
    float nearBend=mix(smoothstep(-7.,-6.25,p.y),smoothstep(bounds.z,bounds.z+1.6,p.y),joinedWeight);
    apron=nearBend*(1.-smoothstep(1.45,2.28,deckOffset))*smoothstep(-.024,.11,overDeck);
    shoulderWeight=nearBend*smoothstep(.32,.66,deckOffset)
                  *(1.-smoothstep(1.33,1.83,deckOffset))*smoothstep(-.024,.11,overDeck);
    // The longer waves feel both sides of a submerged retaining wall.
    // Taper their damping across the lip, keeping contact and wash local.
    float crown=vPoint.y-vRoute.y;
    support=mix(depth,max(.0,crown)+.78*smoothstep(.79,1.29,deckOffset),shoulderWeight);
  }
  // The open road continues over the far sill and bends across the
  // channels. Keep its shoulders separate from the perched basin.
  float farRoad=.0;
  if(!pool && p.y<bounds.z && deckOffset<2.44 && overDeck>-.012){
    farRoad=(1.-smoothstep(bounds.z-1.4,bounds.z,p.y))
        *(1.-smoothstep(1.42,2.44,deckOffset))*smoothstep(-.012,.116,overDeck);
  }
  // The elevation chart under the wall describes the channel bed.
  // Short ripples over the stone feel only the water above its crown.
  vec4 coping=copingAt(p);
  float capDepth=vPoint.y-vCrown;
  float capGap=abs(coping.z)-.25;
  float topCourse=coping.w*smoothstep(-.19,-.12,capDepth);
  float overCap=topCourse*(1.-smoothstep(-.032,.051,capGap));
  // Only suppress the optical surface roughness where the transmitted
  // ray still sees shallow stone. A view along the water can clear
  // the outer edge of the cap before the wave is past it.
  float contactCap=overCap;
  if(overCap>.0 && capDepth>.0){
    float aim=abs(coping.z-capDepth*dot(E.xz,coping.xy)/max(.08,E.y));
    float span=.032+min(.074,.55*capDepth);
    contactCap*=1.-smoothstep(.25-span,.25+span,aim);
  }
  support=mix(support,min(support,max(.0,capDepth)),contactCap);
  if(apronWeight>.0){
    // The curb rises above the 75 mm chart's road profile. Keep
    // the crest on the actual sheet crossing the worn shoulder.
    float inset=apronHalf*(1.-deckOffset);
    float crown=mix(.068,.002,smoothstep(.225,.296,inset));
    onStone=apronWeight*smoothstep(-.026,.018,inset);
    apronFilmDepth=max(.0,vPoint.y-vRoute.y-crown);
    support=mix(support,apronFilmDepth,onStone);
  }
  float immersed=smoothstep(.0,.48,support);
  float attenuation=1.-smoothstep(36.,148.,distanceToEye);
  // Short gravity waves travel more slowly and arrive obliquely to the
  // carrying swell. Rotate each slope back into world space.
  float direction=receiving?(pool?-1.:1.):sign(flow);
  vec2 windTrack=p-vec2(0.,(direction*rollCurrent+slotDrift)*.12*sin(t*2.4));
  // Trace the ripples back along the horizontal orbit of the swell.
  // vTide.xy is minus the slope, so a crest carries them in its own
  // direction on both tides. Release the drift in thin, grazing sheets.
  float orbit=.58*immersed*attenuation*smoothstep(.03,.18,E.y);
  windTrack+=orbit*vTide.xy;
  float force=1.-.78*shelter;
  mat2 crossWind=mat2(.932,.362,-.362,.932);
  mat2 gustWind=mat2(.79,-.613,.613,.79);
  vec4 wind=texture2D(waves,p*vec2(.012,.023)-t*vec2(.004,.034));
  windTrack+=.27*(wind.rg-.5);
  vec4 ocean=texture2D(waves,windTrack*vec2(.099,.139)+t*vec2(.006,-.086));
  vec2 eddy=windTrack+.096*(ocean.rg-.5);
  vec4 chop=texture2D(waves,(crossWind*eddy)*vec2(.237,.336)-t*vec2(.013,.134));
  vec4 lace=texture2D(waves,(gustWind*(eddy+.027*(chop.rg-.5)))*vec2(.53,.76)-t*vec2(.03,.18));
  wind=mix(vec4(.5),wind,motion);
  ocean=mix(vec4(.5),ocean,motion);
  chop=mix(vec4(.5),chop,motion);
  lace=mix(vec4(.5),lace,motion);

  // The projected footprint gates both additions. Keep the separate
  // courtyard on its own sheltered spectrum and taper over shallow banks.
  float footprint=length(dFdy(p))+length(dFdx(p));
  // Short waves reach the court across an overtopped sill. Their
  // energy follows both water levels even as the two meshes separate.
  float openWater=immersed*sea;
  float fetch=openWater*(1.-smoothstep(.21,.75,footprint));
  float ridge=smoothstep(.25,.82,.76*wind.b+.24*ocean.b+.19*vCrest*motion);
  // A crossing swell breaks long reflections into short, slanting facets.
  mat2 rebound=mat2(.38,.925,-.925,.38);
  vec2 surgeUV=(rebound*windTrack)*vec2(.071,.156)-t*vec2(.008,.034);
  // The open-water octaves die out on the shallow paving. Carry both
  // with the local discharge there. Offset their clocks by half a turn
  // so each can return upstream while its contribution is zero.
  float washGain=.0, washMix=.0;
  vec2 washUV=vec2(.0);
  const mat2 courseAxes=mat2(-.36,.933,.933,.36);
  if(apronWeight>.0){
    float speed=length(apronFlow.gb);
    float speedGain=smoothstep(.012,.166,speed);
    washGain=apronWeight*speedGain*(1.-smoothstep(.092,.204,apronFilmDepth));
    fetch*=1.-smoothstep(.0,.012,washGain);
    washGain=max(.0,washGain-.012);
    if(washGain>.0){
      vec2 clock=vec2(2.6*t)+vec2(.0,.5);
      vec2 stepTime=fract(clock)-.5;
      washMix=smoothstep(.0,.5,abs(stepTime.x));
      // Stretch the creases across the grade. Limit the travel of fast
      // jets so steep changes at a narrow joint cannot tear the image.
      vec2 tile=vec2(.89,.33);
      vec2 at=(courseAxes*(p+.062*(chop.rg-.5)))*tile;
      vec2 sweep=(courseAxes*apronFlow.gb)*tile*(2.2/(1.+2.4*speed));
      surgeUV=at-sweep*stepTime.x+vec2(.41,.23)*floor(clock.x);
      washUV=at-sweep*stepTime.y+vec2(.41,.23)*floor(clock.y)+vec2(.19,.49);
    }
  }
  vec4 crossSea=texture2D(waves,surgeUV);
  vec2 crossSlope=((crossSea.rg-.5)*vec2(.093,.164))*rebound*motion;
  vec2 caps=((chop.rg-.5)*vec2(.122,.16))*crossWind
       +((lace.rg-.5)*vec2(.088,.107))*gustWind;
  vec2 n=(ocean.rg-.5)*vec2(.14,.183)
       +mix(caps,crossSlope*(.59+.73*ridge)+caps*(.52+.39*ridge),fetch);
  // Resolve the short, slower capillary band on the closest faces only.
  mat2 leeWind=mat2(.66,-.7513,.7513,.66);
  vec2 shortUV=leeWind*(windTrack+.051*(ocean.rg-.5));
  // Let the incoming current take over this short-wave octave
  // before changing to the inlet's streamline coordinates.
  vec2 microUV=shortUV*vec2(.207,.443)-t*vec2(.018,.097);
  if(washGain>.0)microUV=washUV;
  if(courtDraw>.001){
    // More short folds fit along a shoulder than at the centre.
    // Space them by streamline so each stays in phase as it narrows.
    float across=course.x*(1.27+1.26*course.x*course.x);
    microUV=crossWind*vec2(across,-.187*course.y)
            +.023*(ocean.rg-.5)+.012*(chop.gr-.5);
  }
  vec4 wavelet=texture2D(waves,microUV);
  float detail=fetch*(1.-smoothstep(.020,.062,footprint))*(1.-smoothstep(.0,.001,courtDraw));
  n+=((wavelet.rg-.5)*vec2(.104,.142))*leeWind*detail*(.48+.70*ridge)*motion;
  // A shorter spacing on crests steepens the same facets slightly.
  n*=1.+.34*orbit*vTide.z;
  // Resolve the derivative of the existing displacement where the crests
  // span many pixels. Its bend turns the normal as well as moving the crest.
  float phaseBend=p.x*1.18+p.y*.25;
  float phi=p.y*2.6+p.x*.88+sin(phaseBend)*.68-t*2.55;
  float gust=p.y*1.84-p.x*.44-t*1.9;
  vec2 swell=-vec2(.012,.028)*cos(phi)-vec2(-.004,.013)*cos(gust);
  float apertureWidth=1.-smoothstep(.016,.12,footprint);
  float bendCos=cos(phaseBend);
  vec2 heading=vec2(.88,2.6)+vec2(1.18,.25)*.68*bendCos;
  vec2 slant=-.028*(heading*cos(phi)+vec2(-.44,1.84)*.55*cos(gust));
  Front bankFace=waveFront(p,vRoute,vWall,vStage,coping);
  float returnGain=bankFace.gain;
  if(returnGain>.0){
    vec3 q=waveImage(p-2.*bankFace.distanceToFace);
    vec3 c=cos(q);
    vec2 a=bankFace.orientation;
    mat2 mirror=mat2(-a.x,-a.y,-a.y,a.x);
    vec2 reflectedHeading=vec2(.88,2.6)+vec2(1.18,.25)*.68*c.z;
    vec2 reflectedSwell=-vec2(.012,.028)*c.x-vec2(-.004,.013)*c.y;
    vec2 reflectedSlant=-.028*(reflectedHeading*c.x+vec2(-.44,1.84)*.55*c.y);
    swell=mix(swell,mirror*reflectedSwell,.5*returnGain);
    slant=mix(slant,mirror*reflectedSlant,.5*returnGain);
    // The two shorter wave trains also meet their return. Preserve their
    // clocks and tilt the reflected slopes back into water coordinates.
    vec2 counter=windTrack-2.*bankFace.distanceToFace;
    float lod=log2(max(1.,18.*footprint));
    vec2 reply=textureLod(waves,counter*vec2(.099,.139)+t*vec2(.006,-.086),lod).rg-.5;
    vec2 turn=crossWind*(counter+.096*reply);
    vec2 fold=textureLod(waves,turn*vec2(.237,.336)-t*vec2(.013,.134),lod+1.22).rg-.5;
    vec2 returning=reply*vec2(.14,.183)+(fold*vec2(.147,.192))*crossWind;
    n=mix(n,mirror*returning*motion,.62*returnGain);
    // The face turns up against the rock or wet timber on arrival.
    // Let the established reflected light move over that new slope.
    if(dot(bankFace.lip,bankFace.lip)>.0 && deckOffset>1.08){
      float arrive=smoothstep(-.52,.84,sin(phi)+.34*sin(gust)+.5*(chop.b-.5));
      n+=bankFace.lip*(1.22*arrive*apertureWidth*motion*smoothstep(1.08,1.21,deckOffset));
    }
  }
  vec2 broad=mix(swell,slant,.28*apertureWidth*fetch)*attenuation*(1.-smoothstep(.36,1.1,footprint))*motion;
  n+=broad;
  n+=(wind.rg-.5)*vec2(.08,.124)*mix(1.25,.54,attenuation);
  // Continue the fine ripples along the wall. Keep some cross chop on
  // the irregular block faces without suppressing the reflected swell.
  n+=.19*returnGain*(reflectSlope(n-broad,bankFace.orientation)-(n-broad));
  n*=mix(.8,1.07,attenuation)*force+current*1.13+draw*1.27;
  float carriedAir=0.;
  if(courtDraw>.001){
    vec3 feed=feeding(course,upstream,wavelet,footprint);
    n+=courtDraw*(1.14*feed.xy+.33*caps);
    carriedAir=courtDraw*feed.z*(.41+.59*smoothstep(.13,.79,depth));
  }
  if(draw>.001){
    float radius=length(source);
    float rings=sin(radius*14.7-t*8.1+chop.b*2.8)+.5*sin(radius*28.5-t*12.+lace.g*2.);
    n+=source/max(.1,radius)*(.086*rings*draw);
    // Diverging counterflow turns the ripples under the lantern toward
    // the throat. The bow of the reflection reverses with the head.
    vec2 approach=source/max(.4,radius);
    vec2 skew=vec2(-approach.y,approach.x);
    float phase=radius*17.7+(receiving?-1.:direction)*t*8.3+ocean.b*3.5;
    n+=draw*(.09*sin(phase)+.039*sin(2.5*phase+chop.r*3.1))*skew;
  }
  current+=courtFlow;
  draw+=courtDraw;
  n*=.49+.51*immersed;
  n+=swell*(1.-immersed)*(pool?passage:1.)*(1.-smoothstep(-.66,-.12,vPoint.y))*access;
  float skiff=skiffSheet(p.y,deckOffset,overDeck);
  if(skiff>.0){
    // Replace the residual shallow swell with the slope of the lifted sheet.
    vec2 slope=-.018*(heading*cos(phi)+vec2(-.44,1.84)*.34*cos(gust));
    n+=skiff*attenuation*apertureWidth*motion*(slope-.49*swell);
  }
  n+=vTide.xy*(1.-smoothstep(.32,.96,footprint));
  if(coping.w>.0 && capGap<.14){
    // Turn the reflection up at the wet face, then down the moving
    // sheet as it crosses the arris. Bound recovery of the incident
    // heave where almost all of it has been arrested by the stone.
    vec2 transfer=copingTransfer(coping,vStage-vCrown,connection);
    float face=smoothstep(-.079,.008,capGap)*(1.-smoothstep(.023,.14,capGap));
    float climb=.064*face*smoothstep(-.68,.91,vCrest)*(1.-smoothstep(.0,.105,capDepth));
    float heave=clamp((vPoint.y-vStage)/max(.34,transfer.x),-.052,.052);
    float tilt=topCourse*climb*motion*force-heave*transfer.y;
    n+=coping.xy*(sign(coping.z)*tilt*apertureWidth*attenuation);
  }
  float apronAir=.0;
  if(washGain>.0){
    vec4 folds=mix(crossSea,wavelet,washMix);
    vec2 aim=apronFlow.gb/max(.048,length(apronFlow.gb));
    float fresh=1.-smoothstep(.009,.059,apronFilmDepth);
    float patches=smoothstep(.414,.674,.51*folds.b+.32*folds.a+.17*folds.g);
    float cells=peak(folds.r-.5+.18*(folds.a-.5),.088);
    // The wetting nose turns the reflected sky toward the dry stones.
    // The same moving creases catch air just behind that leading face.
    vec2 slope=courseAxes*((folds.rg-.5)*vec2(.265,.14));
    slope+=aim*fresh*(.061+.088*patches);
    n+=washGain*attenuation*(1.-smoothstep(.049,.19,footprint))*(slope-.48*n);
    apronAir=washGain*(.06+.94*patches)*(.36+.48*folds.a+.38*cells);
  }
  vec3 normal=normalize(vec3(n.x,1.,n.y));
  // Resolve the reflected beam in the camera's horizontal axes, so the
  // broken image follows a change in heading all the way around the gate.
  vec2 right=normalize(vec2(viewMatrix[0].x,viewMatrix[2].x));
  vec2 local=vec2(dot(n,right),dot(n,vec2(-right.y,right.x)));
  // Mix reflected linear radiance with the refracted opaque framebuffer,
  // decoded from sRGB. Absorption is stronger in the red channel, allowing
  // the bluer pebble floor to show through the shallows.
  // The wetted outline follows the exact surface. Below it, a bundle of
  // refracted rays sees a wider cone with distance from the emitting bed.
  // Filter the bathymetry along that ray, so optical color does not inherit
  // a vertical projection of the dry causeway's abrupt underwater drop.
  float scatterDepth=smoothstep(.09,.87,depth)*(1.-.69*shelter);
  float path=depth;
  vec2 bend=vec2(.0);
  float exposed=max(apron,farRoad);
  // The back crossing drops away on both sides, with up to three
  // metres of falling grade beyond the sill. Keep the refraction
  // across its crown continuous with the two adjacent reaches.
  float ramp=.0;
  if(p.y>bounds.z-2.87 && p.y<bounds.z+2.87){
    ramp=1.-smoothstep(1.42,2.87,abs(p.y-bounds.z));
    ramp*=smoothstep(-.006,.118,overDeck)*(1.-smoothstep(1.57,2.45,deckOffset));
    // The lateral header ends at the western curb of the crossing.
    // A bent look-up must not carry a copy of it onto open water.
    float lee=min(.66,max(.0,E.x)*max(.0,vPoint.y-1.355)/max(.10,E.y));
    ramp*=smoothstep(2.275,2.57,p.x-lee);
  }
  // East of the road the shallow ridge can hide its own seaward face
  // from the camera, although a ray entering the water can still see it.
  float shoal=.0;
  if(p.x>13. && p.y< -27. && p.y> -61. && vRoute.x>4.5 && depth<2. && chart.r> -2.7){
    shoal=smoothstep(13.,16.,p.x)*smoothstep(4.5,6.8,vRoute.x)
      *smoothstep(-61.,-55.,p.y)*(1.-smoothstep(-35.,-27.,p.y))
      *smoothstep(-2.7,-1.99,chart.r)*(1.-smoothstep(1.13,2.,depth));
  }
  if(exposed<1. && shoal<1.){
    vec2 struck=p+scatterDepth*(n*3.25-.33*E.xz+.097*(chop.rg-.5));
    float refracted=max(.0,depthAt(struck,vPoint.y,3.85*scatterDepth));
    path=mix(depth,refracted,scatterDepth);
    bend=(local+vec2(.0,.069))*vec2(.093,.097)*smoothstep(.02,1.15,path);
    // Match the interior limit before skipping the outer chart lookup.
    path=mix(path,depth,smoothstep(.80,1.,farRoad));
  }
  // A single differential gives the road tangent and changing width.
  // Take derivatives outside the non-uniform crossing branch.
  vec3 aX=dFdx(vec3(vGrid,vRoute.x)),aY=dFdy(vec3(vGrid,vRoute.x));
  vec3 axes=cross(aX,aY);

  float cap=max(.0,vPoint.y-1.355),drop=.0;
  vec4 pier=vec4(.0);
  vec2 lens=vec2(projectionMatrix[0].x,projectionMatrix[1].y);
  float tracing=max(exposed,ramp);
  if(tracing>.0){
    // Transmit the broad facets through the water, retaining the short
    // ripples as a smaller angular deflection. Keep the projection local
    // to the visible bed as the drop beyond the coping steepens.
    vec2 facet=slant*motion+(ocean.rg-.5)*vec2(.14,.183)+(wind.rg-.5)*vec2(.08,.124);
    vec2 slope=mix(facet,n,.38);
    vec3 ray=refract(-E,normalize(vec3(slope.x,1.,slope.y)),.7502);
    vec3 stepWater=ray/max(.52,-ray.y);
    vec3 stepEye=mat3(viewMatrix)*stepWater;
    float distanceZ=1./gl_FragCoord.w;
    float travel=mix(max(.0,vPoint.y-vRoute.y),apronFilmDepth,onStone);
    vec2 atCap=p+stepWater.xz*cap;
    float end=max(bounds.z-atCap.y,atCap.y-bounds.w);
    float wall=(1.-smoothstep(.12,.67,abs(atCap.x-bounds.x)))*(1.-smoothstep(.12,.69,end));
    travel=mix(travel,cap,wall);
    float reach=min(.42,.021*distanceToEye);
    drop=travel*reach*inversesqrt(reach*reach+travel*travel);
    vec2 shift=.5*lens*stepEye.xy+(s-.5+.5*projectionMatrix[2].xy)*stepEye.z;
    vec2 offset=shift*(drop/max(.09,distanceZ-drop*stepEye.z));
    float ripple=mix(.83,.46+.23*detail,farRoad);
    offset+=local*lens*(drop/distanceToEye)*ripple;
    if(hasFloorDepth && farRoad>.0 && p.y> -61. && p.y< -11.){
      // A shaft can extend well below the road. Find it along the
      // unbent sightline, admitting water beyond either edge. The
      // search fits inside a 2.5 m radius, half the station spacing.
      float inv=inversesqrt(max(1.e-8,dot(E.xz,E.xz)));
      vec2 aim=E.xz*inv;
      pier.xyz=pierAt(p.y-2.325*aim.y);
      vec2 q=p-pier.xy;
      float side=abs(q.x*aim.y-q.y*aim.x);
      float along=dot(q,aim);
      if(side<.87 && along>.22 && along<4.65){
        // Snell's law at a flat interface gives the descent per metre
        // of forward travel. A local slope changes the lateral angle.
        // Limit it by the visible height of the post and keep elevation
        // and airborne occlusion on the existing road projection.
        float down=sqrt(.4372+.5628*E.y*E.y)/.7502;
        float tilt=1.-E.y/down;
        float reachToPier=(along-.22)*inv;
        float h=min(1.45,reachToPier*down);
        float weight=(1.-smoothstep(.45,.87,side))*smoothstep(.22,.63,along)
                    *(1.-smoothstep(3.3,4.65,along))*(1.-smoothstep(1.44,2.13,reachToPier*E.y));
        offset.x=mix(offset.x,-.5*lens.x*local.x*tilt*h/distanceZ,weight);
        pier.w=weight*(down-E.y)*inv;
      }
    }
    bend=mix(bend,offset,tracing);
  }
  if(apron>.0){
    // Follow the bent pixel's sightline to the chart. Parameterize by
    // vertical distance below the local water surface.
    vec3 viewRay=vec3((2.*visibleFloor(s,bend)-1.+projectionMatrix[2].xy)/lens,-1.)*mat3(viewMatrix);
    vec2 along=viewRay.xz/max(.12,-viewRay.y);
    vec2 start=cameraPosition.xz+along*(cameraPosition.y-vPoint.y);
    // Do not carry a dry step into the water behind it.
    float clearRay=mix(1.,smoothstep(-.01,.15,depthAt(start,vPoint.y,.52)),apron);
    bend*=clearRay;
    start=mix(p,start,clearRay);
    along=(start-cameraPosition.xz)/max(.1,cameraPosition.y-vPoint.y);

    // One correction on the four grades of the apron in layout.roadY.
    const vec4 run=vec4(5.,2.,3.,3.);
    const vec4 rise=vec4(-.81,.23,-.88,.88);
    float stoneLevel=vPoint.y-.065;
    float curbDepth=clamp(stoneLevel-vRoute.y,.0,1.3);
    float station=-start.y-along.y*curbDepth;
    vec4 u=clamp((station-vec4(0.,5.,7.,10.))/run,.0,1.);
    float road=1.72+dot(rise,u*u*(3.-2.*u));
    float grade=dot(6.*rise/run,u*(1.-u));
    curbDepth=clamp(curbDepth+(stoneLevel-road-curbDepth)/max(.24,1.-along.y*grade),.0,1.3);
    vec2 hit=start+along*curbDepth;
    float top=max(.0,depthAt(hit,vPoint.y,.45));
    float misses=smoothstep(.102,.4,top-curbDepth);
    float channel=depthAt(start+along*(vPoint.y+.45),vPoint.y,2.16);
    float receiver=mix(top,max(top,channel),misses);

    // A ray missing the top can meet its retaining course before the bed.
    vec2 grad=-axes.xy*sign(axes.z)/max(1.e-8,abs(axes.z));
    float side=vRoute.x+dot(grad,start-p);
    float approach=-sign(side)*dot(grad,along);
    float facingEdge=smoothstep(.0,.21,approach)*smoothstep(.94,1.07,abs(side));
    float sideDepth=(abs(side)-1.)/max(.05,approach);
    receiver=mix(receiver,min(receiver,max(curbDepth,sideDepth)),facingEdge*misses);
    if(joinedWeight>.0){
      // The chart omits the upright return. Intersect its masonry from
      // either side, using the same coping height as the Snell step.
      vec2 inv=(2.*step(vec2(.0),along)-1.)/max(abs(along),vec2(.001));
      vec2 a=(vec2(bounds.x-.21,bounds.z)-start)*inv;
      vec2 b=(vec2(bounds.x+.21,bounds.w)-start)*inv;
      vec2 entry=min(a,b), leave=max(a,b);
      float face=max(max(entry.x,entry.y),cap);
      float span=.026+.06*drop/max(.24,E.y);
      float seen=smoothstep(-span,span,min(leave.x,leave.y)-face);
      receiver=mix(receiver,min(receiver,face),joinedWeight*seen);
    }
    float refuge=(1.-smoothstep(.48,.72,abs(hit.y-bounds.w)))*smoothstep(.0,.46,vRoute.x);
    receiver=max(receiver,refuge*support);
    path=mix(path,clamp(receiver,.0,3.2),apron);
  }
  vec3 L=normalize(pearl-cameraPosition);
  vec2 azimuth=normalize(L.xz);
  float flats=sea*(1.-smoothstep(-.66,.20,vPoint.y))*(1.-smoothstep(1.13,2.05,depth));
  float shade=.0, shoulder=.0, bank=.0;
  if(flats>.0){
    // A low grazing ray can be blocked by the shoulder of the next bar.
    // Trace its height field, including the flats absent from the mirror.
    float toe=depthAt(p+azimuth*.57,vPoint.y,1.38);
    float crest=depthAt(p+azimuth*1.64,vPoint.y,2.82);
    float height=min(toe+.57*L.y,crest+1.64*L.y);
    shade=flats*(1.-smoothstep(-.105,.078,height));
    bank=flats*(1.-smoothstep(-.08,.25,min(toe,crest)));
    shoulder=flats*smoothstep(.046,.24,abs(toe-d));
  }
  vec3 sandHit=vPoint;
  float hiddenSand=.0;
  // Between the last refuge and the outer bar the shelf plunges
  // under the jetty. Follow its lee face without moving the colour
  // sample through a granite block or into an open slot.
  float fan=.0, descent=.0, beyond=.0;
  if(p.y> -62. && p.y< -53. && vRoute.x>1.1 && vRoute.x<6.8 && depth<2.1){
    fan=smoothstep(-62.,-60.,p.y)*(1.-smoothstep(-56.,-53.,p.y))
       *smoothstep(1.1,1.85,vRoute.x)*(1.-smoothstep(4.8,6.8,vRoute.x))
       *smoothstep(.07,.35,depth)*(1.-smoothstep(1.55,2.1,depth))
       *(1.-exposed)*(1.-shoal);
  }
  #ifdef LOW_WATER
    bool traceBed=shoal+fan>.0;
  #else
    bool traceBed=shoal+fan>.0 || flats>.0;
  #endif
  if(traceBed){
    // Snell refraction into the runnels. Find the floor along the first
    // transmitted ray, then correct for its slope at the estimated hit.
    vec3 ray=refract(-E,normal,.7502);
    vec3 stepBelow=ray/max(.63,-ray.y);
    float sounding=depthAt(p+stepBelow.xz*depth,vPoint.y,.56+2.4*scatterDepth);
    #ifndef LOW_WATER
      float corrected=max(.0,depth+.66*clamp(sounding-depth,-.26,.32));
      path=mix(path,corrected,.72*flats);
    #endif
    if(fan>.0 && sounding>depth){
      // The first tap on a falling bank is still in water. Continue
      // along the ray, integrating short facets over the longer path.
      float grade=depthAt(p+stepBelow.xz*sounding,vPoint.y,1.2+1.6*scatterDepth);
      float slope=max(.0,grade-sounding);
      float h=mix(sounding,grade,.9)+min(.68*slope,max(.0,2.8+vPoint.y-grade));
      float fall=fan*smoothstep(.0,.19,sounding-depth);
      descent=fall*max(.0,h-path);
      // A steep descent can run beyond the second tap or bottom out
      // in the chart's last bin. Use the actual receiver in that case.
      beyond=fall*max(smoothstep(.025,.21,slope),smoothstep(2.48,2.79,grade-vPoint.y));
    }
    if(shoal>.0){
      // Resolve the longer, sloping path over the crest on both tiers.
      float h=depth+clamp(sounding-depth,-.48*depth,min(.63,.85*depth));
      float grade=depthAt(p+stepBelow.xz*h,vPoint.y,.45+1.4*scatterDepth);
      h=max(.0,h+.69*clamp(grade-h,-.43,.52));
      sandHit=vPoint+vec3(stepBelow.x,-1.,stepBelow.z)*h;
      // A tangent sightline darkens to a sharp silhouette. Test for
      // clearance toward the eye before that silhouette is reached.
      float clear=.44*E.y+depthAt(sandHit.xz+E.xz*.44,vPoint.y,.85)-h;
      hiddenSand=1.-smoothstep(.0,.19,clear);
      if(!hasFloorDepth){
        float farClear=1.31*E.y+depthAt(sandHit.xz+E.xz*1.31,vPoint.y,1.82)-h;
        hiddenSand=max(hiddenSand,1.-smoothstep(.0,.34,farClear));
      }
      path=mix(path,h,shoal);
    }
    vec3 hit=mix(vPoint+stepBelow*path,sandHit,shoal);
    vec4 fromBed=projectionMatrix*viewMatrix*vec4(hit,1.);
    vec2 offset=.5+.5*fromBed.xy/max(.01,fromBed.w)-s;
    #ifndef LOW_WATER
      // The main view cannot resolve unseen sand behind quay stones. Keep
      // the screen-space estimate local as the bed leaves the visible cone.
      vec2 bounded=offset*(.013/(.013+length(offset)));
      bend=mix(bend,bounded+.034*local*smoothstep(.02,.36,path),flats*.85);
    #endif
    bend=mix(bend,offset,shoal);
  }
  // Keep the projected sample continuous as the road passes beneath it.
  // Follow the same colour ray through the slot from either side.
  // The sheltered fraction already excludes the open passage.
  float measured=held+sill;
  bend=mix(bend,(local+vec2(.0,.069))*vec2(.093,.097)*smoothstep(.02,.77,depth),measured);
  if(onStone>.0)bend*=1.-onStone*(1.-smoothstep(.002,.021,apronFilmDepth));
  // Trace the nearer of the top and vertical face. The top is the
  // measured stone, including the rise and fall towards its joints.
  float capHit=.0, capRay=.0;
  if(topCourse>.0 && capGap<.166){
    vec3 ray=refract(-E,normal,.7502);
    vec3 stepWater=ray/max(.52,-ray.y);
    float along=dot(stepWater.xz,coping.xy);
    float toward=-sign(coping.z)*along;
    float enter=max(.0,capGap)/max(.025,toward);
    capRay=max(enter,capDepth);
    float gap=abs(coping.z+along*capRay)-.25;
    float nearby=topCourse*(1.-smoothstep(.044,.166,capGap));
    capHit=nearby*(1.-smoothstep(-.017,.037,gap))*(1.-smoothstep(.24,.63,capRay));
    // A proud edge must not import a second, displaced image of its
    // joints. Bend only with the film, collapsing at the contact line.
    vec3 eye=mat3(viewMatrix)*stepWater;
    vec2 shift=.5*lens*eye.xy+(s-.5+.5*projectionMatrix[2].xy)*eye.z;
    float down=min(.21,max(.0,capDepth));
    vec2 offset=shift*down/max(.09,1./gl_FragCoord.w-eye.z*down);
    vec2 pixels=offset*resolution;
    offset*=3.4*inversesqrt(11.56+dot(pixels,pixels));
    bend=mix(bend,offset,max(capHit,nearby*(1.-smoothstep(.0,.095,capDepth))));
  }
  vec2 uvFloor=visibleFloor(s,bend);
  // The suspended line meets the air before the bed. Account for both
  // ends of a refracted footprint or a rising strand can appear twice.
  if(lineCrossings[0].z>.0){
    vec2 a=p-lineCrossings[0].xy, b=p-lineCrossings[1].xy;
    vec2 c=p-lineBend[0].xy,d=p-lineBend[3].xy;
    vec2 outside=max(min(min(a,b),min(c,d)),-max(max(a,b),max(c,d)));
    float shallow=lineCrossings[1].z;
    float radius=.37+.215*shallow;
    if(max(outside.x,outside.y)<radius+.85){
      vec2 pixels=(uvFloor-s)*resolution;
      vec2 stepXZ=aX.xy*pixels.x+aY.xy*pixels.y;
      float inv=inversesqrt(max(1.e-6,dot(stepXZ,stepXZ)));
      float limit=min(1.,.85*inv);
      vec2 u=a+stepXZ*clamp(-dot(a,stepXZ)*inv*inv,.0,limit);
      vec2 v=b+stepXZ*clamp(-dot(b,stepXZ)*inv*inv,.0,limit);
      float reach=min(dot(u,u),dot(v,v));
      float contact=1.-smoothstep(.0,radius,sqrt(reach));
      if(shallow>.0){
        // The floating length follows a bend around the gangway. Protect
        // that narrow curve, including the shoulders outside the roots.
        vec3 shift=vec3(stepXZ*limit,.0);
        vec3 l=vec3(c,-lineBend[0].z),r=vec3(d,-lineBend[3].z);
        vec3 m=vec3(p,.0)-lineBend[1],n=vec3(p,.0)-lineBend[2];
        float nearLine=min(strandDistance(l,m,shift),strandDistance(m,n,shift));
        nearLine=min(nearLine,strandDistance(n,r,shift));
        contact=max(contact,shallow*(1.-smoothstep(.016,.108,nearLine)));
      }
      uvFloor=mix(uvFloor,s,lineCrossings[0].z*contact);
    }
  }
  float courtY=.0;
  float pierDrop=.0;
  if(hasFloorDepth){
    // The back crossing drops away beyond the high stones. The
    // projected ray can already reach the channel on the other side
    // while the vertical sounding is still on the top tread. Resolve
    // the same four receivers as the colour through that transition.
    measured=max(measured,ramp);
    vec3 opaque=opaquePoint(uvFloor);
    float hit=vPoint.y-opaque.y;
    if(ramp>.0 && hit>=-.016 && hit<.81*drop){
      // The raised tread can end the ray well before the predicted
      // paving. Limit the bend to the water actually above that tread,
      // then measure the colour and extinction at the corrected point.
      float touch=1.-smoothstep(.08,.81,hit/max(.016,drop));
      uvFloor=mix(uvFloor,s,ramp*touch);
      opaque=opaquePoint(uvFloor);
      hit=vPoint.y-opaque.y;
    }
    courtY=opaque.y;
    if(hit<-.016){
      // The bent tap sees an object in air, e.g. the keeper or handrail.
      uvFloor=s;
      if(measured>.0)courtY=opaquePoint(s).y;
    }else if(apron>.0){
      // D24 locates individual stones. At a silhouette a single nearest
      // sample can jump all the way to the bed. Retain the wider chart
      // estimate there and constrain the visible light from deep sand.
      float delta=max(.0,hit)-path;
      float resolved=1.-smoothstep(.045,.32,abs(delta));
      float deep=clamp(.43*(delta-.20),.0,.6);
      path+=apron*mix(deep,delta,resolved);
    }else if(farRoad>.0){
      // At a submerged lip the cone can span both stone and sand. Sample
      // the chart at the measured hit, keeping tall posts and the rope
      // on their own depth when they rise above the course.
      float envelope=depthAt(opaque.xz,vPoint.y,2.14);
      float atCourse=1.-smoothstep(.08,.43,abs(opaque.y-vRoute.y));
      float revised=hit+clamp((envelope-hit)*.95,-.08,1.1)*atCourse;
      path=mix(path,clamp(revised,.0,3.2),.93*farRoad);
      if(pier.w>.0 && hit>.04){
        // The sampled point is on the apparent ray. On a vertical
        // shaft the transmitted ray travels farther down the same face.
        // The chart covers it with a ramp, so bound the extra descent by
        // the actual foot and the depth of the visible masonry.
        float shaft=1.-smoothstep(.34,.46,length(opaque.xz-pier.xy));
        float limit=max(.0,min(vPoint.y-pier.z,hit+.96)-path);
        pierDrop=shaft*farRoad*smoothstep(.04,.22,hit)*min(limit,length(opaque.xz-p)*pier.w);
      }
    }else if(shoal>.0){
      // A visible point must agree in space, even at a grazing angle.
      hiddenSand=max(hiddenSand,smoothstep(.13,.59,length(opaque-sandHit)));
    }
    if(descent+beyond>.0){
      // A submerged rock or pile ends the path at its own depth. If
      // the first ray struck air, measure the replacement colour tap.
      if(hit<-.016)hit=vPoint.y-opaquePoint(uvFloor).y;
      float remaining=max(.0,hit-path);
      descent=min(max(descent,beyond*remaining),remaining)*(1.-smoothstep(2.95,4.,hit));
    }
  } else {
    // hasFloorDepth is uniform. Differentiate before entering the road mask.
    vec2 heightStep=vec2(dFdx(vRoute.y),dFdy(vRoute.y));
    farRoad=max(farRoad,ramp);
    if(farRoad>.0){
      vec3 sight=vec3((2.*uvFloor-1.+projectionMatrix[2].xy)/lens,-1.)*mat3(viewMatrix);
      vec2 along=sight.xz/max(.12,-sight.y);
      vec2 start=cameraPosition.xz+along*(cameraPosition.y-vPoint.y);

      // Intersect the same bent sightline with the local paving plane.
      // The signed grade follows both the falling sill and the last climb.
      float invArea=sign(axes.z)/max(1.e-8,abs(axes.z));
      float grade=(aX.x*heightStep.y-aY.x*heightStep.x)*invArea;
      float head=max(.0,vPoint.y-vRoute.y);
      float rate=1.+grade*along.y;
      float dip=clamp((head-grade*(start.y-vGrid.y))/max(.24,rate),.0,1.36);
      float span=abs(start.y+along.y*dip-vGrid.y);
      float localPlane=1.-smoothstep(1.2,3.4,span);
      dip=mix(head,dip,localPlane);
      float entry=depthAt(start,vPoint.y,.5);
      float bed=depthAt(start+along*dip,vPoint.y,1.5-.8*localPlane);

      // From the channel the vertical return can occlude a deeper bed.
      vec2 across=-axes.xy*invArea;
      float side=vRoute.x+dot(across,start-vGrid);
      float approach=-sign(side)*dot(across,along);
      float wall=smoothstep(.0,.21,approach)*smoothstep(.94,1.07,abs(side));
      float face=max(dip,(abs(side)-1.)/max(.05,approach));
      float receiver=mix(bed,min(bed,face),wall*localPlane);

      // The chart includes refuge ramps but omits posts and rigging.
      // Keep the original moving sample at grazing or tangent angles.
      float wet=smoothstep(-.016,.12,min(entry,bed));
      float trust=smoothstep(.12,.23,-sight.y)*smoothstep(.20,.47,rate);
      uvFloor=mix(uvFloor,s,farRoad*trust*(1.-wet));
      path=mix(path,clamp(receiver,.0,3.2),.92*farRoad*trust*wet);
      if(ramp>.0){
        // Here a grazing sightline can miss the entire descending grade.
        // Continue past the tangent plane for as long as the measured
        // bed falls away. Keep the first solid hit where it levels out.
        float first=clamp(entry,.016,2.7);
        float next=depthAt(start+along*first,vPoint.y,.83);
        float third=depthAt(start+along*clamp(next,.016,2.7),vPoint.y,1.18);
        float clear=smoothstep(.0,.11,min(next-first,third-next));
        float bed=depthAt(start+along*1.92,vPoint.y,1.83);
        float drop=mix(third,max(third,bed),clear);
        path=mix(path,max(path,min(3.2,drop)),ramp*smoothstep(.0,.14,entry));
      }
    }
  }
  path+=descent;
  if(measured>.0 || (hasFloorDepth && flats>.0 && vRoute.x< -1.75 && p.y< -44. && p.y> -68.)){
    // All solid surfaces in the court lie above its submerged slab.
    float basin=max(.0,vPoint.y+.57);
    // The 75 mm survey can straddle the deep drop beside the paving.
    // Match extinction to the visible stone instead of a grid cell.
    float distanceDown;
    if(hasFloorDepth){
      // Resolve the same four weights as the bilinear colour. A nearest
      // hit flicks from stone to sand a metre below at the curb edge.
      vec2 pixel=uvFloor*resolution, phase=fract(pixel)-.5;
      ivec2 i=ivec2(pixel);
      ivec2 j=clamp(i+ivec2(sign(phase)),ivec2(0),ivec2(resolution)-1);
      vec3 z=vec3(texelFetch(floorDepth,ivec2(j.x,i.y),0).r,
                  texelFetch(floorDepth,ivec2(i.x,j.y),0).r,texelFetch(floorDepth,j,0).r);
      // Adjacent pixel centres differ by one constant view-space step.
      // Reconstruct only height, before interpolating the nonlinear depth.
      vec2 k=viewMatrix[1].xy/lens;
      float up=dot((2.*(vec2(i)+.5)/resolution-1.+projectionMatrix[2].xy),k)-viewMatrix[1].z;
      vec2 delta=2.*vec2(j-i)*k/resolution;
      vec3 angle=up+vec3(delta,delta.x+delta.y);
      vec3 range=projectionMatrix[3].z/(2.*z-1.+projectionMatrix[2].z);
      vec3 h=cameraPosition.y+angle*range;
      if(measured==.0){
        // The colour footprint can touch the raised messenger even when
        // its centre sees the bed. Follow the two sloping spans between
        // the pilots at z=-46.06 and -50.48, allowing for their 72 mm sag.
        float dir=dot((2.*uvFloor-1.+projectionMatrix[2].xy)/lens,viewMatrix[2].xy)-viewMatrix[2].z;
        vec3 along=cameraPosition.z+48.27+dir*range;
        vec3 gap=max(abs(h+.046*along-1.02),.025*abs(along));
        // Fold only the affected filter axis across the clear texel.
        vec2 turn=step(min(gap.xy,gap.zz),vec2(.055));
        uvFloor-=2.*phase*turn*min(1.,8.*flats)/resolution;
      }
      h=mix(h,vec3(courtY),step(vec3(vPoint.y+.016),h));
      // Through the raised blade a ray may continue into the scour.
      vec4 depths=clamp(vPoint.y-vec4(courtY,h),.0,basin+.95*max(sill,ramp));
      vec2 rows=mix(depths.xz,depths.yw,abs(phase.x));
      distanceDown=mix(rows.x,rows.y,abs(phase.y));
    }else{
      vec3 eyeRay=vec3((2.*uvFloor-1.+projectionMatrix[2].xy)/lens,-1.)*mat3(viewMatrix);
      vec2 travel=eyeRay.xz/max(.095,-eyeRay.y);
      vec2 start=cameraPosition.xz+travel*(cameraPosition.y-vPoint.y);
      // A ray leaving the road often meets the coping before the floor.
      vec2 toward=step(vec2(.0),travel);
      vec2 rim=mix(start-bounds.xz,bounds.yw-start,toward)-.203;
      vec2 arrival=max(vec2(.0),rim)/max(abs(travel),vec2(.001));
      float endX=start.x+arrival.y*travel.x;
      float gateGap=smoothstep(.60,.69,abs(endX-aperture.x));
      float opening=toward.y*(1.-gateGap)*smoothstep(.0,.09,bladeFoot-vPoint.y+arrival.y);
      float stop=min(basin,min(arrival.x,arrival.y+opening*basin));
      // Find the two projected depths together. A projecting curb can
      // intercept a ray which would pass above the edge of the pavement.
      vec2 rise=vec2(.002,.068);
      vec2 dip=max(vec2(.0),vPoint.y-vRoute.y-rise);
      for(int k=0;k<2;k++){
        vec2 z=start.y+10.+travel.y*dip;
        vec2 t=clamp(abs(z)/3.,.0,1.);
        vec2 rate=max(vec2(.26),1.+1.76*sign(z)*t*(1.-t)*travel.y);
        vec2 top=.26+.88*t*t*(3.-2.*t)+rise;
        dip=clamp(dip+(vPoint.y-top-dip)/rate,.0,1.28);
      }
      // Use both surveyed Hermite spans. Linear extrapolation of the
      // water-pixel tangent can put the lip well outside its own image.
      vec2 u=clamp((-start.y-travel.y*dip.y-vec2(7.,10.))/3.,.0,1.);
      float centre=1.65+dot(u,vec2(1.10,.975)+u*(vec2(-.175,-.795)+u*vec2(.075,.77)));
      float sideOffset=start.x+travel.x*dip.y-centre;
      float edge=abs(sideOffset);
      float grade=u.y>.0?.325+u.y*(-.53+.77*u.y):(1.10+u.x*(-.35+.225*u.x))/3.;
      float approach=-sign(sideOffset)*(travel.x+grade*travel.y);
      float over=mix(dip.x,dip.y,smoothstep(1.005,1.135,edge));
      float face=min(stop,dip.y+max(.0,edge-1.338)/max(.04,approach));
      float behind=mix(stop,face,smoothstep(.04,.27,approach));
      distanceDown=mix(min(stop,over),behind,smoothstep(1.297,1.379,edge));
      if(sill>.0){
        // No packed depth. Trace the same sightline to the sill. If
        // it falls short the seaward face can still hide the channel.
        vec2 origin=start-aperture;
        float top=max(.0,vPoint.y+.52);
        vec2 atTop=origin+travel*top;
        float floorHit=mix(distanceDown,min(distanceDown,top),smoothstep(-.315,-.27,atTop.y));
        vec2 rate=max(abs(travel),vec2(.001));
        vec2 side=sign(travel);
        float enter=max(.0,(-.295-side.y*origin.y)/rate.y);
        if(atTop.y>.27){
          float bed=max(.0,depthAt(aperture+atTop,vPoint.y,.72));
          float toe=mix(bed,min(bed,max(top,enter)),smoothstep(.0,.12,-travel.y));
          floorHit=mix(floorHit,toe,smoothstep(.27,.315,atTop.y));
        }
        // A glancing ray can terminate at either jamb before the bed.
        float guide=max(enter,(.66-side.x*origin.x)/rate.x);
        if(abs(origin.x+travel.x*enter)>.66)guide=enter;
        vec2 past=abs(origin+travel*guide)-vec2(1.14,.295);
        float jamb=1.-smoothstep(-.016,.027,max(past.x,past.y));
        floorHit=mix(floorHit,min(floorHit,guide),jamb);
        distanceDown=mix(distanceDown,floorHit,sill/measured);
      }
    }
    path=mix(path,distanceDown,measured);
  }
  if(onStone>.0){
    // Measure the last wet millimetres at the same paving sample as
    // the colour. A ray beyond the curb must retain the channel depth.
    float seen=vPoint.y-courtY;
    float error=seen-apronFilmDepth;
    float agree=hasFloorDepth && seen>=-.016?1.-smoothstep(.036,.086,abs(error)):.0;
    apronFilmDepth=max(.0,mix(apronFilmDepth,seen,agree));
    if(hasFloorDepth)onStone*=1.-smoothstep(.082,.28,error);
    path=mix(path,apronFilmDepth,onStone*(1.-smoothstep(.033,.11,apronFilmDepth)));
  }
  float filmDepth=max(.0,capDepth);
  if(capHit>.0){
    // Individual chips modulate the shallow film. Keep the geometric
    // hit at a silhouette where the neighbour is deep water or air.
    float seen=vPoint.y-courtY;
    float agree=hasFloorDepth && seen>=-.016?1.-smoothstep(.027,.086,abs(seen-capRay)):.0;
    float stone=max(.0,mix(capRay,seen,agree));
    // At the far arris the ray may already see the channel beyond.
    // Reject a pale copy of that deep bed along the stone silhouette.
    float cover=hasFloorDepth?1.-smoothstep(.082,.28,seen-capRay):1.;
    if(!hasFloorDepth){
      // The visible colour came from a straight camera ray. If it
      // passed the far shoulder at crown height it missed the stone.
      vec3 ray=vec3((2.*uvFloor-1.+projectionMatrix[2].xy)/lens,-1.)*mat3(viewMatrix);
      float distanceZ=(cameraPosition.y-min(vPoint.y,vCrown))/max(.035,-ray.y);
      vec2 offset=cameraPosition.xz-p+ray.xz*distanceZ;
      float farEdge=(coping.z+dot(offset,coping.xy))*sign(dot(ray.xz,coping.xy));
      float band=.016+min(.045,.4*footprint);
      cover=1.-smoothstep(.25-band,.25+band,farEdge);
    }
    filmDepth=mix(filmDepth,stone,capHit*overCap);
    // The direct contact tap must reject the same deep gap behind the stone.
    capHit*=cover;
    path=mix(path,stone,capHit);
  }
  vec3 bottom=texture2D(floorColor,uvFloor).rgb;
  bottom=pow(max(bottom,vec3(0.)),vec3(2.2));
  if(shoal*hiddenSand>.0){
    // The original view has no colour for an occluded patch. Read the
    // shelf's own grains at the submerged hit before focusing and absorption.
    float level=max(.0,log2(max(.01,45.*footprint)));
    vec4 grit=textureLod(uShelfGrit,sandHit.xz/13.9,max(.0,level-2.1));
    vec4 shell=textureLod(uShelfGrit,(sandHit.xz+.18*grit.rg)/3.2,level);
    float grain=1.+1.24*(.52*grit.b+.48*shell.b-.5)+.46*shell.a+.14*(shell.r-.5);
    vec3 bedLight=vec3(.105,.173,.191)*grain*(.86+.14*diskFlux);
    bottom=mix(bottom,bedLight,shoal*hiddenSand);
  }
  float transmitted=path+pierDrop;
  float opticalDepth=transmitted*inversesqrt(max(.45,1.-.56*(1.-E.y*E.y)));
  vec3 transmittance=exp(-vec3(1.73,.82,.62)*opticalDepth);
  vec3 body=mix(vec3(.007,.075,.103),vec3(.002,.017,.042),smoothstep(.20,1.62+.65*shelter,transmitted));
  body=mix(body,vec3(.015,.040,.066),flats*(.34+.36*bank));
  body*=.98+.22*(ocean.b-.5)+.12*(chop.b-.5);
  body*=mix(vec3(1.),vec3(.63,.69,.85),dusk);
  // Oscillating light concentration in the uneven bed under short crests.
  float altitude=smoothstep(.01,.39,L.y);
  float incident=(.51+.57*diskFlux+.13*altitude)*(1.-.6*shade);
  vec3 silver=mix(vec3(1.,.84,.69),vec3(.74,.86,1.),dusk);
  float caustic=smoothstep(.62,.81,ocean.a*.32+chop.a*.5+lace.a*.18);
  // Only the thin layer above the paving can focus onto the lip.
  float focusDepth=mix(transmitted,min(transmitted,max(.0,vPoint.y-vRoute.y)),shoulderWeight);
  float causticBand=smoothstep(.065,.37,focusDepth)*(1.-smoothstep(.54,1.43+.39*shelter,transmitted));
  causticBand*=1.-flats*(.21+.24*smoothstep(.29,.60,transmitted))-.41*shade;
  float folds=.0;
  #ifndef LOW_WATER
    if(causticBand*motion>.0){
      vec2 entry=eddy+azimuth*min(transmitted,1.)*.84;
      vec4 raylet=textureLod(waves,(crossWind*entry)*vec2(.211,.292)-t*vec2(.013,.134),max(.0,log2(40.*footprint)));
      float curve=.48*raylet.a+.31*chop.a+.21*ocean.a;
      float net=peak(curve-.625,.043);
      folds=net*(.55+.45*smoothstep(.28,.74,raylet.g))*motion;
    }
  #endif
  // Focused incident light reflects weakly from dark mortar. Relative
  // to the midtone wet stone the response tends to zero or at most
  // doubles. Keep the bluer light in the water itself independent.
  float stoneLight=1.;
  if(exposed*causticBand>.0 && deckOffset<1.04){
    float luma=dot(bottom,vec3(.2126,.7152,.0722));
    float weight=exposed*(1.-smoothstep(.76,1.04,deckOffset));
    stoneLight=mix(1.,2.*luma/(luma+.025),weight);
  }
  bottom*=1.+(caustic*.74+.32)*causticBand*incident;
  bottom+=vec3(.0,.009,.017)*causticBand;
  bottom+=(.016+.051*folds)*silver*causticBand*incident*(.31+.61*diskFlux)*stoneLight;
  bottom*=1.-.32*shade;
  vec3 through=mix(body,bottom,transmittance);

  // Finish transmission before loading the mirror. Its taps and light
  // probes then stay live only as far as the Fresnel blend.
  vec3 R=reflect(-E,normal);
  float mu=clamp(dot(normal,E),0.,1.);
  vec2 delta=vec2(local.x*(.07+.23*mu),local.y*.48)*mix(.50,1.,attenuation);
  // Both captures are available as the pool begins to need its own
  // reflection. Ease the contribution of the smaller frustum by head.
  float basinView=pool?ownMirror*(1.-passage)*smoothstep(.055,.105,abs(reaches.w-reaches.z)):0.;
  bool own=basinView>=1.;
  float lift=access>.0?0.:lastWater(vStage,chart.g,p)-vStage;
  // The reflected eye stays at the offshore mirror height. A lower
  // local plane raises the point seen along the same reflected ray.
  if(apronWeight>.0)lift+=vStage-reaches.z;
  vec2 coord=own?projectUV(courtUV,vPoint):projectUV(oceanUV,vec3(p.x,mirrorLevel-lift,p.y));
  coord+=delta*(own?vec2(2.2,3.5):vec2(1.));
  float lod=0.;
  #ifndef LOW_WATER
    lod=(.74+.42*attenuation+.42*current)*(1.-.35*shelter)*mix(.49,1.,motion);
  #endif
  vec3 reflected=own?textureLod(courtSky,coord,lod).rgb:textureLod(oceanSky,coord,lod).rgb;
  // Integrate nearby faces of the wind-rippled surface. This short
  // elongated filter in the mirror preserves the tiny lit window wells.
  float gleam=0.;
  float scatterLight=0.;
  #ifndef LOW_WATER
    if(!own){
      vec2 spread=vec2(.0009*(chop.r-.5),(.0017+.0038*ocean.b)*force);
      vec3 a=textureLod(oceanSky,coord+spread,lod).rgb;
      vec3 b=textureLod(oceanSky,coord-spread,lod).rgb;
      reflected=.68*reflected+.16*(a+b);
      // The angular footprint widens under nearby lanterns. Keep the
      // rough lobe centred and leave already bright emitters alone.
      float glassCone=smoothstep(.16,.47,mu)*(1.-.78*smoothstep(.22,.63,practical(reflected)));
      vec2 axis=coord-glassCone*.29*delta;
      gleam=practical(textureLod(oceanSky,coord-.43*delta,4.1).rgb);
      vec2 off=vec2(.032*(chop.r-.5)+.013*(ocean.b-.5),.026+.041*ocean.b+.009*chop.b);
      off*=1.-glassCone*vec2(.50,.22);
      float lampLod=2.43+1.17*glassCone;
      float lower=practical(textureLod(oceanSky,axis-off,lampLod).rgb);
      float upper=practical(textureLod(oceanSky,axis+off,lampLod).rgb);
      float farTap=practical(textureLod(oceanSky,axis+1.96*off,lampLod+.69).rgb);
      scatterLight=lower+upper+.43*farTap;
      scatterLight+=glassCone*min(.80,1.14*scatterLight+1.55*gleam);
    }
  #else
    vec2 lowSpread=clamp(.19*fwidth(coord),vec2(.0006,.0014),vec2(.004,.008));
    if(!own){
      vec2 spread=lowSpread;
      vec3 edgeA=textureLod(oceanSky,coord+spread,0.).rgb;
      vec3 edgeB=textureLod(oceanSky,coord-spread,0.).rgb;
      reflected=.70*reflected+.15*(edgeA+edgeB);
      // Distant window spill follows less of a ripple's tilt at grazing
      // angles. Restore the full swing in the steeper near-lantern view.
      vec2 axis=coord-.16*(1.-smoothstep(.18,.394,E.y))*delta;
      vec2 off=vec2(.0,.018+.064*ocean.b);
      scatterLight=practical(textureLod(oceanSky,axis+off,0.).rgb)
                  +practical(textureLod(oceanSky,axis-off,0.).rgb);
    }
  #endif
  bool handoff=basinView>.0 && !own;
  if(handoff){
    vec2 cropped=projectUV(courtUV,vPoint)+delta*vec2(2.2,3.5);
    reflected=mix(reflected,textureLod(courtSky,cropped,lod).rgb,basinView);
    gleam*=1.-basinView;
    scatterLight*=1.-basinView;
  }
  // The planar image is suited to nearby lanterns but underestimates the
  // sky deflection on tilted faces. Trace the reflected direction to infinity
  // for a soft skylight lobe where the water is steeply viewed and deep.
  float openCone=openWater*smoothstep(.18,.394,E.y)*attenuation;
  if(openCone>.0){
    vec2 skyFace=n-.68*caps;
    vec3 ray=reflect(-E,normalize(vec3(skyFace.x,1.,skyFace.y)));
    vec4 skyRay=oceanUV*vec4(ray,0.);
    vec2 farUV=.5+.5*skyRay.xy/max(.01,skyRay.w);
    vec2 margin=min(farUV,1.-farUV);
    float inside=smoothstep(.0,.06,min(margin.x,margin.y))*smoothstep(.06,.21,ray.y);
    vec3 skySample=textureLod(oceanSky,farUV,3.6).rgb;
    float limb=1.-smoothstep(.043,.18,practical(reflected)+practical(skySample));
    vec3 bias=skySample-reflected;
    // Bound the bright end of the lobe, especially on the unmipped mirror.
    #ifdef LOW_WATER
      vec3 filtered=bias/(1.+10.*abs(bias));
    #else
      vec3 filtered=bias/(1.+5.5*abs(bias));
    #endif
    reflected+=.83*openCone*limb*inside*filtered;
  }
  float fresnel=.0204+.9796*pow(1.-mu,5.);
  float reflectivity=clamp(fresnel+.052*immersed,0.,.90)*mix(.47,1.,smoothstep(.0,.78,support));
  reflectivity+=.13*flats*peak(depth-.22,.23)*(.91-.64*bank);
  reflectivity+=.14*(1.-motion)*smoothstep(.0,.07,depth)*(1.-reflectivity);

  float lee=0., hull=0.;
  // Short reflected rays subtend a much smaller angular shift than the
  // distant sky. Follow the keel with the modeled waterline during the haul.
  if(!pool && p.y< -1. && p.y> -32. && p.x> -9.5 && p.x<10.5) {
    int berth=berthAt(p.y);
    mat4 ship=uHullFrame[berth];
    vec3 q=(ship*vec4(vPoint,1.)).xyz;
    if(abs(q.x)<2.72 && abs(q.z)<3.98) {
      float len=boatLength(berth);
      vec4 cut=hullSection(q.z,len);
      float section=(q.y-cut.z)/(cut.w-cut.z);
      // Interpolate the shallow bow and transom at the moving waterline.
      float w=clamp(section,0.,1.);
      float span=.02+cut.y*(.13+w*(2.08-1.21*w));
      vec2 edge=vec2(abs(q.x)-span,abs(q.z)-len*.5);
      float gap=length(max(edge,vec2(0.)));
      float wet=smoothstep(-.14,.16,section);
      lee=wet*(1.-smoothstep(.0,.78,gap));
      vec2 ray=hullRay(q,mat3(ship)*R,len);
      hull=wet*(1.-smoothstep(.56,1.91,gap))*max(.68*lee,ray.y);
      if(hull>.0) {
        vec2 hit=projectUV(oceanUV,vPoint+R*(.11+.57*gap+.61*ray.x));
        vec3 paint=textureLod(oceanSky,hit,.32+.52*gap).rgb;
        reflected=mix(reflected,paint,.94*hull);
        reflectivity+=hull*(.115+.135*(1.-mu))*(1.-reflectivity);
        scatterLight*=1.-.88*hull;
        gleam*=1.-.90*hull;
      }
      through*=1.-.69*lee;
    }
  }
  // Reinhard shoulder on very bright emitters; the reflection buffer
  // contains linear scene values while opaque stone has already been graded.
  vec3 radiance=reflected;
  reflected=reflected/(1.+reflected*.74);
  vec3 col=mix(through,reflected*vec3(.92,.96,1.03),reflectivity);
  // Above-unit, warm radiance survives the shoulder as broken window glints.
  float excess=practical(radiance);
  col+=vec3(.61,.267,.076)*(1.-exp(-excess*.66))*smoothstep(.03,.68,path)*(.23+.77*sea);
  col+=vec3(.33,.121,.037)*(1.-exp(-gleam*.88))*(.34+reflectivity);
  col+=vec3(.34,.124,.032)*(1.-exp(-scatterLight*.84))*smoothstep(.12,.75,path);
  // Average the finite lunar disc over the unresolved tail of the normal
  // spectrum. A low-angle source broadens vertically more than laterally.
  float lateral=dot(R.xz,vec2(azimuth.y,-azimuth.x))+.80*diskShift.x;
  float facing=smoothstep(.48,.89,dot(R.xz,azimuth));
  float dy=R.y-L.y-.80*diskShift.y;
  float sigma=(.017+.019*(1.-attenuation))*(1.-.65*shelter);
  vec2 angular=vec2(lateral,dy);
  float rim=length(angular);
  float image=1.-smoothstep(max(.0,discAngle-.025),discAngle+.009+sigma,rim);
  float core=peak(lateral,.036)*peak(dy,.037);
  float scatter=peak(lateral,.086)*peak(dy,.16);
  float bloom=peak(lateral,.16)*peak(dy,.25);
  // Only facets that see the sky in the reflected frustum have a direct
  // path to the moon. Keep the tiny pool's diffuse term under the masonry.
  float visibility=own?.63:step(.99999,textureLod(horizonDepth,coord,0.).r);
  // Occlusion integrates across the mirror area covered by this pixel,
  // with a cap so a breaking crest can't see around the whole headland.
  vec2 spread=clamp(.33*fwidth(coord),vec2(.0004,.0026),vec2(.007,.024));
  if(!own && facing>.0){
    visibility=.38*visibility+.31*step(.99999,textureLod(horizonDepth,coord-spread,0.).r)
                             +.31*step(.99999,textureLod(horizonDepth,coord+spread,0.).r);
  }
  if(handoff)visibility=mix(visibility,.63,basinView);
  float glint=facing*(image*.55+core*1.32+.135*scatter+.033*bloom);
  // Below the resolvable wave scale, integrate more of the broad lobe.
  float blur=smoothstep(.02,.29,footprint)*.52*(1.-.8*shelter);
  glint=mix(glint,facing*(.76*peak(lateral,.074)*peak(dy,.118)+.041*bloom),blur);
  glint*=1.-.83*shade;
  glint*=1.-.95*max(lee,hull);
  glint*=mix(.082,1.,visibility)*(.09+.91*smoothstep(.0,.20,support));
  glint*=mix(.01,1.,smoothstep(.007,.087,abs(E.y)));
  // Large facets can see clear sky at one edge of a clouded moon. Use
  // the same drift as the sky, accounting for the atlas elevation warp.
  // Smaller facets integrate the transmission over the entire disc.
  float gap=diskFlux;
  #ifndef LOW_WATER
    if(facing>.01 && rim<.46){
      vec2 angle=angular*min(.86,discAngle*.84/max(.0001,rim));
      float slope=inversesqrt(.153664+1.232*max(.0,L.y));
      vec2 offset=vec2(-.159*angle.x,angle.y*slope);
      float width=log2(max(1.,float(textureSize(cloudTransfer,0).x)*discAngle*.115));
      float cover=textureLod(cloudTransfer,cloudUV(L)+offset,width-.86+.66*blur).g;
      gap=1.-mix(.946,.693,smoothstep(.138,.244,L.y))*humidity(L.y+angle.y)*cover;
    }
  #endif
  float direct=mix(diskFlux,gap,.61-.39*blur);
  float shaftLight=mix(.69,1.08,direct)/(1.+.035*glint);
  vec3 moonColor=mix(vec3(1.,.73,.48),vec3(.73,.82,1.),dusk);
  moonColor=mix(moonColor,silver,.28+.28*image);
  float hazeLight=.029*scatter+.021*bloom;
  float hazeOcclusion=facing*mix(.07,.92,visibility)*smoothstep(.0,.33,support);
  col+=silver*hazeLight*hazeOcclusion*(.37+.72*(1.-direct));
  col+=moonColor*glint*(.51+.76*reflectivity)*shaftLight;

  // The rotating prisms have a small downward component. Only the lower
  // wing of the beam can reach the distant water, with roughness widening
  // the reflected image across the chop beyond the sheltered harbour.
  if(headland.z>.0 && sea>.0){
    vec3 site=vec3(48.4,18.46,-89.)-vPoint;
    vec2 toHead=site.xz*inversesqrt(max(.1,dot(site.xz,site.xz)));
    float bearing=dot(toHead,-headland.xy);
    float lower=dot(toHead,R.xz);
    if(bearing>.921 && lower>.62){
      vec3 aim=normalize(site);
      float side=dot(R.xz,vec2(toHead.y,-toHead.x));
      float alignment=exp(-128.*(1.-bearing))*smoothstep(.921,.975,bearing);
      float spread=peak(side,.046+.016*blur)*peak(R.y-aim.y,.122+.04*blur);
      float skirt=peak(aim.y-.025,.31)*smoothstep(.62,.9,lower);
      float mask=smoothstep(.04,.38,depth)*max(visibility,smoothstep(.12,.89,excess+gleam));
      col+=vec3(1.,.46,.156)*alignment*spread*skirt*headland.z*
        (.27+.73*reflectivity)*mask*sea;
    }
  }

  if(signalAxis.w>.0&&sea>.0){
    col+=sea*skimmingLight(vPoint,normal,R,.55*ocean.a+.45*chop.r,depth);
  }

  if (surge.w>.5 && abs(vRoute.x)<2.54 && p.y< -13. && p.y> -64.) {
    float nearBank=smoothstep(-28.,-7.,p.y);
    float middle=smoothstep(-55.,-28.,p.y);
    float activity=mix(mix(surge.x,surge.y,middle),surge.z,nearBank);
    float height=vPoint.y-vRoute.y;
    if(activity>.014 && height>-.06 && depth>.006){
      float rim=smoothstep(-.06,.13,height)*smoothstep(.006,.11,depth);
      float extent=smoothstep(-64.,-62.,p.y)*(1.-smoothstep(-16.,-13.,p.y));
      float energy=rim*smoothstep(.014,.84,activity)*extent;
      // The eddies travel with the measured change of level. A small lag
      // carries the last few streamers on across the turn of the tide.
      float level=mix(mix(reaches.x,reaches.y,middle),reaches.z,nearBank);
      float race=clamp(mix(reaches.x-reaches.y,reaches.y-reaches.z,middle)*10.,-1.,1.);
      float spread=smoothstep(.045,1.09,height);
      vec2 advected=p-vec2(.06*sin(p.y*.63),1.34)*(level-.24*activity);
      float cell=max(.01,footprint);
      float driftTime=mod(t,1000.);
      vec4 eddies=textureLod(waves,advected*vec2(.061,.084)-vec2(.002,.005)*driftTime,
                            max(.0,log2(17.*cell)));
      vec2 filaments=advected+(.18+.47*spread)*(eddies.rg-.5)+.17*(ocean.rg-.5);
      vec4 flashes=textureLod(waves,(crossWind*filaments)*vec2(.191,.287)-vec2(.002,.014)*driftTime,
                             max(.0,log2(48.*cell)));
      // Shear rolls the broad band over the lip and tears it into isolated
      // pockets. The inner and outer edges catch different faces of a wave.
      float wash=.31*(wind.g-.5)+.58*(eddies.g-.5)+.32*(ocean.r-.5)+.11*vCrest+.125*(chop.g-.5);
      float channel=abs(vRoute.x+wash*(.45+.84*spread))-.982;
      float width=.132+spread*(.13+.26*eddies.b);
      float ribbon=peak(channel,width);
      float lean=(eddies.b-.5)*.77+.11*race+.09*(flashes.b-.5);
      float thread=peak(channel+lean,.06+.17*width+.21*cell);
      float diffusion=peak(channel,.45+width);
      float front=peak(height-.19,.23)*abs(race);
      float crest=smoothstep(-.23,.90,vCrest+.33*(ocean.a-.5)+.26*(eddies.a-.5));
      float swirl=smoothstep(.35,.72,.43*ocean.g+.31*eddies.b+.26*wind.b);
      float cluster=smoothstep(.375,.72,.43*wind.b+.28*eddies.g+.29*ocean.a);
      float strands=smoothstep(.41,.69,.52*flashes.b+.31*flashes.a+.17*chop.b+.056*vCrest);
      float flash=smoothstep(.56,.81,.35*ocean.b+.23*chop.r+.27*lace.a+.15*flashes.b+.058*vCrest);
      float cloud=diffusion*(.023+.03*swirl+.079*crest);
      float bodyGlow=ribbon*(.089+.45*swirl+2.20*flash);
      float streak=thread*strands*(.251+.79*swirl+.89*flash);
      float pattern=cloud+(bodyGlow+streak)*(.137+.80*crest+.33*front);
      // Small swarms flare for a fraction of a second along the same shear.
      // The entire support of a flash remains inside its carrier cell.
      vec2 parcel=leeWind*(p-vec2(.062,.43)*(level-.22*activity)+.082*(eddies.rg-.5));
      vec2 grid=parcel*5.52;
      vec3 seed=fract(floor(grid).xyx*vec3(.1317,.1173,.0931));
      seed+=dot(seed,seed.yzx+21.43);
      vec3 fleck=fract((seed.xxy+seed.yzz)*seed.zyx);
      vec2 offset=fract(grid)-.5-.48*(fleck.xy-.5);
      float mote=1.-smoothstep(.04,.195+.051*fleck.x,length(offset));
      float lift=.48*vCrest+.69*(eddies.r-.5)+.45*(ocean.a-.5);
      float beat=peak(lift+.57-1.14*fleck.z,.205);
      float wakeMote=mote*beat*(1.-smoothstep(.039,.124,cell));
      pattern+=wakeMote*(.19*diffusion+.67*ribbon+.19*thread)*(.41+.63*crest+.48*front)*(.52+1.92*strands);
      float exposure=1.-smoothstep(.056,.33,dot(col,vec3(.2126,.7152,.0722)));
      float light=energy*pattern*exposure*(.215+1.46*cluster);
      // Ease the rare overlapping flashes into blue without clipping them.
      float hot=max(.0,light-.57);
      light-=hot*hot/(hot+1.05);
      float nearLip=smoothstep(-58.,-53.,p.y)*(1.-smoothstep(1.,1.59,light));
      col+=vec3(.007,.39,.59)*light*(1.+.17*nearLip);
    }
  }
  col=pow(max(vec3(0.),col),vec3(1./2.2));
  // The water directly beneath a raised lantern catches its diffuse spill,
  // even when the geometric mirror image would fall behind the near sill.
  // The lantern remains a world-space emitter even outside the main view.
  vec3 underLamp=col;
  vec3 toLamp=oilLight-vPoint;
  float range=length(toLamp);
  vec3 lamp=toLamp/max(.001,range);
  float error=length(R-lamp);
  col+=vec3(1.,.54,.14)*(.36*peak(error,.34)+2.1*peak(error,.068+current*.14))/
      (1.+.19*range*range);
  vec2 shaft=p-oilLight.xz+(2.1+2.*current+3.*draw)*n;
  float oilFall=length(shaft*vec2(1.4,1.));
  float scattering=.26*peak(oilFall,1.55);
  float width=.22+chop.b*.22;
  float grazing=peak(shaft.x,width)*peak(shaft.y,1.65);
  float pieces=smoothstep(.24,.83,chop.b+.16*lace.g+.07*vCrest*motion+.28*draw*(ocean.a-.5));
  float horizontal=length(E.xz);
  float reach=1.-smoothstep(3.4,4.8,range);
  if(shelter>.0 && range<4.8){
    // The open swell favours one heading. In the shelter the broad
    // mantle image shares the incidence plane of its narrow reflection.
    // Foreshorten the ellipse at constant area. Crossing ripples break
    // its glints without laying a second streak across the first.
    float aspect=max(.2,abs(E.y));
    float along=dot(shaft,E.xz), across=dot(shaft,vec2(-E.z,E.x));
    float area=1.65*width*max(.000001,horizontal*horizontal);
    float fan=exp(-(across*across/aspect+along*along*aspect)/area);
    float weight=shelter*reach*smoothstep(.01,.12,horizontal);
    float ripple=.56*chop.b+.29*crossSea.b+.15*lace.b;
    grazing=mix(grazing,fan,weight);
    pieces=mix(pieces,smoothstep(.24,.83,ripple+.16*lace.g+.07*vCrest*motion+.28*draw*(ocean.a-.5)),weight);
  }
  scattering+=grazing*(.12+1.75*pieces)*smoothstep(.0,.22,depth);
  if(pool && range<4.8) {
    // Through the sloping wall the geometrical image of the mantle can be
    // hidden. The upper layer of brine still scatters the light falling
    // under it. Stretch that lobe away from the eye over a few wavelets.
    vec2 axis=E.xz/max(.1,horizontal);
    vec2 side=vec2(-axis.y,axis.x);
    vec2 trace=p-oilLight.xz+(2.75+6.21*draw)*n;
    float across=dot(side,trace);
    float behind=dot(-axis,trace);
    float wash=peak(across,.126+.13*ocean.b+.33*draw)*peak(behind-.63,1.5);
    float lamina=peak(across,.083+.211*draw)*peak(behind-.21,1.4);
    float bead=smoothstep(.25,.78,.46*chop.b+.28*lace.a+.26*ocean.b+.071*vCrest);
    float stream=sin(behind*10.6-t*4.62+ocean.r*4.+.8*lace.b);
    float flash=smoothstep(.17,.91,bead+.33*stream);
    float catchment=smoothstep(.015,.14,depth)*reach;
    float flare=((.14+.85*flash)*wash+(.23+1.16*bead)*lamina)*catchment;
    scattering=mix(scattering,scattering*.73+flare,shelter);
  }
  col+=vec3(1.,.46,.063)*scattering/(1.+.29*range*range);
  // Fit only the bright end of the sheltered reflection into the
  // display headroom left by the water. The tail and the open tide
  // keep their response. The shoulder meets the tail at unit slope.
  if(shelter>.0 && range<4.8){
    vec3 spare=max(vec3(.0),vec3(.98)-underLamp);
    vec3 knee=.23*spare;
    vec3 hot=max(vec3(.0),col-underLamp-spare+knee);
    col-=shelter*reach*hot*hot/max(vec3(.0001),hot+knee);
  }
  // Crest, contact, and spent wash share the same phase and bathymetry.
  float shore=d-.042*(ocean.b-.5)-.036*vCrest;
  float froth=smoothstep(.23,.72,chop.b*.7+lace.b*.6);
  float roll=smoothstep(.24,1.32,vCrest);
  // Crest curvature concentrates entrained air into broken patches. Over
  // flat paving most of the thin film drains without turning white.
  float pockets=smoothstep(.43,.71,.54*chop.a+.46*ocean.b+.38*(lace.a-.5));
  // The raised sheet already travels with the crest. Resolve its leading
  // edge on the graded stones, leaving the spent foam to drift behind it.
  float head=vPoint.y-vRoute.y;
  float front=mix(shore,head-.012*(lace.b-.5)-.010*(chop.b-.5),skiff);
  float edge=peak(front-.02,.011+.015*froth);
  float retreat=peak(shore-.061-.068*roll,.051)*smoothstep(.56,.79,lace.b+.18*chop.b);
  float white=(edge*(.34+.45*roll)+retreat*.32)*froth*(.035+.965*pockets);
  white*=mix(1.,smoothstep(.0,.011,head),skiff);
  // A few lace edges pile up on steep, windward lips. The calmer water
  // streaks through the channels behind them without a continuous outline.
  float rimFoam=peak(shore-.041-.024*chop.b,.026+.056*ocean.b);
  float lather=smoothstep(.33,.63,.6*lace.a+.4*chop.b);
  white+=shoulder*(.23+.56*roll)*rimFoam*(.06+.94*pockets)*lather;
  // Predict the next inward flow from the actual heads and conductances
  // in Flow.transfer. A moon reversal can precede the turn in the water.
  if(onStone<1. && !pool && access>.0 && d<.22 && p.x<7. && p.y<2.1 && p.y> -28.){
    vec2 transfer=(reaches.xy-reaches.yz)*vec2(5900.,2800.);
    float q=mix(transfer.x,transfer.y,smoothstep(-28.,-7.,p.y));
    float tide=q*inversesqrt(q*q+240.*240.);
    float rate=.72*cos(phi)-.83*tide;
    float lift=smoothstep(-.64,1.04,vCrest-rate);
    float pull=smoothstep(-.37,1.12,vCrest+rate);
    // Drift with the moving surface. The narrow edge breaks on the
    // incoming crest. A wider net of bubbles persists on the descent.
    vec2 drift=p-vec2(.06,.31)*vPoint.y+.053*(ocean.rg-.5)+.016*(chop.gr-.5);
    float m=log2(max(1.,66.*footprint));
    vec4 curl=textureLod(waves,mat2(.71,.70,-.70,.71)*drift*.429+vec2(.011,-.016)*t,m);
    vec2 fine=mat2(.88,-.47,.47,.88)*drift+.018*(curl.rg-.5);
    vec4 veil=textureLod(waves,fine*1.79-vec2(.022,.078)*t,m+1.93);
    float crowd=smoothstep(.426,.714,.19*chop.a+.37*ocean.b+.44*curl.b+.098*vCrest+.026*abs(tide));
    float air=smoothstep(.38,.655,.5*veil.a+.18*veil.r+.21*curl.g+.11*curl.a);
    float cells=peak(veil.g-.496+.18*(curl.r-.5)+.17*(veil.r-.5),.088);
    float rim=d-.014-.011*lift+.035*(curl.b-.5)+.019*(ocean.b-.5)+.021*(veil.b-.5);
    float spread=min(.009,.15*footprint);
    float toe=peak(rim,.007+.013*curl.a+spread)*(.18+.48*lift+.17*abs(tide));
    float sweep=peak(rim-.026-.036*pull,.022+.039*pull+spread);
    float trail=sweep*(.14+.30*pull+.16*shoulder);
    float film=(toe+trail)*(.073+.97*crowd)*(.13+.79*air+.36*cells);
    // The last shallow sheet above the first stone dip drains through
    // the joints. Use the deck profile before the exposed stones cut it.
    float paving=(1.-smoothstep(.97,1.08,abs(vRoute.x)))*smoothstep(-7.,-6.37,p.y);
    float sheet=smoothstep(.0,.052,vPoint.y-vRoute.y)*(1.-.64*smoothstep(-5.42,-4.29,p.y));
    film*=smoothstep(.0,.013,d)*mix(1.,sheet,paving);
    vec2 gap=max(bounds.xz-p,p-bounds.yw);
    float margin=smoothstep(.0,.48,max(gap.x,gap.y));
    margin*=smoothstep(-28.,-22.,p.y)*(1.-smoothstep(5.82,7.,p.x));
    margin*=(1.-smoothstep(1.,2.1,p.y))*(1.-smoothstep(.02,.22,current));
    margin*=1.-smoothstep(.16,.22,d);
    white=mix(white,film,margin);
  }
  white*=mix(.09+current,.88*access,sea);
  if(onStone>.0){
    // A narrow broken front gives way to streaks in the deeper sheet.
    // Where the two currents meet the spent water clears on the stone.
    float toe=1.-smoothstep(.013,.043,apronFilmDepth);
    float trail=1.-smoothstep(.036,.102,apronFilmDepth);
    float wash=apronAir*(.71*toe+.16*trail)*smoothstep(.0,.008,apronFilmDepth);
    white=mix(white,wash,onStone);
  }
  white+=carriedAir;
  if(vTide.z>.046){
    float shoulderBreak=1.-smoothstep(.36,1.32,d);
    float steep=smoothstep(.046,.17,vTide.z)*smoothstep(.021,.154,length(vTide.xy));
    float beads=smoothstep(.43,.72,.44*chop.b+.32*lace.a+.24*ocean.b);
    white+=steep*beads*(.16+.58*shoulderBreak+.36*returnGain)*motion;
  }
  // The long swell slows at a proud face. On the climbing half of a
  // crest, aerated water bunches against the lip and peels back in
  // small broken tongues. Keep the open sluice and drowned caps clear.
  if(vTide.z>.009 && returnGain>.12 && footprint<.18){
    float reach=length(bankFace.distanceToFace);
    float push=smoothstep(.009,.129,vTide.z)*smoothstep(.12,.8,returnGain);
    float curl=.035+.15*push+.057*(ocean.b-.5)+.064*(chop.r-.5);
    float band=reach+.102*(lace.g-.5)+.063*(wind.b-.5);
    float rim=peak(band-.41*curl,.048+.086*push);
    float fringe=peak(band-curl,.043+.067*pockets);
    float cells=smoothstep(.34,.71,.42*ocean.a+.32*chop.b+.26*lace.a);
    float stir=smoothstep(-.75,.92,vCrest+.6*(wind.b-.5));
    float broken=(.15+.85*cells)*(.37+.63*stir);
    float face=push*broken*motion*(1.-smoothstep(.084,.18,footprint));
    white+=face*(.87*rim+.59*fringe*(.23+.77*pockets));
  }
  if(rollCurrent>.002) {
    vec2 stream=vec2(gate.x/throat,gate.y-.74*direction*t);
    float level=log2(max(1.,66.*footprint));
    vec4 first=textureLod(waves,stream*vec2(.57,.244)+.13*(chop.rg-.5),level);
    vec2 spiral=mat2(.82,.57,-.57,.82)*stream;
    vec4 fleck=textureLod(waves,spiral*vec2(.79,.52)+.14*(first.gr-.5),level+.8);
    float collar=peak(.73*first.r+.27*fleck.g-.53,.073);
    float web=smoothstep(.36,.69,.37*first.a+.36*fleck.a+.27*chop.b);
    float eddy=smoothstep(.28,.78,.43*first.b+.22*fleck.g+.35*ocean.a);
    white+=rollCurrent*(receiving?.81:.56)*(.09+.71*web+.32*collar)*(.19+.9*eddy);
  }
  if(p.y>2.1 && p.y<5.91 && p.x>.9 && p.x<3.86){
    float reef=reefDistance(p,vPoint.y);
    // The low stone ledges scatter the last bit of light through the wash.
    // Detached patches of brine creep around them more slowly than ripples.
    float ledge=1.-smoothstep(-.05,.16,reef);
    col=mix(col,pow(max(bottom,vec3(0.)),vec3(1./2.2))*vec3(.68,.84,.91),.38*ledge);
    col*=1.-.26*(1.-smoothstep(-.035,.32,reef));
    vec2 riffle=mat2(.29,.957,-.957,.29)*p*1.74;
    float lodCell=log2(max(1.,footprint*163.));
    vec4 cells=textureLod(waves,riffle+.034*ocean.rg+.07*chop.rg-t*vec2(.024,.054),lodCell);
    float frothCell=.46*cells.r+.23*cells.b+.31*lace.a;
    float bubbles=smoothstep(.41,.66,frothCell)+.53*peak(cells.g-.515,.065);
    float slip=reef+.075*(ocean.b-.5)+.119*(chop.b-.5)+.021*vCrest+.056*(cells.b-.5);
    float fringe=peak(slip-.012,.024+.057*lace.b);
    float cap=smoothstep(.30,.67,.60*ocean.a+.40*chop.b);
    float splash=(.31+.27*roll)*fringe+.13*peak(slip-.11,.062)*lather;
    white+=splash*(.13+.87*cap)*(.13+.87*bubbles)*access;
  }
  if(p.x>7. && depth<1.06){
    vec3 br=breaker(p,depth);
    br.y*=access;
    if(br.y>0. && abs(br.x)<1.6){
      // Follow the same fold through the turn. At the crest the entrained
      // air is concentrated. A loose sheet drifts over the ground swept
      // by the last 0.83 s of the wave, long after the face has fallen.
      float u=t*1.32-.085*p.y+.21*sin(p.y*.87);
      // The chord between the two sampled positions is twice the sine
      // of half their phase difference, evaluated at the midpoint.
      float swept=0.76726*cos(u-.545)+0.12442*cos(2.1*p.y+u-.545);
      float gap=sin(.93*p.y-.68*t+wind.b*2.7+ocean.b);
      float steep=smoothstep(.46,.99,br.z+.35*gap+.51*(wind.b-.5));
      float spent=smoothstep(.25,.92,.58+.42*cos(u-1.09)+.19*gap);
      // A crest advects faster than the streaks it leaves in the shallows.
      // Sample cells in the slower frame, stretched along the shoal.
      vec2 drift=vec2(.13*p.y,.35*p.x)+.082*(wind.rg+ocean.gr-1.)+vec2(-.016,.044)*t;
      float lodCell=log2(max(1.,36.*footprint));
      vec4 air=textureLod(waves,drift,lodCell);
      vec2 crossDrift=mat2(.78,.63,-.63,.78)*drift*2.14+.073*(chop.gr-.5);
      vec4 web=textureLod(waves,crossDrift+vec2(.019,-.026)*t,lodCell+1.03);
      float line=br.x+.13*(ocean.b-.5)+.26*(air.b-.5)+.22*(web.b-.5);
      float lip=peak(line,.049+.083*web.a+min(.062,footprint*.17));
      float bubbles=smoothstep(.27,.72,.52*web.a+.24*air.b+.24*air.a);
      float curl=smoothstep(.22,.77,.30*ocean.a+.43*air.g+.27*web.r+.12*gap);
      float crest=lip*(.21+.84*bubbles)*steep*(.28+.82*curl);
      float sheet=peak(line-.57*swept,.21+.39*abs(swept));
      float fold=peak(web.g-.51+.23*(air.r-.5),.055);
      float frothPatch=sheet*spent*(.06+.94*curl)*(.33*bubbles+.14*fold);
      float relief=peak(line+.115,.078+.07*air.b)*steep*curl;
      br.y*=1.-smoothstep(1.18,1.6,abs(br.x));
      col*=1.-.19*relief*br.y;
      // Entrained microbubbles tint the loose sheet before the flecks pass.
      col+=br.y*sheet*(.41+.59*curl)*(.37*spent+.63*steep)*vec3(.013,.088,.095);
      white+=br.y*(crest+frothPatch);
    }
  }
  if(overCap>.0 && filmDepth<.18){
    // A crest advances in broken tongues. Its retreat carries fewer,
    // broader bubbles over the same joints. Keep the spill itself on
    // the falling sheet and let deep water wash out the last bubbles.
    float outside=mix(reaches.y,reaches.z,smoothstep(-28.,-7.,p.y));
    float spill=smoothstep(.003,.067,abs(outside-reaches.w))
               *smoothstep(.001,.018,max(outside,reaches.w)-vCrown);
    float speed=-(.798*cos(phi)+.202*cos(gust))*sea;
    float lift=max(.0,vPoint.y-vStage);
    float rise=smoothstep(.002,.036,lift+.026*speed);
    float ebb=smoothstep(.003,.047,lift-.021*speed);
    float wash=.0;
    if(filmDepth>.0 && rise+ebb>.0 && spill<1.){
      vec2 drift=p+.053*(ocean.rg-.5)+.016*(chop.gr-.5);
      vec2 fine=mat2(.88,-.47,.47,.88)*drift+.018*(wavelet.rg-.5);
      float lod=log2(max(1.,66.*footprint));
      vec4 veil=textureLod(waves,fine*1.79-vec2(.022,.078)*t,lod+1.93);
      float crowd=smoothstep(.43,.71,.19*chop.a+.37*ocean.b+.44*wavelet.b+.093*vCrest);
      float air=smoothstep(.38,.655,.5*veil.a+.18*veil.r+.21*wavelet.g+.11*wavelet.a);
      float cells=peak(veil.g-.496+.18*(wavelet.r-.5)+.17*(veil.r-.5),.088);
      float rim=filmDepth-.014-.011*rise+.035*(wavelet.b-.5)+.019*(ocean.b-.5)+.021*(veil.b-.5);
      float spread=min(.009,.15*footprint);
      float toe=peak(rim,.008+.014*wavelet.a+spread);
      float trail=peak(rim-.024-.029*ebb,.021+.026*ebb+spread);
      wash=(.83*rise*toe+.39*ebb*trail)*(.065+.98*crowd)*(.13+.79*air+.36*cells);
      wash*=smoothstep(.0,.012,filmDepth)*(1.-spill)*motion;
    }
    white=mix(white,wash,overCap*(1.-smoothstep(.11,.18,filmDepth)));
  }
  col=mix(col,vec3(.91,.85,.92),clamp(white,0.,.78));
  // Wind lanes below the far cloud bank. Sampling the sky angle keeps
  // this last octave resolved when many metres of water share one pixel.
  float windward=smoothstep(40.,136.,distanceToEye);
  vec2 band=vec2(.91*E.x+.26*E.z,4.5*E.y+.045*E.z);
  vec2 cloud=texture2D(waves,band+vec2(.0011,.0021)*t).bg-.5;
  vec2 lanes=texture2D(waves,band*vec2(2.38,3.66)+.029*cloud+vec2(.0013,.0041)*t).bg-.5;
  float streak=.61*cloud.x+.39*lanes.x;
  float gustShadow=smoothstep(.18,.64,.43+streak+.34*cloud.y+.15*lanes.y);
  float density=.000023*(1.+windward*(streak+.4*cloud.y));
  float haze=1.-exp(-density*distanceToEye*distanceToEye);
  vec3 mist=mix(vec3(.376,.309,.48),vec3(.449,.37,.495),facing);
  mist=mix(mist,mix(vec3(.23,.27,.412),vec3(.27,.31,.445),facing),dusk);
  mist+=mix(vec3(.095,.073,.077),vec3(.046,.064,.117),dusk)*peak(lateral,.19)*facing;
  mist+=vec3(.082,.056,.056)*(wind.b-.5);
  mist+=vec3(.101,.083,.086)*streak;
  // A crest turns up the wet face and briefly sees the lighter sky
  // over the obstruction. Follow the incoming phase and the angled
  // return so the narrow highlight travels around the foot.
  if(p.y< -57.5 && returnGain>.18 && deckOffset>1.07 && footprint<.175){
    float face=sin(phi)+.34*sin(gust)+.42*(chop.b-.5);
    float climb=smoothstep(-.27,.77,face)*motion*smoothstep(1.07,1.19,deckOffset);
    if(climb>.0){
      vec4 wet=rockAt(p,vPoint.y);
      float hold=length(wet.ba);
      vec2 slope=wet.rg/max(.27,hold);
      float reach=length(slope);
      float curl=dot(slope,E.xz)/max(.03,reach);
      float swing=cos(phi)+.25*cos(gust);
      float lip=.071+.047*swing+.059*(lace.b-.5)+.025*(chop.r-.5);
      float cap=peak(reach-lip,.034+.026*climb+min(.025,.35*footprint));
      float facets=smoothstep(.28,.66,.46*chop.a+.29*ocean.b+.25*lace.a);
      float rake=smoothstep(-.12,.36,curl)*smoothstep(.006,.033,reach);
      float tip=cap*climb*rake*smoothstep(.31,.72,hold)*(.33+.67*facets);
      tip*=smoothstep(.18,.32,returnGain)*(1.-smoothstep(.073,.175,footprint));
      // The atlas can interpolate two opposing faces. Check the live
      // object behind this pixel before tinting an open slot.
      if(hasFloorDepth && tip>.001){
        float gap=dot(vPoint-opaquePoint(s),E);
        tip*=1.-smoothstep(.17,.49,gap);
      }
      // Light scatters through the air caught in the curl only while
      // the oncoming front compresses against the solid.
      vec3 frosted=mist*(1.+.41*facets);
      float shadow=1.-smoothstep(.17,.32,dot(col,vec3(.213,.715,.072)));
      col=mix(col,frosted,.81*tip*shadow*(1.-.67*min(1.,white)));
    }
  }
  col*=1.-windward*(.24*gustShadow-.09);
  col=mix(col,mist,min(.93,haze));
  // The opaque pass already contains the live sky. At grazing angles its
  // light reaches us through the same spray as the last strip of sea.
  // Converge to that exact hue before the edge of the projected mesh.
  float arc=1.-smoothstep(.0,.046+.04*streak,E.y);
  float blend=smoothstep(88.,206.,distanceToEye)*arc;
  // The last millimetres of run-up are an uneven film. Let the wet
  // stones beneath it carry their own glints as a ripple drains away.
  float skim=.011*(chop.a-.5)+.018*(ocean.b-.5)+.012*(lace.b-.5);
  if(motion<1. && d<.09){
    // Still water clings to grains, with the breakup pinned to the bed.
    vec2 grit=mat2(.83,.558,-.558,.83)*p*vec2(.142,.273);
    vec4 lip=textureLod(waves,grit,max(.0,log2(48.*footprint)));
    skim+=(1.-motion)*(.048*(lip.b-.5)+.023*(lip.g-.5));
  }
  float contact=1.-smoothstep(.003,.029+.021*(1.-motion),d+skim);
  float ankle=pool?0.:flats*contact*(.94-.91*min(1.,1.8*white));
  float filmContact=1.-smoothstep(.001,.023,filmDepth+.48*skim);
  ankle=max(ankle,capHit*overCap*filmContact*(1.-min(1.,1.8*white)));
  if(onStone>.0){
    float toe=1.-smoothstep(.001,.014,apronFilmDepth);
    ankle=max(ankle,onStone*toe*(1.-min(1.,1.8*white)));
  }
  col=mix(col,texture2D(floorColor,s).rgb,max(blend,ankle));
  // Keep a continuous surface under a raised blade at slack water.
  // Open inside the guides only where the issuing sheet covers the rim.
  if(vPool>.0001 && vPool<.9999 && abs(p.y-aperture.y)<.017 &&
     abs(p.x-aperture.x)<.64*jetCover && vPoint.y<bladeFoot)discard;
  gl_FragColor=vec4(col,1.);
}`
