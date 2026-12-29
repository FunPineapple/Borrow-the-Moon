/** The same visibility test shades a beam in air and the wave it meets. */
const visibilityGLSL=/* glsl */`
  uniform highp sampler2D sweepDepth;
  uniform mat4 sweepMatrix;
  float blocker(vec2 uv,float d,float penumbra){
    float k=textureLod(sweepDepth,uv,0.).x;
    float hit=.43*66./(66.-k*65.57);
    return smoothstep(-penumbra,penumbra,hit-d);
  }
  float transmission(vec3 p,float bias) {
    vec4 q=sweepMatrix*vec4(p,1.);
    vec2 uv=.5+.5*q.xy/max(.04,q.w);
    vec2 pixel=1./vec2(textureSize(sweepDepth,0));
    float w=.024+.009*q.w;
    float d=q.w-bias*w;
    float clear=2.*blocker(uv,d,w);
    clear+=blocker(uv+pixel*vec2(.5,1.),d,w);
    clear+=blocker(uv-pixel*vec2(.5,1.),d,w);
    clear+=blocker(uv+pixel*vec2(1.,-.5),d,w);
    clear+=blocker(uv-pixel*vec2(1.,-.5),d,w);
    return clear*(1./6.);
  }
  float strength(float s) {
    return smoothstep(.29,.63,s)*(1.-smoothstep(31.,60.,s))/(1.+.00236*s*s);
  }
`

export const seaSignal=/* glsl */`
  ${visibilityGLSL}
  uniform vec4 signalAxis;
  uniform vec3 signalOrigin;
  vec3 skimmingLight(vec3 p,vec3 n,vec3 reflected,float micro,float depth){
    vec3 line=p-signalOrigin;
    float s=dot(line,signalAxis.xyz);
    if(s<.38||s>53.)return vec3(0.);
    vec3 q=line-s*signalAxis.xyz;
    float width=.163+.0184*s;
    float r=dot(q,q)/(width*width);
    if(r>10.)return vec3(0.);
    float cosine=clamp(-dot(signalAxis.xyz,n),0.,1.);
    float flicker=clamp(.51+3.6*(cosine+signalAxis.y)+.95*(micro-.5),.04,1.);
    float spec=pow(max(0.,-dot(reflected,signalAxis.xyz)),32.);
    float w=strength(s)*transmission(p,.29)*signalAxis.w;
    float froth=.14+.73*flicker+1.75*cosine;
    float spot=exp(-1.21*r)*(.13+.45*froth+1.65*spec);
    float volume=exp(-r*.41)*(.055+.17*flicker)*smoothstep(.01,.47,depth);
    return w*(vec3(1.,.587,.21)*spot+vec3(.54,.59,.38)*volume);
  }
`

/** Project the signal into real air, stone and water. Distances throughout
 * are metres. Bound a viewing ray to the narrow waist of the beam before
 * integrating, so sampling frequency follows its apparent size. */
