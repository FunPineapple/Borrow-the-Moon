import { Color, type Matrix4, Vector3 } from 'three'
import { atPins, hallLamp, lampDepth, lampGLSL, leftStop, pinZ, rightStop, sillRange } from './hallLamp'

export const FIRST_LIGHT=2.8
const lightAtDoor=1.4762, floor=-3.2
export const rightLight=3.5, leftLight=4.18
// Include the whole penumbra when this off-centre light reaches the flags.
const lastFlag=7.26
const rightLimit=Math.max(2.72,rightStop+.122+(rightStop+.122-hallLamp.x)*lastFlag/lampDepth)
// Negative U distinguishes the latch and the two small pools of haze.
// The western glow rises last, as the hand lamp reaches its sill.
export const LEFT_SASH_DELAY=3.68

// The two fine seams at the latch stop before the bottle shelf starts.
export const LATCH_END=3.4

/** Project the latch edge back to the doorway from the kitchen lamp.
 * Keep the normalized swing, projected edge and skirt center together.
 * The leaf turns around the left pins, 61 mm ahead of the panel. */
export function projectDoor(value:Vector3,open:number,person:number) {
  if(open!==value.x){
    const c=Math.cos(1.4*open), s=Math.sin(1.4*open)
    const x=-.387+.764*c+.061*s, z=Math.max(0,.764*s-.061*c)
    value.x=open
    value.y=Math.max(leftStop,atPins(x,pinZ+z))
  }
  value.z=person
}

/** Cast the oil light onto the real stone and painted joinery, including
 * the raised doorstep. Work in the same sash frame as the interiors so
 * the broken edge on each stone holds from either viewing direction. */
export const kitchenLight=`
  if((welcomeTime>${FIRST_LIGHT} || doorOpen.x>0.) && surfaceID!=2.) {
    vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec3 house=(intoKitchen*vec4(world,1.)).xyz-vec3(${lightAtDoor},${floor},0.);
    if(house.x> -2.72 && house.x<${rightLimit.toFixed(5)} && house.y<2.52 && house.y>-.06 && house.z>-.32 && house.z<7.46){
      float warmth=0., footfall=0.;
      float orient=house.y<.31 ? smoothstep(.18,.94,(normal*mat3(viewMatrix)).y) : 0.;
      if(welcomeTime>${FIRST_LIGHT}){
        float door=smoothstep(${FIRST_LIGHT},${FIRST_LIGHT+.68},welcomeTime);
        float aperture=abs(house.x)-${lightAtDoor};
        float arrive=house.x>0.?${rightLight}:${leftLight}-.09+.69*clamp(aperture,-.345,.345);
        float room=smoothstep(arrive,arrive+.68,welcomeTime);
        if(house.x<0.)room*=1.+2.35*kitchenLantern;
        float lip=house.y-1.21;
        float forward=max(0.,house.z-.205);
        float windowLight=max(0.,1.-.86*aperture*aperture-.57*lip*lip-.48*forward*forward);
        float hall=max(0.,1.-1.52*house.x*house.x-.91*lip*lip-2.2*forward*forward);
        // The jambs now run all the way to the back of the case.
        float returns=smoothstep(-.32,-.205,house.z);
        warmth=(.35*room*windowLight*windowLight+.245*door*hall*hall)*returns;
        if(house.y<.31) {
          float t=max(0.,(house.z-.57)*.28);
          // Light reaches the latch first. The spill sweeps along the
          // worn edge as the lamp passes from the stairs to the kitchen.
          float carried=smoothstep(${FIRST_LIGHT},${leftLight+.28},welcomeTime);
          float shift=(.56-1.82*carried)*(1.-carried);
          float across=(house.x-.22*t-shift*(1.+t))/(.52+1.107*t);
          float fan=max(0.,1.-across*across-t*t);
          float bar=1.-.46*(1.-smoothstep(.015,.122+.32*t,abs(across+.052)))*(1.-.68*t);
          float candle=door*fan*fan*bar*(1.+6.*carried*(1.-carried));
          float light=aperture/(.51+.25*forward);
          float sill=max(0.,1.-light*light-.182*forward*forward);
          float floorLight=.18+.82*orient;
          footfall=floorLight*.87*candle;
          warmth+=floorLight*.346*room*sill*sill;
        }
      }
      if(house.y<.31 && doorOpen.x>0. && house.z>${pinZ} && surfaceID!=3.) {
        // Intersect each ray with the opening between latch and jamb.
        vec3 sconce=${lampGLSL};
        float z=house.z-${pinZ}, scale=${lampDepth.toFixed(6)}/(house.z-sconce.z);
        // The bright globe and the rolled rim of its shade blend across
        // the jamb. Their projected diameter widens away from the sill.
        float u=mix(sconce.x,house.x,scale), edge=.014+.108*(1.-scale);
        const float rightStop=${rightStop.toFixed(6)};
        if(u>doorOpen.y-edge && u<rightStop+edge){
          float slit=smoothstep(doorOpen.y-edge,doorOpen.y+edge,u)*
                     (1.-smoothstep(rightStop-edge,rightStop+edge,u));
          float stepLight=house.y>.18 ? 1. : .16+.84*smoothstep(.52,1.07,z);
          float pool=slit*stepLight*smoothstep(.02,.42,doorOpen.x);
          // Keep the diffuse return from the jamb close to the sill.
          // Farther on, the direct pool loses the inverse square of the
          // distance and one more cosine as the ray grazes the flags.
          vec3 throwRay=(sconce-house)*vec3(.90,.86,.88);
          float ratio=${sillRange.toFixed(6)}*inversesqrt(dot(throwRay,throwRay));
          float flux=ratio*ratio*ratio*(sconce.y-house.y)/(sconce.y-.241);
          pool*=mix(1.,min(1.,1.29*flux),smoothstep(.08,2.15,z));
          footfall+=1.9*orient*pool*(1.-smoothstep(5.9,${lastFlag},z));
          if(doorOpen.x>.34 && footlight.z<7.){
            // The two soles settle separately. Higher rays meet the hem.
            // Light under the latch and through the gap shares this path.
            // The front of the step receives only reflected light. The
            // contact is softer there than across the top and the flags.
            vec2 shoes=smoothstep(-.018,.052,z-footlight.zw)*
                       (1.-smoothstep(.035,.075,abs(u-footlight.xy)*(.74+.26*orient)));
            float ray=mix(sconce.y,house.y,scale);
            float width=.179-.092*max(0.,ray-.60);
            float blur=.084-.081*scale;
            float skirt=1.-smoothstep(width-blur,width+blur,abs(u-doorOpen.z));
            float shade=mix(max(shoes.x,shoes.y),skirt,smoothstep(.445,.602,ray));
            footfall*=1.-(.31+.655*orient)*slit*shade*smoothstep(.34,.77,doorOpen.x)/(1.+.11*z);
          }
        }
      }
      warmth+=footfall;
      if(surfaceID==3. && runoff>.5)warmth*=.48;
      totalEmissiveRadiance+=warmth*vec3(1.,.33,.069)*(.082+1.842*diffuseColor.rgb);
    }
  }
`

