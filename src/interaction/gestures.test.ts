import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, PerspectiveCamera, Scene, Vector3 } from 'three'
import type { Context } from '../api'
import { gestures, lunarTravel, nudge, pullAlongArc } from './gestures'
import { lunarKeys } from './lunarKeys'
import { viewAction } from './view'
import { advanceWindlass } from '../sim/windlass'
import { callPip, friendAt } from './whistle'
import { opening, SCRATCH_AT } from '../story/state'
import { addressState, doorAnchors, homePlate, knockDoor, resetAddress } from '../terrain/address'
import { answerKnock, canKnockAtHome, doorAt, knockNearby } from './knock'
import { moonArc, moonSize } from '../sky/arc'
import cameraSystem from '../camera'
import { handwheels, windlass, WHEEL_X, WHEEL_Y, WHEEL_Z, WHEEL_RADIUS, HANDLE_OFFSET } from '../street/gatePose'
import { answer } from '../village/answer'

function fixture(width = 1280, height = 720, touch = true, bend = false) {
  const captures = new Set<number>()
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: width, clientHeight: height,
    getBoundingClientRect: () => ({left: 0, top: 0, width, height}),
    focus() {},
    setPointerCapture(id: number) {captures.add(id)},
    releasePointerCapture(id: number) {captures.delete(id)},
    hasPointerCapture(id: number) {return captures.has(id)},
    style: {}, dataset: {} as Record<string, string>,
  })
  const camera = new PerspectiveCamera(44, width/height, .075, 650)
  camera.position.set(0, 4.8, 10)
  camera.rotation.x = -11 * Math.PI / 180
  camera.updateMatrixWorld(true)
  const ctx = {
    camera, canvas, moonPosition: new Vector3(), gatePosition: new Vector3(5.45, 1.92, -7),
    controls: { yaw: 0, pitch: 0, zoom: 1 }, sim: {moon: 0, gateTarget: 0, gate: 0},
    keeper: {z:bend ? -7 : 0},
  } as unknown as Context
  cameraSystem(ctx).render?.(2,1)
  const hand = windlass(ctx.sim)
  handwheels.set(ctx,hand)
  moonArc(ctx, 0, ctx.moonPosition)
  ctx.moonRadius = moonSize(ctx)
  const signal = new AbortController().signal
  const input = gestures(ctx, signal, name => {
    if (name === 'gate') ctx.sim.gateTarget = 1 - ctx.sim.gateTarget
    if (name === 'whistle') callPip(ctx)
  })
  function point(p: Vector3) {
    const ndc = p.clone().project(camera)
    return {x: (1 + ndc.x) * width/2, y: (1 - ndc.y) * height/2}
  }
  function wheel(angle = 0, radius = WHEEL_RADIUS, depth = 0) {
    return point(new Vector3(WHEEL_X + Math.cos(angle)*radius, WHEEL_Y + Math.sin(angle)*radius, WHEEL_Z + depth))
  }
  function send(event: string, clientX: number, clientY: number, pointerId = 1) {
    canvas.dispatchEvent(Object.assign(new Event('pointer' + event), {
      button: 0, clientX, clientY, pointerId, pointerType: touch ? 'touch' : 'mouse',
    }))
  }
  return {send, captures, ctx, hand, wheel, point, input, moon: point(ctx.moonPosition), gate: wheel(0,0)}
}

test('Home and End immediately command the tide, with an interruptible sixteen-step sky arc', () => {
  const {ctx} = fixture()
  const stroke = lunarKeys(ctx), dt = 1/60
  const view = () => ctx.displayMoon ?? ctx.sim.moon
  stroke.aim(1)
  assert.equal(ctx.sim.moon,1)
  assert.equal(view(),0)
  for (let i = 1; i <= 16; i++) {
    const before = view()
    stroke.aim(1)
    stroke.step(dt)
    assert.ok(view() > before && view() - before < .094)
    if (i === 8) assert.equal(view(),.5)
  }
  assert.equal(view(),1)
  assert.equal(ctx.displayMoon,undefined)
  for (let i = 0; i < 80; i++) {
    const target = i%2 ? 1 : 0
    const before = view()
    stroke.aim(target)
    assert.equal(ctx.sim.moon,target)
    assert.equal(view(),before)
    stroke.step(dt)
    assert.ok(Math.abs(view()-before) < .094)
  }
  for (let i = 0; i < 16; i++) stroke.step(dt)
  assert.equal(view(),1)
  assert.equal(ctx.displayMoon,undefined)
  stroke.aim(0)
  stroke.step(dt)
  assert.equal(nudge(ctx,'ArrowRight',.1),true)
  assert.equal(ctx.displayMoon,undefined)
  assert.equal(view(),.1)
})

test('render samples do not advance the arc and reversals start at the last displayed bearing', () => {
  const {ctx} = fixture()
  const stroke = lunarKeys(ctx)
  for(const target of [1,0,1,0] as const) {
    const prior = ctx.displayMoon ?? ctx.sim.moon
    stroke.aim(target)
    assert.equal(ctx.displayMoon,prior)
    for(let n=0;n<6;n++)stroke.step(1/60)
    const shown = ctx.sampleMoon!(.2)
    const end = ctx.sampleMoon!(1)
    assert.ok(target ? end>shown : end<shown)
    assert.equal(ctx.sampleMoon!(.2),shown)
    assert.equal(ctx.displayMoon,shown)
  }
})

test('picking the moving moon at its visible center leaves it there until the finger moves', () => {
  for (const touch of [false,true]) {
    const {ctx,send,point} = fixture(960,540,touch)
    const stroke = lunarKeys(ctx)
    stroke.aim(1)
    for (let n = 0; n < 8; n++) stroke.step(1/60)
    const shown = ctx.displayMoon!
    moonArc(ctx,shown,ctx.moonPosition)
    const p = point(ctx.moonPosition)
    send('down',p.x,p.y)
    assert.equal(ctx.canvas.dataset.dragging,'moon')
    assert.equal(ctx.displayMoon,undefined)
    assert.equal(ctx.sim.moon,shown)
    stroke.step(1/60)
    assert.equal(ctx.sim.moon,shown)
    send('up',p.x,p.y)
    stroke.step(1/60)
    assert.equal(ctx.sim.moon,shown)
    send('down',p.x,p.y)
    send('move',p.x+170,p.y)
    assert.equal(ctx.sim.moon,1)
    send('up',p.x+170,p.y)
  }
})

