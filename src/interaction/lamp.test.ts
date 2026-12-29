import assert from 'node:assert/strict'
import test from 'node:test'
import {PerspectiveCamera,Scene,Vector3} from 'three'
import {STEP,type Context} from '../api'
import {setShelter} from '../journey/safety'
import {roadX,roadY} from '../layout'
import {advanceStory,berth,courses,direction,errorAngle,opening,stations} from '../story/state'
import {gestures} from './gestures'
import {stationInput} from './tasks'
import {track} from '../camera/track'

type Point=[number,number]
function optics(touch=false){
  const w=touch?390:1366,h=touch?844:768, held=new Set<number>()
  const canvas=Object.assign(new EventTarget(),{
    clientWidth:w,clientHeight:h,dataset:{} as Record<string,string>,style:{},focus(){},
    getBoundingClientRect:()=>({left:0,top:0,width:w,height:h}),
    setPointerCapture:(id:number)=>held.add(id),releasePointerCapture:(id:number)=>held.delete(id),
    hasPointerCapture:(id:number)=>held.has(id),
  })
  const camera=new PerspectiveCamera(touch?66:56,w/h,.075,650)
  camera.position.copy(stations[0]).add(new Vector3(2.5,2,12))
  camera.updateMatrixWorld(true)
  function point(v:Vector3):Point{
    const p=v.clone().project(camera)
    return [(1+p.x)*w/2,(1-p.y)*h/2]
  }
  const source=point(stations[0]),target=point(stations[1])
  for(const [x,y] of [source,target])assert.ok(x>0&&x<w&&y>0&&y<h,'both optics start in frame')
  const s=opening(),sim={time:12,tick:720,moon:1,sea:-.94,sample:()=>({surface:-.94,depth:0})}
  const ctx={canvas,camera,scene:new Scene(),story:s,keeper:{},sim,moonPosition:new Vector3(),
    moonRadius:1,controls:{pitch:0,yaw:0,zoom:1}} as unknown as Context
  const k=ctx.keeper
  function stepTo(gap:number){
    const z=stations[0].z+gap
    const yaw=Math.atan2(roadX(z+.24)-roadX(z-.24),.48)
    Object.assign(k,{x:roadX(z),y:roadY(z),z,speed:gap?1.13:0,yaw,home:false})
    s.stop=gap?null:'signal'
  }
  stepTo(.269)
  s.secured=s.rescued=true
  s.pet.set(k.x+.3,k.y,k.z+.62)
  // Register capture first on Node's flat EventTarget.
  let orbit:ReturnType<typeof gestures>,calls=0
  const keys=new EventTarget(),prior=Object.getOwnPropertyDescriptor(globalThis,'window')
  function bind(){
    Object.defineProperty(globalThis,'window',{value:keys,configurable:true})
    try{return stationInput(ctx,new AbortController().signal,()=>false,
      (id,x,y)=>orbit.adopt(id,x,y),id=>orbit.takeOrbit(id))}
    finally{
      if(prior)Object.defineProperty(globalThis,'window',prior)
      else Reflect.deleteProperty(globalThis,'window')
    }
  }
  const input=bind()
  orbit=gestures(ctx,new AbortController().signal,name=>{if(name==='whistle')calls++})
  function send(type:string,[clientX,clientY]:Point=source,pointerId=1){
    canvas.dispatchEvent(Object.assign(new Event(type==='lost'?'lostpointercapture':'pointer'+type),
      {clientX,clientY,button:0,pointerType:touch?'touch':'mouse',pointerId}))
  }
  function tick(n:number){
    for(let i=0;i<n;i++){sim.time+=STEP;sim.tick++;advanceStory(ctx,STEP);input.update(STEP)}
  }
  function space(type:string){keys.dispatchEvent(Object.assign(new Event(type),{code:'Space'}))}
  function free(){assert.equal(held.size,0);assert.equal(canvas.dataset.dragging,undefined)}
  return {ctx,k,s,source,target,point,send,stepTo,tick,space,free,drag:()=>canvas.dataset.dragging,
    calls:()=>calls,cancel(){input.cancel();orbit()}}
}

