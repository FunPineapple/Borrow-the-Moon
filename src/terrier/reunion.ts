import { MathUtils, Vector3 } from 'three'
import { runPoint, type Dash } from '../village/reunion'
import { highTreads, lowTreads } from './hearth'

const {clamp,lerp,smoothstep}=MathUtils
const {PI,abs,sin,cos,atan2}=Math
const turn=(a:number,b:number)=>atan2(sin(b-a),cos(b-a))
const hump=(x:number)=>4*x*(1-x)

// Heights in mm over runPoint, sampled beneath all five pads on the
// actual stair and market. Each row gives four prints facing up then
// four facing down. The claws point across different joints on return.
const lowStone=[
   6, 7, 5, 4,   2, 3, 7, 7,
   6, 1, 7,-2,  -6, 4, 2, 7,
   2, 1, 2,-1,  -3, 0, 1, 2,
   0,-1, 0,-4,  -9,-3,-1, 0,
  -2,-2,-3,-3,  -7,-6,-1,-1,
  -1,-2,-2,-3,  -6,-4,-2,-1,
  -1,-1,-1,-1,  -3,-2, 0,-1,
  -1,-2,-3,-3,  -6,-5,-1,-1,
  11,11,-7,-7, -10,-10,11,11,
  -2,-2,-1,-1,  -1,-1,-2,-2,
   3, 3,-2,-2,  -2,-2, 3, 3,
   0, 0, 3, 3,   3, 3, 0, 0,
   3, 3, 0, 0,   0, 0, 3, 3,
  -4,-4, 3, 3,   3, 3,-4,-4,
  -1,-1,-4,-4,  -4,-4,-1,-1,
  -3,-3,-1,-1,  -1,-1,-3,-3,
   2, 2,-3,-3,  -3,-3, 2, 2,
]
const highStone=[
   7, 7, 6, 5,   3, 5, 7, 8,
   5, 1, 6,-2,  -6, 3, 2, 6,
   1, 0, 1,-1,  -3, 0, 0, 1,
  -2,-1,-3,-4,  -8,-4,-1,-2,
  -3, 1,-6,-2,  -6,-10,1,-2,
  -1,-2,-3,-3,  -6,-4,-2,-1,
   0, 0,-1,-1,  -3,-2, 0, 0,
   1, 1,-1,-1,  -5,-4, 2, 1,
  10, 8,-7,-9, -11,-10,8, 8,
   3, 3, 3, 3,   3, 3, 3, 3,
   3, 3, 3, 2,   0, 0, 3, 3,
   1, 1, 4, 4,   4, 4, 1, 1,
  -4, 3,-4, 3,   3,-4, 3,-4,
  -1,-1, 2, 2,   2, 2,-1,-1,
  -4,-4, 1, 1,   1, 1,-4,-4,
  -3, 4,-3, 4,   4,-3, 4,-3,
   4, 4, 4, 4,  -2,-2, 4, 4,
]

// Accelerate through the first fifth of the swing, braking into the
// print. A whole stride of cubic easing would whip the paw past the hip.
function swing(u:number,a:number,b:number) {
  const v=clamp((u-a)/(b-a),0,1)
  return v<.2 ? v*v/.32 : v>.8 ? 1-(1-v)**2/.32 : (v-.1)/.8
}

/** Finish each bound with all four feet on the stone. A change of mind
 * can then become an ordinary turn on that tread, including on the way
 * back. Paw targets stay in the world until the existing two-bone solve. */