test('a stationary release keeps Home or End even before the next tick', () => {
  for (const touch of [false,true]) for (const target of [0,1] as const) for (const ticks of [0,2]) {
    const {ctx,send,input,point,captures} = fixture(960,540,touch)
    const stroke = lunarKeys(ctx)
    ctx.sim.moon = 1-target
    const {x,y} = point(moonArc(ctx,ctx.sim.moon,ctx.moonPosition))
    send('down',x,y)
    stroke.aim(target)
    input.rebaseMoon()
    for (let i=0; i<ticks; i++) stroke.step(1/60)
    assert.equal(ctx.displayMoon,undefined)
    assert.equal(ctx.canvas.dataset.dragging,'moon')
    assert.ok(captures.has(1))
    send('up',x,y)
    assert.equal(ctx.sim.moon,target)
    assert.equal(captures.size,0)
  }
})

test('a partial drag resumes at the last finger position after each endpoint key', () => {
  for (const touch of [false,true]) for (const end of ['up','cancel']) {
    const {ctx,send,input,moon,point,captures} = fixture(960,540,touch)
    const stroke = lunarKeys(ctx)
    const width = point(moonArc(ctx,1,new Vector3())).x-moon.x
    const x = moon.x+40, y = moon.y
    send('down',moon.x,y)
    send('move',x,y)
    assert.ok(ctx.sim.moon>0 && ctx.sim.moon<1)
    stroke.aim(0)
    input.rebaseMoon()
    send('move',x,y)
    assert.equal(ctx.sim.moon,0)
    send('move',x+1,y)
    assert.ok(Math.abs(ctx.sim.moon-1/width)<1e-9)
    stroke.aim(1)
    input.rebaseMoon()
    send('move',x,y)
    assert.ok(Math.abs(ctx.sim.moon-(1-1/width))<1e-9)
    send(end,x-3,y)
    assert.ok(Math.abs(ctx.sim.moon-(1-(end==='up'?4:1)/width))<1e-9)
    assert.equal(captures.size,0)
    assert.equal(ctx.controls.yaw,0)
  }
})

test('reduced motion, chapter changes and an already held moon leave no endpoint animation running',()=>{
  const {ctx}=fixture()
  const stroke=lunarKeys(ctx)
  stroke.aim(1)
  stroke.step(1/60)
  ctx.controls.reduced=true
  stroke.step(1/60)
  assert.equal(ctx.displayMoon,undefined)
  stroke.aim(0)
  assert.equal(ctx.displayMoon,undefined)
  assert.equal(ctx.sim.moon,0)
  ctx.controls.reduced=false
  stroke.aim(1)
  ctx.sim.moon=.37
  stroke.step(1/60)
  assert.equal(ctx.displayMoon,undefined)
  ctx.canvas.dataset.dragging='moon'
  stroke.aim(0)
  assert.equal(ctx.displayMoon,undefined)
  delete ctx.canvas.dataset.dragging
  stroke.aim(1)
  stroke.finish()
  assert.equal(ctx.displayMoon,undefined)
})

function atHome(touch:boolean) {
  const view = fixture(960,540,touch)
  const {ctx,input,point} = view
  const story = ctx.story = opening()
  ctx.sim.time = 14
  Object.assign(ctx.keeper,{home:true,x:-1,y:0,z:0})
  story.pet.set(1.5,0,0)
  function tick(count:number) {
    for (let i=0;i<count;i++) {
      ctx.sim.time += 1/60
      input.linger()
    }
  }
  const dog=point(new Vector3(1.5,.27,0)), keeper=point(new Vector3(-1,1.1,0))
  return {...view,story,tick,dog,keeper}
}

test('a press follows the pair up and back down the steps, even through a turn', () => {
  for (const touch of [true,false]) for (const who of ['dog','keeper'] as const) {
    const {ctx,send,point,dog,story,tick,captures}=atHome(touch)
    ctx.scene=new Scene()
    const pip=new Vector3(1.5,0,0), coat=new Vector3(-1,0,0)
    Object.assign(ctx.scene.userData,{keeperHome:coat,pipHome:pip})
    // The new boot can overlap the old coat. Check the exposed ends.
    const first=who==='dog'?dog:point(new Vector3(-1,.23,0))
    const body=who==='dog'?pip:coat
    const id=(p:{x:number,y:number})=>friendAt(ctx,p.x,p.y,touch)
    const raised=()=>point(body.clone().add(new Vector3(0,who==='dog'?.27:1.43,0)))
    const stair=new Vector3(0,.16,-.37)
    assert.equal(id(first),who)
    for(let n=0;n<4;n++){
      body.add(stair)
      assert.equal(id(raised()),who)
    }
    assert.equal(id(first),null)
    const {x,y}=raised()
    send('down',x,y)
    for(let n=0;n<4;n++){body.sub(stair);tick(8)}
    tick(136)
    assert.ok(story.scratch!>.5)
    send('up',x,y)
    assert.equal(captures.size,0)
    assert.equal(id(first),who)
    assert.equal(id({x,y}),null)
    // The simulated journey still owns the road after a restart.
    body.addScaledVector(stair,4)
    ctx.keeper.home=false
    assert.equal(id(first),who)
    assert.equal(id(raised()),null)
  }
})

test('overlapping targets keep the watcher tap and the keeper hold distinct', () => {
  for(const touch of [true,false]) {
    const {ctx,point,keeper,send,tick,story}=atHome(touch)
    ctx.scene=new Scene()
    const coat=new Vector3(-1,0,0)
    ctx.scene.userData.keeperHome=coat
    const watcher=answer(ctx,new Matrix4().makeTranslation(-.77,1.1,-.086))
    try {
      watcher.render(2)
      const eye=point(new Vector3(-.77,1.1,0))
      const gap=Math.hypot(eye.x-keeper.x,eye.y-keeper.y)
      assert.ok(gap>5&&gap<21)
      assert.equal(friendAt(ctx,eye.x,eye.y,touch),'watcher')
      assert.equal(friendAt(ctx,keeper.x,keeper.y,touch),'keeper')
      send('down',keeper.x,keeper.y)
      tick(158)
      send('up',keeper.x,keeper.y)
      assert.ok(story.scratch!>0)
    } finally {watcher.dispose()}
  }
})

