import { MathUtils, Vector3 } from 'three'
import { roadX } from '../layout'
import type { Follow } from '../village/follow'

const {lerp,smoothstep,clamp}=MathUtils
const {PI,sin,cos}=Math
const fourth=roadX(-68.7)
const doorX=15.58,doorYaw=.91
const lane=[fourth,14.835,14.930,15.050,15.158,15.280,15.391,15.518,15.615,
  15.938,16.180,16.390,16.180,16.000,15.810,doorX,doorX]
const flags=[-73.534,-74.184,-74.830,-75.490,-76.138,-76.763]
const weightLine=[15.5665,15.81,16.06,16.30,16.30,16.08,15.88,15.70,doorX]
const footAngle=[-.392,-.344,-.032,.326,.336,.435]
const pathAngle=[0,-.140,-.253,-.300,-.307,-.307,-.300,-.325,-.376,
  -.392,-.375,-.182,.197,.345,.390,.640,doorYaw]

// Millimetres over nominal ground, measured below each rubber sole.
// The last stone meets the higher terrace under the toe or the heel.
const highUp=[0,4,3,5,3,-1,2,4.5,8, -1.5,2,2,.5,-1,2,0,4.5]
const highDown=[1.5,2.5,3.5,4.5,2,.5,3,3,18, 0,2,2,1,1,2.5,-.5,-.5]
const lowUp=[0,4,3,5,3,.5,3.5,5,8, -1.5,2,4,2.5,1.5,.5,.5,-.5]
const lowDown=[4.5,2.5,1.5,4.5,1,1.5,4,1,18, -2,.5,4,1.5,4,0,-.5,-.5]

function floor(n:number){
  return n<=8 ? 2.7395+.1625*n : 4.062
}

/** Each station holds this print and its predecessor. The first and
 * last pairs are closed stances. Boot angles are absolute world angles. */
function boot(){
  return {p:new Vector3(),yaw:0,pitch:0}
}
type Boot=ReturnType<typeof boot>
export function bootPrint(n:number,i:number,down:boolean,low:boolean,out:Boot){
  const side=i ? 1 : -1
  const angle=n>=15 ? (down ? 0 : doorYaw) : n>8 ? footAngle[n-9] : 0
  const heading=angle+(down ? PI : 0)
  out.yaw=heading-.055*side
  out.pitch=n===8 ? down ? -.09 : .102 : 0
  if(n===0 && !down){
    out.p.set(fourth+(i ? .115 : -.16),2.8237,-70.177)
    return
  }
  const width=n<=8 ? .125 : .114
  const z=n<=8 ? -70.177-.344*n-(down ? .101 : 0) :
    n<15 ? flags[n-9] : -77.28-width*side*sin(heading)
  const height=low ? (down ? lowDown : lowUp) : (down ? highDown : highUp)
  out.p.set(lane[n]+width*side*cos(heading),floor(n)+.080+.001*height[n],z)
}

export interface FollowPose {
  shoes:Vector3[]
  toes:number[]
  yaws:number[]
  yaw:number
  support:-1|1
  phase:number
  stride:number
  stair:number
  walk:number
  arc:number
}

// Stations are numbered by the leading print on the outward trip.
// While returning the higher boot passes its mate to become the lead.
const mark=(n:number,i:number)=>n>0 && n%2!==i ? n-1 : n
const base=(n:number)=>floor(Math.max(0,n-1))

// Each stair carries him up a full riser. The terrace eases level
// across the last two footprints. Both ends meet a stationary stance.
const grade=(n:number)=>n>=2 && n<=8 ? .1625 : n===9 ? .041 : 0

// Join the centres of adjacent stances with a common velocity. The
// ankles stop on their marks, but the weight keeps moving over them.
function bridge(a:number,b:number,u:number,enter:number,leave:number){
  return lerp(a,b,u*u*(3-2*u))+u*(1-u)*((1-u)*enter-u*leave)
}
const heading=(n:number,down:boolean)=>down ? PI+(n===16 ? 0 : pathAngle[n]) : pathAngle[n]

