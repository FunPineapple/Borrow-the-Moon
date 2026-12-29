import { MathUtils, Vector4, type InstancedMesh } from 'three'

/** One set per house. Positions follow the same door frame as the plaster,
 * with +z toward the quay. The two rooms share the same moving occupant. */
export function sashActor(){
  return {
    sashBody:{value:new Vector4(0,0,0,0)},
    sashHead:{value:new Vector4(0,0,0,0)},
    sashElbow:{value:new Vector4(0,0,0,0)},
    sashPalm:{value:new Vector4(0,0,0,0)},
    sashFlame:{value:new Vector4(0,0,0,0)},
  }
}
export type SashActor=ReturnType<typeof sashActor>

export function leaveSash(actor:SashActor){
  actor.sashBody.value.w=actor.sashHead.value.w=actor.sashFlame.value.w=0
}

function joint(p:Vector4,figure:InstancedMesh,i:number,y:number,w:number){
  const m=figure.instanceMatrix.array,k=16*i+12
  p.set(m[k]-1.4762,m[k+1]+y,m[k+2],w)
}

/** Sample only the slots used by this pose. The first offered lamp hangs
 * from the greeting hand. The return call adds a second sleeve and hand
 * before the bail, so in both cases the flame is the penultimate slot. */
export function atSash(actor:SashActor,figure:InstancedMesh,lower:boolean,brightness:number){
  const y=lower?1.21:3.2, id=lower?4:6
  const head=actor.sashHead.value,fire=actor.sashFlame.value
  joint(actor.sashBody.value,figure,0,y,id)
  joint(head,figure,4,y,1)
  // As she crosses the return, the jamb conceals the last part of the
  // shoulder. Fade the cast shadow through that interval on either trip.
  const x=head.x+1.4762
  head.w=1-MathUtils.smoothstep(Math.abs(x+.031),.47,.631)
  joint(actor.sashElbow.value,figure,11,y,0)
  joint(actor.sashPalm.value,figure,12,y,0)
  if(figure.count>=22)joint(fire,figure,figure.count-2,y,brightness*head.w)
  else fire.w=0
}

export const sashActorGLSL=/* glsl */ `
  uniform vec4 sashBody,sashHead,sashElbow,sashPalm,sashFlame;

  // Closest point on the finite segment to the light. The projected
  // source radius grows with the distance from the receiving surface.
  float sashBlock(vec3 ray,vec3 delta,float r,float source){
    float t=clamp(dot(delta,ray)/max(.000001,dot(ray,ray)),0.,1.);
    vec3 d=delta-ray*t;
    float width=.008+source*t;
    float lo=max(0.,r-width),hi=r+width;
    return smoothstep(lo*lo,hi*hi,dot(d,d));
  }

  float sashClear(vec3 p,vec3 lamp,float source){
    vec3 ray=lamp-p;
    vec3 torso=vec3(1.,.49,1.48);
    float body=sashBlock(ray*torso,(sashBody.xyz+vec3(0.,.045,0.)-p)*torso,.186,source);
    float head=sashBlock(ray,sashHead.xyz+vec3(-.009,.014,0.)-p,.113,source);
    // On the forearm, find the nearest point to the ray in projection.
    // The subsequent segment clamp keeps the shadow on the lamp side
    // of the reveal even when the watcher leans across a return.
    vec3 a=sashElbow.xyz-p,b=sashPalm.xyz-sashElbow.xyz;
    vec3 edge=b-ray*(dot(b,ray)/max(.000001,dot(ray,ray)));
    float u=clamp(-dot(a,edge)/max(.000001,dot(edge,edge)),0.,1.);
    float sleeve=sashBlock(ray,a+u*b,.051,source);
    float hand=sashBlock(ray,sashPalm.xyz-p,.062,source);
    return mix(1.,min(min(body,head),min(sleeve,hand)),sashHead.w);
  }

  float actorShade(vec3 p,vec3 lamp,float id){
    if(abs(id-sashBody.w)>.25 || sashHead.w<=0.)return 1.;
    return sashClear(p,lamp,.063);
  }

  vec3 actorOil(vec3 p,vec3 facing,float id){
    if(abs(id-sashBody.w)>.25 || sashFlame.w<=0.)return vec3(0.);
    vec3 ray=(sashFlame.xyz-p)*vec3(.90,.86,.88);
    float d2=dot(ray,ray);
    float direct=max(0.,dot(facing,ray)*inversesqrt(max(.0001,d2)));
    float energy=.056*sashFlame.w*(.084+.916*direct)/(.048+d2);
    return vec3(1.,.43,.14)*energy*sashClear(p,sashFlame.xyz,.028);
  }
`