test('the crouched watcher answers a tap while a hold stays with Pip under her hand',()=>{
  for(const touch of [false,true])for(const pick of ['dog','watcher']){
    const {ctx,point,send,tick,story}=atHome(touch)
    ctx.scene=new Scene()
    const home=ctx.scene.userData
    const pip=new Vector3(.67,.14,0),chest=new Vector3(.72,1.06,-.1)
    Object.assign(home,{pipHome:pip,watcherHome:chest})
    const watcher=answer(ctx,new Matrix4().makeTranslation(-1.04,1.2,-.086))
    try{
      const xy=(p:Vector3)=>{
        const {x,y}=point(p)
        return [Math.round(x),Math.round(y)] as const
      }
      watcher.render(2)
      const dog=xy(pip.clone().add(new Vector3(0,.29,0)))
      const person=xy(chest)
      assert.equal(friendAt(ctx,...dog,touch),'dog')
      assert.equal(friendAt(ctx,...person,touch),'watcher')
      const selected=pick==='dog'?dog:person
      send('down',...selected)
      tick(19)
      assert.equal(ctx.canvas.dataset.dragging,pick==='dog'?'scratch':'orbit')
      assert.equal(story.callAt<0,pick==='watcher')
      // Keep the gesture on its original actor while the two turn.
      chest.x-=.16
      pip.z+=.46
      tick(123)
      send('up',...selected)
      assert.equal(story.scratch!>0,pick==='dog')
      assert.ok(story.callAt>=14)
      watcher.render(0)
      assert.notEqual(friendAt(ctx,...xy(chest),touch),'watcher')
    }finally{watcher.dispose()}
  }
})

test('a lingering touch or key extends one home greeting and leaves its timestamps intact', () => {
  for (const device of ['touch','mouse','key']) {
    const key=device==='key'
    const {ctx,story,input,send,tick,dog,keeper}=atHome(device==='touch')
    const {x,y}=device==='touch'?dog:keeper
    if (key) input.pressP('KeyP')
    else {
      send('down',x,y)
      tick(17)
      assert.equal(story.callAt,-100)
      send('move',x+3,y-2)
      tick(1)
      assert.equal(ctx.canvas.dataset.dragging,'scratch')
    }
    const call=ctx.sim.time
    tick(109)
    assert.equal(story.scratch,0)
    tick(491)
    assert.equal(story.callAt,call)
    assert.equal(story.welcomeAt,call)
    assert.ok(Math.abs(story.scratch!-(10-SCRATCH_AT))<1e-8)
    if (key) input.releaseP('KeyP')
    else send('up',x,y)
    tick(106)
    assert.equal(callPip(ctx),false)
    tick(1)
    input.pressP('KeyP')
    assert.equal(story.callAt,ctx.sim.time)
    assert.equal(story.scratch,0)
    assert.equal(story.welcomeAt,call)
    tick(180)
    assert.ok(story.scratch! > 1)
    input()
    Object.assign(story,opening(story))
    assert.equal(story.scratch,0)
    assert.equal(story.welcomeAt,-100)
  }
})

test('a short tap plays in full and a rejected hold cannot queue another whistle', () => {
  const {ctx,send,story,tick,dog:{x,y}}=atHome(true)
  send('down',x,y)
  tick(13)
  send('up',x,y)
  const call=ctx.sim.time
  assert.equal(story.callAt,call)
  send('down',x,y)
  tick(300)
  send('up',x,y)
  assert.equal(story.callAt,call)
  assert.equal(story.scratch,0)
})

test('putting a hand back on an offered paw keeps the same call, even on a later greeting', () => {
  for (const device of ['touch','mouse','key']) for (const start of [72,94,112]) {
    const {ctx,story,input,send,tick,dog,keeper}=atHome(device==='touch')
    const key=device==='key', {x,y}=device==='touch'?dog:keeper
    const welcome=ctx.sim.time
    for (let i=0;i<2;i++) {
      assert.ok(callPip(ctx))
      const call=story.callAt
      tick(start)
      if (key) input.pressP('KeyP')
      else send('down',x,y)
      tick(14)
      assert.equal(input.keyHeld(),false)
      assert.equal(ctx.canvas.dataset.dragging,key?undefined:'pet')
      assert.equal(story.scratch,0)
      tick(1)
      assert.equal(input.keyHeld(),key)
      assert.equal(ctx.canvas.dataset.dragging,key?undefined:'scratch')
      assert.equal(story.scratch,0,'no pose jump on commitment')
      tick(1)
      assert.ok(story.scratch! < .019,'first step of a late catch')
      tick(240)
      assert.ok(Math.abs(ctx.sim.time-call-story.scratch!-SCRATCH_AT)<1e-8)
      assert.equal(story.welcomeAt,welcome)
      assert.equal(story.callAt,call)
      if (key) input.releaseP('KeyP')
      else send('up',x,y)
      const extra=story.scratch
      tick(106)
      assert.equal(story.scratch,extra)
      assert.equal(callPip(ctx),false)
      tick(1)
    }
  }
})

test('a second tap, an early press or a late hold cannot catch or queue the greeting', () => {
  for (const key of [false,true]) for (const start of [0,71,72,100,112,113,135,181]) {
    const {ctx,story,input,send,tick,dog:{x,y}}=atHome(true)
    assert.ok(callPip(ctx))
    const call=story.callAt
    tick(start)
    if (key) input.pressP('KeyP')
    else send('down',x,y)
    const eligible=start>=72 && start<=112
    if (!key) assert.equal(ctx.canvas.dataset.dragging,eligible?'pet':'orbit')
    tick(eligible?14:300)
    if (key) input.releaseP('KeyP')
    else send('up',x,y)
    tick(300)
    assert.equal(story.scratch,0)
    assert.equal(story.callAt,call)
    assert.equal(story.welcomeAt,call)
  }
})

