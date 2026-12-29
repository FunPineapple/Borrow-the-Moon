import { Vector3, Vector4 } from 'three'
import type { Story } from '../api'
import { roadX, roadY } from '../layout'

export const pilotSites=[-46.06,-48.28,-50.48].map(z=>new Vector3(roadX(z)-1.32,roadY(z)+.986,z))
type Pilots={lights:Vector4[],water:Vector3}
const sources=new WeakMap<Story,Pilots>()

/** The lenses, their surroundings and the wet street all sample the same
 * three sources. Each lamp is shuttered until the line trips its latch. */
export function pilotState(story?:Story){
  let state=story && sources.get(story)
  if(!state){
    const lights=pilotSites.map(p=>story?new Vector4(p.x,p.y,p.z,0):new Vector4(0,0,0,-1))
    state={lights,water:new Vector3(8,8,8)}
    if(story)sources.set(story,state)
  }
  return state
}

export function pilotLights(story?:Story){
  return pilotState(story).lights
}

// Use the flagstone's reflected view vector, local roughness, moving
// shadows and depth cutoff instead of another strip above the ground.
export const pilotSweep=/* glsl */ `
if (p.z< -42.6 && p.z> -53.8 && uPilot[0].w>=0.) {
  for(int i=0;i<3;i++){
    vec3 toGlass=uPilot[i].xyz-p;
    float r2=dot(toGlass.xz,toGlass.xz);
    if(r2<9. && toGlass.y>.08) {
      float contact=smoothstep(.009,.069,r2);
      occlusion*=.38+.62*contact;
      float energy=uPilot[i].w*(1.-covered)*contact*(1.-smoothstep(2.4,9.,r2));
      if(energy>.001){
        vec3 aim=normalize(toGlass);
        // A short segment to each light crosses the coat or Pip's back
        // before the glint can reach the camera. The coat lifts on stairs.
        vec3 coat=uKeeper-p;
        float stride=clamp(dot(coat.xz,toGlass.xz)/r2,0.,1.);
        coat-=toGlass*stride;
        coat.y=max(0.,coat.y);
        vec3 back=.25*(uPawPad[0]+uPawPad[1]+uPawPad[2]+uPawPad[3]);
        vec3 shag=back+vec3(0.,.205,0.)-p;
        shag-=toGlass*clamp(dot(shag,toGlass)/dot(toGlass,toGlass),0.,1.);
        float coatLight=smoothstep(.013,.092,dot(coat,coat));
        float furLight=smoothstep(.009,.037,dot(shag,shag));
        energy*=.13+.87*min(coatLight,furLight);
        float crossRay=reflected.x*aim.z-reflected.z*aim.x;
        float shine=pow(max(0.,dot(reflected,aim)),74.);
        float streak=exp(-86.*crossRay*crossRay-4.*abs(aim.y-reflected.y))*max(0.,dot(aim.xz,reflected.xz));
        float bounce=.081*max(0.,dot(n,aim))*(.06+.94*openSky);
        float strength=energy/(.52+.7*dot(toGlass,toGlass));
        outgoingLight+=vec3(1.,.409,.095)*strength*(bounce+paint*(shine*1.9+streak*.67));
      }
    }
  }
}
`
