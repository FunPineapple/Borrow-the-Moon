import assert from 'node:assert/strict'
import test from 'node:test'
import {Group, Mesh, PerspectiveCamera, Scene, Vector3} from 'three'
import {STEP, type Context} from '../api'
import {stationEvents} from '../audio/stations'
import {setShelter} from '../journey/safety'
import keeper from '../keeper'
import {roadX, roadY} from '../layout'
import {createSim} from '../sim'
import {warningBell} from '../story/bell'
import {advanceStory, opening} from '../story/state'
import {finish} from '../story/workshop'
import {gestures} from './gestures'
import {stationInput} from './tasks'

// Stage a final step and then plant both feet. Use the live actor, rope,
// clapper, fixed-step input, native gesture arbitration and sound triggers.
function landing(touch=false) {
  const width=touch?390:1366,height=touch?844:768
  const captures=new Set<number>()
  const canvas=Object.assign(new EventTarget(),{
    clientWidth:width,clientHeight:height,style:{},dataset:{} as Record<string,string>,
    getBoundingClientRect:()=>({width,height,left:0,top:0}), focus(){},
    setPointerCapture(id:number){captures.add(id)},
    releasePointerCapture(id:number){captures.delete(id)},
    hasPointerCapture(id:number){return captures.has(id)},
  })
  const scene=new Scene(),sim=createSim(),story=opening()
  const camera=new PerspectiveCamera(touch?76:44,width/height,.075,650)
  const k={x:0,y:0,z:0,yaw:0,speed:0,raise:.62,stride:0,home:false,waiting:false,lantern:new Vector3()}
  const controls={yaw:0,pitch:0,zoom:1,reduced:touch,hidden:false}
  const ctx={canvas,camera,scene,sim,keeper:k,story,controls,moonPosition:new Vector3(),moonRadius:1} as unknown as Context
  const root=new Group(),metal=finish()
  scene.add(root)
  const bell=warningBell(root,metal,touch,story)
  const rope=root.getObjectByName('Braided bell rope')!,stock=root.getObjectByName('Verdigris and burnished lip')!
  const eye=rope.localToWorld(new Vector3(0,-1.25,0))
  const x=touch?172:642,y=touch?445:451
  const depth=9,focal=height*.5*camera.projectionMatrix.elements[5]
  camera.position.copy(eye).add(new Vector3((width/2-x)*depth/focal,(y-height/2)*depth/focal,depth))
  camera.updateMatrixWorld(true)
  const actor=keeper(ctx),wrist=scene.getObjectByName('Open hand')!
  let calls=0,strikes=0
  const sound=stationEvents(story,false,event=>{if(event==='bell')strikes++})
  const stationEventsController=new AbortController(),gestureEventsController=new AbortController()
  const previous=Object.getOwnPropertyDescriptor(globalThis,'window')
  const keys=new EventTarget()
  let input:ReturnType<typeof gestures>
  function register() {
    Object.defineProperty(globalThis,'window',{value:keys,configurable:true})
    try {
      // Node EventTarget dispatches in registration order. Match the browser's capture phase.
      return stationInput(ctx,stationEventsController.signal,()=>false,
        (id,px,py)=>input.adopt(id,px,py),id=>input.takeOrbit(id))
    } finally {
      if(previous)Object.defineProperty(globalThis,'window',previous)
      else Reflect.deleteProperty(globalThis,'window')
    }
  }
  const stations=register()
  input=gestures(ctx,gestureEventsController.signal,action=>{if(action==='whistle')calls++})
  function send(type:string,dx=0,dy=0,pointerId=1) {
    canvas.dispatchEvent(Object.assign(new Event(type==='lost'? 'lostpointercapture':'pointer'+type),{
      button:0,clientX:x+dx,clientY:y+dy,pointerId,pointerType:touch?'touch':'mouse',
    }))
  }
  function space(type:'keydown'|'keyup'){
    keys.dispatchEvent(Object.assign(new Event(type),{code:'Space',repeat:false}))
  }
  function cancel(){
    stations.cancel()
    input()
  }
  function place(distance:number){
    k.z=-61+distance
    k.x=roadX(k.z)
    k.y=roadY(k.z)
    k.speed=distance>0?1.15:0
    k.yaw=distance>0?.48:1.15
    story.stop=distance>0?null:'bell'
  }
  function reset(){
    cancel()
    sim.reset()
    sim.moon=1
    setShelter(k,null)
    Object.assign(story,opening(story))
    story.lit[0]=story.lit[1]=story.rescued=true
    story.beacon=story.pipLine=1
    place(.269)
    controls.yaw=controls.pitch=0
    controls.zoom=1
    calls=strikes=0
    actor.reset!()
    bell.reset!()
    sound.reset(false)
  }
  reset()
  function tick(n=1){
    for(let i=0;i<n;i++){
      sim.step(STEP)
      advanceStory(ctx,STEP)
      if(story.bell)story.stop=null
      actor.update!(STEP)
      bell.update!(STEP)
      stations.update(STEP)
      sound.update(sim.time,false)
      actor.render!(STEP,1)
      bell.render!(STEP,1)
    }
  }
  function ropePoint(level=-1.25){
    const p=rope.localToWorld(new Vector3(0,level,0)).project(camera)
    return [width*(p.x+1)/2-x,height*(1-p.y)/2-y] as const
  }
  function gap(){
    const hand=wrist.localToWorld(new Vector3(.0265,-.0298,0))
    return hand.distanceTo(rope.localToWorld(new Vector3(.095*Math.cos(.21),-1.25,-.095*Math.sin(.21))))
  }
  function free(){
    assert.equal(captures.size,0)
    assert.equal(canvas.dataset.dragging,undefined)
  }
  function dispose(){
    cancel()
    stationEventsController.abort()
    gestureEventsController.abort()
    actor.dispose!()
    root.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose()})
    metal.dispose()
  }
  return {canvas,ctx,k,sim,story,stock,controls,send,place,tick,free,gap,reset,cancel,dispose,space,eye,ropePoint,
    calls:()=>calls,strikes:()=>strikes}
}