test('the final lamp step preserves a held bearing or the last sample on release',()=>{
  for(const touch of [false,true])for(const held of [true,false]){
    const f=optics(touch),before=errorAngle(f.s,0)
    f.send('down')
    if(held)f.send('move',f.target)
    f.tick(21)
    assert.equal(errorAngle(f.s,0),before)
    assert.equal(f.s.charge,0)
    f.stepTo(0)
    if(!held)f.send('up',f.target)
    f.tick(3)
    assert.ok(errorAngle(f.s,0)<1e-8)
    assert.equal(f.s.lit[0],false)
    if(held)f.send('up',f.target)
    f.free()
    f.tick(18)
    assert.equal(f.s.lit[0],true)
    assert.equal(f.s.lit[1],false)
    assert.equal(f.ctx.controls.yaw,0)
    assert.equal(f.ctx.controls.pitch,0)
  }
})

test('the pole, open water, wrong direction and an ineligible approach remain ordinary drags',()=>{
  for(const reason of ['pole','water','beam','away','too far','turned','shelter','aboard','lit','stop']){
    const f=optics()
    let from=f.source,to=f.target
    if(reason==='pole')from=f.point(stations[0].clone().add(new Vector3(0,-1.22,0)))
    if(reason==='water')from=[f.source[0]-115,f.source[1]-46]
    if(reason==='beam'){
      const ray=new Vector3()
      direction(f.s,0,ray)
      from=f.point(stations[0].clone().addScaledVector(ray,7))
    }
    if(reason==='away')to=[from[0]-106,from[1]+38]
    if(reason==='too far')f.stepTo(.35)
    if(reason==='turned')f.k.yaw+=Math.PI
    if(reason==='shelter')setShelter(f.k,-36)
    if(reason==='aboard')f.s.rescued=false
    if(reason==='lit')f.s.lit[0]=true
    if(reason==='stop')f.s.stop='skiff'
    f.send('down',from)
    f.send('move',to)
    assert.equal(f.drag(),'orbit',reason)
    f.send('move',f.target)
    f.send('up',f.target)
    f.free()
    assert.ok(f.ctx.controls.yaw||f.ctx.controls.pitch,reason)
  }
})

test('a receiver clipped at press or before intent leaves the stroke to orbit',()=>{
  for(const clippedAtPress of [true,false]){
    const f=optics(true),{camera,canvas}=f.ctx
    const start=camera.position.clone(),up=new Vector3(0,1,0)
    function frame(clipped:boolean){
      // Orbit around the drum, keeping the press exactly on its housing.
      const angle=clipped ? .24 : 0
      camera.position.copy(start).sub(stations[0]).applyAxisAngle(up,angle).add(stations[0])
      camera.rotation.y=angle
      camera.updateMatrixWorld(true)
      const [x,y]=f.point(stations[0])
      assert.ok(Math.hypot(x-f.source[0],y-f.source[1])<1e-6)
      assert.equal(f.point(stations[1])[0]>canvas.clientWidth,clipped)
    }
    frame(clippedAtPress)
    f.send('down')
    frame(!clippedAtPress)
    f.send('move',f.target)
    assert.equal(f.drag(),'orbit')
    assert.ok(f.ctx.controls.yaw)
    f.send('up',f.target)
    f.free()
  }
})

test('the player still aims after landing and can move off the relay before the catch',()=>{
  const f=optics()
  f.send('down')
  f.send('move',f.target)
  f.stepTo(0)
  f.tick(3)
  assert.ok(errorAngle(f.s,0)<1e-8)
  f.send('move',[f.target[0]+93,f.target[1]+75])
  f.tick(19)
  assert.ok(errorAngle(f.s,0)>.1)
  assert.equal(f.s.charge,0)
  assert.equal(f.s.lit[0],false)
  f.send('up',[f.target[0]+4,f.target[1]-3])
  f.tick(18)
  assert.equal(f.s.lit[0],true)
  f.free()
})

test('an abandoned approach cannot aim for the player on arrival',()=>{
  for(const reason of ['cancel','lost','up','blur','shelter','retreat','turn']){
    const f=optics(),before=errorAngle(f.s,0)
    f.send('down')
    f.send('move',f.target)
    f.tick(4)
    assert.equal(f.drag(),'story',reason)
    if(reason==='blur')f.cancel()
    else if(reason==='shelter')setShelter(f.k,-36)
    else if(reason==='retreat')f.stepTo(.41)
    else if(reason==='turn')f.k.yaw+=Math.PI
    else f.send(reason,f.target)
    f.tick(2)
    f.free()
    setShelter(f.k,null)
    f.stepTo(0)
    f.tick(35)
    assert.equal(errorAngle(f.s,0),before,reason)
    assert.equal(f.s.lit[0],false)
    f.send('down')
    f.send('up',f.target)
    f.tick(18)
    assert.equal(f.s.lit[0],true,reason)
    f.free()
  }
})

