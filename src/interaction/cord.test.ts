import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import type { Context } from '../api'
import cameraSystem from '../camera'
import { roadX, roadY } from '../layout'
import { setShelter } from '../journey/safety'
import { peg } from '../story/cord'
import { opening } from '../story/state'
import { gestures } from './gestures'
import { callPip, friendAt } from './whistle'

type Point = [number,number]
function landing(width=1366,height=768,reduced=false) {
  const touch = width < height
  const held = new Set<number>()
  const rect = {left:12,top:17,width,height}
  const canvas = Object.assign(new EventTarget(),{
    clientWidth:width,clientHeight:height,dataset:{} as Record<string,string>,style:{},focus(){},
    getBoundingClientRect:()=>rect,
    setPointerCapture:(id:number)=>held.add(id),releasePointerCapture:(id:number)=>held.delete(id),
    hasPointerCapture:(id:number)=>held.has(id),
  })
  const camera = new PerspectiveCamera(44,width/height,.075,650)
  const story = opening()
  story.secured=story.rescued=story.lit[0]=true
  story.pet.set(roadX(-45.46)-.54,roadY(-45.46),-45.46)
  const ctx = {canvas,camera,story,moonPosition:new Vector3(0,30,0),moonRadius:1,
    controls:{reduced,yaw:0,pitch:0,zoom:1},keeper:{x:roadX(-46),y:roadY(-46),z:-46},
    sim:{moon:1,time:85,sea:-.98,sample:()=>({surface:-.98})}} as unknown as Context
  const view = cameraSystem(ctx)
  view.render!(30,1)
  const signal = new AbortController().signal
  let calls=0
  const input = gestures(ctx,signal,name=>{
    if(name==='whistle'){calls++;callPip(ctx)}
  })
  function point(v:Vector3,rise:number): Point {
    const p = v.clone()
    p.y+=rise
    p.project(camera)
    return [rect.left+width*(1+p.x)/2, rect.top+height*(1-p.y)/2]
  }
  const dog=point(story.pet,.25), eye=()=>point(peg,.065)
  const toward=(f:number):Point=>[dog[0]+(eye()[0]-dog[0])*f,dog[1]+(eye()[1]-dog[1])*f]
  function send(type:string,[clientX,clientY]:Point,pointerId=1) {
    canvas.dispatchEvent(Object.assign(new Event(type==='lost'?'lostpointercapture':'pointer'+type),
      {pointerType:touch?'touch':'mouse',clientX,clientY,pointerId,button:0}))
  }
  function free(){
    assert.equal(held.size,0)
    assert.equal(canvas.dataset.dragging,undefined)
  }
  return {ctx,canvas,story,input,dog,eye,toward,view,send,free,calls:()=>calls}
}

test('point to the red eye or tug it directly, then release to whistle without moving Pip',t=>{
  let shortest=Infinity
  for(const [w,h] of [[1366,768],[390,844],[320,568]])for(const reduced of [true,false])
    for(const tug of [true,false])for(const sparse of [true,false]) {
      const f=landing(w,h,reduced), p=f.story.pet.clone()
      const eye=f.eye(), from=tug?eye:f.dog
      const end:Point=tug?[eye[0]+2,eye[1]+28]:eye
      const gap=Math.hypot(eye[0]-f.dog[0],eye[1]-f.dog[1])
      shortest=Math.min(shortest,gap)
      const label=[w,h,reduced,tug,sparse,gap].join('/')
      f.send('down',from)
      if(!sparse) {
        f.send('move',[(from[0]+end[0])/2,(from[1]+end[1])/2])
        assert.equal(f.canvas.dataset.dragging,'story',label)
        assert.equal(f.story.pipLine,-1)
        assert.equal(f.calls(),0)
      }
      f.send('up',end)
      f.free()
      assert.equal(f.calls(),1,label)
      assert.equal(f.story.pipLine,0)
      assert.equal(f.story.pet.distanceTo(p),0)
      assert.equal(f.ctx.controls.yaw,0)
      assert.equal(f.ctx.controls.pitch,0)
      assert.equal(f.story.shutter.sent,0)
    }
  t.diagnostic('minimum Pip to loop distance in CSS pixels '+shortest)
})

