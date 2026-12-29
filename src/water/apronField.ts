// Shared by the water and the dressed stones. One control volume spans
// the gutter to gutter width. Taper the boundary head inside each curb.
export const apronField=/*glsl*/`
uniform highp sampler2D uApron;
uniform vec2 uApronHeads;
uniform float uApronWeight, uApronAgeWeight;
vec4 apronSample(vec2 p,float dx,float activeWeight,out float span){
  span=.0;
  if(activeWeight<=.0 || p.y<= -6.6875 || p.y>= -2.3125 || abs(dx)>=1.725)
    return vec4(.85,.0,.0,1./21.);
  float width=2.65+.8*smoothstep(-7.,-1.,p.y);
  float inset=.5*width-abs(dx);
  if(inset<=.045)return vec4(.85,.0,.0,1./21.);
  span=smoothstep(.045,.235,inset)*smoothstep(-6.6875,-6.375,p.y)
      *(1.-smoothstep(-3.125,-2.3125,p.y));
  vec2 uv=vec2(.5+dx/(width-.53),(p.y+6.6875)/4.375);
  vec4 sampleValue=textureLod(uApron,uv,.0);
  // Heights are relative to the metre mark for submillimetre precision.
  sampleValue.r+=1.;
  // The fast sheet crosses the top before it falls onto the inner
  // stones. On the ebb a trapped pool can spill in the other direction.
  if(inset<.35){
    float outside=dx<.0?uApronHeads.x:uApronHeads.y;
    float over=smoothstep(-.009,.009,outside-sampleValue.r);
    float edge=mix(.048,.244,over);
    float joined=smoothstep(edge,edge+.079,inset);
    sampleValue.r=mix(outside,sampleValue.r,joined);
  }
  return sampleValue;
}
vec4 apronAt(vec2 p,float dx,out float weight){
  vec4 field=apronSample(p,dx,uApronWeight,weight);
  weight*=uApronWeight;
  return field;
}
vec4 apronHistory(vec2 p,float dx,out float weight,out float memory){
  float span;
  vec4 field=apronSample(p,dx,max(uApronWeight,uApronAgeWeight),span);
  weight=span*uApronWeight;
  memory=span*uApronAgeWeight;
  field.a=clamp(6./max(field.a,1./21.)-6.,.0,120.);
  return field;
}
`
