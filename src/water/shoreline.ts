export const tidalExchange=/*glsl*/`
// A submerged crossing carries the rolling swell into the basin. Both
// sills must be under and both heads must approach equilibrium. The
// farther road crest is already six metres down the graded reach.
float tidalExchange(){
  float farLip=mix(reaches.z,reaches.y,68./343.);
  vec2 head=abs(reaches.w-vec2(reaches.z,farLip));
  return smoothstep(1.14,1.30,min(reaches.w,min(reaches.z,farLip)))
        *(1.-smoothstep(.004,.095,max(head.x,head.y)));
}
`

export const wavePhase=/*glsl*/`
vec3 waveImage(vec2 p){
  float bend=p.x*1.18+p.y*.25;
  return vec3(p.y*2.6+p.x*.88+sin(bend)*.68-tideTime*2.55,
              p.y*1.84-p.x*.44-tideTime*1.9,bend);
}
`

// A vertical face reflects the wave about its surface normal. Represent
// that axis by its doubled angle so either side of a narrow cut agrees.
// At two adjoining faces the vector can shorten, breaking up the return.
export const shoreline=/*glsl*/`
uniform highp sampler3D rocks;
vec4 rockAt(vec2 p, float stage){
  vec2 uv;
  if(p.y>= -65.5 && p.y<= -57.5 && p.x>= -8. && p.x<=42.){
    uv=(p-vec2(-8.,-65.5))*8.;
    if(p.x>=13.)uv+=vec2(-168.,64.);
  }else if(p.y>=1.6 && p.y<=8. && p.x>=.1 && p.x<=6.5){
    uv=(p-vec2(.1,1.6))*10.+vec2(168.,0.);
  }else return vec4(0.);
  // Resolve the retreating ledges at 18 cm, with 24 cm over the crowns.
  float level=(stage+.94)/.18-max(.0,stage-.5)/.72;
  float z=(.5+clamp(level,0.,12.))/13.;
  return (textureLod(rocks,vec3(uv/vec2(232.,128.),z),0.)*255.-128.)/127.;
}

struct Front {
  vec2 distanceToFace;
  vec2 orientation;
  float sum;
  float gain;
  vec2 lip;
};

void includeFace(inout Front f, vec2 delta, vec2 axis, float gain) {
  float w=gain*gain;
  f.distanceToFace+=delta*w;
  f.orientation+=axis*w;
  f.sum+=w;
  f.gain=max(f.gain,gain);
}

// The two jambs stand 90 cm either side of the slot. Measure the
// nearest exposed face about the same axis as the blade. The shallow
// bevel keeps the return continuous around a dressed corner.
void gateFaces(inout Front f,vec2 p,float stage){
  vec2 gate=p-aperture;
  vec2 span=abs(gate);
  if(any(greaterThan(span,vec2(1.93,1.11))))return;

  // Use the middle of the 445–485 by 570–610 mm blocks. Account for
  // the three projecting iron straps and the guide inside the throat.
  float strap=min(abs(stage-.44),abs(abs(stage-.43)-.75));
  float band=1.-smoothstep(.045,.077,strap);
  vec2 size=vec2(.2325,.295)+band*vec2(.0095,.033);
  float x=span.x-.9;
  if(x<.0){
    float guide=smoothstep(.094,.13,span.y)*(1.-smoothstep(.177,.216,span.y));
    size.x=mix(size.x,.259,guide);
  }
  // A triangle can end just inside the solid. Continue the mirror into
  // that hidden strip too, so interpolation keeps the face stationary.
  vec2 corner=vec2(abs(x),span.y)-size+.05;
  vec2 rim=max(corner,vec2(.0));
  float r=length(rim);
  vec2 axis=r>.0?rim/r:(corner.x>corner.y?vec2(1.,.0):vec2(.0,1.));
  vec2 n=sign(vec2(gate.x*x,gate.y))*axis;
  float stone=r+min(.0,max(corner.x,corner.y))-.05;
  float reach=.62+.16*smoothstep(.08,.53,span.x);
  float jamb=smoothstep(-.193,-.11,stone)*(1.-smoothstep(.235,reach,stone));
  // The left jamb beds into the sheared stair. The long right wall
  // takes over behind the other jamb, just inside the last joint.
  if(gate.x<.0){
    float start=mix(4.41,4.22,smoothstep(-.1,.1,gate.y));
    jamb*=smoothstep(start,start+.07,p.x);
  }else jamb*=smoothstep(-.40,-.32,gate.y);

  // Test the local still head on each side of the visible gate. A
  // lifted blade lets a low wave pass. Lower still, the stone apron
  // and its wider foundation replace the timber as the reflecting face.
  float h=stage-bladeFoot;
  float shut=smoothstep(-.055,.027,h)*(1.-smoothstep(1.925,2.01,h));
  float sill=1.-smoothstep(-.53,-.47,stage);
  float footing=.295+.035*(1.-smoothstep(-.785,-.74,stage));
  float edge=span.y-mix(.0865,footing,sill);
  float slot=max(shut,sill)*(1.-smoothstep(.641,.683,span.x))
           *(1.-smoothstep(.235,.78,edge));
  float response=max(slot,jamb);
  if(response<=.0)return;

  // Inside the recess prefer the closer face. Keep the total return
  // at full strength as the reflected direction turns at the join.
  float towardStone=smoothstep(-.11,.11,edge-stone);
  vec2 w=vec2(jamb,slot);
  w*=1.-w.yx*vec2(1.-towardStone,towardStone);
  w*=w;
  f.distanceToFace=n*stone*w.x+vec2(.0,sign(gate.y)*edge*w.y);
  f.orientation=(2.*n.x*n-vec2(1.,.0))*w.x-vec2(w.y,0.);
  f.sum=w.x+w.y;
  f.gain=response;
}

// Axis, signed distance from the centreline and approach to the exposed
// stones. The two short returns stop at the paving and the metal jamb.
vec4 copingAt(vec2 p){
  vec4 none=vec4(1.,.0,2.,.0);
  if(abs(p.y+10.)>3.93 || abs(p.x-3.3)>3.93)return none;
  bool left=p.x<3.3;
  float x=p.x-(left?.30:6.30);
  float z=p.y+(left?13.:7.);
  float a=abs(x), b=abs(z);
  float end=min(p.y+13.,(left?-7.:-7.20)-p.y);
  // Hold the water down to the last bed joint. Release it under the
  // jamb before the slot starts at x=4.786.
  float span=left?min(p.x-.48,2.275-p.x):min(p.x-4.30,4.74-p.x);
  float side=smoothstep(-.04,.025,end)*(1.-smoothstep(.60,.93,a));
  float crossWall=smoothstep(-.04,.025,span)*(1.-smoothstep(.60,.93,b));
  if(side+crossWall<=.0)return none;
  if(crossWall>side || (side==crossWall && b<a))return vec4(.0,1.,z,crossWall);
  return vec4(1.,.0,x,side);
}

Front waveFront(vec2 p, vec2 route, vec2 wall, float stage, vec4 coping) {
  Front f=Front(vec2(0.),vec2(0.),0.,0.,vec2(.0));
  if(abs(p.x-17.)>25. || abs(p.y+29.125)>37.125)return f;
  float r=abs(route.x), head=stage-route.y;
  bool bank=r>.58 && r<3. && head<.114 && p.y> -64.4 && p.y<6. && (p.y< -13. || p.y> -7.);
  gateFaces(f,p,stage);
  // The road can already be awash while the higher coping still turns
  // the waves back. At the face incident and return have equal phase
  // and opposite normal slopes. The drowned crown lets the crest pass.
  if(coping.w>.0){
    // The thinner headers remain exposed when the coping is dry.
    float cap=smoothstep(1.145,1.245,stage);
    float edge=abs(coping.z)-mix(.202,.25,cap);
    float reflected=1.-smoothstep(.0,.085,stage-vCrown);
    float band=smoothstep(-.18,-.018,edge)*(1.-smoothstep(.0,.67,edge));
    float gain=coping.w*band*reflected;
    // The right jamb stands proud of the long wall. The short return
    // on the left of the blade is buried between the stair and jamb.
    if(p.x>3.3)gain*=coping.y>.5?cap:1.-smoothstep(-.32,-.24,p.y+7.);
    // The two reflected slopes cancel at the inside mitre. Keep the
    // separate physical crown constraint at full weight there.
    if(p.x<1.24 && p.y< -12.06){
      vec2 d=p-vec2(.30,-13.);
      gain*=1.-smoothstep(.11,.22,min(d.x,d.y))*(1.-smoothstep(.0,.125,abs(d.x-d.y)));
    }
    vec2 normal=coping.xy;
    vec2 delta=normal*(sign(coping.z)*max(.0,edge));
    if(gain>.0)includeFace(f,delta,vec2(normal.x-normal.y,.0),gain);
  }
  // Each flight sits on a continuous stone pier. Use the road centre
  // at each face, not at the sample, so the reflected front stays fixed
  // on the masonry through the bend. The lower courses project farther.
  float landing=.0;
  if(p.x>2.5 && p.x<6.72 && abs(abs(p.y+10.)-3.)<1.23){
    bool first=p.y> -10.;
    float z=p.y+(first?7.:13.);
    float centre=first?(z>.0?1.46:1.82):(z>.0?3.37:3.88);
    float width=mix(.472-.018*stage,.473,smoothstep(1.26,1.33,stage));
    // Follow the exposed shoulder back to the seaward jamb.
    if(first && z>.0)width=mix(width,.295,smoothstep(4.13,4.26,p.x));
    float edge=abs(z)-width;
    float end=first?(z>.0?4.29:4.48):centre+2.62;
    float span=smoothstep(1.10,1.36,p.x-centre)*(1.-smoothstep(end,end+(first?.06:.20),p.x));
    landing=span*smoothstep(-.17,-.018,edge)*(1.-smoothstep(.0,.73,edge));
    if(landing>.0)includeFace(f,vec2(.0,sign(z)*max(.0,edge)),vec2(-1.,.0),landing);
  }
  if(!bank && f.sum==.0 && p.y> -57.5 && (p.y<1.6 || abs(p.x-3.3)>3.2))return f;
  vec4 rock=rockAt(p,stage);
  float w=min(1.,dot(rock.ba,rock.ba));
  float g=.0;
  if(w>.0001){
    // A direction can cancel between two stones. Bound its image to
    // the response reach before combining it with the stonework.
    f.gain=g=sqrt(w);
    f.sum=w;
    f.distanceToFace=rock.rg*w*inversesqrt(max(.0049,max(w,dot(rock.rg,rock.rg))));
    f.orientation=rock.ba*g;
    // The wetting slope turns toward the water side. Opposing normals
    // interfere at the centre of a slot where there is no solid face.
    float close=dot(rock.rg,rock.rg)/max(.05,w);
    f.lip=rock.rg*smoothstep(.2,.70,w)*(1.-smoothstep(.0016,.0324,close));
  }
  // The faced stone projects about 6 cm from the wharf foundation.
  float z=p.y+63.94;
  if(abs(z)<2.3 && p.x> -6. && p.x<32.){
    float face=smoothstep(-6.,-4.5,p.x)*(1.-smoothstep(30.5,32.,p.x));
    includeFace(f,vec2(.0,z),vec2(-1.,.0),face*(1.-smoothstep(.0,2.3,abs(z)))*(1.-g));
  }
  // Wake and contact travel over a drowned cap. The proud ashlar instead
  // returns them out to the channel. Leave the working sluice to its jet.
  if(bank){
    vec2 offset=(route.x-sign(route.x))*wall;
    float d2=dot(offset,offset);
    if(d2<3.24){
      float crown=1.-smoothstep(-.035,.114,head);
      float face=smoothstep(.58,.94,r)*(1.-smoothstep(.0,1.8,sqrt(d2)));
      float inner=smoothstep(-7.,-6.25,p.y)*(1.-smoothstep(5.,6.,p.y));
      float outer=smoothstep(-64.4,-63.9,p.y)*(1.-smoothstep(-13.9,-13.,p.y));
      vec2 axis=2.*wall.x*wall/max(.01,dot(wall,wall))-vec2(1.,.0);
      includeFace(f,offset,axis,crown*face*(inner+outer)*(1.-landing));
    }
  }
  if(f.sum>.0){
    float k=1./max(1.e-7,f.sum);
    f.distanceToFace*=k;
    f.orientation*=k;
    if(abs(p.y+10.)<4.24 && stage<1.245){
      float d2=dot(f.distanceToFace,f.distanceToFace);
      float turn=f.gain*(1.-smoothstep(1.145,1.245,stage));
      f.lip=f.distanceToFace*(turn*(1.-smoothstep(.0016,.0324,d2)));
    }
  }
  return f;
}

${wavePhase}

vec2 reflectSlope(vec2 n,vec2 a){
  return mat2(-a.x,-a.y,-a.y,a.x)*n;
}
`