test('a companion tap, two fingers, active target snap and both Space controls survive',()=>{
  const f=optics(true)
  const friend=f.point(f.s.pet.clone().add(new Vector3(0,.22,0)))
  f.send('down',friend)
  f.send('up',friend)
  assert.equal(f.calls(),1)
  f.send('down')
  f.send('down',f.target,2)
  assert.equal(f.drag(),'zoom')
  f.send('up',f.target,2)
  f.send('up')
  f.free()
  f.stepTo(0)
  f.space('keydown')
  f.tick(160)
  f.space('keyup')
  assert.equal(f.s.lit[0],true)
  f.s.stop='beacon'
  f.s.pipLine=1
  f.send('down',f.target)
  f.send('up',f.target)
  assert.equal(f.s.shutter.ordered,1)
  f.space('keydown')
  f.tick(220)
  f.space('keyup')
  assert.equal(f.s.shutter.sent,3)
  assert.equal(f.s.lit[1],true)
  f.free()
})

const {left,right,up,down}=courses[0]
function shaft(f:ReturnType<typeof optics>,reach:number){
  const d=direction(f.s,0,new Vector3())
  return f.point(stations[0].clone().addScaledVector(d,reach))
}

test('a nudge on the drum or beam starts from the existing bearing and can be undone',()=>{
  for(const touch of [false,true])for(const reach of [0,7]){
    const f=optics(touch)
    f.stepTo(0)
    const from=shaft(f,reach)
    const u=f.s.aim[0],v=f.s.tilt[0]
    f.send('down',from)
    assert.equal(f.drag(),'story')
    assert.equal(f.s.aim[0],u)
    assert.equal(f.s.tilt[0],v)
    for(const [dx,dy] of [[4,0],[0,4],[-4,0],[0,-4]]){
      f.send('move',[from[0]+dx,from[1]+dy])
      const yaw=(f.s.aim[0]-u)*(right-left),rise=(f.s.tilt[0]-v)*(up-down)
      const label=[touch,reach,dx,dy,yaw,rise].join('/')
      assert.ok(Math.hypot(yaw,rise)<.024,label)
      assert.ok(yaw*dx-rise*dy>0,label)
      assert.ok(Math.abs(yaw*dy+rise*dx)<.01,label)
      f.send('move',from)
      assert.equal(f.s.aim[0],u)
      assert.equal(f.s.tilt[0],v)
    }
    f.send('up',from)
    f.free()
    assert.equal(f.s.aim[0],u)
    assert.equal(f.s.tilt[0],v)
    assert.equal(f.ctx.controls.yaw,0)
    assert.equal(f.ctx.controls.pitch,0)
  }
})

test('the beam follows a full stroke to the relay without jumping on the way',()=>{
  for(const touch of [false,true]){
    const f=optics(touch)
    f.stepTo(0)
    const [x,y]=f.source,dx=f.target[0]-x,dy=f.target[1]-y
    const steps=Math.ceil(Math.hypot(dx,dy)/4)
    f.send('down')
    let peak=0, arc=0
    for(let i=1;i<=steps;i++){
      const u=f.s.aim[0],v=f.s.tilt[0]
      f.send('move',[x+dx*i/steps,y+dy*i/steps])
      const jump=Math.hypot((f.s.aim[0]-u)*(right-left),(f.s.tilt[0]-v)*(up-down))
      if(errorAngle(f.s,0)>1e-8)peak=Math.max(peak,jump)
      arc+=jump
      if(i<steps*.8)assert.equal(f.s.lit[0],false)
      f.tick(1)
    }
    assert.ok(peak<.04,'largest step before the detent '+peak)
    assert.ok(arc<1.2,'angular travel '+arc)
    assert.ok(errorAngle(f.s,0)<1e-8)
    f.send('up',f.target)
    f.free()
    f.tick(18)
    assert.equal(f.s.lit[0],true)
    assert.equal(f.s.lit[1],false)
  }
})