test('a downward stroke waits for the hand, even without another move',()=>{
  for(const touch of [false,true]){
    const h=landing(touch)
    try {
      h.send('down')
      h.send('move',7,123)
      assert.equal(h.canvas.dataset.dragging,'story')
      h.tick(29)
      assert.equal(h.story.pull,0)
      assert.equal(h.stock.rotation.x,0)
      h.place(0)
      h.tick(5)
      assert.equal(h.story.pull,0)
      assert.equal(h.stock.rotation.x,0)
      h.tick(2)
      assert.equal(h.story.pull,1)
      assert.ok(h.gap()<.001)
      h.tick(4)
      h.send('up',7,123)
      h.free()
      h.tick(36)
      assert.equal(h.controls.pitch,0)
      assert.equal(h.controls.yaw,0)
      assert.equal(h.story.bell,1)
      assert.equal(h.strikes(),1)
    } finally {h.dispose()}
  }
})

test('release, interruption and a reversed stroke leave no deferred blow',()=>{
  const h=landing()
  try {
    for(const reason of ['cancel','lost','up','blur','whistle','shelter','away','reverse','timeout','reset']){
      h.reset()
      h.send('down')
      h.send('move',7,123)
      h.tick(4)
      switch(reason){
        case 'blur': h.cancel();break
        case 'reset': h.reset();break
        case 'whistle': h.story.callAt=h.sim.time;break
        case 'shelter': h.sim.moon=0;setShelter(h.k,-61);break
        case 'away': h.place(.35);break
        case 'reverse': h.send('move',0,0);break
        case 'timeout': h.tick(62);break
        default:h.send(reason,7,123)
      }
      h.tick()
      setShelter(h.k,null)
      h.place(0)
      h.tick(64)
      if(reason==='reverse')h.send('up')
      h.free()
      assert.equal(h.story.pull,0,reason)
      assert.equal(h.story.bell,0,reason)
      assert.equal(h.strikes(),0,reason)
      // The landing must still accept a fresh normal stroke.
      h.send('down')
      h.send('up',0,130)
      h.tick(18)
      h.free()
      assert.equal(h.story.bell,1,reason)
    }
  } finally {h.dispose()}
})

