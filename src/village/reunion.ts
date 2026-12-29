import type { Vector3 } from 'three'

/** The dog leaves the fourth stone on his own. Distances count strides,
 * not seconds, so a returning dog can land and turn before descending. */
export interface Dash {
  active:boolean
  retreat:boolean
  age:number
  stride:number
  direction:1|-1
  running:boolean
  pivot:boolean
  turn:number
  launch:number
  meet:number
  sit:number
  pat:number
  touch:number
  rub:number
}
export const emptyDash=():Dash=>({
  active:false,retreat:false,age:0,stride:0,direction:1,running:false,pivot:false,
  turn:0,launch:0,meet:0,sit:0,pat:0,touch:0,rub:0,
})
const mix=(x:number,y:number,a:number)=>x+(y-x)*a
const unit=(x:number)=>Math.max(0,Math.min(1,x))
const ease=(x:number)=>{const a=unit(x);return a*a*(3-2*a)}

// The first pad stays exactly on climbDog(4). The last landing clears the
// chipped lip of the top step. The flags behind that are a little higher.
const x=[14.020,14.143,14.263,14.363,14.410,14.410,14.410,14.410,14.410,
  14.412,14.420,14.426,14.432,14.441,14.454,14.483,14.550556]
const y=[2.7395,2.901,3.065,3.228,3.390,3.554,3.716,3.877,4.05]
const z=(i:number)=>i===0?-70.187:i<=8?-70.242-.344*i:mix(-72.994,-78.001636,(i-8)/8)
const heading=(i:number)=>i===16?-.11248:Math.atan2(x[i]-x[i+1],z(i)-z(i+1))
export function runPoint(stride:number,out:Vector3):number {
  const i=Math.min(15,Math.max(0,Math.floor(stride))), t=unit(stride-i)
  out.set(mix(x[i],x[i+1],t),mix(y[i]??4.062,y[i+1]??4.062,t),mix(z(i),z(i+1),t))
  return mix(heading(i),heading(i+1),t)
}

/** Palm target in doorway coordinates. 485 mm above the market and
 * 47 mm in front of the seated dog's centre, in the plane of the door. */
export function crown(_dash:Dash,out:Vector3){
  return out.set(.20,.5779,1.067)
}

type WelcomePart={dash:Dash,previousDash:Dash}
export function readDash(walk:WelcomePart,out:Dash,alpha:number){
  const a=walk.previousDash,b=walk.dash
  if(!a.active || !b.active)return Object.assign(out,b)
  out.active=true
  out.retreat=b.retreat
  out.direction=b.direction
  out.running=b.running
  out.pivot=b.pivot
  // A second turn can start on the very next tick. Its zero already
  // faces the way the last turn finished, with all four pads planted.
  out.turn=b.pivot ? mix(a.pivot&&a.direction===b.direction ? a.turn : 0,b.turn,alpha) : 0
  out.launch=mix(a.launch,b.launch,alpha)
  out.age=mix(a.age,b.age,alpha)
  out.stride=mix(a.stride,b.stride,alpha)
  out.meet=mix(a.meet,b.meet,alpha)
  out.sit=mix(a.sit,b.sit,alpha)
  out.pat=mix(a.pat,b.pat,alpha)
  out.touch=mix(a.touch,b.touch,alpha)
  out.rub=mix(a.rub,b.rub,alpha)
  return out
}

/** Every turn is made from a four-foot landing. Even if the moon is
 * flung back while he's in the air, he still finishes the stride. */
export function reunion() {
  const dash=emptyDash(),previous=emptyDash(),off=emptyDash()
  let to=0, from=0, elapsed=0, duration=0
  function reset(){
    if(!dash.active&&!previous.active)return
    Object.assign(dash,off)
    Object.assign(previous,off)
    to=from=elapsed=duration=0
  }
  function step(dt:number,up:boolean,ready:boolean,called:boolean){
    if(!dash.active&&!previous.active&&!ready)return
    Object.assign(previous,dash)
    if(!dash.active){
      if(!ready||!up)return
      dash.active=true
      from=to=elapsed=duration=0
    }
    dash.age+=dt
    dash.retreat=!up
    dash.rub=unit(dash.rub+(called?1:-1)*dt*3)
    // A late request on the last stride can still turn him around
    // before the dog sits. The hand always lifts before he stands.
    const close=up && dash.direction>0 && !dash.pivot
    dash.meet=unit(dash.meet+Math.max(-dt*1.65,Math.min(dt*1.65,
      (dash.pat>0?1:close?ease((dash.stride-12.8)/3.2):0)-dash.meet)))
    if(dash.sit>0||dash.pat>0||(!dash.running&&!dash.pivot&&dash.stride===16&&close)){
      if(close){
        dash.sit=unit(dash.sit+dt/.28)
        if(dash.sit===1 && dash.meet===1){
          dash.pat=unit(dash.pat+dt/.20)
          dash.touch+=dt
        }
      }else if(dash.pat>0)dash.pat=unit(dash.pat-dt/.20)
      else{
        dash.sit=unit(dash.sit-dt/.23)
        dash.touch=0
      }
      return
    }
    if(dash.pivot){
      if(dash.turn<1){dash.turn=unit(dash.turn+dt/.41);return}
      dash.pivot=false
      dash.turn=0
    }
    if(dash.running && dash.stride===to)dash.running=false
    if(!dash.running){
      if(!dash.stride && (dash.launch<1 || dash.direction<0 || !up)){
        const departing=up&&dash.direction>0
        dash.launch=unit(dash.launch+(departing?1:-1)*dt/.35)
        if(!dash.launch)Object.assign(dash,off)
        return
      }
      if(dash.direction!==(up?1:-1)){
        dash.direction=up?1:-1
        dash.pivot=true
        return
      }
      if(dash.stride===16&&up)return
      from=dash.stride
      to=from+dash.direction
      elapsed=0
      duration=(Math.max(from,to)<=8?16:14)/60
      dash.running=true
    }
    elapsed+=dt
    dash.stride=elapsed+1e-9>=duration?to:mix(from,to,elapsed/duration)
  }
  return {dash,previous,step,reset}
}