test('a single sample and a continuous drag agree, then a fresh grip starts there',()=>{
  for(const touch of [false,true])for(const n of [1,20]){
    const f=optics(touch)
    f.stepTo(0)
    const [x,y]=f.source,dx=f.target[0]-x,dy=f.target[1]-y
    f.send('down')
    for(let i=1;i<=n;i++)f.send('move',[x+dx*i/(2*n),y+dy*i/(2*n)])
    const u=f.s.aim[0],v=f.s.tilt[0]
    f.send('cancel')
    f.free()
    f.tick(20)
    assert.equal(f.s.lit[0],false)
    const other=optics(touch)
    other.stepTo(0)
    other.send('down')
    other.send('up',[x+dx/2,y+dy/2])
    other.free()
    assert.ok(Math.abs(other.s.aim[0]-u)<1e-9)
    assert.ok(Math.abs(other.s.tilt[0]-v)<1e-9)
    f.send('down')
    f.send('move',[x+4,y])
    assert.ok(Math.hypot((f.s.aim[0]-u)*(right-left),(f.s.tilt[0]-v)*(up-down))<.024)
    f.send('up',f.target)
    f.tick(18)
    assert.equal(f.s.lit[0],true)
    f.free()
  }
})

test('an approach can miss on purpose while the camera advances, then reverse into the lens',()=>{
  for(const touch of [false,true]){
    const f=optics(touch),{camera}=f.ctx
    const [x,y]=f.source,u=f.s.aim[0],v=f.s.tilt[0]
    f.send('down')
    f.send('move',[x+8,y-2])
    f.tick(6)
    f.stepTo(0)
    f.tick(1)
    for(let i=0;i<12;i++){
      camera.position.z-=.03
      camera.position.x+=.01
      camera.updateMatrixWorld(true)
      f.send('move',[x+4,y])
      assert.ok(f.s.aim[0]>u && f.s.aim[0]-u<.01)
      assert.equal(f.s.tilt[0],v)
      f.send('move',f.source)
      assert.equal(f.s.aim[0],u)
      assert.equal(f.s.tilt[0],v)
      f.tick(1)
    }
    const lens=f.point(stations[1])
    f.send('move',lens)
    f.tick(3)
    assert.ok(f.s.charge>0)
    f.send('move',[x+200,y+165])
    f.tick(24)
    assert.ok(errorAngle(f.s,0)>.2)
    assert.equal(f.s.charge,0)
    assert.equal(f.s.lit[0],false)
    f.send('up',lens)
    f.free()
    f.tick(18)
    assert.equal(f.s.lit[0],true)
  }
})

function touchStation(kind:'beacon'|'skiff',touch=true){
  const f=optics(touch)
  f.s.stop=kind
  if(kind==='beacon'){
    f.s.lit[0]=true
    f.s.pipLine=1
    return {...f,at:f.target}
  }
  f.s.secured=f.s.rescued=false
  f.ctx.camera.position.copy(f.s.skiff).add(new Vector3(0,3,25))
  f.ctx.camera.updateMatrixWorld()
  return {...f,at:f.point(f.s.skiff)}
}

test('a pinch starts at the latest contact on a grounded hull or held shutter',()=>{
  for(const kind of ['skiff','beacon'] as const)for(const slip of [2,5,7]){
    const f=touchStation(kind),queued=kind==='beacon'&&slip===7
    if(queued){f.send('down',f.at);f.send('up',f.at);f.tick(4)}
    const x=f.at[0]+slip,y=f.at[1]+slip/2
    f.send('down',f.at)
    f.send('move',[x,y])
    if(slip===5)f.tick(22)
    assert.equal(f.drag(),'story')
    const age=f.s.shutter.age
    f.send('down',[x-100,y],2)
    assert.equal(f.drag(),'zoom',kind+' slip '+slip)
    assert.equal(f.s.shutter.held,0)
    assert.equal(f.s.shutter.age,queued?age:0)
    f.send('move',[x-120,y],2)
    assert.ok(Math.abs(f.ctx.controls.zoom-1.2)<1e-8)
    f.send('up',[x-120,y],2)
    f.s.afloat=true
    f.send('up',[x,y])
    f.free()
    f.tick(180)
    assert.equal(f.s.haul,0)
    assert.equal(f.s.callAt,-100)
    assert.equal(f.s.shutter.sent,Number(queued))
    assert.equal(f.s.shutter.ordered,Number(queued))
  }
})

test('a second finger can still take the moon after slipping on an idle control',()=>{
  for(const kind of ['skiff','beacon'] as const){
    const f=touchStation(kind)
    const moon=f.ctx.moonPosition.copy(f.ctx.camera.position).add(new Vector3(0,4,-11))
    const [x,y]=f.point(moon)
    f.send('down',f.at)
    f.send('move',[f.at[0]+6,f.at[1]])
    f.send('down',[x,y],2)
    f.send('up',f.at)
    assert.equal(f.drag(),'moon')
    f.send('up',[x,y+115],2)
    assert.ok(f.ctx.sim.moon<.5)
    f.free()
    assert.equal(f.s.shutter.ordered,0)
    assert.equal(f.s.haul,0)
  }
})