test('a pending catch belongs only to this home greeting and dies on interruption', () => {
  for (const key of [false,true]) for (const stop of ['road','reset','stale','inspect','cancel','release']) {
    const {ctx,story,input,send,tick,dog:{x,y}}=atHome(true)
    if (stop==='road') ctx.keeper.home=false
    assert.ok(callPip(ctx))
    ctx.keeper.home=true
    tick(85)
    if (key) input.pressP('KeyP')
    else send('down',x,y)
    tick(14)
    if (stop==='reset') {
      input()
      Object.assign(story,opening(story))
    } else if (stop==='stale') story.callAt+=.1
    else if (stop==='inspect') input.releasePet()
    else if (stop==='cancel') input()
    else if (stop==='release') {
      if (key) input.releaseP('KeyP')
      else send('cancel',x,y)
    }
    const stamp=story.callAt
    tick(300)
    if (key) input.releaseP('KeyP')
    else send('up',x,y)
    assert.equal(story.callAt,stamp,stop)
    assert.equal(story.scratch,0,stop)
    assert.equal(input.keyHeld(),false)
  }
})

test('a pending paw stays available to orbit, pinch, moon and capture loss', () => {
  for (const stop of ['orbit','pinch','moon','lost']) {
    const {ctx,input,send,tick,story,captures,moon,dog:{x,y}}=atHome(true)
    assert.ok(callPip(ctx))
    const call=story.callAt
    tick(80)
    send('down',x,y)
    input.pressP('KeyP')
    tick(14)
    assert.equal(ctx.canvas.dataset.dragging,'pet')
    if (stop==='orbit') send('move',x+20,y)
    else if (stop==='pinch') send('down',x+100,y,2)
    else if (stop==='moon') send('down',moon.x,moon.y,2)
    else ctx.canvas.dispatchEvent(Object.assign(new Event('lostpointercapture'),{pointerId:1}))
    assert.equal(ctx.canvas.dataset.dragging,stop==='lost'?undefined:stop==='pinch'?'zoom':stop)
    tick(300)
    send('up',x,y)
    send('up',x+100,y,2)
    assert.equal(story.scratch,0)
    assert.equal(story.callAt,call)
    assert.equal(captures.size,0)
  }
})

test('lifting an older camera or moon pointer leaves a newer P hold alone', () => {
  for (const target of ['orbit','moon']) for (const release of ['key','blur']) {
    const {ctx,input,send,tick,story,captures,moon}=atHome(true)
    const {x,y}=target==='moon'?moon:{x:20,y:520}
    send('down',x,y)
    assert.equal(ctx.canvas.dataset.dragging,target)
    input.pressP('KeyP')
    const call=story.callAt
    tick(90)
    send('up',x,y)
    input.releaseP('ArrowLeft')
    assert.ok(input.keyHeld())
    assert.equal(captures.size,0)
    tick(120)
    const extra=story.scratch!
    assert.ok(extra>1)
    if (release==='key') input.releaseP('KeyP')
    else input()
    assert.equal(input.keyHeld(),false)
    tick(120)
    assert.equal(story.scratch,extra)
    assert.equal(story.callAt,call)
  }
})

test('a held greeting yields to orbit, pinch, the moon and loss of capture', () => {
  for (const stop of ['orbit','pinch','moon','cancel','lost','reset']) {
    const {ctx,send,tick,story,captures,input,moon,dog:{x,y}}=atHome(true)
    send('down',x,y)
    tick(300)
    const extra=story.scratch!
    assert.ok(extra>2)
    if (stop==='orbit') {
      send('move',x-30,y)
      assert.ok(ctx.controls.yaw>0)
    } else if (stop==='pinch') {
      send('down',x+100,y,2)
      send('move',x+125,y,2)
      assert.ok(ctx.controls.zoom>1)
    } else if (stop==='moon') {
      send('down',moon.x,moon.y,2)
      send('move',moon.x+290,moon.y,2)
      assert.equal(ctx.sim.moon,1)
    } else if (stop==='lost') ctx.canvas.dispatchEvent(Object.assign(new Event('lostpointercapture'),{pointerId:1}))
    else if (stop==='reset') input()
    else send('cancel',x,y)
    tick(45)
    assert.equal(story.scratch,extra,stop)
    send('up',x,y)
    send('up',x+125,y,2)
    assert.equal(captures.size,0)
  }
})

test('hiding or inspecting before the hold commits suppresses both the whistle and the tap',()=>{
  const {send,story,tick,input,captures,dog:{x,y}}=atHome(true)
  send('down',x,y)
  tick(17)
  input.releasePet()
  tick(165)
  send('up',x,y)
  assert.equal(captures.size,0)
  assert.equal(story.callAt,-100)
  assert.equal(story.scratch,0)
})

test('calls share a precise 96 tick rest on the road and 216 ticks at home', () => {
  const {ctx} = fixture()
  ctx.sim.time = 0
  assert.equal(callPip(ctx),false)
  ctx.story = opening()
  assert.equal(callPip(ctx),true)
  for (const [home,ticks] of [[false,96],[true,216]] as const) {
    ctx.keeper.home = home
    for (let i=1; i<=ticks; ++i) {
      ctx.sim.time+=1/60
      assert.equal(callPip(ctx),i===ticks)
    }
    assert.equal(ctx.story.callAt,ctx.sim.time)
  }
})

test('a tap on a moving friend survives jitter, but a drag, cancellation or pinch never whistles', () => {
  for (const touch of [true,false]) {
    const {ctx,send,point,captures} = fixture(960,540,touch)
    ctx.story = opening()
    ctx.sim.time = 14
    Object.assign(ctx.keeper,{x:-1,y:0,z:0})
    ctx.story.pet.set(1.5,0,0)
    const dog = point(new Vector3(1.5,.27,0))
    const {x,y} = point(new Vector3(-1,1.1,0))
    assert.equal(friendAt(ctx,dog.x,dog.y,touch),'dog')
    assert.equal(friendAt(ctx,x,y,touch),'keeper')
    send('down',dog.x,dog.y)
    ctx.story.pet.x+=2
    assert.equal(ctx.story.callAt,-100)
    send('up',dog.x+1,dog.y-2)
    assert.equal(ctx.story.callAt,14)
    ctx.sim.time+=2
    send('down',x,y)
    send('cancel',x,y)
    send('down',x,y)
    send('up',x-70,y)
    assert.ok(ctx.controls.yaw>0)
    send('down',x,y)
    send('down',x+100,y,2)
    send('move',x+124,y,2)
    send('up',x+124,y,2)
    send('up',x,y)
    assert.ok(ctx.controls.zoom>1)
    assert.equal(ctx.story.callAt,14)
    send('down',x,y)
    send('up',x,y)
    assert.equal(ctx.story.callAt,16)
    assert.equal(captures.size,0)
  }
})

