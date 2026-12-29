import { Frustum, MathUtils, Matrix4 } from 'three'
import { STEP, type Context } from '../../api'
import { gulls, type GullPose } from './gull'

const { smoothstep }=MathUtils
const { sin,cos,exp,atan2,max }=Math

/** A single takeoff, sampled from time since the clapper touched the bell.
 * The leeward bird goes first. The other turns to look before following. */
export function flight(p:GullPose,time:number,outer:boolean,low:boolean){
  // Measured at each foot pair on the two finished stone caps. The low
  // detail quay has different joints and a slightly different crown.
  const rest=outer ? -.79 : .64
  p.x=outer?21.85:21.15
  p.y=outer?(low?4.0549:4.0573):(low?4.047:4.0581)
  p.z=-63.95
  p.heading=rest
  p.look=outer ? -.16 : .18
  p.pitch=outer ? .024 : -.043
  p.bank=p.open=p.crouch=p.arm=p.hand=p.tuck=0

  const t=time-(outer ? .261 : .473)
  if(t<=-.15)return
  const turn=smoothstep(t,-.15,.04),brace=smoothstep(t,-.14,-.058)
  p.open=smoothstep(t,-.104,.052)
  p.crouch=brace*(1-smoothstep(t,-.052,.019))
  p.look*=1-turn
  p.tuck=smoothstep(t,.09,.43)

  // Push off towards the water. The heavier body acquires speed over
  // several strokes, turning downwind as the two paths separate.
  const u=max(t,0),a=outer ? 5.85 : 4.97,b=outer ? 3.62 : 3.87
  const side=outer ? -.87 : -.33,forward=outer ? 2.06 : 1.73
  const wake=1-exp(-1.17*u),sail=1-exp(-.91*u)
  const run=u-wake/1.17
  p.x+=side*u+a*run
  p.z+=forward*u+b*run
  p.heading+=(atan2(side+a*wake,forward+b*wake)-rest)*turn
  p.bank=(outer ? .34 : .25)*smoothstep(u,0,.28)*(1-smoothstep(u,.36,1.11))

  // The wrists lead on the first lift. The primaries trail at reversals.
  // Ease through a shallow final stroke into a gently bowed glide.
  const beat=u*(outer ? 18.1 : 19.7)+1.45*wake
  const power=(1-.17*wake)*(1-smoothstep(u,outer ? .48 : .59,outer ? .84 : .96))
  p.arm=.124+power*.91*cos(beat)
  p.hand=.056+power*1.099*cos(beat-.56)
  const lift=outer ? 2.5 : 2.27
  p.y+=sail*(lift+.36*u)+.022*power*(1-cos(beat-.46))*p.tuck
  p.pitch+=turn*(.33-.276*sail-p.pitch+.028*power*sin(beat))
}

export function quayRoost(ctx:Context) {
  const low=ctx.quality==='low'
  const pair=gulls(),{object}=pair
  const first={} as GullPose, second={} as GullPose
  const view=new Frustum(), clip=new Matrix4()
  let strike=-1,last=-1,gone=false
  function place(time:number){
    flight(first,time,true,low)
    flight(second,time,false,low)
    if(time>0){
      const {camera}=ctx
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
      view.setFromProjectionMatrix(clip)
    }
    object.visible=pair.pose(first,second,time>0?view:undefined)
    if(object.visible)last=time
    // Allow re-entry during an orbit. Retire the pair only well clear
    // of the pier and outside the current lens.
    else if(time>=5)gone=true
  }
  function reset(){
    object.userData.strike=strike=-1
    gone=false
    if(last!==0)place(0)
    object.visible=!ctx.controls.reduced
  }
  reset()
  return {
    object,reset,dispose:pair.dispose,
    update(){
      if(strike<0&&ctx.story?.bellStruck){
        object.userData.strike=strike=ctx.sim.tick
        gone=ctx.controls.reduced
      }
    },
    render(alpha=1){
      if(ctx.controls.reduced&&strike>=0)gone=true
      object.visible=!gone&&!ctx.controls.reduced
      if(!object.visible||strike<0)return
      const elapsed=(ctx.sim.tick-strike+alpha-1)*STEP
      const t=elapsed<=.111?0:elapsed
      if(t!==last)place(t)
    },
  }
}
