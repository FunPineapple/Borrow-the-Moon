import { Vector3 } from 'three'

const stations=13, spacing=.5
const topSpeed=3, waveSpeed=7.5

function draw(load:number,covered:number,boil:number){
  return .33*boil+load*(1-.29*covered)
}

/** A pressure disturbance travels into the court while the water moves
 * toward the blade. The first tap is the visible opening. Other taps
 * describe only the skin of the pool and can outlast a closed gate. */
export function courtInlet(){
  const value=new Vector3()
  const history=new Float32Array(3*stations)
  // Per half metre, retain phase, draw and turbulence. Integrate in
  // double precision even across many changes of blade position.
  const now=new Float64Array(history.length), previous=now.slice()
  const speed=new Float64Array(stations)
  let active=false
  function reset(){
    active=false
    speed.fill(0)
    previous.fill(0)
    now.fill(0)
    history.fill(0)
    value.set(0,0,0)
  }
  return {
    value,history,reset,
    get active(){return active},
    update(dt:number,flow:number,depth:number,load:number,covered:number,boil:number) {
      if(!active && flow<=0)return
      active=true
      previous.set(now)
      // Accelerate shallow-water celerity with the game's tidal clock.
      // Propagate once from each old neighbour. The fractional step
      // spreads an impulse into a softer front as it crosses the pool.
      const c=Math.max(4.4,Math.min(waveSpeed,1.94*Math.sqrt(9.81*Math.max(0,depth))))
      const f=Math.min(1,dt*(flow<0?10:c)/spacing)
      let strongest=0
      for(let i=stations-1;i>0;i--){
        const k=i*3
        speed[i]+=f*(speed[i-1]-speed[i])
        now[k]+=dt*speed[i]
        now[k+1]+=f*(now[k-2]-now[k+1])
        now[k+2]+=f*(now[k-1]-now[k+2])
        strongest=Math.max(strongest,now[k+1],now[k+2])
      }
      // Keep the private phase if the wheel reopens before the pool
      // settles. Only the visible mouth loses its supply immediately.
      speed[0]=flow>0?Math.min(topSpeed,3.4*Math.tanh(flow/4.3)):0
      now[0]+=dt*speed[0]
      now[1]=flow>0?draw(load,covered,boil):0
      now[2]=Math.min(1,Math.max(0,flow)*.16)
      if(flow<=0 && strongest<.0001)reset()
    },
    render(alpha:number,flow:number,load:number,covered:number,boil:number) {
      if(!active)return
      for(let k=0;k<history.length;k++){
        history[k]=previous[k]+alpha*(now[k]-previous[k])
      }
      // Under the blade the surface draws more gently. A submerged
      // outlet carries no surface air directly onto a falling sheet.
      history[1]=flow>0?draw(load,covered,boil):0
      history[2]=Math.min(1,Math.max(0,flow)*.16)
      if(flow>0)value.set(history[0],history[1],load*(1-covered))
      else value.set(0,0,0)
    },
  }
}

// Sample the same air cells on both sides of the opening. The two
// coordinates are position across the slot and distance advected past
// it. Smaller bubbles tear out of the long, slower-changing folds.
export const carried=/*glsl*/`
uniform vec3 inlet;
vec3 runnels(sampler2D tile,vec2 path,float lod){
  vec2 uv=path*vec2(1.13,-.121);
  uv.y+=.076*path.x;
  vec4 roll=textureLod(tile,uv,lod);
  vec4 shred=textureLod(tile,path*vec2(2.81,-.43)+.16*(roll.gr-.5),lod+1.18);
  float rib=.63*roll.g+.37*shred.r;
  float seam=1.-smoothstep(.009,.123,abs(rib-.52));
  float foam=smoothstep(.42,.77,.59*shred.b+.41*roll.b);
  float islands=smoothstep(.34,.74,.46*roll.r+.36*roll.g+.18*shred.g);
  float air=islands*(.18*seam+(.55*foam+.19*shred.a)*(.54+.46*seam));
  return vec3(.26*(rib-.5)+.071*(shred.b-.5),
              .24*(roll.r-.5)+.103*(shred.g-.5),air);
}
`

export const inCourt=carried+/*glsl*/`
uniform sampler2D brine;
uniform vec3 inletHistory[${stations}];
vec3 courtCurrent(float d){
  float tap=min(${stations-1}.,d/${spacing});
  int i=min(int(tap),${stations-2});
  vec3 state=mix(inletHistory[i],inletHistory[i+1],tap-float(i));
  // Delaying the phase alone would stretch and speed up the texture.
  // Restore the distance lost at full flow with a fixed reference
  // gradient so changing water level never slides the whole pattern.
  state.x+=d*${topSpeed/waveSpeed};
  return state;
}
vec4 approachToGate(vec2 gate){
  // Ellipses focused on the two guides gather the side current as
  // well as the water immediately ahead of the blade. Their short
  // axis measures distance to the slot, vanishing across its width.
  vec2 lip=vec2(.659,0.);
  float a=max(lip.x,.5*(length(gate+lip)+length(gate-lip)));
  float lane=gate.x/a;
  float d=sqrt(max(0.,a*a-lip.x*lip.x));
  float axial=sqrt(max(.0,1.-lane*lane));
  vec2 aim=vec2(-lane*d,a*axial);
  aim*=inversesqrt(max(.001,dot(aim,aim)));
  return vec4(lane,d,aim);
}
vec3 feeding(vec4 course,float upstream,vec4 ripple,float footprint){
  // A band of short waves travels with the wider folds. Bend the
  // streaks with its slope and break up the air on the little crests.
  float turn=smoothstep(.03,.34,upstream);
  vec2 wobble=(ripple.rg-.5)*turn;
  vec2 path=course.xy+vec2(.117,.68)*wobble;
  vec3 cells=runnels(brine,path,log2(max(1.,29.*footprint)));
  vec2 slope=cells.xy+vec2(.23,.19)*wobble;
  vec2 n=course.zw*slope.x+vec2(course.w,-course.z)*slope.y;
  float crest=.58*ripple.b+.42*ripple.a;
  float bubbles=smoothstep(.39,.75,crest);
  float air=cells.z*mix(1.,.23+1.04*bubbles,turn)+.20*turn*bubbles*bubbles;
  air*=1.-.32*smoothstep(1.5,5.,upstream);
  float flank=1.-smoothstep(.9,1.,abs(course.x));
  return vec3(n,flank*air);
}
`