test('lunar pull keeps initial offset, ignores pinch, reverses from overshoot and releases on cancellation', () => {
  const {send, captures, ctx, moon} = fixture()
  const {x, y} = moon
  send('down', x, y - 55)
  send('down', x + 300, y + 300, 2)
  send('move', x + 500, y + 500, 2)
  assert.equal(ctx.canvas.dataset.dragging, 'moon')
  assert.equal(ctx.controls.zoom, 1)
  send('move', x, 1)
  assert.equal(ctx.sim.moon, 1)
  send('move', x, 4)
  assert.ok(ctx.sim.moon > .9 && ctx.sim.moon < 1)
  send('move', x, 145)
  assert.equal(ctx.sim.moon, 0)
  send('cancel', x, 145)
  send('move', x + 300, 145)
  assert.equal(ctx.sim.moon, 0)
  assert.equal(captures.size, 0)
  assert.equal(ctx.controls.yaw, 0)
})

test('a round trip over the tap threshold restores the same framing and Center action',()=>{
  for(const [w,h] of [[390,844],[1366,768]])for(const slip of [true,false]){
    const {ctx,send,captures}=fixture(w,h,w<h,true)
    ctx.story=opening()
    Object.assign(ctx.keeper,{x:0,y:0})
    const x=24,y=h-68
    assert.equal(viewAction(ctx),'shore')
    send('down',x,y)
    assert.equal(ctx.canvas.dataset.dragging,'orbit')
    if(slip)send('move',x+3,y+4)
    assert.equal(viewAction(ctx),'shore')
    send('move',x+30,y+18)
    assert.equal(ctx.controls.yaw,-30*1.7/w)
    assert.equal(ctx.controls.pitch,18*.52/h)
    assert.equal(viewAction(ctx),'follow')
    send('move',x,y)
    send('up',x+12,y)
    assert.equal(ctx.controls.yaw,0)
    assert.equal(ctx.controls.pitch,0)
    assert.equal(viewAction(ctx),'shore')
    assert.equal(captures.size,0)
  }
})

test('a pinch takes the latest point even inside the tap threshold',()=>{
  const {ctx,send,captures}=fixture()
  send('down',600,540)
  send('move',606,540)
  send('down',706,540,2)
  send('move',726,540,2)
  send('up',726,540,2)
  assert.equal(ctx.controls.zoom,1.2)
  assert.equal(ctx.controls.yaw,0)
  assert.equal(captures.size,0)
})

test('moon takes priority over orbit, ordinary two-finger pinch scales camera', () => {
  const {send, captures, ctx, moon} = fixture()
  send('down', 600, 540)
  send('down', moon.x, moon.y, 2)
  send('move', moon.x + 240, moon.y, 2)
  assert.equal(ctx.sim.moon, 1)
  assert.deepEqual([...captures], [2])
  send('up', moon.x + 240, moon.y, 2)
  send('down', 600, 540)
  send('down', 700, 540, 2)
  send('move', 720, 540, 2)
  send('up', 720, 540, 2)
  assert.equal(ctx.controls.zoom, 1.2)
  assert.equal(captures.size, 0)
})

test('a grab anywhere on the moon tracks the sky arc through intermediate tides', () => {
  for(const [w,h] of [[1280,720],[960,540],[412,839],[320,568],[568,320]]) {
    for(let limb=0;limb<8;limb++){
      const {ctx,moon,send,point}=fixture(w,h,w<600)
      const radius=-h*.5*ctx.moonRadius*ctx.camera.projectionMatrix.elements[5]/
        ctx.moonPosition.clone().applyMatrix4(ctx.camera.matrixWorldInverse).z
      const dx=.92*radius*Math.cos(limb*Math.PI/4),dy=.92*radius*Math.sin(limb*Math.PI/4)
      send('down',moon.x+dx,moon.y+dy)
      assert.equal(ctx.canvas.dataset.dragging,'moon')
      const where=new Vector3()
      for (const t of [.2,.4,.5,.75,1,.6,.2,0]){
        const p=point(moonArc(ctx,t,where))
        send('move',p.x+dx,p.y+dy)
        assert.ok(Math.abs(ctx.sim.moon-t)<.035,[w,h,limb,t,ctx.sim.moon].join('/'))
      }
      send('up',moon.x+dx,moon.y+dy)
      assert.equal(ctx.controls.yaw,0)
    }
  }
})

test('a decisive sideways sweep with vertical drift reaches ebb even on release-only devices',()=>{
  const {ctx,moon,send}=fixture(1280,720,false)
  send('down',moon.x,moon.y)
  send('up',moon.x+282,moon.y+131)
  assert.equal(ctx.sim.moon,1)
  assert.equal(ctx.controls.yaw,0)
  // A stationary horizontal component cannot stall the reverse pull.
  assert.equal(pullAlongArc(0,-90,140,43,90),-1)
  assert.equal(pullAlongArc(-140,0,140,43,90),-1)
  assert.equal(pullAlongArc(-70,-21.5,140,43,90),-.5)
  assert.ok(pullAlongArc(-275,-118,140,43,90)<-1)
})

test('gate tap, drag and keyboard set distinct physical openings', () => {
  const {send, ctx, gate: {x,y}} = fixture()
  send('down', x, y)
  send('up', x, y)
  assert.equal(ctx.sim.gateTarget, 1)
  send('down', x, y)
  send('move', x, y + 19)
  send('up', x, y + 19)
  assert.equal(ctx.sim.gateTarget, .5)
  nudge(ctx, '[', .1)
  assert.equal(ctx.sim.gateTarget, .4)
  nudge(ctx, ']', 1)
  assert.equal(ctx.sim.gateTarget, 1)
  for (let i = 0; i < 10; i++) nudge(ctx, '[', .1)
  assert.equal(ctx.sim.gateTarget, 0)
})