type Sheet = {readonly length:number, push(x:number,y:number,z?:number):void}

/** A light behind the two ground floor sashes and its spill over the
 * doorstep. All coordinates are local to the upper left sash. The aperture
 * masks are physical mullions, which remain in front as the camera moves. */
export function kitchen(room:Matrix4, shapes:{p:Sheet, c:Sheet, uv:Sheet, i:number[]}) {
  const {p,c,uv,i:indices}=shapes
  const point=new Vector3(), tint=new Color()
  let delay=FIRST_LIGHT
  // Each knot is a 3D position and its irradiance in display-linear space.
  function sheet(n:number,m:number,color:number,
    sample:(x:number,y:number)=>[number,number,number,number,number?]){
    const base=p.length/3
    tint.setHex(color)
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const [x,y,z,e,offset=0]=sample(i/n,j/m)
      point.set(x,y,z).applyMatrix4(room)
      p.push(point.x,point.y,point.z)
      c.push(tint.r,tint.g,tint.b)
      // Negative U selects the door or sash light in the existing halo draw.
      uv.push(-delay-offset,e)
      if(i<n&&j<m){
        const a=base+j*(n+1)+i
        indices.push(a,a+1,a+n+2,a,a+n+2,a+n+1)
      }
    }
  }
  const door=lightAtDoor
  // A fine gap where the latch meets the rebated door.
  sheet(4,1,0xffb15b,(u,v)=>[door+(u-.5)*.692,floor+.248+v*.038,.196,.90,.51*(1-u)])
  sheet(1,2,0xffb75b,(u,v)=>[door+.348+u*.018,floor+.248+1.63*v,.196,.54*(1-v)])
  for(const left of [false,true]){
    delay=left?leftLight:rightLight
    // The opaque draw now contains the brass stems, diffusers, pottery
    // and walls. Keep just a faint scattering halo ahead of each source,
    // behind the glazing and depth-tested against the body and framing.
    const x=left?.2892:door*2+.1248,y=left?.42:.057
    const z=left?-.792:-.365
    sheet(4,4,left?0xffc982:0xffbb75,(u,v)=>{
      const a=u-.5,b=v-.5,t=Math.max(0,1.-4*(a*a+b*b))
      return [x+a*.57,y-1.99+b*.57,z,.089*t*t,left?-.09-.69*clampX(x+a*.57):0]
    })
  }
}

function clampX(x:number){return Math.max(-.345,Math.min(.345,x))}