test('ordinary orbit keeps its last move when a pan crosses both actors',()=>{
  for(const sparse of [false,true]){
    const f=landing(), eye=f.eye()
    const from:Point=[f.dog[0]+245,f.dog[1]+20]
    assert.equal(friendAt(f.ctx,...from,false),null)
    f.send('down',from)
    f.send('move',f.dog)
    if(!sparse)f.send('move',eye)
    f.send('up',eye)
    // The ordinary orbit handler tracks moves only. It does not use
    // a final pointerup coordinate to steer or to acquire another actor.
    const end=sparse?f.dog:eye
    assert.equal(f.calls(),0)
    assert.ok(Math.abs(f.ctx.controls.yaw+1.7*(end[0]-from[0])/1366)<1e-8)
    assert.ok(Math.abs(f.ctx.controls.pitch-.52*(end[1]-from[1])/768)<1e-8)
    f.free()
  }
})

test('a rejected line or short tug keeps its entire orbit travel',()=>{
  for(const path of ['away','side','short','tug']) {
    const f=landing(), eye=f.eye()
    const from=path==='side'||path==='tug'?eye:f.dog
    const end:Point=path==='short'?f.toward(.38):path==='side'?[eye[0]+38,eye[1]+3]:
      path==='tug'?[eye[0],eye[1]+9]:eye
    f.send('down',from)
    if(path==='away')f.send('move',f.toward(-.5))
    if(path==='short'||path==='tug')f.send('move',end)
    f.send('up',end)
    assert.equal(f.calls(),0,path)
    assert.ok(Math.abs(f.ctx.controls.yaw+1.7*(end[0]-from[0])/1366)<1e-8,path)
    assert.ok(Math.abs(f.ctx.controls.pitch-.52*(end[1]-from[1])/768)<1e-8,path)
    f.free()
  }
})

test('a second finger, interruption, refuge, flood or earlier key cancels the offer',()=>{
  for(const reason of ['pinch','lost','cancel','blur','refuge','water','hidden','keyboard']) {
    const f=landing(390,844)
    f.send('down',f.dog)
    f.send('move',f.eye())
    assert.equal(f.canvas.dataset.dragging,'story')
    if(reason==='pinch') {
      f.send('down',[80,60],2)
      assert.equal(f.canvas.dataset.dragging,'zoom')
      f.send('up',[80,60],2)
    }else if(reason==='blur')f.input()
    else if(reason==='refuge')setShelter(f.ctx.keeper,-46)
    else if(reason==='water'){f.ctx.sim.moon=0;f.ctx.sim.sea=.5}
    else if(reason==='hidden')f.ctx.controls.hidden=true
    else if(reason==='keyboard')f.input.pressP('KeyP')
    else f.send(reason,f.eye())
    f.send('up',f.eye())
    assert.equal(f.calls(),0,reason)
    assert.equal(f.story.pipLine,reason==='keyboard'?0:-1,reason)
    f.free()
  }
})

test('the early whistle, hidden view and stationary taps keep their old meanings',()=>{
  for(const mode of ['early','hidden','normal'])for(const tap of [true,false]){
    const f=landing()
    if(mode==='early')f.ctx.keeper.z=-43
    if(mode==='hidden')f.ctx.controls.hidden=true
    f.send('down',f.dog)
    if(tap)f.send('up',[f.dog[0]+2,f.dog[1]+1])
    else f.send('up',mode==='normal'?f.toward(-.4):f.eye())
    assert.equal(f.story.pipLine,tap?0:-1)
    assert.equal(f.calls(),tap?1:0)
    if(!tap)assert.ok(Math.abs(f.ctx.controls.pitch)+Math.abs(f.ctx.controls.yaw)>0)
    f.free()
  }
})

test('pointing follows the camera until the first stroke, then holds the view',()=>{
  const f=landing()
  f.send('down',f.dog)
  f.send('move',[f.dog[0]+3,f.dog[1]])
  assert.equal(f.canvas.dataset.dragging,'orbit')
  f.ctx.camera.position.x+=.23
  f.ctx.camera.updateMatrixWorld()
  const x=f.ctx.camera.position.x
  f.send('move',f.toward(.64))
  f.view.render!(.4,1)
  assert.equal(f.ctx.camera.position.x,x)
  f.send('up',f.eye(),7)
  assert.equal(f.calls(),0)
  f.send('up',f.eye())
  assert.equal(f.calls(),1)
  assert.equal(f.ctx.controls.yaw,0)
  f.free()
})
