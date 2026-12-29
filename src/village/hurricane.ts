import { ShaderChunk } from 'three'
import { lampGLSL } from './hallLamp'

// Trace from the receiving surface to the wick. Flatten the vertical
// axis for a tall caster, and widen the edge as it nears the glass.
export const shelter=/* glsl */ `
float wickShade(vec3 ray,vec3 offset,float ratio,float radius) {
  ray.y*=ratio;
  offset.y*=ratio;
  float t=clamp(dot(ray,offset)/max(.001,dot(ray,ray)),0.,1.);
  vec3 miss=offset-t*ray;
  float soft=.027+.09*t;
  return 1.-smoothstep(radius-soft,radius+soft,length(miss));
}
`

// Test the solid face independently of the grain in the wall atlas.
export const moonFacing=/* glsl */ `
  #if UNROLLED_LOOP_INDEX == 0
    // Deep mortar can tip a sampled normal all the way towards the moon
    // on a wall whose solid face is in shade. Test that face before
    // allowing the relief to catch the light. Horizontal lips stay lit.
    if(surfaceID==0. && upright>.92){
      float incidence=dot(nonPerturbedNormal,directLight.direction);
      directLight.color*=smoothstep(-.04,.18,incidence);
    }
  #endif
  `

// The one point source already lights the stone. Keep the relief on
// vertical walls out of the reflection and let the boots cut the rays.
export const path=ShaderChunk.lights_fragment_begin.replace(
  'getPointLightInfo( pointLight, geometryPosition, directLight );',
  `$&
  if(landingFoot[0].y>0. && landingFoot[0].z< -69.9 && directLight.visible &&
     surfaceID!=3. && upright<1. && (tideSteps>0. || abs(quayPosition.y-4.062)<.02)){
    vec3 oilRay=(pointLight.position-geometryPosition)*mat3(viewMatrix);
    float gain=(1.-upright)*(1.-smoothstep(-71.72,-70.85,oilRay.z+quayPosition.z));
    // The lower rim of the hurricane lantern shields the stone directly below it.
    float elevation=oilRay.y*oilRay.y/max(.001,dot(oilRay,oilRay));
    float base=1.-.24*smoothstep(.18,.62,elevation);
    // Each lifting boot carries the shadow of its calf. The midpoint
    // of all four paws follows Pip's body through a turn.
    vec3 a=landingFoot[0]-quayPosition,b=landingFoot[2]-quayPosition;
    vec3 calf=vec3(0.,.236,0.);
    float shade=max(wickShade(oilRay,a+calf,.34,.093),wickShade(oilRay,b+calf,.34,.093));
    shade=max(shade,wickShade(oilRay,.5*(a+b)+vec3(0.,.653,0.),.43,.213));
    vec3 pip=.25*(landingFoot[4]+landingFoot[5]+landingFoot[6]+landingFoot[7]);
    shade=max(shade,wickShade(oilRay,pip+vec3(0.,.195,0.)-quayPosition,.81,.143));
    directLight.color*=mix(1.,base*(1.-.87*shade),gain);
    // The dry flags above the flight have a softer, broader reflection.
    vec3 H=normalize(geometryViewDir+directLight.direction);
    float q=clamp(dot(normal,H),0.,1.);
    float facing=max(0.,dot(normal,directLight.direction));
    float lobe=q*q;
    lobe*=lobe; lobe*=lobe; lobe*=lobe;
    float strength=.086*(1.-tideSteps)*clamp(.88+.97*dust+.67*fine,.44,1.3);
    totalEmissiveRadiance+=gain*directLight.color*strength*lobe*facing;
  }`).replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  '$&'+moonFacing)

// Kitchen rays share the same latch and lamp as the visitors' coats.
// Trace from the flags in the doorway frame, behind the watcher's heel.
export const threshold=/* glsl */ `
  float visitorZ=min(landingFoot[4].z,min(landingFoot[0].z,landingFoot[2].z));
  if(landingFoot[0].y>0. && visitorZ< -72. && orient>0.) {
    vec3 lamp=${lampGLSL}-house;
    vec3 paws=.25*(landingFoot[4]+landingFoot[5]+landingFoot[6]+landingFoot[7]);
    vec3 heels=.5*(landingFoot[0]+landingFoot[2]);
    vec3 dog=mat3(intoKitchen)*(paws-world)+vec3(0.,.228,0.);
    vec3 coat=mat3(intoKitchen)*(heels-world)+vec3(0.,.758,0.);
    float shade=max(wickShade(lamp,dog,.83,.169),wickShade(lamp,coat,.43,.24));
    pool*=1.-.84*shade;
  }
`