export const shaftFragment=/* glsl */`
  uniform highp sampler2D visibleDepth;
  uniform mat4 eyePose;
  uniform vec4 viewLens;
  uniform vec3 lamp, axis;
  uniform vec2 heights;
  uniform float flux, clock;
  varying vec2 at;

  float seaAt(float z){
    return mix(heights.x,heights.y,smoothstep(-55.,-28.,z));
  }
  ${visibilityGLSL}
  float haze(vec3 p) {
    float sea=sin(dot(p,vec3(.401,.67,-.219))-clock*.225);
    float wind=sin(dot(p,vec3(-.77,.23,.33))+.74*sea+clock*.13);
    return 1.+.119*sea+(.093+.056*sea)*wind;
  }

  void main(){
    vec3 ray=mat3(eyePose)*vec3((2.*at-1.)*viewLens.xy,-1.);
    float z=texture2D(visibleDepth,at).r;
    vec3 arm=ray*(viewLens.z/((1.-z)+z*viewLens.w));
    vec3 eye=eyePose[3].xyz;
    float hit=length(arm);
    vec3 sight=arm/hit;
    vec3 q=eye-lamp;
    vec3 P=eye+arm;
    vec3 dx=dFdx(P),dy=dFdy(P);

    // The viewing ray is clipped both by the end of the visible scene
    // and by the lamp's forward half space. The shutter has no flat cap.
    float a=dot(q,axis), b=dot(sight,axis);
    float s=a+b*hit;
    if(max(a,s)<.27||min(a,s)>60.) discard;
    float c=max(.00001,1.-b*b);
    vec3 delta=q-a*axis, slope=sight-b*axis;
    float nearest=clamp(-dot(delta,slope)/c,0.,hit);
    float axial=clamp(a+nearest*b,.0,60.);
    float sigma=.138+.0145*axial;
    vec3 offset=delta+nearest*slope;
    float radial=dot(offset,offset);
    if(radial>sigma*sigma*10.4) discard;

    // Contact with the first visible surface. The water sample is the
    // displaced point from the same frame, so the footprint wavers with
    // each crest and follows the slope where water gives way to sand.
    vec3 light=vec3(0.);
    vec3 endOffset=delta+hit*slope;
    float w=.151+.0172*max(0.,s);
    float spot=dot(endOffset,endOffset)/(w*w);
    if(spot<8. && s>.3 && s<60.) {
      float wet=1.-smoothstep(.054,.147,abs(P.y-seaAt(P.z)));
      vec3 face=normalize(cross(dx,dy)+vec3(.0,1.e-10,.0));
      float toward=max(0.,-dot(face,axis));
      // Light only grazes the sides of the blocks. Leave a little
      // bounced light there and keep their broad reflection matte.
      float rough=max(0.,dot(reflect(axis,face),-sight));
      rough*=rough;
      float dry=.14+.36*sqrt(toward)+toward*(.86+.13*rough*rough);
      float source=strength(s)*transmission(P,.89)*mix(dry,.032,wet);
      light+=vec3(1.,.74,.36)*source*(.94*exp(-spot)+.27*exp(-.45*spot));
    }

    // Integrate a Gaussian core and a much fainter wide skirt. Limit
    // the optical path when the camera sights along the barrel.
    float side=sqrt(c);
    float reach=2.53*sigma/max(.023,side);
    float lo=max(0.,nearest-reach),hi=min(hit,nearest+reach);
    if(abs(b)>.0001){
      float first=(.29-a)/b, last=(60.-a)/b;
      lo=max(lo,min(first,last));
      hi=min(hi,max(first,last));
    }
    float stepLen=max(0.,hi-lo)/float(SAMPLES);
    vec2 scatter=vec2(0.);
    if(stepLen>0.){
      for(int j=0;j<SAMPLES;j++){
        float t=lo+(float(j)+.5)*stepLen;
        vec3 p=eye+sight*t;
        float span=a+b*t;
        float invWidth=1./(.138+.0145*span);
        vec3 lateral=delta+t*slope;
        float r2=dot(lateral,lateral)*invWidth*invWidth;
        float height=p.y-seaAt(p.z);
        float air=smoothstep(-.072,.071,height);
        float power=air*strength(span)*transmission(p,0.)*haze(p);
        // Near the lens part of the flux is concentrated in the small
        // cross-section. This contribution falls with inverse area.
        float path=stepLen*invWidth*(.90+.09*invWidth);
        // Coarse spray settles closer to the sea than fine suspended
        // mist. Fold their height profiles into the same two Gaussians.
        scatter+=power*path*exp(-r2*vec2(1.33,.65)-max(0.,height)*vec2(.15,.044));
      }
    }
    // The cosine between incoming light and the path to the eye is
    // -b. Coarse droplets scatter more toward a viewer facing the lamp.
    float phase=inversesqrt(1.1225+.70*b);
    float spray=.45+.55*phase*phase*phase;
    vec3 strand=vec3(.355,.261,.133)*scatter.x*spray+vec3(.052,.031,.016)*scatter.y;
    light+=.90*(1.-exp(-strand));
    gl_FragColor=vec4(1.-exp(-light*1.32*flux),1.);
  }
`
