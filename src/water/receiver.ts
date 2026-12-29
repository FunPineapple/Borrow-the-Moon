import { STEP } from '../api'

const speed=3.16, stride=6, stations=17, spread=9

/** Paired sea and court amplitudes. Keep both wakes alive when the
 * blade reverses, independently of the falling sheet and spray. */
export function receiver(){
  // The first pair holds the two landing distances. The following
  // pairs are the strength at the impact, then every .316 m outwards.
  const history=new Float32Array(2*(stations+1))
  const now=history.slice(), previous=history.slice()
  const samples=new Float32Array(2*((stations-1)*stride+spread+1))
  function reset(){
    samples.fill(0)
    previous.fill(0)
    now.fill(0)
    history.fill(0)
  }
  function advance(side:number,energy:number,landing:number){
    samples[side]=energy
    if(!now[side] && !energy)return
    // Hold the last true impact while the visible fan withdraws. Even
    // on a quick reopening, the centre travels more slowly than a ring.
    if(!now[side]){
      // The fan appears on this tick even at interpolation fraction 0.
      previous[side]=now[side]=landing
      previous[side+2]=energy
    }else if(landing>0)now[side]+=Math.max(-.36*STEP,Math.min(.36*STEP,landing-now[side]))
    now[side+2]=energy
    let strongest=energy
    for(let i=1;i<stations;i++){
      // A triangular window about the travel time softens both edges
      // of a pulse without delaying the first landing a second time.
      const delay=i*stride, width=Math.min(spread,delay-1)
      const centre=2*delay+side
      let sum=(width+1)*samples[centre]
      for(let j=1;j<=width;j++){
        sum+=(width+1-j)*(samples[centre-2*j]+samples[centre+2*j])
      }
      const value=sum/((width+1)*(width+1))
      now[2*(i+1)+side]=value
      strongest=Math.max(strongest,value)
    }
    if(!strongest)now[side]=0
  }
  return {
    history,reset,
    update(sign:number,splash:number,landing:number){
      if(!now[0] && !now[1] && !splash)return
      previous.set(now)
      samples.copyWithin(2,0,-2)
      advance(0,sign>0?splash:0,sign>0?landing:0)
      advance(1,sign<0?splash:0,sign<0?landing:0)
      if(!now[0] && !now[1])reset()
    },
    render(alpha:number){
      if(!now[0] && !now[1])return
      for(let i=0;i<history.length;i++){
        history[i]=previous[i]+alpha*(now[i]-previous[i])
      }
    },
  }
}

export const receivingWater=/*glsl*/`
uniform vec2 receiverHistory[${stations+1}];
float received(float radius,bool pool){
  float d=min(${stations-1}.,radius/${speed*stride*STEP});
  int i=min(int(d),${stations-2});
  vec2 charge=mix(receiverHistory[i+1],receiverHistory[i+2],d-float(i));
  return pool?charge.y:charge.x;
}
`