test('a projected quarter turn opens from every clock position and reverses without losing contact', () => {
  for (const [w,h] of [[1920,1080],[1280,720],[390,844],[320,568],[568,320]]) {
    for (let i = 0; i<24; ++i) for (const sign of [-1,1]) {
      const {ctx, send, wheel, hand, captures} = fixture(w,h,w<600,true)
      const label = w+'x'+h+' rim '+i+' sign '+sign
      const at = (index: number) => wheel((i+index*sign)*Math.PI/12)
      const start = at(0)
      send('down', start.x, start.y)
      assert.equal(ctx.canvas.dataset.dragging,'gate',label)
      let last = 0
      for (let j=1;j<=6;j++) {
        const p = at(j)
        send('move', p.x,p.y)
        assert.ok(ctx.sim.gateTarget>=last,label)
        last = ctx.sim.gateTarget
        assert.ok(Math.abs(last-j/6) < .12, label+' phase '+j+' got '+last)
      }
      assert.ok(hand.held)
      assert.equal(ctx.sim.gateTarget,1,label)
      assert.ok(hand.angle===0,'input must not teleport the assembly')
      for(let j=0;j<42;j++) {
        advanceWindlass(ctx.sim, 1/60, 2)
        hand.update()
        hand.show(1)
        assert.ok(Math.abs(hand.angle-sign*ctx.sim.gate*Math.PI*.5)<1e-8,label)
      }
      assert.ok(Math.abs(hand.angle-sign*Math.PI*.5)<1e-8)
      for(let j=7;j<=9;j++) {
        const p = at(j)
        send('move',p.x,p.y)
        assert.equal(ctx.sim.gateTarget,1,label+' overshoot')
      }
      const p = at(8.9)
      send('move',p.x,p.y)
      assert.ok(ctx.sim.gateTarget<1 && ctx.sim.gateTarget>.95,label+' instant reversal')
      for(let j=8;j>=3;j--) {
        const p=at(j)
        send('move',p.x,p.y)
      }
      const end = at(3)
      send('up',end.x,end.y)
      assert.equal(ctx.sim.gateTarget,0,label+' release')
      assert.equal(hand.held,false)
      assert.equal(captures.size,0)
      assert.equal(ctx.controls.yaw,0)
    }
  }
})

test('the raised crank, its own plane and the front rim can all be turned through the seam', () => {
  for (const [w,h] of [[1280,720],[390,844]]) for (const sign of [1,-1]) {
    const {ctx,wheel,send,hand} = fixture(w,h,true,true)
    for (let i = 0; i<=6; i++) {
      const point = wheel(HANDLE_OFFSET + sign*i*Math.PI/12, WHEEL_RADIUS,.222)
      send(i?'move':'down', point.x,point.y)
      assert.ok(Math.abs(ctx.sim.gateTarget-i/6)<.08)
    }
    assert.equal(ctx.sim.gateTarget,1)
    send('cancel',0,0)
    assert.equal(hand.held,false)
    assert.equal(ctx.sim.gateTarget,1)
  }
})

test('rounded touch positions separate the raised crank from the rim on a narrow screen', () => {
  for(const [angle,sign,z] of [[5*Math.PI/24,1,0],[HANDLE_OFFSET-Math.PI/2,-1,.222]]) {
    const {ctx,send,wheel,hand} = fixture(320,568,true,true)
    cameraSystem(ctx).render?.(5,1)
    ctx.sim.gate = ctx.sim.gateTarget = 1
    hand.reset()
    for(let i=0;i<=12;i++) {
      const point = wheel(angle+sign*i*Math.PI/24,WHEEL_RADIUS,z)
      send(i?'move':'down', Math.round(point.x),Math.round(point.y))
    }
    assert.equal(ctx.sim.gateTarget,0)
  }
})

test('straight slides from any spoke work in all four directions and reverse in a pixel', () => {
  for(const [w,h] of [[1280,720],[390,844]]) for(const stop of [0,1]) {
    for(let i=0;i<6;++i) for(const [dx,dy] of [[0,1],[1,0],[0,-1],[-1,0]]) {
      const {ctx,send,wheel,hand} = fixture(w,h,w<600,true)
      ctx.sim.gate = ctx.sim.gateTarget = stop
      hand.reset()
      const {x,y} = wheel(i*Math.PI/3+.38,.28)
      send('down',x,y)
      const label = [w,h,stop,i,dx,dy].join('/')
      for(let j=4;j<=92;j+=4) {
        send('move',x+dx*j,y+dy*j)
        assert.notEqual(ctx.sim.gateTarget,stop,label)
      }
      assert.equal(ctx.sim.gateTarget,1-stop,label)
      send('move',x+dx*91,y+dy*91)
      assert.ok(ctx.sim.gateTarget>0 && ctx.sim.gateTarget<1,label)
      send('up',x+dx*91,y+dy*91)
      assert.equal(ctx.controls.yaw,0)
    }
  }
})

test('retracing a short pull across the rim-to-slide transition returns the rack to its starting point', () => {
  for (const [w,h] of [[1280,720],[390,844],[320,568]]) for (const stop of [0,.5,1]) {
    for (const radius of [.28,WHEEL_RADIUS]) for (let i=0;i<12;i++) {
      const {ctx,send,wheel,hand} = fixture(w,h,w<600,true)
      ctx.sim.gate = ctx.sim.gateTarget = stop
      hand.reset()
      const {x,y} = wheel(i*Math.PI/6,radius)
      send('down',x,y)
      const at=(d:number)=>send('move',x+d,y)
      for(let d=1;d<=24;d++) at(d)
      // Hitting an end stop intentionally discards excess motion.
      const target=ctx.sim.gateTarget
      if(target===0 || target===1)continue
      const label=[w,h,stop,radius,i,target].join('/')
      at(23)
      assert.ok(Math.abs(ctx.sim.gateTarget-stop)<Math.abs(target-stop),label+' reversal')
      for(let d=22;d>=0;d--) at(d)
      send('up',x,y)
      assert.ok(Math.abs(ctx.sim.gateTarget-stop)<1e-8,label+' returned to '+ctx.sim.gateTarget)
    }
  }
})

test('release-only motion, tap slop, missed capture and interrupted pulls cannot double-toggle', () => {
  const {send,ctx,gate:{x,y},hand,captures} = fixture()
  send('down',x,y)
  send('up',x+1,y+1)
  assert.equal(ctx.sim.gateTarget,1)
  send('down',x,y)
  send('up',x+19,y)
  assert.equal(ctx.sim.gateTarget,.5)
  assert.equal(hand.held,false)
  send('down',x,y)
  send('move',x-10,y)
  const value = ctx.sim.gateTarget
  ctx.canvas.dispatchEvent(Object.assign(new Event('lostpointercapture'),{pointerId:1}))
  send('up',x+80,y)
  assert.equal(ctx.sim.gateTarget,value)
  assert.equal(captures.size,0)
  assert.equal(hand.held,false)
})

