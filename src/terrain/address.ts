import { Vector3 } from 'three'
import type { Context } from '../api'

export type DoorNumber = 12 | 13 | 14
export const IMPACT_DELAY = 14 / 60
export const REPLY_GAP = .30

// Rest positions of the two forged pulls. The old street leans and
// its courses are scaled, while the net loft is pitched at full size.
function site(x:number,y:number,z:number,yaw:number,scale=1,lean=0) {
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const normal=new Vector3(s,0,c)
  function at(u:number,v:number,d:number) {
    u+=lean*v
    return new Vector3(x+scale*(c*u+s*d),y+scale*v,z+scale*(c*d-s*u))
  }
  return {at,normal}
}
const loft=site(-3.55,0,4,1.55)
const east=site(9.69,-.624,-9.77,-.958,1.088,-.032)
// The quay row is scaled after the joinery is turned. Stay on the
// closed face. Once the leaf swings away the visitor can greet its owner.
const quay=site(0,0,0,-.11)
function home(u:number,v:number,d:number) {
  const p=quay.at(u,v,1.92+d)
  return p.set(14*.973+1.05+.9*p.x,4.05+.86*p.y,-80.68+.88*p.z)
}
export const homePlate=home(.762,1.47,.061)
type Anchor = {
  pull:Vector3, center:Vector3, normal:Vector3,
  halfWidth:number, halfHeight:number
}
/** Shared world-space targets. Project a copy of each vector. */
export const doorAnchors:Record<DoorNumber,Anchor>={
  12:{pull:loft.at(.191,3.7215,-.049),center:loft.at(0,3.764,-.118),
    normal:loft.normal,halfWidth:.528,halfHeight:1.244},
  13:{pull:home(.002,1.146,.251),center:home(.002,1.096,.144),
    normal:quay.normal.setX(quay.normal.x/.9).setZ(quay.normal.z/.88).normalize(),
    halfWidth:.34,halfHeight:.7353},
  14:{pull:east.at(.29,.835,.252),center:east.at(0,1.095,.174),
    normal:east.normal,halfWidth:.565*1.088,halfHeight:1.065*1.088},
}
export const lostPlate=site(-16.14,-.792,-31.57,.996,1.55,.058).at(-.008,1.799,.174)

type Sim = Context['sim']
type Address = { twelve:number, thirteen:number, fourteen:number, replyAt:number }
const states=new WeakMap<Sim,Address>()
export function addressState(sim:Sim) {
  let state=states.get(sim)
  if(!state) {
    state={twelve:-Infinity,thirteen:-Infinity,fourteen:-Infinity,replyAt:-Infinity}
    states.set(sim,state)
  }
  return state
}
/** Preserve references held by renderers, including on a same-tick reset. */
export function resetAddress(sim:Sim) {
  const state=states.get(sim)
  if(state)state.twelve=state.thirteen=state.fourteen=state.replyAt=-Infinity
}
/** Use the same sim clock for motion, the local strike and a distant reply.
 * Visibility and gesture ownership are resolved by the caller. */
export function knockDoor(ctx:Pick<Context,'sim'|'controls'>,door:DoorNumber) {
  const {sim}=ctx,at=sim.time,state=addressState(sim)
  if(door===13){
    if(at-state.thirteen+1e-8<.65)return null
    state.thirteen=at
    return {door,at,impactAt:at+IMPACT_DELAY,replyAt:null}
  }
  const last=Math.max(state.twelve,state.fourteen)
  if(at-last+1e-8 < (state.replyAt===-Infinity ? .65 : 1.8))return null
  if(door===12)state.twelve=at
  else state.fourteen=at
  const both=state.twelve!==-Infinity&&state.fourteen!==-Infinity
  const replyAt=both ? state.replyAt=at+.85 : null
  return {door,at,impactAt:at+IMPACT_DELAY,replyAt}
}