export function createReunion(low:boolean) {
  const body={yaw:0,sit:0,crouch:0,bound:0,pushOff:0,moving:0,phase:0,
    pitch:0,heave:0,sway:0,bank:0,contact:1,shadowY:0}
  const origin=new Vector3(),goal=new Vector3(),root=new Vector3(),target=new Vector3()
  const worn=low ? lowTreads : highTreads
  const heights=low ? lowStone : highStone
  let u=0,from=0,to=0,up=true,stair=false,start=0,end=0,seat=0
  let pivot=false,swivel=0,launch=false,sit=0

  function pose(dash:Dash,t:number,point:Vector3,seatYaw:number){
    const {direction,stride}=dash
    up=direction>0
    from=up ? Math.floor(stride) : Math.ceil(stride)
    u=abs(stride-from)
    to=u ? from+direction : from
    stair=Math.min(from,to)<8
    pivot=dash.pivot
    launch=stride===0 && dash.launch<1
    seat=seatYaw
    swivel=pivot ? dash.turn : launch ? dash.launch : 0
    sit=launch ? 1-smoothstep(swivel,0,.74) : dash.sit

    const outward=runPoint(from,origin)
    start=outward+(up ? 0 : PI)
    end=u ? runPoint(to,goal)+(up ? 0 : PI) : start
    const cross=lerp(u,smoothstep(u,0,1),stair ? .56 : .32)
    let yaw=start+turn(start,end)*cross
    if(pivot)yaw=outward+PI*((up ? 1 : 0)+smoothstep(swivel,0,1))
    if(launch)yaw=seat+turn(seat,start)*smoothstep(swivel,.08,1)

    // The chest leads on the way up. Downhill the weight hangs back
    // until both forefeet are clear of the projecting nose of the stone.
    const flight=hump(smoothstep(u,.11,.91))
    const rotate=hump(swivel)
    const load=hump(smoothstep(u,0,.29)), land=hump(smoothstep(u,.72,1))
    const aloft=stair ? flight : .49*flight
    if(u){
      runPoint(from+direction*cross,root)
      const advance=stair ? (up ? smoothstep(u,.14,.76) : smoothstep(u,.26,.91)) : cross
      root.y=lerp(origin.y,goal.y,advance)+(stair ? .048 : .02)*flight
    }else root.copy(origin)
    point.copy(root)
    const phase=2*PI*u
    const idle=(1-sit)*(1-rotate)*(1-hump(u))
    const shove=stair ? (up ? .35*hump(smoothstep(u,.02,.74))-.13*land :
      -.37*hump(smoothstep(u,.12,.98))+.10*load) : .134*sin(phase)
    body.yaw=yaw
    body.sit=sit
    const pace=.68*smoothstep(stride,0,.43)*(1-smoothstep(stride,15.53,16))
    body.moving=lerp(pace,.94,hump(u))*(1-rotate)+.75*rotate
    body.phase=phase
    body.bound=aloft
    body.pushOff=shove*2
    body.crouch=.43*load+.36*land+.47*rotate+.24*hump(sit)
    body.pitch=.435*sit+shove-.12*rotate-.055*hump(sit)
    body.heave=lerp(-.018,-.057,sit)-.037*body.crouch+.010*flight
    body.sway=.0035*sin(phase)+.010*rotate*sin(4*PI*swivel)+.0019*idle*sin(t*2.7)
    body.bank=.027*sin(phase)+.056*rotate+.011*idle*sin(2.7*t-.2)
    body.contact=stair ? 1-smoothstep(u,.09,.24)+smoothstep(u,.84,.98) :
      1-.31*flight
    body.shadowY=stair ? (u<.5 ? origin.y : goal.y)-root.y : -.02*flight
    return body
  }

  // Narrow the stance on the stair. A pad is 34 mm below its ankle,
  // with the longest claw another 60 mm ahead of the leg. Leave room
  // for that toe and the rear heel while turning on a 344 mm tread.
  function anchor(out:Vector3,center:Vector3,n:number,yaw:number,i:number,fold:number){
    const rear=i>=2, side=i%2 ? 1 : -1
    const c=cos(yaw),s=sin(yaw)
    // Finish the run in the forward prints he'll keep for the scratch.
    if(n===16 && !rear && c>.93)fold=1
    const x=side*(.066+(rear ? .008 : .004)*fold)
    const perch=(rear ? .128 : -.128)*cos(.435)+.03-(rear ? .077 : .026)
    const standing=n<=8 ? rear ? .080 : -.072 : rear ? .106 : -.105
    const z=lerp(standing,perch,fold)
    const along=z*c-x*s
    const fit=n===0 ? clamp(along,-.103,.065) :
      n<=8 ? clamp(along,rear ? -.083 : -.053,.092) : along
    const k=8*n+i
    let wear=lerp(heights[k+4],heights[k],smoothstep(c,-.93,.93))
    if(n===0)wear=lerp(wear,worn[12+i],fold)
    if(n===8){
      // The first flag stands proud of the worn last tread. A half-turn
      // can put both pairs of feet across that edge at the same time.
      const edge=fit-Math.max(.005*c,.027*c+.024*abs(s),.040*c+.009*abs(s))
      const flag=smoothstep(-edge,.055,.066)
      wear=lerp(heights[k+(rear ? 0 : 4)],heights[k+(rear ? 4 : 0)],flag)
    }
    out.set(center.x+x*c+z*s,center.y+.034+.001*wear,
      center.z+lerp(fit,along,n===0 ? fold : 0))
  }

  function paw(i:number,step:{delta:Vector3,angle:number,yaw?:number}){
    const v=step.delta, rear=i>1, left=(i&1)===0
    let angle=0,yaw=start
    if(u){
      const lead=left!==rear
      const off=rear ? (lead ? .19 : .24) : lead ? .01 : .06
      const land=stair ? rear ? (lead ? .91 : .97) : lead ? .73 : .79 :
        rear ? (lead ? .92 : .98) : lead ? .80 : .87
      const beat=clamp((u-off)/(land-off),0,1)
      const lift=sin(PI*beat)**2
      anchor(v,origin,from,start,i,0)
      anchor(target,goal,to,end,i,0)
      // Pick up the front toes before advancing them over the riser.
      // Downhill the hind paws have the opposite job. They must carry
      // on nearly level until their heels are beyond the old edge.
      let across=swing(u,off,land),height=across
      if(stair){
        if(up){
          across=smoothstep(u,rear ? off : .15,land)
          height=smoothstep(u,off,rear ? .59 : .288)
        }else{
          across=smoothstep(u,off,rear ? .823 : land)
          height=smoothstep(u,rear ? .715 : .366,land)
        }
      }
      const rise=lerp(v.y,target.y,height)
      v.lerp(target,across)
      v.y=rise+lift*(stair ? (rear ? .046 : .043) : rear ? .083 : .071)
      yaw+=turn(start,end)*across
      angle=lift*((stair && up && !rear ? .21 : -.40)-.22*sin(2*PI*beat))
    }else if(pivot||launch){
      // Two short shuffles per diagonal. The supporting pair waits at
      // its last print until the other has finished taking the weight.
      const first=left===rear
      const half=first ? swivel<.5 : swivel<.75
      const a=first ? (half ? 0 : .5) : half ? .25 : .75
      const beat=smoothstep(swivel,a,a+.25)
      const mid=first ? .375 : .625
      const p=half ? 0 : mid, q=half ? mid : 1
      const base=launch ? seat : start+PI, arc=launch ? turn(seat,start) : PI
      const firstYaw=base+arc*smoothstep(p,0,1),lastYaw=base+arc*smoothstep(q,0,1)
      anchor(v,origin,from,firstYaw,i,launch && half ? 1 : 0)
      anchor(target,origin,from,lastYaw,i,0)
      v.lerp(target,beat)
      v.y+=.032*hump(beat)
      yaw=lerp(firstYaw,lastYaw,beat)
      angle=-.19*hump(beat)
    }else{
      // Draw the hocks forward one at a time to sit under the hand.
      const fold=rear ? smoothstep(sit,left ? .02 : .25,left ? .79 : .97) : sit
      anchor(v,origin,from,start,i,fold)
      if(rear)v.y+=.023*hump(fold)
    }
    v.sub(root)
    const c=cos(body.yaw),s=sin(body.yaw)
    v.set(v.x*c-v.z*s,v.y,v.x*s+v.z*c)
    step.angle=angle
    step.yaw=turn(body.yaw,yaw)
  }
  return {pose,paw}
}