test('a pan, remote press or second finger keeps its ordinary meaning',()=>{
  const h=landing(true)
  try {
    for(const [x0,dx,dy] of [[0,90,0],[0,0,-75],[55,0,110]]){
      h.reset()
      h.send('down',x0)
      h.send('move',dx,dy)
      h.send('move',0,140)
      h.send('up',0,140)
      h.free()
      assert.ok(h.controls.yaw||h.controls.pitch)
      assert.equal(h.story.pull,0)
    }
    h.reset()
    h.place(.34)
    h.send('down')
    h.send('move',0,115)
    h.send('up',0,115)
    assert.ok(h.controls.pitch>0)
    h.free()
    for(const first of [0,18]){
      h.reset()
      h.send('down')
      if(first)h.send('move',0,first)
      h.send('down',100,0,2)
      assert.equal(h.canvas.dataset.dragging,'zoom')
      h.send('move',135,0,2)
      assert.ok(h.controls.zoom>1)
      h.send('up',135,0,2)
      h.send('up',0,first)
      h.free()
      assert.equal(h.story.pull,0)
    }
  } finally {h.dispose()}
})

test('last coordinates on pointerup qualify, but a short stroke cannot ring',()=>{
  const h=landing()
  try {
    for(const dy of [42,123]){
      h.reset()
      h.send('down')
      h.tick(29)
      h.place(0)
      h.tick(11)
      h.send('up',7,dy)
      assert.ok(h.story.pull>0)
      h.free()
      h.tick(34)
      assert.equal(h.story.bell,Number(dy===123))
    }
  } finally {h.dispose()}
})

test('the moon, a whistle and Space still own their original inputs',()=>{
  const h=landing()
  try {
    h.ctx.moonPosition.copy(h.eye)
    h.send('down')
    h.send('move',0,115)
    assert.equal(h.canvas.dataset.dragging,'moon')
    h.send('up',0,115)
    h.free()
    h.ctx.moonPosition.set(0,0,0)
    h.reset()
    h.story.pet.copy(h.eye)
    h.story.pet.y-=.2
    h.send('down')
    h.send('up')
    h.free()
    assert.equal(h.calls(),1)
    h.space('keydown')
    h.tick(29)
    h.place(0)
    h.tick(35)
    assert.equal(h.story.pull,0)
    h.space('keyup')
    h.space('keydown')
    h.tick(42)
    h.space('keyup')
    assert.equal(h.strikes(),1)
    h.free()
  } finally {h.dispose()}
})

test('an interruption drops a held bell pull but preserves normal releases and strikes',()=>{
  for(const mode of ['key','mouse','touch']){
    const h=landing(mode==='touch')
    try {
      for(const phase of ['held','short','released','committed','struck']){
        h.reset()
        h.place(0)
        h.tick(12)
        const short=phase==='short',dy=short?22:130
        if(mode==='key'){
          h.space('keydown')
          h.tick(short?12:26)
        }else{
          h.send('down')
          h.send('move',0,dy)
        }
        const label=mode+' '+phase
        assert.equal(h.story.bell,0,label)
        assert.ok(h.story.pull>0 && (h.story.pull<.78)===short,label)
        const release=()=>mode==='key'?h.space('keyup'):h.send('up',0,dy)
        if(short||phase==='released')release()
        if(phase==='committed'||phase==='struck'){
          h.tick(phase==='committed'?1:36)
          assert.equal(h.story.bell,1,label)
          if(phase==='struck')assert.equal(h.strikes(),1,label)
        }
        const load=h.story.pull
        h.cancel()
        if(!short&&phase!=='released')release()
        h.free()
        assert.equal(h.story.pull,phase==='held'?0:load,label)
        h.tick(36)
        const expected=Number(!short&&phase!=='held')
        assert.equal(h.story.bell,expected,label)
        assert.equal(h.strikes(),expected,label)
      }
    } finally {h.dispose()}
  }
})