/** World ankle targets and the nominal hip path. Render interpolation,
 * foot sounds and a seek to any point use the same stationary prints. */
export function createFollow(low:boolean){
  const out:FollowPose={shoes:[new Vector3(),new Vector3()],toes:[0,0],yaws:[0,0],
    yaw:0,support:-1,phase:0,stride:0,stair:1,walk:0,arc:0}
  const a=boot(),b=boot(),stance=boot(),first=new Vector3(),last=new Vector3()
  const before=new Vector3(),after=new Vector3()
  function center(n:number,down:boolean,p:Vector3){
    bootPrint(mark(n,0),0,down,low,a)
    bootPrint(mark(n,1),1,down,low,b)
    p.lerpVectors(a.p,b.p,.5)
    p.y=base(n)
    if(!n)p.x=fourth
    // Carry the weight a little beyond the midpoint as the first
    // boot reaches the open terrace. Leave Pip in sight round the arc.
    if(n>=8)p.x=weightLine[n-8]
  }

  function stride(n:number,to:number,down:boolean,u:number,point:Vector3){
    const d=to-n
    const prev=clamp(n-d,0,16), next=clamp(to+d,0,16)
    center(prev,down,before)
    center(n,down,first)
    center(to,down,last)
    center(next,down,after)
    const enter=prev===n ? 0 : .5, leave=next===to ? 0 : .5
    point.x=bridge(first.x,last.x,u,(last.x-before.x)*enter,(after.x-first.x)*leave)
    point.z=bridge(first.z,last.z,u,(last.z-before.z)*enter,(after.z-first.z)*leave)
    point.y=bridge(first.y,last.y,u,d*grade(n),d*grade(to))
    out.arc=0
    out.yaw=bridge(heading(n,down),heading(to,down),u,
      (heading(to,down)-heading(prev,down))*enter,
      (heading(next,down)-heading(n,down))*leave)
    out.phase=u
    const free=Math.max(n,to)%2
    out.support=free ? -1 : 1
    bootPrint(mark(n,1-free),1-free,down,low,stance)
    for(let i=0;i<2;i++){
      const shoe=out.shoes[i]
      bootPrint(mark(n,i),i,down,low,a)
      if(i!==free || n===to){
        shoe.copy(a.p)
        out.toes[i]=a.pitch
        out.yaws[i]=a.yaw
        continue
      }
      bootPrint(mark(to,i),i,down,low,b)
      const rise=b.p.y-a.p.y
      const beat=clamp(u/.91,0,1)
      const arc=sin(PI*beat)**2, roll=sin(2*PI*beat)
      // Keep the moving boot under the body longer before it sets down.
      const shoulder=beat*(1-beat)
      let cross=smoothstep(beat,0,1)+1.6*shoulder*shoulder*(1-2*beat)
      let height=lerp(a.p.y,b.p.y,cross)+.088*arc+.020*roll*roll
      let pitch=-.175*arc*roll
      if(rise>.09){
        // Lift the toe clear before advancing. The trailing boot climbs
        // two risers, but only the first one on departure and the last
        // one where the stair runs into the market.
        const first=Math.min(.17,rise)
        cross=smoothstep(u,.235,.91)
        height=a.p.y+first*smoothstep(u,0,.285)+
          (rise-first)*smoothstep(u,.25,.60)+.068*arc
        pitch=.154*arc
      }else if(rise<-.09){
        // Keep the heel up until it passes each nosing. The last short
        // step backs into the old side-by-side pose on the fourth tread.
        const one=rise>-.25
        cross=smoothstep(u,.035,one ? .655 : .79)
        const drop=one ? smoothstep(u,.61,.91) :
          .5*(smoothstep(u,.35,.60)+smoothstep(u,.635,.91))
        height=a.p.y+rise*drop+.057*arc
        pitch=(to ? -.112 : .104)*arc
      }
      shoe.lerpVectors(a.p,b.p,cross)
      shoe.y=height
      // As the path bends, a straight line from one print to its next
      // can pass through the other shin. Sweep the free boot round the
      // loaded one. Keep the longitudinal timing over the risers.
      const c=cos(out.yaw),s=sin(out.yaw)
      const width=(i ? 1 : -1)*((shoe.x-stance.p.x)*c-(shoe.z-stance.p.z)*s)
      const pass=4*cross*(1-cross)*Math.max(0,.257-width)
      shoe.x+=(i ? pass : -pass)/c
      out.toes[i]=lerp(a.pitch,b.pitch,cross)+pitch
      out.yaws[i]=lerp(a.yaw,b.yaw,cross)
    }
  }

  function pivot(n:number,down:boolean,t:number,point:Vector3){
    // Turn so that halfway round the uphill leg remains on the uphill
    // side of the body. Each boot stays on its own tread throughout.
    const clockwise=n%2===0 && n!==16
    const from=heading(n,!down),to=heading(n,down)
    const sweep=clockwise ? (down ? -2*PI : 2*PI) : 0
    const rotate=smoothstep(t,0,1)
    out.arc=to-from+sweep
    out.yaw=from+out.arc*rotate
    center(n,!down,first)
    center(n,down,last)
    point.lerpVectors(first,last,rotate)
    const beat=Math.min(3,Math.floor(t*4))
    const lead=clockwise===down ? 1 : 0
    out.phase=4*t-beat
    out.support=(lead+beat)%2 ? -1 : 1
    for(let i=0;i<2;i++){
      const start=i===lead ? 0 : 1
      const mid=start ? .65 : .35
      const second=beat>=start+2
      const lift=clamp(4*t-start-(second ? 2 : 0),0,1)
      const move=smoothstep(lift,.03,.928)
      const arc=4*move*(1-move)
      const p=second ? lerp(mid,1,move) : mid*move
      const step=mark(n,i)
      bootPrint(step,i,!down,low,a)
      bootPrint(step,i,down,low,b)
      const shoe=out.shoes[i]
      const mix=smoothstep(p,0,1)
      shoe.lerpVectors(a.p,b.p,mix)
      if(n===16){
        // At the door the feet are together. Follow a short arc around
        // the centre of the stance so the toes clear the supporting leg.
        const yaw=lerp(down ? doorYaw : PI,down ? PI : doorYaw,p)
        // Open the stance a little on the middle prints. Both toes
        // converge when the two boots are pointing obliquely inwards.
        const side=(i ? 1 : -1)*(.114+.022*sin(PI*p))
        shoe.x=doorX+side*cos(yaw)
        shoe.z=-77.28-side*sin(yaw)
      }
      // A boot turned across the paving joint bears on the higher lip.
      const rim=step===8 || n===16 && i===1 && !low
      const shoulder=rim ? .0052 : step===5||step===7 ? .0017 : 0
      shoe.y+=.045*arc+shoulder*4*p*(1-p)
      out.toes[i]=lerp(a.pitch,b.pitch,mix)+.069*arc
      out.yaws[i]=lerp(a.yaw,b.yaw+sweep,p)
    }
  }

  function pose(frame:Follow,point:Vector3){
    const {stride:s,direction,turn,homeTurn}=frame
    const down=direction<0 && !homeTurn
    out.stride=s
    out.stair=1-smoothstep(s,8,9)
    out.walk=smoothstep(s,0,.5)*(1-smoothstep(s,15.35,16))
    if(frame.pivot){
      pivot(s,down,turn,point)
      if(s===16)out.walk=smoothstep(turn,0,.23)*(1-smoothstep(turn,.77,1))
    }else{
      const n=direction>0 ? Math.floor(s) : Math.ceil(s)
      stride(n,clamp(n+direction,0,16),down,Math.abs(s-n),point)
    }
    return out
  }
  return {pose}
}
