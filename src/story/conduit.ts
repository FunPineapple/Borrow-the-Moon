import { CubicBezierCurve3, MathUtils, TubeGeometry, Vector3, type MeshStandardMaterial } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { roadX, roadY } from '../layout'
import { Casting, bronze, gold, highlight, iron, lead, paint, pitch } from './workshop'
import { stations } from './state'
import { stormLamp } from './stormLamp'
import { pilotSites } from './pilots'

const {smoothstep}=MathUtils
const pin = new Vector3(roadX(-46)-1.087,roadY(-46)+.816,-46.04)
const travel = new Vector3(0,-.0314,.0226)

/** Two hanging spans between compression glands keep the cable clear of
 * the little levers. A last short bend runs into the lower signal column. */
function wiring(cast:Casting,low:boolean){
  const offset=new Vector3(0,-.27,0)
  const hubs=pilotSites.map(p=>p.clone().add(offset))
  const n=low?6:10
  function gland(center:Vector3,toward:Vector3){
    function ring(start:number,end:number,r:number,color:number,sides:number){
      const a=center.clone().addScaledVector(toward,start)
      const b=center.clone().addScaledVector(toward,end)
      cast.brace(a.x,a.y,a.z,b.x,b.y,b.z,r,color,.64,sides)
    }
    ring(.083,.102,.029,bronze,n)
    ring(.101,.125,.0235,iron,6)
    if(!low)ring(.118,.126,.022,gold,n)
    ring(.124,.164,.0147,lead,n)
    return center.clone().addScaledVector(toward,.16)
  }
  const receiver=stations[1]
  const y=roadY(receiver.z)+.716,x=receiver.x
  cast.brace(x,y,-50.91,x,y,-50.8,.042,bronze,.52,n)
  cast.brace(x,y,-50.811,x,y,-50.8,.048,paint,.45,n)
  cast.brace(x,y,-50.803,x,y,-50.786,.029,gold,.74,6)
  cast.brace(x,y,-50.799,x,y,-50.769,.016,iron,.43,n)
  for(let i=0;i<3;i++){
    const last=i===2
    const target=last?new Vector3(x,y,-50.78):hubs[i+1]
    const axis=target.clone().sub(hubs[i]).normalize()
    const a=gland(hubs[i],axis)
    const b=last?target:gland(target,axis.negate())
    const c=a.clone().lerp(b,.333)
    const d=a.clone().lerp(b,.667)
    if(last)d.copy(b).add(new Vector3(0,0,.154))
    else d.y-=.096
    c.y-=last?.026:.096
    const path=new CubicBezierCurve3(a,c,d,b)
    cast.part(new TubeGeometry(path,low?7:13,.009,low?5:7),0x463f39,0,0,0,.37)
  }
}

/** Sliding bronze fork with a captive pin. Its guide sits above the
 * ferrules. The cord and clevis share one moving point in world space. */
function bracket(body:Casting,fork:Casting,low:boolean){
  const n=low?7:11
  const guide=travel.clone().normalize().negate()
  const at=(t:number)=>pin.clone().addScaledVector(guide,t)
  const barrel=(cast:Casting,a:Vector3,b:Vector3,r:number,c:number,m=.61)=>
    cast.brace(a.x,a.y,a.z,b.x,b.y,b.z,r,c,m,n)
  const port=pilotSites[0].clone()
  port.y-=.222
  port.x+=.074
  barrel(body,port,at(.095),.023,bronze)
  barrel(body,at(.063),at(.138),.034,paint,.42)
  barrel(body,at(.059),at(.073),.037,gold,.8)
  barrel(body,at(.127),at(.142),.036,bronze,.73)
  if(!low)barrel(body,at(.14),at(.145),.022,pitch)
  barrel(fork,at(.035),at(.184),.012,lead,.83)
  barrel(fork,at(.177),at(.19),.017,bronze)
  barrel(fork,at(.032),at(.045),.018,gold)
  const c=at(.036)
  const {x,y,z}=pin
  fork.brace(x-.026,y,z,x+.026,y,z,.009,highlight,.77,n)
  for(const sign of [-1,1]){
    const side=x+sign*.018
    fork.brace(side,y,z,side,c.y,c.z,.006,bronze,.64,n)
    fork.brace(side-.007,y,z,side+.007,y,z,.013,bronze,.57,n)
    fork.brace(side,c.y,c.z,c.x,c.y,c.z,.0075,bronze,.57,n)
  }
}

export function messenger(low:boolean,metal:MeshStandardMaterial){
  const body=new Casting(low), fork=new Casting(low)
  pilotSites.forEach(({x,y,z},i)=>stormLamp(body,x,y-.986,z,i,low))
  bracket(body,fork,low)
  wiring(body,low)
  const fixtures=body.mesh(metal,'Three storm lamps and their messenger line')
  const slider=fork.mesh(metal,'Clevis').geometry
  const fixed=fixtures.geometry
  // The fork shares the static draw. Only its positions at the start
  // of the buffer move, and only while the dog is pulling the line.
  fixtures.geometry=mergeGeometries([slider,fixed])
  const vertices=fixtures.geometry.getAttribute('position')
  const rest=slider.getAttribute('position')
  fixed.dispose()
  slider.dispose()
  const anchor=pin.clone()
  let pressed=0
  function slide(p:number,near:number){
    const t=smoothstep(p,.18,.555)*(1-smoothstep(p,.826,.987))*(1-smoothstep(near,.79,1.04))
    if(t===pressed)return
    pressed=t
    anchor.copy(pin).addScaledVector(travel,t)
    for(let i=0;i<rest.count;i++) {
      vertices.setY(i,rest.getY(i)+t*travel.y)
      vertices.setZ(i,rest.getZ(i)+t*travel.z)
    }
    if('clearUpdateRanges' in vertices) {
      vertices.clearUpdateRanges()
      vertices.addUpdateRange(0,rest.count*3)
    }
    vertices.needsUpdate=true
  }
  return {fixtures,anchor,slide}
}
