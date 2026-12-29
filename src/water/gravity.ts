import { Vector3, Vector4, MathUtils, Matrix4, type Texture } from 'three'
import { STEP, type Sim } from '../api'
import { bed, BOATS, COURT } from '../layout'
import { hullProjection } from '../boats/footprint'
import { hullMotion } from '../boats/motion'

export interface GravityUniforms {
  surgeUp:{value:Vector4}
  surgeDown:{value:Vector4}
  surgeLead:{value:Vector4}
  surgeTail:{value:Vector4}
  surgeCross:{value:Vector4}
  uRide:{value:Vector3[]}
  floorMap:{value:Texture}
  bounds:{value:Vector4}
  uHullFrame:{value:Matrix4[]}
}

export function coupleGravity(sim:Sim,frames:Matrix4[]){
  const motion=makeGravity(sim,frames)
  hullMotion.set(sim,motion)
  return motion
}
export function releaseGravity(sim:Sim){hullMotion.delete(sim)}

const {smoothstep,lerp}=MathUtils
const {sin,cos,max}=Math
function mode(phase:Vector4,q:number,u:number,d:number){
  return (u*phase.x-d*phase.z)*sin(q)-(u*phase.y+d*phase.w)*cos(q)
}

// Follow each reach after the hydraulic solve. Keep both trains on a
// reversal, with the old one ringing down as the new one gathers speed.
export function makeGravity(sim:Sim,frames?:Matrix4[]) {
  const level=new Vector4(), before=new Vector4()
  const up=new Vector4(), down=new Vector4()
  const oldUp=new Vector4(), oldDown=new Vector4()
  const rise=new Vector4(), fall=new Vector4()
  const distanceUp=new Vector3(),distanceDown=new Vector3()
  const lead=new Vector4(), tail=new Vector4(), cross=new Vector4()
  const rides=[new Vector3(),new Vector3(),new Vector3()]
  const passenger=new Matrix4()
  let drawn=-1
  function sample(){
    level.set(sim.sample(-9,-55).surface,sim.sample(-9,-28).surface,sim.sea,sim.court)
  }
  function reset(){
    drawn=-1
    sample()
    up.set(0,0,0,0);down.copy(up)
    oldUp.copy(up);oldDown.copy(up)
    rise.copy(up);fall.copy(up);lead.copy(up);tail.copy(up);cross.copy(up)
    distanceUp.set(0,0,0);distanceDown.set(0,0,0)
    for(const ride of rides)ride.set(0,0,0)
    passenger.identity()
  }
  function update(dt:number,reduced=false){
    if(!(dt>0) || !Number.isFinite(dt))return
    drawn=-1
    before.copy(level)
    sample()
    oldUp.copy(up);oldDown.copy(down)
    const attack=-Math.expm1(-dt/.29), release=-Math.expm1(-dt/1.14)
    const retain=Math.exp(-dt/1.68)
    for(let i=0;i<3;i++){
      const rate=(level.getComponent(i)-before.getComponent(i))/dt
      // The harbor-wide transfer limit is .434 metres/second.
      const speed=Math.min(1,max(0,(Math.abs(rate)-.008)/.426))*(reduced?.36:1)
      // A short nudge can briefly hit the full flow limit. Let the
      // travelled column accumulate before it can launch a large crest.
      const plus=retain*distanceUp.getComponent(i)+dt*max(0,rate)
      const minus=retain*distanceDown.getComponent(i)+dt*max(0,-rate)
      distanceUp.setComponent(i,plus);distanceDown.setComponent(i,minus)
      const drive=speed*(.27+.73*smoothstep(rate>0?plus:minus,.068,.45))
      const a=rate>0?drive:0,b=rate<0?drive:0
      const u=up.getComponent(i),d=down.getComponent(i)
      const f=u+(a-u)*(a>u?attack:release)
      const e=d+(b-d)*(b>d?attack:release)
      up.setComponent(i,!a && f<.001?0:f)
      down.setComponent(i,!b && e<.001?0:e)
    }
    up.w=up.x+up.y+up.z>0?up.w+dt:0
    down.w=down.x+down.y+down.z>0?down.w+dt:0
  }
  function render(alpha:number){
    // Boats are posed first. Water then reads the same phase.
    if(drawn===alpha)return
    drawn=alpha
    rise.lerpVectors(oldUp,up,alpha)
    fall.lerpVectors(oldDown,down,alpha)
    // Rotate each pair on the CPU once. At rest the water shader can
    // skip the complete train, including all spatial phase evaluation.
    const a=up.w?rise.w:oldUp.w+alpha*STEP
    const b=down.w?fall.w:oldDown.w+alpha*STEP
    rise.w=rise.x+rise.y+rise.z+fall.x+fall.y+fall.z>0?1:0
    if(rise.w){
      lead.set(cos(2.22*a),sin(2.22*a),cos(2.22*b),sin(2.22*b))
      tail.set(cos(2.71*a),sin(2.71*a),cos(2.71*b),sin(2.71*b))
      cross.set(cos(2.96*a),sin(2.96*a),cos(2.96*b),sin(2.96*b))
    }else{
      lead.set(0,0,0,0);tail.copy(lead);cross.copy(lead)
    }
  }
  // Sample the same open-water modes as the shader at the support
  // stations. The cradle fit handles depth and contact with the bed.
  function wave(x:number,z:number){
    if(!rise.w)return 0
    const m=smoothstep(z,-55,-28),n=smoothstep(z,-28,-7)
    const u=lerp(lerp(rise.x,rise.y,m),rise.z,n)
    const d=lerp(lerp(fall.x,fall.y,m),fall.z,n)
    const bend=sin(x*.26-z*.095), arc=sin(x*.105+z*.251)
    const h=.156*mode(lead,.22*x+.594*z+.83*bend+.43*arc,u,d)
           +.078*mode(tail,-.33*x+.78*z+1.3-.68*bend+.34*arc,u,d)
           +.043*mode(cross,.55*x+.755*z+2.55+.52*arc,u,d)
    const gate=max(COURT.left-x,x-COURT.right,COURT.far-z,z-COURT.near)
    const sum=u+d, join=max(0,.21-Math.abs(1-sum))
    return h*smoothstep(gate,.32,1.68)/(max(1,sum)+join*join/.84)
  }
  // The skiff's guide and cork sit between its support plane and the
  // undisturbed water. Match the fitted surface along the suspended line.
  const local=new Vector3()
  function towHeight(x:number,z:number){
    if(!frames || !rise.w)return 0
    const d=lerp(level.y,level.z,smoothstep(z,-28,-7))-bed(x,z)
    if(d<=.014)return 0
    local.set(x,0,z).applyMatrix4(frames[2])
    const span=BOATS[2].length,t=MathUtils.clamp(2*local.z/span,-1,1)
    const beam=.186*span*(1-t*t*(t<0?.49:.67+.305*t*t))
    const reach=Math.hypot(max(0,Math.abs(local.x)-beam),max(0,Math.abs(local.z)-.5*span))
    const fit=rides[2].y+local.x*rides[2].x+local.z*rides[2].z
    return lerp(fit*smoothstep(d,.014,.16),wave(x,z)*smoothstep(d,.014,.79),
                .10+.90*smoothstep(reach,.12,1.70))
  }
  reset()
  return {rise,fall,lead,tail,cross,level,rides,passenger,wave,towHeight,reset,update,render}
}