test('sliding on the sand does not bank a haul and an active pull keeps the line',()=>{
  const f=touchStation('skiff'),[x,y]=f.at
  f.send('down',f.at)
  f.send('move',[x+42,y])
  f.s.afloat=true
  f.send('up',[x+42,y])
  assert.equal(f.s.haul,0)
  f.send('down',f.at)
  f.send('move',[x+40,y])
  const load=f.s.haul
  assert.ok(load>0)
  for(const afloat of [true,false]){
    f.s.afloat=afloat
    f.send('move',[x+40,y])
    f.send('down',[x-100,y],2)
    assert.equal(f.drag(),'story')
    f.send('up',[x-100,y],2)
  }
  f.send('up',[x+40,y])
  f.free()
  assert.equal(f.s.haul,load)
})

test('grabbing the skiff takes the line from Space at its current length',()=>{
  for(const touch of [false,true]){
    const f=touchStation('skiff',touch),[x,y]=f.at
    f.s.afloat=true
    f.space('keydown')
    f.tick(5)
    // A miss leaves the keyboard in charge.
    f.send('down',[x-90,y-105])
    assert.equal(f.drag(),'orbit')
    f.tick(6)
    f.send('up',[x-90,y-105])
    const start=f.s.haul
    assert.ok(Math.abs(start-11*STEP*.46)<1e-10)
    f.send('down',f.at)
    f.tick(12)
    assert.equal(f.s.haul,start)
    f.space('keyup')
    f.space('keydown')
    f.tick(3)
    assert.equal(f.s.haul,start)
    // A release-only sample and a second grip before the next tick
    // each draw the same fraction of the remaining line.
    f.send('up',[x+20,y])
    const first=f.s.haul,fraction=(first-start)/(1-start)
    assert.ok(fraction>0&&fraction<.24)
    f.send('down',f.at)
    f.send('move',[x+20,y])
    const second=first+fraction*(1-first)
    assert.ok(Math.abs(f.s.haul-second)<1e-10)
    f.send('up',[x+20,y])
    f.free()
    f.tick(4)
    assert.ok(Math.abs(f.s.haul-second)<1e-10)
    f.space('keyup')
    f.space('keydown')
    f.tick(1)
    f.space('keyup')
    assert.ok(Math.abs(f.s.haul-second-STEP*.46)<1e-10)
  }
})

test('a loaded hand ignores dry travel in either direction and resumes where it refloats',()=>{
  for(const dry of [-65,65])for(const wet of [0,8]){
    const f=touchStation('skiff'),[x,y]=f.at
    f.s.afloat=true
    f.send('down',f.at)
    f.send('move',[x+24,y])
    const load=f.s.haul
    assert.ok(load>0&&load<.4)
    f.s.hauled=load/3
    f.s.afloat=false
    const stop=x+24+dry
    f.send('move',[x+24+dry/2,y])
    f.send('move',[stop,y])
    f.send('down',[stop-100,y],2)
    assert.equal(f.drag(),'story')
    f.send('up',[stop-100,y],2)
    assert.equal(f.s.haul,load)
    f.s.afloat=true
    f.send('up',[stop+wet,y])
    f.free()
    assert.ok(Math.abs(f.s.haul-(load+(1-load)*load*wet/24))<1e-10)
  }
})

test('cancel keeps a completed pull, a tap draws a handspan and a paw tap calls Pip',()=>{
  for(const reason of ['cancel','lost','blur']){
    const f=touchStation('skiff'),[x,y]=f.at
    f.s.afloat=true
    f.space('keydown')
    f.send('down',f.at)
    f.send('move',[x+16,y])
    const load=f.s.haul
    assert.ok(load>0)
    if(reason==='blur')f.cancel()
    else f.send(reason,[x+90,y])
    f.send('up',[x+90,y])
    f.free()
    f.tick(6)
    assert.equal(f.s.haul,load)
    f.space('keyup')
    f.s.pet.copy(f.s.skiff).x+=1
    const [u,v]=f.point(f.s.pet)
    f.send('down',[u,v])
    f.send('up',[u+5,v])
    assert.equal(f.s.callAt,f.ctx.sim.time)
    assert.equal(f.s.haul,load)
    f.send('down',f.at)
    f.send('up',[x+2,y])
    f.free()
    assert.equal(f.s.haul,load+.245)
  }
})