test('lunar travel is continuous across competing axes and clamps instrument inputs', () => {
  const {ctx} = fixture()
  assert.equal(lunarTravel(.25, .15), .25)
  assert.equal(lunarTravel(-.25, -.15), -.25)
  assert.equal(lunarTravel(.5, -.5), 0)
  assert.equal(lunarTravel(.25, 0), .25)
  for (let i = 0; i < 10; i++) nudge(ctx, 'ArrowUp', .1)
  assert.equal(ctx.sim.moon, 1)
  for (let i = 0; i < 10; i++) nudge(ctx, 'ArrowDown', .1)
  assert.equal(ctx.sim.moon, 0)
})


test('two visible blue doors can be knocked in either order without advancing the voyage', () => {
  for (const touch of [true,false]) {
    const {ctx,send,point,captures} = fixture(1366,768,touch)
    ctx.story = opening()
    Object.assign(ctx.keeper,{x:0,y:0,z:0})
    Object.assign(ctx.sim,{time:20,sea:1.46})
    const before = JSON.stringify(ctx.story)
    const a = point(doorAnchors[12].pull), b = point(doorAnchors[14].pull)
    const state = addressState(ctx.sim)
    assert.equal(doorAt(ctx,b.x,b.y,touch), undefined)
    assert.equal(doorAt(ctx,a.x,a.y,touch), 12)
    function tap({x,y}:typeof a) {
      send('down',x,y)
      send('up',x+1,y)
      assert.equal(captures.size,0)
    }
    tap(b)
    assert.equal(state.fourteen,-Infinity)
    ctx.sim.sea=-.94
    assert.equal(doorAt(ctx,b.x,b.y,touch), 14)
    tap(touch ? b : a)
    assert.equal(state[touch ? 'fourteen' : 'twelve'],20)
    assert.equal(state.replyAt,-Infinity)
    ctx.sim.time=21
    assert.equal(knockNearby(ctx)?.door,touch ? 12 : 14)
    assert.equal(state.replyAt,21.85)
    ctx.sim.time=22
    assert.equal(knockNearby(ctx),null)
    assert.equal(JSON.stringify(ctx.story),before)
    assert.equal(ctx.sim.gateTarget,0)
    assert.equal(ctx.controls.yaw,0)
  }
})

test('a cancelled, hidden, occluded, out-of-frame or dragged tap cannot lift a ring', () => {
  const {ctx,send,point,input} = fixture(1280,720)
  ctx.story = opening()
  Object.assign(ctx.keeper,{x:0,y:0,z:0})
  Object.assign(ctx.sim,{time:12,sea:0})
  const {x,y}=point(doorAnchors[12].pull)
  const state=addressState(ctx.sim)
  for (const type of ['cancel','far','drag','pinch','hide','lost','turn','change']) {
    ctx.controls.hidden = type === 'hide'
    send('down',x,y)
    assert.equal(knockNearby(ctx),undefined)
    if (type==='pinch') send('down',x+100,y+20,2)
    if (type==='drag') send('move',x+14,y)
    if (type==='lost') input()
    if (type==='turn') ctx.camera.rotateY(Math.PI).updateMatrixWorld()
    if (type==='change') ctx.controls.hidden=true
    send(type==='cancel'?'cancel':'up',type==='far'?x+10:x,y)
    if (type==='turn') ctx.camera.rotateY(-Math.PI).updateMatrixWorld()
    assert.equal(state.twelve,-Infinity,type)
    assert.equal(state.fourteen,-Infinity,type)
    ctx.controls.hidden=false
  }
  ctx.camera.position.copy(doorAnchors[12].pull).addScaledVector(doorAnchors[12].normal,-2)
  ctx.camera.lookAt(doorAnchors[12].pull)
  ctx.camera.updateMatrixWorld()
  assert.equal(doorAt(ctx,640,360,true),undefined)
})

function atNumberThirteen(touch:boolean) {
  const f=fixture(touch?320:1366,touch?568:768,touch)
  const {ctx,point}=f
  const story=ctx.story=opening()
  const walk={entry:0,open:0}
  ctx.scene=new Scene()
  ctx.scene.userData.entrance=walk
  Object.assign(ctx.keeper,{home:true,x:11,y:3,z:-70})
  story.pet.set(10.4,3,-70)
  Object.assign(ctx.sim,{time:12,sea:-.94})
  const {center,pull}=doorAnchors[13]
  ctx.camera.position.copy(center).add(new Vector3(-1,.3,10))
  ctx.camera.lookAt(center)
  ctx.camera.updateMatrixWorld()
  const tick=(count:number)=>{
    for(let i=0;i<count;i++){
      ctx.sim.time+=1/60
      answerKnock(ctx)
    }
  }
  return {...f,story,walk,ring:point(pull),number:point(homePlate),tick}
}

test('the door at home answers the first impact without calling Pip or completing the drowned street',()=>{
  for(const touch of [true,false])for(const target of ['number','ring','key'] as const){
    const f=atNumberThirteen(touch)
    const {ctx,story,tick,send}=f
    const state=addressState(ctx.sim)
    knockDoor(ctx,12)
    assert.ok(canKnockAtHome(ctx))
    if(target==='key')assert.equal(knockNearby(ctx)?.door,13)
    else {
      const {x,y}=f[target]
      assert.equal(doorAt(ctx,x,y,touch),13)
      send('down',x,y)
      send('up',x,y)
    }
    assert.equal(state.thirteen,12)
    assert.equal(knockNearby(ctx),null)
    tick(13)
    assert.ok(story.welcomeAt<0)
    tick(1)
    assert.equal(story.welcomeAt,ctx.sim.time)
    const first=story.welcomeAt
    tick(24)
    assert.equal(knockNearby(ctx),null)
    tick(1)
    assert.equal(knockNearby(ctx)?.door,13)
    tick(14)
    assert.equal(story.welcomeAt,first)
    assert.equal(story.callAt,-100)
    assert.equal(state.replyAt,-Infinity)
    assert.equal(state.twelve,12)
    assert.equal(state.fourteen,-Infinity)
  }
})