export const gravityWave=/* glsl */`
${hullProjection}
uniform vec4 surgeUp, surgeDown, surgeLead, surgeTail, surgeCross;
uniform vec3 uRide[3];

// Project the independent flood and ebb onto the sine/cosine basis.
// The returning current reverses travel and leads with a depression.
vec2 tidePair(vec2 power, vec4 phase){
  return power.x*vec2(phase.x,-phase.y)-power.y*phase.zw;
}

// The three trains refract across the channels at different angles.
// The analytic derivative carries the same slopes into the reflections.
vec3 freeWave(vec2 p,vec2 power){
  vec2 b=vec2(.26,-.095),a=vec2(.105,.251);
  vec2 curve=vec2(dot(p,b),dot(p,a));
  vec2 shape=sin(curve);
  vec2 k=vec2(.22,.594),l=vec2(-.33,.78),m=vec2(.55,.755);
  vec3 q=vec3(dot(p,k),dot(p,l)+1.3,dot(p,m)+2.55)
        +vec3(.83,-.68,.0)*shape.x+vec3(.43,.34,.52)*shape.y;
  vec2 one=tidePair(power,surgeLead)*.156;
  vec2 two=tidePair(power,surgeTail)*.078;
  vec2 three=tidePair(power,surgeCross)*.043;
  vec3 s=sin(q),c=cos(q);
  float h=dot(one,vec2(s.x,c.x))+dot(two,vec2(s.y,c.y))+dot(three,vec2(s.z,c.z));
  vec2 cr=cos(curve);
  b*=cr.x;a*=cr.y;
  vec2 slope=(k+.83*b+.43*a)*dot(one,vec2(c.x,-s.x))+
             (l-.68*b+.34*a)*dot(two,vec2(c.y,-s.y))+
             (m+.52*a)*dot(three,vec2(c.z,-s.z));
  return vec3(-slope,h);
}

vec3 gravityAt(vec2 p,float d,vec2 offset,vec2 axis,float echo) {
  if(surgeUp.w==.0 || d<=.014 || p.y< -74. || p.y>10. || abs(p.x)>68.)return vec3(0.);
  vec2 gap=max(bounds.xz-p,p-bounds.yw);
  float gate=smoothstep(.32,1.68,max(gap.x,gap.y));
  if(gate==.0)return vec3(0.);
  float mid=smoothstep(-55.,-28.,p.y),near=smoothstep(-28.,-7.,p.y);
  vec2 power=mix(mix(vec2(surgeUp.x,surgeDown.x),vec2(surgeUp.y,surgeDown.y),mid),
                 vec2(surgeUp.z,surgeDown.z),near);
  float total=power.x+power.y;
  float join=max(.0,.21-abs(1.-total));
  power/=max(1.,total)+join*join/.84;
  vec3 wave=freeWave(p,power);
  if(echo>.0){
    vec3 reply=freeWave(p-2.*offset,power);
    reply.xy=mat2(-axis.x,-axis.y,-axis.y,axis.x)*reply.xy;
    wave=mix(wave,reply,.5*echo);
  }
  // Preserve short-wave contact in the last centimetres of water and
  // fade the long modes before the distant, sparsely sampled mesh.
  float extent=gate*smoothstep(-74.,-65.,p.y)*(1.-smoothstep(6.,10.,p.y))
             *(1.-smoothstep(23.,51.,abs(p.x)));
  float lift=wave.z*extent;
  wave*=extent*smoothstep(.014,.79,d);
  if(d<.79){
    // The long crest loses height uphill. For n = -grad(height) the
    // depth ramp adds lift * ramp'(depth) * grad(bed). Difference the
    // 30 cm survey, so a stone or a coarse triangle cannot set the tilt.
    vec2 uv=(p+vec2(14.,74.))/vec2(48.,84.);
    vec2 grade=vec2(
      textureLodOffset(floorMap,uv,2.,ivec2(1,0)).r-textureLodOffset(floorMap,uv,2.,ivec2(-1,0)).r,
      textureLodOffset(floorMap,uv,2.,ivec2(0,1)).r-textureLodOffset(floorMap,uv,2.,ivec2(0,-1)).r);
    float u=(d-.014)/.776;
    vec2 tilt=grade*(5./.60)*(lift*(6./.776)*u*(1.-u));
    // Limit the contribution where the survey crosses a vertical wall.
    wave.xy+=tilt*inversesqrt(1.+100.*dot(tilt,tilt));
  }
  if(p.y> -34. && p.y<.0 && abs(p.x)<14.){
    int i=berthAt(p.y);
    mat4 frame=uHullFrame[i];
    vec3 x=(frame*vec4(p.x,.0,p.y,1.)).xyz;
    float span=boatLength(i);
    vec2 delta=abs(x.xz)-vec2(hullSection(x.z,span).y,.5*span);
    float reach=length(max(vec2(.0),delta));
    if(reach<1.7){
      // The boat follows the pressure across all its supports. At the
      // waterline match the resulting plane and turn back to free swell.
      vec3 tilt=uRide[i];
      vec2 slope=vec2(dot(frame[0].xz,tilt.xz),dot(frame[2].xz,tilt.xz));
      vec3 riding=vec3(-slope,tilt.y+dot(x.xz,tilt.xz))*smoothstep(.014,.16,d);
      wave=mix(riding,wave,.10+.90*smoothstep(.12,1.70,reach));
    }
  }
  return wave;
}

vec3 gravityAt(vec2 p,float d) {
  return gravityAt(p,d,vec2(0.),vec2(0.),.0);
}
`