function skiffLine(touch:boolean,roll=0){
  const f=touchStation('skiff',touch)
  f.ctx.camera.rotation.z=roll
  f.ctx.camera.updateMatrixWorld()
  f.s.afloat=true
  const at=f.point(f.s.skiff),[x,y]=at,[a,b]=f.point(berth)
  const span=Math.hypot(a-x,b-y),ux=(a-x)/span,uy=(b-y)/span
  const travel=.72*span
  assert.ok(travel>57&&travel<347)
  const to=(along:number,across=0):Point=>[x+along*ux-across*uy,y+along*uy+across*ux]
  return {...f,at,to,travel}
}

test('a slip on an idle floating skiff leaves a pinch or the moon available',()=>{
  for(const pinch of [true,false])for(const [order,along] of [[0,-4],[.94,5],[.98,-6],[1,6]]){
    const f=skiffLine(true),[x,y]=f.to(along)
    f.s.haul=order
    f.s.hauled=order ? .21 : 0
    f.send('down',f.at)
    f.send('move',[x,y])
    assert.equal(f.s.haul,order)
    if(pinch){
      f.send('down',[x-100,y],2)
      assert.equal(f.drag(),'zoom')
      f.send('move',[x-120,y],2)
      assert.ok(Math.abs(f.ctx.controls.zoom-1.2)<1e-8)
      f.send('up',[x-120,y],2)
    }else{
      const moon=f.ctx.moonPosition.copy(f.ctx.camera.position).add(new Vector3(0,4,-11))
      const [u,v]=f.point(moon)
      f.send('down',[u,v],2)
      assert.equal(f.drag(),'moon')
      f.send('up',[u,v+115],2)
      assert.ok(f.ctx.sim.moon<.5)
    }
    f.send('up',[x,y])
    f.free()
    assert.equal(f.s.haul,order)
    assert.equal(f.s.callAt,-100)
  }
})

test('a hand that has worked the line keeps it after returning to the start',()=>{
  for(const [order,along] of [[0,4],[.98,-7],[.4,-4]]){
    const f=skiffLine(true),[x,y]=f.at
    f.s.haul=order
    f.send('down',f.at)
    f.send('move',f.to(along))
    assert.notEqual(f.s.haul,order)
    f.send('move',f.at)
    assert.equal(f.s.haul,order)
    f.send('down',[x-100,y],2)
    assert.equal(f.drag(),'story')
    f.send('up',[x-100,y],2)
    f.send('up',f.at)
    f.free()
    assert.equal(f.s.haul,order)
  }
})

test('sideways travel outside the slack keeps the skiff grip even at a stop',()=>{
  for(const [order,along] of [[0,-4],[1,4]]){
    const f=skiffLine(true),[x,y]=f.at
    f.s.haul=order
    f.send('down',f.at)
    f.send('move',f.to(along,5))
    f.send('move',f.at)
    f.send('down',[x-100,y],2)
    assert.equal(f.drag(),'story')
    f.send('up',[x-100,y],2)
    f.send('up',f.at)
    assert.equal(f.s.haul,order)
    f.free()
  }
})

test('a slight slip leaves the original skiff stroke available to one finger',()=>{
  const f=skiffLine(true)
  f.send('down',f.at)
  f.send('move',f.to(-4))
  f.send('up',f.to(12))
  f.free()
  assert.ok(Math.abs(f.s.haul-12/f.travel)<1e-8)
})

test('a fresh hand can ease a full pull back along the tow, even on release alone',()=>{
  for(const touch of [false,true])for(const roll of [0,.65,2.75])for(const dense of [false,true]){
    const f=skiffLine(touch,roll)
    f.send('down',f.at)
    f.send('up',f.to(f.travel))
    assert.equal(f.s.haul,1)
    f.send('down',f.at)
    f.s.hauled=.24 // travel already paid while the fresh hand waits
    const half=f.to(-(6+f.travel)/2,12)
    if(dense){
      f.send('move',f.to(-11))
      f.s.hauled=.38
      f.send('move',half)
      assert.ok(Math.abs(f.s.haul-.59)<1e-10)
      f.s.hauled=.64 // the skiff coasts past the eased order
    }
    f.send('up',half)
    f.free()
    assert.ok(Math.abs(f.s.haul-.59)<1e-10)
  }
})

