// Use the ungraded light from one prior exposure. The current contact
// taps already cover the center and the four cardinal neighbors. No color
// history or filtered result is stored, so a moving tint stays current.
export const lightHistoryGLSL = /* glsl */ `
  uniform bool historyReady;
  uniform sampler2D historyMap;
  uniform mat4 historyDelta;
  vec3 settleLight(vec3 c, vec4 support, float z, float center){
    float detail=abs(support.x-support.w);
    if (support.y==0. || detail<.006) return c;
    // Keep both sides of a fine silver glint. A warm lamp can still
    // benefit from a steadier edge as it moves against the quay.
    float glint=smoothstep(.50,.775,support.z)*(1.-smoothstep(.11,.33,c.r-c.b));
    if (glint>=1.) return c;
    // Add the off-plane term before the perspective divide. At rest the
    // displacement vanishes, even for weakly resolved distant surfaces.
    vec3 deltaUV=farDelta+(z-1.)*historyDelta[2].xyw;
    float prevW=1.+deltaUV.z;
    if (prevW<=0.) return c;
    vec2 shift=(deltaUV.xy-vUv*deltaUV.z)/prevW;
    vec2 q=vUv+shift;
    vec2 travel=shift/texel;
    float speed=max(abs(travel.x),abs(travel.y));
    if (speed>=18. || any(lessThan(min(q,1.-q),texel))) return c;

    // Reject every footprint touching an unresolved edge or sky.
    vec2 pos=gl_FragCoord.xy-.5+travel;
    ivec2 at=ivec2(pos);
    vec4 old=vec4(texelFetch(historyMap,at,0).g,
                  texelFetch(historyMap,at+ivec2(1,0),0).g,
                  texelFetch(historyMap,at+ivec2(0,1),0).g,
                  texelFetch(historyMap,at+ivec2(1,1),0).g);
    if (any(equal(old,vec4(0.)))) return c;
    vec2 w=fract(pos);
    vec2 row=mix(old.xz,old.yw,w.x);
    float prior=mix(row.x,row.y,w.y);
    float error=abs(prior-support.x);
    if (error<.004 || error>=.29) return c;
    float weight=.41*(1.-glint)*smoothstep(.006,.046,detail)
      *(1.-smoothstep(.10,.29,error))*(1.-smoothstep(6.,18.,speed))
      *smoothstep(2.5,10.,center);
    // Above the sRGB knee, scaling c+.055 scales all linear components
    // together. At the toe use the tangent of that gain, keeping black.
    float stepY=weight*(clamp(prior,support.y,support.z)-support.x);
    float delta=clamp(stepY/(support.x+.055),-.112,.126);
    float peak=max(c.r,max(c.g,c.b));
    delta=min(delta,(1.-peak)/(peak+.055));
    return c+delta*min(c+.055,2.4*c);
  }
`