test('a second grip catches the moving eye and takes up the remaining pull',()=>{
  for(const touch of [false,true]){
    const h=landing(touch)
    try {
      h.place(0)
      h.tick(36)
      const stroke=touch?48:84
      h.send('down')
      h.send('move',0,stroke)
      h.tick(36)
      h.send('up',0,stroke)
      h.free()
      const load=h.story.pull
      assert.ok(load>.7&&load<.76,'partial load '+load)
      const [x,y]=h.ropePoint()
      assert.ok(y>(touch?14:25),'projected drop '+y)
      h.send('down',x,y)
      assert.equal(h.canvas.dataset.dragging,'story','moving eye at '+x+','+y)
      h.send('up',x,y+2)
      h.free()
      assert.equal(h.story.pull,load)
      h.send('down',x,y)
      h.send('move',x,y+5)
      h.tick(3)
      assert.equal(h.story.bell,0)
      assert.equal(h.story.pull,load)
      h.send('up',x,y+18)
      h.free()
      h.tick(36)
      assert.equal(h.story.bell,1)
      assert.equal(h.strikes(),1)
      assert.equal(h.controls.pitch,0)
      assert.equal(h.controls.yaw,0)
    } finally {h.dispose()}
  }
})

test('a new grip on the hanging line keeps its tension through a reversal',()=>{
  for(const touch of [false,true]){
    const h=landing(touch)
    try {
      h.place(0)
      h.tick(36)
      const stroke=touch?33:58
      h.send('down')
      h.send('move',0,stroke)
      h.tick(22)
      h.send('up',0,stroke)
      h.tick(1)
      const load=h.story.pull
      assert.ok(load>.4&&load<.5)
      const [x,y]=h.ropePoint(-.7)
      h.send('down',x,y)
      assert.equal(h.canvas.dataset.dragging,'story')
      h.send('up',x,y-6)
      h.free()
      assert.equal(h.story.pull,load)
      h.send('down',x,y)
      h.send('move',x,y+12)
      assert.ok(h.story.pull>load&&h.story.pull<.68,'loaded line '+h.story.pull)
      h.send('move',x,y)
      assert.equal(h.story.pull,load)
      h.send('move',x,y-15)
      assert.ok(h.story.pull<load)
      h.send('cancel')
      h.free()
      h.tick(36)
      assert.equal(h.story.pull,0)
      assert.equal(h.strikes(),0)
    } finally {h.dispose()}
  }
})

test('quick taps and small tremors cannot walk a partial pull into a bell strike',()=>{
  for(const touch of [false,true]){
    const h=landing(touch)
    try {
      h.place(0)
      h.tick(36)
      for(const dy of [0,2,5,4,5,5,5,5,5,5,5,5,5,5]){
        const [x,y]=h.ropePoint()
        h.send('down',x,y)
        h.send('up',x,y+dy)
        h.free()
        assert.ok(h.story.pull<=.39)
        h.tick(1)
      }
      h.tick(36)
      assert.equal(h.story.pull,0)
      assert.equal(h.story.bell,0)
      assert.equal(h.strikes(),0)
    } finally {h.dispose()}
  }
})

test('a hand can catch a partial Space pull without ringing the bell',()=>{
  for(const touch of [false,true]){
    const h=landing(touch)
    try {
      h.place(0)
      h.tick(36)
      h.space('keydown')
      h.tick(12)
      const load=h.story.pull,[x,y]=h.ropePoint()
      assert.ok(load>.36&&load<.38)
      h.send('down',x,y)
      assert.equal(h.canvas.dataset.dragging,'story')
      h.tick(36)
      assert.equal(h.story.pull,load)
      assert.equal(h.story.bell,0)
      h.space('keyup')
      h.send('up',x,y+130)
      h.free()
      h.tick(36)
      assert.equal(h.strikes(),1)
    } finally {h.dispose()}
  }
})