test('slack leaves a full order intact until a deliberate reverse and return',()=>{
  const f=skiffLine(true,.5)
  for(let i=0;i<4;i++){f.send('down',f.at);f.send('up',f.at)}
  assert.equal(f.s.haul,.98)
  for(const order of [.98,.94,1]){
    f.s.haul=order
    f.s.hauled=.2
    f.send('down',f.at)
    f.send('up',f.to(-2))
    assert.equal(f.s.haul,order)
    f.send('down',f.at)
    for(const dx of [6,0,-6]){
      f.send('move',f.to(dx,40))
      assert.equal(f.s.haul,order)
    }
    f.send('move',f.to(-f.travel-5))
    assert.ok(Math.abs(f.s.haul-.2)<1e-10)
    f.send('move',f.to(-7))
    f.send('move',f.to(-6))
    assert.ok(f.s.haul<=.94-1e-5)
    f.send('move',f.at)
    assert.equal(f.s.haul,order)
    f.send('up',f.to(10))
    assert.equal(f.s.haul,1)
    f.free()
  }
})

test('coasting to the cleat cannot turn a retreat into the last notch',()=>{
  const f=skiffLine(false)
  f.s.haul=1
  f.s.hauled=.94-1e-12
  f.send('down',f.at)
  f.send('move',f.to(-8))
  f.s.hauled=.94
  f.send('up',f.to(-7))
  assert.ok(Math.abs(f.s.haul-.93999)<1e-12)
  f.send('down',f.at)
  f.send('up',f.to(-9))
  assert.ok(Math.abs(f.s.haul-.93999)<1e-12)
  f.free()
})

test('grounding midway through a reverse drops all dry motion and its old origin',()=>{
  const f=skiffLine(true)
  f.s.haul=1
  f.s.hauled=.31
  f.send('down',f.at)
  f.send('move',f.to(-(6+f.travel)/2))
  const eased=f.s.haul
  assert.ok(Math.abs(eased-.625)<1e-10)
  f.s.hauled=.64 // the bow coasts a little beyond the held order
  f.s.afloat=false
  f.send('move',f.to(45))
  f.send('move',f.to(-20))
  f.s.afloat=true
  f.send('up',f.to(-20))
  assert.equal(f.s.haul,eased)
  f.free()
})

test('a hand can hold the drum where Space left it, then finish aiming',()=>{
  for(const touch of [false,true]){
    const f=optics(touch)
    f.stepTo(0)
    f.space('keydown')
    const before=errorAngle(f.s,0)
    f.send('down',[30,30])
    assert.equal(f.drag(),'orbit')
    f.tick(6)
    f.send('up',[30,30])
    const miss=errorAngle(f.s,0)
    assert.ok(miss<before)
    f.send('down')
    assert.equal(f.drag(),'story')
    f.tick(120)
    assert.equal(errorAngle(f.s,0),miss)
    assert.equal(f.s.lit[0],false)
    f.space('keyup')
    f.send('up',f.target)
    f.tick(20)
    f.free()
    assert.equal(f.s.lit[0],true)
  }
})

test('taking the shutter from Space keeps exactly the committed flashes',()=>{
  for(const end of ['up','cancel','lost','pinch'])for(const count of [1,2,3]){
    const f=touchStation('beacon',end==='pinch'),[x,y]=f.at
    f.space('keydown')
    f.tick(54*(count-1)+(count===3?42:6))
    const r=f.s.shutter,age=r.age
    assert.equal(r.ordered,count)
    f.send('down',f.at)
    assert.equal(f.drag(),'story')
    if(end==='pinch'){
      f.send('down',[x-100,y],2)
      assert.equal(f.drag(),'zoom')
      f.send('up',[x-100,y],2)
      f.send('up',f.at)
    }else f.send(end,f.at)
    f.free()
    assert.equal(r.age,age)
    f.tick(220)
    assert.equal(r.sent,count)
    assert.equal(r.ordered,count)
    f.space('keyup')
    if(count<3){
      f.send('down',f.at)
      assert.equal(r.held,count+1)
      f.send('up',f.at)
      f.free()
      f.space('keydown')
      f.tick(160)
      f.space('keyup')
    }
    assert.equal(f.s.lit[1],true)
  }
})

