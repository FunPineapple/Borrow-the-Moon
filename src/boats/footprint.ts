import { Matrix4, Vector4, type Scene } from 'three'
import { BOATS } from '../layout'

// The shelf is assembled before the boats. Share the horizontal footprint
// by reference so the sand sees the interpolated hull on this render, even
// though its own water uniforms are updated first.
const footprints = new WeakMap<Scene, Vector4>()
export function skiffFootprint(scene: Scene) {
  let pose = footprints.get(scene)
  if (!pose) {
    const berth = BOATS[2]
    pose = new Vector4(berth.x, berth.z, Math.sin(berth.yaw), Math.cos(berth.yaw))
    footprints.set(scene, pose)
  }
  return pose
}

/** Inverse rigid poses of the visible boats. Shared with the flats so a
 * settling keel, its wet reflection and the hull all interpolate together. */
const frames = new WeakMap<Scene, Matrix4[]>()
export function hullFrames(scene: Scene) {
  let matrices = frames.get(scene)
  if (!matrices) {
    matrices = BOATS.map(b => new Matrix4().makeRotationY(b.yaw).setPosition(b.x, 0, b.z).invert())
    frames.set(scene, matrices)
  }
  return matrices
}

/** Shared GLSL for the thin film on the shelf and the open sea. The three
 * berths are far enough apart to test one local hull per surface fragment.
 * In local metres, x points to starboard and positive z to the stem. */
export const hullProjection = /* glsl */ `
uniform mat4 uHullFrame[3];

int berthAt(float z) {return z < -21.6 ? 2 : z < -11.4 ? 1 : 0;}
float boatLength(int i) {
  return i==0 ? ${BOATS[0].length.toFixed(2)} : i==1 ? ${BOATS[1].length.toFixed(2)} : ${BOATS[2].length.toFixed(2)};
}

// The same rocker and station taper as the rib sections in boats/hulls.ts.
// Return the station, half-beam, keel and sheer in metres.
vec4 hullSection(float z, float len) {
  float t=clamp(2.*z/len,-1.,1.), t2=t*t;
  float halfBeam=.186*len*(1.-t2*(t<0.?.49:.67+.305*t2));
  float keel=-.318+.075*t2+(t<0.?-.048*t*t2:.245*t2*t2*t2);
  float sheer=.409+.191*t2+.067*t;
  return vec4(t,halfBeam,keel*len/4.15,sheer*len/4.15);
}

// Intersect a reflected ray with a soft proxy around the hull. The hit
// distance corrects parallax. The mirror supplies the actual planked image.
vec2 hullRay(vec3 p, vec3 direction, float len) {
  vec3 inv=vec3(1.21,2.05,.453)*(4.15/len);
  vec3 q=(p-vec3(0.,.082,-.12))*inv;
  vec3 axis=direction*inv;
  float a=dot(axis,axis), b=dot(axis,q);
  float side=max(.0,dot(q,q)-b*b/a);
  float hit=max(.0,(-b-sqrt(max(.0,a*(1.-side))))/a);
  float weight=(1.-smoothstep(.7,1.47,side))*smoothstep(-.15,.18,-b);
  return vec2(hit,weight);
}
`

/** Only the exposed shelf looks into the sea mirror from a higher plane.
 * Identify a reflected boat in the actual depth texel, even when the
 * displaced image has crossed the boundary between two berths. */
export const shelfHull = /* glsl */ `
uniform mat4 uFlatWorld;
float paintedHull(vec3 world) {
  if (world.z> -3. || world.z< -30. || world.x< -7. || world.x>8.) return 0.;
  int boat=berthAt(world.z);
  vec3 p=(uHullFrame[boat]*vec4(world,1.)).xyz;
  float span=boatLength(boat);
  vec4 rib=hullSection(p.z,span);
  float edge=max(abs(p.z)-.5*span,abs(p.x)-rib.y);
  edge=max(edge,max(rib.z-p.y,p.y-rib.w));
  return 1.-smoothstep(.069,.17,edge);
}
`