test('a moving leaf, an occluded face or an abandoned press cannot produce a knock at home',()=>{
  for(const reason of ['behind','cancel','lost','pinch','turn','hide','early','leaving','open','pan','offscreen']){
    const {ctx,walk,ring:{x,y},input,send}=atNumberThirteen(true)
    send('down',x,y)
    if(reason==='behind') {
      const {center,normal}=doorAnchors[13]
      ctx.camera.position.copy(center).addScaledVector(normal,-3)
      ctx.camera.lookAt(center)
      ctx.camera.updateMatrixWorld()
    }
    if(reason==='lost')input()
    if(reason==='pinch')send('down',x+16,y+48,2)
    if(reason==='turn')ctx.camera.rotateY(Math.PI).updateMatrixWorld()
    if(reason==='offscreen')ctx.camera.position.x+=15
    if(reason==='offscreen')ctx.camera.updateMatrixWorld()
    if(reason==='hide')ctx.controls.hidden=true
    if(reason==='early')ctx.keeper.home=false
    if(reason==='leaving')walk.entry=.21
    if(reason==='open')walk.open=.7
    if(reason==='pan')send('move',x-18,y)
    if(!['cancel','lost','pinch','pan'].includes(reason))assert.equal(canKnockAtHome(ctx),false,reason)
    send(reason==='cancel'?'cancel':'up',x,y)
    assert.equal(addressState(ctx.sim).thirteen,-Infinity,reason)
  }
})

test('a whistle or a restart can overtake the falling knocker',()=>{
  for(const reset of [true,false]){
    const {ctx,story,tick}=atNumberThirteen(false)
    knockNearby(ctx)
    tick(9)
    const first=ctx.sim.time
    if(reset)resetAddress(ctx.sim)
    else assert.ok(callPip(ctx))
    tick(10)
    assert.equal(story.welcomeAt,reset?-100:first)
    assert.equal(story.callAt,story.welcomeAt)
  }
})

test('a second knock after the watcher reaches the kitchen earns the light without a whistle',()=>{
  for(const reduced of [true,false]){
    const {ctx,story,tick}=atNumberThirteen(false)
    ctx.controls.reduced=reduced
    const watcher=answer(ctx,new Matrix4())
    try{
      knockNearby(ctx)
      tick(14)
      assert.equal(watcher.render(1),reduced?7:0)
      tick(335)
      watcher.render(6)
      assert.equal(watcher.warmth,0)
      knockNearby(ctx)
      tick(13)
      watcher.render(7)
      assert.equal(watcher.warmth,0)
      tick(70)
      watcher.render(8)
      assert.ok(reduced?watcher.warmth>.15&&watcher.warmth<.3:watcher.warmth>1)
      assert.equal(story.callAt,-100)
    }finally{watcher.dispose()}
  }
})

test('a knock mid-reply cannot take the lantern out of the watcher’s hand',()=>{
  for(const interrupt of ['knock','whistle']){
    const {ctx,story,tick}=atNumberThirteen(false)
    const watcher=answer(ctx,new Matrix4())
    try{
      knockNearby(ctx)
      tick(14)
      watcher.render(1)
      tick(335)
      watcher.render(6)
      knockNearby(ctx)
      tick(14)
      const bands:number[]=[]
      let high=false
      for(let i=0;i<221;++i) {
        if(i===67 || i===122){
          if(interrupt==='knock')assert.equal(knockNearby(ctx)?.door,13)
          else if(i===67)assert.ok(callPip(ctx))
        }
        tick(1)
        watcher.render(6+(i+1)/60)
        if(watcher.warmth>.66){
          if(!high)bands.push(0)
          bands[bands.length-1]++
        }
        high=watcher.warmth>.66
      }
      assert.equal(bands.length,3,interrupt+' '+bands.join(','))
      assert.ok(Math.abs(bands[0]-bands[1])<=1&&bands[0]>=14&&bands[2]>=43)
      if(interrupt==='knock')assert.equal(story.callAt,-100)
    }finally{watcher.dispose()}
  }
})

test('with controls hidden K still chooses a visible dry ring, then the untried door',()=>{
  for(const first of [12,14] as const){
    const {ctx}=fixture(1366,768)
    ctx.story=opening()
    ctx.controls.hidden=true
    Object.assign(ctx.sim,{time:20,sea:-.94})
    const view=ctx.camera.quaternion.clone()
    ctx.camera.lookAt(doorAnchors[first].pull)
    ctx.camera.updateMatrixWorld()
    if(first===14){
      ctx.sim.sea=1.46
      assert.equal(knockNearby(ctx),undefined)
      ctx.sim.sea=-.94
    }
    assert.equal(knockNearby(ctx)?.door,first)
    ctx.camera.quaternion.copy(view)
    ctx.camera.updateMatrixWorld()
    assert.equal(knockNearby(ctx),null)
    ctx.sim.time=21
    assert.equal(knockNearby(ctx)?.door,first===12?14:12)
    assert.equal(addressState(ctx.sim).replyAt,21.85)
    assert.equal(ctx.controls.hidden,true)
    assert.equal(ctx.story.welcomeAt,-100)
  }
})

test('with controls hidden a tap cannot lift the ring but K can knock at a closed No. 13 after release',()=>{
  for(const touch of [false,true]){
    const {ctx,walk,ring:{x,y},send,captures,story,tick}=atNumberThirteen(touch)
    ctx.controls.hidden=true
    assert.equal(doorAt(ctx,x,y,touch),undefined)
    assert.equal(canKnockAtHome(ctx),false)
    send('down',x,y)
    assert.equal(captures.size,1)
    assert.equal(knockNearby(ctx),undefined)
    send('up',x,y)
    assert.equal(captures.size,0)
    assert.equal(addressState(ctx.sim).thirteen,-Infinity)
    ctx.camera.position.x+=15
    ctx.camera.updateMatrixWorld()
    assert.equal(knockNearby(ctx),undefined)
    ctx.camera.position.x-=15
    ctx.camera.updateMatrixWorld()
    walk.open=.1
    assert.equal(knockNearby(ctx),undefined)
    walk.open=0
    walk.entry=.21
    assert.equal(knockNearby(ctx),undefined)
    walk.entry=0
    assert.equal(knockNearby(ctx)?.door,13)
    assert.equal(knockNearby(ctx),null)
    tick(13)
    assert.equal(story.welcomeAt,-100)
    tick(1)
    assert.equal(story.welcomeAt,ctx.sim.time)
    assert.equal(story.callAt,-100)
    assert.equal(ctx.controls.hidden,true)
  }
})