// Use the settled view at the lamp, including the portrait lens. The
// recorded strokes below are in CSS pixels on the two original screens.
function relayView(touch:boolean){
  const f=optics(touch),{camera,canvas}=f.ctx
  f.stepTo(0)
  const width=touch?393:1440,height=touch?852:900
  Object.assign(canvas,{clientWidth:width,clientHeight:height,
    getBoundingClientRect:()=>({left:0,top:0,width,height})})
  camera.aspect=width/height
  const pose=track(36,camera.aspect,0)
  camera.position.set(pose.x,pose.y,pose.z)
  camera.rotation.set(pose.pitch,pose.yaw,0,'YXZ')
  camera.fov=pose.fov
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
  function point(p:Vector3):Point{
    const q=p.clone().project(camera)
    return [(1+q.x)*width/2,(1-q.y)*height/2]
  }
  return {...f,point,source:point(stations[0]),target:point(stations[1])}
}

test('a long phone stroke through the relay still needs the ordinary catch time',()=>{
  for(const samples of [1,64]){
    const f=relayView(true)
    f.send('down',[74,514])
    assert.equal(f.drag(),'story')
    // Some devices only report the final point on release.
    for(let i=1;i<samples;i++)f.send('move',[74+281*i/samples,514-169*i/samples])
    f.send('up',[355,345])
    f.free()
    assert.equal(f.s.charge,0)
    f.tick(15)
    assert.ok(f.s.charge>0)
    assert.equal(f.s.lit[0],false)
    f.tick(1)
    assert.equal(f.s.lit[0],true)
    assert.equal(f.s.lit[1],false)
    assert.equal(f.s.shutter.ordered,0)
  }
})

test('the same distant landmark is a high miss in the wide view',()=>{
  const f=relayView(false)
  f.send('down',[260,623])
  assert.equal(f.drag(),'story')
  f.send('up',[1168,222])
  f.free()
  f.tick(20)
  assert.equal(f.s.charge,0)
  assert.equal(f.s.lit[0],false)
  f.send('down',[268,608])
  f.send('up',[789,440])
  f.free()
  f.tick(16)
  assert.equal(f.s.lit[0],true)
})

test('a long stroke can leave the relay on either side and return before it catches',()=>{
  for(const side of [-1,1]){
    const f=relayView(true),[x,y]=f.source
    const dx=f.target[0]-x,dy=f.target[1]-y
    const end:Point=[x+1.65*dx,y+1.65*dy]
    const offset=side*88/Math.hypot(dx,dy)
    f.send('down',f.source)
    f.send('move',end)
    f.tick(7)
    assert.ok(f.s.charge>0)
    f.send('move',[end[0]-offset*dy,end[1]+offset*dx])
    // Compare the projected shaft and finger on the same side of the
    // bearing, without counting the detent's remaining pull.
    const ray=direction(f.s,0,new Vector3(),0)
    const [u,v]=f.point(stations[0].clone().addScaledVector(ray,7))
    assert.ok(side*(dx*(v-y)-dy*(u-x))>0)
    f.tick(20)
    assert.equal(f.s.charge,0)
    assert.equal(f.s.lit[0],false)
    f.send('up',end)
    f.free()
    f.tick(16)
    assert.equal(f.s.lit[0],true)
  }
})

test('a completed tow frees the next lamp even while the old finger stays down',()=>{
  const f=skiffLine(false)
  f.send('down',f.at)
  f.send('move',f.to(f.travel))
  assert.equal(f.s.haul,1)
  assert.equal(f.drag(),'story')
  // The skiff ties up, Pip lands and journey retires the stop.
  f.s.hauled=1
  f.s.secured=f.s.rescued=true
  f.s.stop=null
  f.tick(1)
  f.stepTo(0)
  const miss=errorAngle(f.s,0)
  f.space('keydown')
  f.tick(3)
  f.space('keyup')
  assert.ok(errorAngle(f.s,0)<miss)
  f.free()
  f.send('up',f.at)
  assert.equal(f.s.haul,1)
})

test('the old grip on a seated lamp cannot swallow the next call to Pip',()=>{
  const f=optics(true)
  f.stepTo(0)
  f.send('down')
  f.send('move',f.target)
  f.tick(6)
  assert.equal(f.drag(),'story')
  assert.ok(f.s.charge>0 && !f.s.lit[0])
  f.tick(12)
  assert.equal(f.s.lit[0],true)
  f.s.stop=null
  f.tick(1)
  assert.equal(f.s.pipLine,-1)
  f.space('keydown')
  f.space('keyup')
  assert.equal(f.s.pipLine,0)
  f.free()
  f.send('up',f.target)
  assert.equal(f.s.shutter.ordered,0)
})
