import assert from 'node:assert/strict'
import test from 'node:test'
import {Matrix4,PerspectiveCamera,Scene,Vector3} from 'three'
import {answer} from '../village/answer'
import {IMPACT_DELAY,knockDoor,resetAddress} from '../terrain/address'
import {STEP,type Context} from '../api'
import {setShelter} from '../journey/safety'
import {advanceStory,crank,opening,pressLamp,releaseLamp,stations} from '../story/state'
import {stationInput} from './tasks'
import {cues} from './prompts'
import {answerKnock} from './knock'
import {callPip} from './whistle'
import {track} from '../camera/track'
import harborCamera from '../camera'
import {moonArc,moonSize} from '../sky/arc'

class NodeStub {
  hidden=false
  textContent=''
  dataset:Record<string,string>={}
  style={getPropertyValue(){return ''},setProperty(){}}
  classList={toggle(){}}
  children:NodeStub[]=[]
  setAttribute(){}
  append(...nodes:NodeStub[]){this.children.push(...nodes)}
}

function bend(){
  const s=opening(),sim={time:20,moon:1,sea:-.94,sample:()=>({surface:-.94})}
  const k={x:0,y:1,z:-12,speed:1.68}
  const controls={yaw:0,pitch:0,zoom:1,inspect:false,hidden:false,reduced:false}
  const canvas=Object.assign(new EventTarget(),{dataset:{follow:'on'} as Record<string,string>,clientWidth:960,clientHeight:540})
  const camera=new PerspectiveCamera(45,16/9,.075,650)
  camera.position.y=2
  camera.updateMatrixWorld()
  const ctx={story:s,keeper:k,sim,controls,canvas,camera,moonPosition:new Vector3(0,2,-50),moonRadius:1} as unknown as Context
  const help={open:false},ui=Object.assign(new NodeStub(),{querySelector:()=>help})
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  let prompt:ReturnType<typeof cues>
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>new NodeStub()}})
  try{prompt=cues(ctx,ui as unknown as HTMLElement)}
  finally{
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
  const [trace,receiver,caption]=ui.children,[text,button]=caption.children
  function render(keyboard=false){
    prompt.render(false,keyboard,true)
    return caption.hidden||button.hidden?'':button.textContent
  }
  function walk(z:number,dt=STEP){
    sim.time+=dt
    k.z=z
    prompt.update()
    return render()
  }
  return {ctx,invite:ui.children[3],s,k:ctx.keeper,sim,controls,data:canvas.dataset,help,trace,receiver,caption,text,button,render,walk,reset:prompt.reset,spoken:prompt.render,stationTried:prompt.stationTried,
    reply:prompt.windowReply,atWindow:prompt.atWindow}
}

function quay(reduced=false,aspect=1344/816,pitch=-200*.52/816){
  const f=bend()
  f.ctx.camera.aspect=aspect
  f.ctx.camera.updateProjectionMatrix()
  Object.assign(f.controls,{yaw:-334*1.7/1344,pitch,reduced})
  const rig=harborCamera(f.ctx)
  f.s.stop='bell'
  f.walk(-61)
  f.s.stop=null
  f.s.bell=1
  Object.assign(f.k,{home:true,speed:0})
  f.walk(-68.7)
  rig.update!(STEP)
  rig.render!(30,1)
  function draw(n:number,quiet=false){
    for(let i=0;i<n;i++){
      f.sim.time+=STEP
      rig.update!(STEP)
      answerKnock(f.ctx)
      rig.render!(STEP,1)
      moonArc(f.ctx,f.sim.moon,f.ctx.moonPosition)
      f.ctx.moonRadius=moonSize(f.ctx)
      const button=f.walk(-68.7,0)
      if(quiet)assert.equal(button,'','finder appeared during the greeting')
    }
  }
  return {...f,draw,camera:f.ctx.camera}
}

test('a late lift of 13 keeps the sky quiet through impact and eases only an inherited, cropped view',()=>{
  for(const aspect of [390/844,1344/816,16/9]){
    const f=quay(false,aspect)
    f.draw(327,true)
    const initial=f.camera.matrixWorld.clone()
    assert.ok(knockDoor(f.ctx,13))
    f.draw(13,true)
    assert.ok(f.atWindow() && f.s.welcomeAt<0)
    f.draw(1,true)
    assert.equal(f.s.welcomeAt,f.sim.time)
    f.draw(304,true)
    assert.ok(f.camera.matrixWorld.equals(initial))
    f.draw(33,true)
    assert.ok(f.controls.yaw<0&&f.controls.yaw>-.42,'ease in progress')
    const prior=f.camera.matrixWorld.clone()
    f.data.dragging='moon'
    f.draw(180,true)
    assert.ok(f.camera.matrixWorld.equals(prior))
    delete f.data.dragging
    f.draw(100,true)
    assert.equal(f.sim.moon,1)
    assert.ok(f.controls.yaw===0)
    assert.ok(!f.atWindow())
    for(const phase of [0,.5,1]){
      const p=moonArc(f.ctx,phase,new Vector3()).applyMatrix4(f.camera.matrixWorldInverse)
      const rim=-f.ctx.moonRadius*f.camera.projectionMatrix.elements[5]/p.z
      p.applyMatrix4(f.camera.projectionMatrix)
      assert.ok(Math.abs(p.x)+rim/aspect<1&&Math.abs(p.y)+rim<1)
    }
  }
})

test('manual, still and pinned views keep a usable finder through a later knock',()=>{
  for(const mode of ['still','pan','zoom','shore','during']){
    const f=quay(mode==='still')
    if(mode==='pan')f.controls.yaw+=.01
    if(mode==='zoom')f.controls.zoom=1.15
    if(mode==='shore')f.data.follow='off'
    f.draw(365)
    if(mode==='during'){
      assert.ok(f.controls.yaw>-.42)
      f.controls.pitch=-.13
    }
    const yaw=f.controls.yaw
    f.draw(180)
    assert.equal(f.controls.yaw,yaw)
    assert.equal(f.render(),'Show the moon')
    assert.ok(knockDoor(f.ctx,13))
    for(const n of [7,14,120,298]){
      f.draw(n)
      assert.equal(f.render(),'Show the moon')
      assert.equal(f.spoken(false,true,true),'Press Home to return the moon.')
    }
  }
})

test('a clear sky, a partial reversal and an immediate Home command do not invite another move',()=>{
  const clear=quay(false,16/9,.05)
  const yaw=clear.controls.yaw
  clear.draw(500,true)
  assert.equal(clear.controls.yaw,yaw)
  const partial=quay()
  partial.draw(355)
  const half=partial.controls.yaw
  assert.ok(half>yaw)
  partial.sim.moon=.62
  partial.draw(8)
  partial.sim.moon=1
  partial.draw(420)
  assert.equal(partial.controls.yaw,half)
  const fast=quay()
  fast.draw(40)
  assert.ok(knockDoor(fast.ctx,13))
  fast.sim.moon=0
  fast.draw(580,true)
  assert.ok(fast.camera.position.z> -42)
})

test('the first whistle or knocker strike earns one reply at the occupied window',()=>{
  const f=bend()
  f.ctx.scene=new Scene()
  f.k.home=true
  f.s.bell=1
  const figure=answer(f.ctx,new Matrix4().makeTranslation(0,2,-8))
  function advance(seconds:number){
    f.walk(-68.7,seconds)
    answerKnock(f.ctx)
    figure.render(3)
    return f.reply()
  }
  try{
    assert.equal(advance(STEP),'')
    assert.ok(knockDoor(f.ctx,13))
    assert.equal(advance(IMPACT_DELAY-STEP),'')
    assert.ok(f.s.welcomeAt<0)
    assert.equal(advance(STEP),'')
    assert.equal(f.s.welcomeAt,f.sim.time)
    assert.equal(advance(.3),'')
    assert.equal(advance(.45),'A hand rises at the window.')
    assert.ok(f.atWindow()&&f.caption.hidden&&f.invite.hidden)
    assert.equal(f.reply(),'')
    assert.ok(knockDoor(f.ctx,13))
    assert.equal(advance(.32),'')
    f.reset()
    resetAddress(f.ctx.sim)
    Object.assign(f.s,opening(f.s),{bell:1})
    f.controls.reduced=true
    figure.render(0)
    assert.equal(advance(1),'')
    assert.ok(knockDoor(f.ctx,13))
    assert.ok(callPip(f.ctx))
    const at=f.sim.time
    assert.equal(advance(.84),'')
    assert.ok(f.atWindow())
    assert.equal(f.s.welcomeAt,at)
    assert.equal(advance(.02),'A hand is raised at the window.')
    assert.ok(!f.atWindow()&&f.caption.hidden&&f.invite.hidden)
    f.controls.reduced=false
    assert.equal(advance(.1),'')
  }finally{figure.dispose()}
})

test('restoring play never queues an obscured or stale greeting',()=>{
  for(const block of ['hidden','inspect','help','moon','door','empty','late']){
    const f=bend()
    f.ctx.scene=new Scene()
    f.k.home=true
    const figure=answer(f.ctx,new Matrix4().makeTranslation(0,2,-8))
    try{
      assert.ok(callPip(f.ctx))
      f.controls.hidden=block==='hidden'
      f.controls.inspect=block==='inspect'
      f.help.open=block==='help'
      if(block==='moon')f.data.dragging='moon'
      if(block==='door')f.ctx.scene.userData.entrance={away:1}
      f.sim.time+=block==='late'?4:block==='empty'?.8:.1
      if(block!=='empty')figure.render(3)
      assert.equal(f.reply(),'',block)
      f.controls.hidden=f.controls.inspect=f.help.open=false
      delete f.data.dragging
      delete f.ctx.scene.userData.entrance
      if(f.sim.time-f.s.welcomeAt<.7)f.sim.time+=.7
      figure.render(3)
      assert.equal(f.reply(),'',block)
    }finally{figure.dispose()}
  }
})

test('the first kitchen light is announced once, whether it flashes or stays steady',()=>{
  const light='The kitchen window lights up.'
  for(const mode of ['live','steady','quick','hidden','inspect','help','moon','door','offscreen']){
    const f=bend()
    f.ctx.scene=new Scene()
    f.k.home=true
    f.controls.reduced=mode==='steady'||mode==='quick'
    const figure=answer(f.ctx,new Matrix4().makeTranslation(0,2,-8))
    function step(dt:number){
      f.sim.time+=dt
      figure.render(3)
      return f.reply()
    }
    try{
      assert.ok(callPip(f.ctx))
      assert.equal(step(.02),'')
      if(mode==='quick')assert.ok(knockDoor(f.ctx,13))
      assert.equal(step(.88),f.controls.reduced?'A hand is raised at the window.':'A hand rises at the window.')
      if(mode==='quick'){
        assert.equal(step(1.4),'','leave time for the hand')
        assert.equal(step(.4),light)
        continue
      }
      assert.equal(step(2.8),'')
      if(f.controls.reduced)assert.ok(callPip(f.ctx))
      else{
        assert.ok(knockDoor(f.ctx,13))
        assert.equal(step(1.5),'','a knock on the stairs cannot light the kitchen')
        assert.equal(figure.warmth,0)
        assert.ok(knockDoor(f.ctx,13))
        assert.equal(step(IMPACT_DELAY),'')
      }
      f.controls.hidden=mode==='hidden'
      f.controls.inspect=mode==='inspect'
      f.help.open=mode==='help'
      if(mode==='moon')f.data.dragging='moon'
      if(mode==='door')f.ctx.scene.userData.entrance={away:1}
      assert.equal(step(1.04),'')
      f.controls.hidden=f.controls.inspect=f.help.open=false
      delete f.data.dragging
      delete f.ctx.scene.userData.entrance
      const camera=f.ctx.camera
      if(mode==='offscreen'){camera.position.x=100;camera.updateMatrixWorld()}
      assert.equal(step(.05),mode==='live'||mode==='steady'?light:'',mode)
      assert.ok(f.controls.reduced?figure.warmth===.22:figure.warmth>.66)
      camera.position.x=0
      camera.updateMatrixWorld()
      assert.equal(step(.05),'')
      assert.equal(step(3),'')
      assert.ok(knockDoor(f.ctx,13))
      assert.equal(step(IMPACT_DELAY+1.1),'')
      assert.ok(f.controls.reduced?figure.warmth===.22:figure.warmth>.66)
    }finally{figure.dispose()}
  }
})

test('a reunion replaces the late pointer, preserving the window and reduced-motion greeting',()=>{
  const f=bend()
  f.ctx.scene=new Scene()
  const dash={active:false,direction:1,pat:0,pivot:false,stride:0,running:false,touch:0}
  f.ctx.scene.userData.entrance={dash}
  f.k.home=true
  f.s.bell=1
  const figure=answer(f.ctx,new Matrix4().makeTranslation(0,2,-8))
  const invitation='Someone is waiting at the house. Press P to whistle back.'
  try{
    figure.render(1)
    f.walk(-68.7)
    f.walk(-68.7,2.9)
    assert.equal(f.spoken(false,true,false),invitation)
    assert.equal(f.invite.dataset.kind,'key')
    f.s.finish=1
    f.sim.moon=0
    f.walk(-68.7)
    f.walk(-68.7,3.6)
    Object.assign(dash,{active:true,stride:3.2,running:true})
    assert.equal(f.spoken(true,true,false),'Pip runs up to the door.')
    assert.ok(f.invite.hidden&&f.caption.hidden)
    f.walk(-68.7,4.4)
    Object.assign(dash,{direction:-1})
    assert.equal(f.spoken(true,false,true),'')
    Object.assign(dash,{direction:1,running:false,stride:16,pat:.9})
    assert.equal(f.spoken(true,false,true),'Pip runs up to the door.')
    dash.pat=1
    assert.equal(f.spoken(true,false,true),'A hand strokes Pip’s head.')
    assert.ok(f.invite.hidden&&f.caption.hidden)
    f.controls.reduced=true
    assert.equal(f.spoken(true,true,false),invitation)
    assert.ok(!f.invite.hidden)
    f.s.callAt=f.s.welcomeAt=f.sim.time
    assert.equal(f.spoken(true,false,true),'')
    assert.ok(f.invite.hidden)
  }finally{figure.dispose()}
})

test('spoken actions follow the crossing independently of the visual shortcut and framing',()=>{
  const f=bend()
  const expectCue=(message:string)=>{
    assert.equal(f.spoken(false,true,false),message)
    assert.equal(f.spoken(false,false,true),message)
    assert.equal(f.spoken(false,false,false),message)
  }
  f.data.follow='off'
  f.walk(-14)
  expectCue('')
  f.s.stop='skiff'
  f.walk(-26)
  expectCue('Press Home to float the skiff.')
  f.sim.moon=0
  expectCue('Wait for the skiff to float.')
  f.s.afloat=true
  expectCue('Hold Space to haul the skiff.')
  f.s.haul=.939
  expectCue('Hold Space to haul the skiff.')
  f.s.haul=.94
  expectCue('The skiff is coming in. Keep the moon low.')
  assert.ok(f.caption.hidden&&f.trace.hidden&&f.button.hidden)
  f.s.haul=1
  f.s.afloat=false
  expectCue('Wait for the skiff to float.')
  f.s.afloat=true
  expectCue('The skiff is coming in. Keep the moon low.')
  f.s.secured=true
  expectCue('Skiff secured. Press End to bring Pip ashore.')
  f.sim.moon=1
  f.s.stop='signal'
  f.walk(-36)
  expectCue('Hold Space to aim the lamp.')
  f.s.lit[0]=true
  f.s.stop=null
  expectCue('Lamp lit.')
  f.walk(-46)
  expectCue('Press P to send Pip to the cord.')
  f.s.pipLine=1
  f.s.stop='beacon'
  expectCue('Hold Space to finish the signal.')
  f.s.lit[1]=true
  expectCue('The lighthouse answered.')
  f.s.stop='bell'
  expectCue('Hold Space to ring the bell.')
  f.s.bell=1
  expectCue('The keeper is heading home.')
})

test('a shallow tie stays quiet across the jump while a flooded landing still offers a lift',()=>{
  for(const moon of [.5979167,.5999999668,.6000001044]){
    const f=bend()
    f.ctx.scene=new Scene()
    f.s.stop='skiff'
    f.s.secured=true
    f.sim.moon=moon
    f.walk(-26)
    assert.equal(f.spoken(false,true,false),'Skiff secured.')
    assert.ok(f.caption.hidden&&f.trace.hidden)
    f.data.follow='off'
    assert.equal(f.render(),'')
    f.sim.moon=.575
    assert.equal(f.render(),'Show the moon')
    assert.equal(f.spoken(false,true,false),'Skiff secured. Press End to bring Pip ashore.')
    f.sim.moon=.60
    assert.equal(f.spoken(false,false,false),'')
    f.sim.moon=.37
    assert.equal(f.render(),'Show the moon')
    f.ctx.scene.userData.terrier={b:{jump:.01}}
    assert.equal(f.spoken(false,false,true),'')
    assert.ok(f.caption.hidden&&f.button.hidden)
  }
})

test('a first moon grip through the reunion leaves the closing line for release',()=>{
  for(const reduced of [true,false]){
    const f=bend()
    f.k.home=true
    f.ctx.scene=new Scene()
    const dash={active:!reduced,direction:1,pat:1,pivot:false,stride:16,touch:7}
    const follow={active:!reduced,direction:1,pivot:false,stride:16}
    f.ctx.scene.userData.entrance={dash,follow,declined:false}
    f.controls.reduced=reduced
    f.s.finish=1
    f.sim.moon=0
    f.data.dragging='moon'
    f.walk(-68.7)
    f.walk(-68.7,2)
    f.walk(-68.7,9)
    assert.ok(f.caption.hidden)
    delete f.data.dragging
    f.walk(-68.7)
    f.walk(-68.7,1.3)
    assert.equal(f.text.textContent,'They both made it home.')
    assert.ok(!f.caption.hidden)
    f.walk(-68.7,2.55)
    assert.ok(!f.caption.hidden)
    f.walk(-68.7,4.2)
    assert.ok(f.caption.hidden)
    f.s.finish=0
    f.walk(-68.7)
    f.s.finish=1
    f.walk(-68.7,2)
    assert.ok(f.caption.hidden)
  }
})

test('the run is announced at the same moment under a held moon',()=>{
  const f=bend()
  f.k.home=true
  f.s.finish=1
  f.sim.moon=0
  f.ctx.scene=new Scene()
  const dash={active:true,direction:1,pat:0,pivot:false,stride:1,touch:0}
  f.ctx.scene.userData.entrance={dash}
  const line='Pip runs up to the door.'
  for(const held of [true,false]){
    f.reset()
    if(held)f.data.dragging='moon'
    else delete f.data.dragging
    f.walk(-68.7)
    f.walk(-68.7,107*STEP)
    assert.notEqual(f.spoken(true,true,false),line)
    f.walk(-68.7)
    assert.equal(f.spoken(true,true,false),line)
    assert.ok(f.caption.hidden)
  }
})

test('after returning the moon, a shore view can find the people at home',()=>{
  const f=bend()
  f.k.home=true
  f.data.follow='off'
  f.ctx.moonPosition.x=100
  assert.equal(f.walk(-68.7),'Show the moon')
  f.s.finish=1
  f.sim.moon=0
  assert.equal(f.walk(-68.7),'Find the keeper')
  f.data.follow='on'
  assert.equal(f.walk(-68.7),'')
  assert.equal(f.text.textContent,'They both made it home.')
})

const find='Find the keeper'
test('the title waits for contact without delaying speech or repeating on a second flood',()=>{
  const f=bend()
  f.ctx.scene=new Scene()
  const dash={active:false,direction:1,pat:0,pivot:false,stride:0,touch:0}
  f.ctx.scene.userData.entrance={dash}
  f.k.home=true
  f.s.finish=1
  f.sim.moon=0
  f.walk(-68.7)
  const title='They both made it home.'
  assert.equal(f.spoken(true,true,false),title)
  assert.ok(f.caption.hidden)
  Object.assign(dash,{active:true,stride:16,pat:1,touch:.36})
  f.walk(-68.7,6)
  assert.equal(f.spoken(true,true,false),'A hand strokes Pip’s head.')
  assert.ok(f.caption.hidden)
  dash.touch=.42
  f.walk(-68.7,.06)
  assert.equal(f.spoken(true,true,false),'A hand strokes Pip’s head.')
  assert.equal(f.text.textContent,title)
  assert.ok(!f.caption.hidden)
  f.walk(-68.7,3.9)
  assert.ok(!f.caption.hidden)
  f.walk(-68.7,.3)
  assert.ok(f.caption.hidden)
  f.s.finish=0
  f.walk(-68.7)
  f.s.finish=1
  f.walk(-68.7)
  assert.ok(f.caption.hidden)
  for(const mode of ['reduced','declined']){
    f.reset()
    dash.active=false
    dash.touch=0
    f.ctx.scene.userData.entrance.declined=mode==='declined'
    f.controls.reduced=mode==='reduced'
    f.walk(-68.7)
    assert.equal(f.text.textContent,title)
    assert.ok(!f.caption.hidden)
  }
})

test('the closing line waits for both feet at the door and a fresh pause after a turn',()=>{
  const f=bend()
  const dash={active:true,direction:1,pat:1,pivot:false,stride:16,touch:.6}
  const follow={active:true,direction:1,pivot:false,stride:15.9}
  f.ctx.scene=new Scene()
  f.ctx.scene.userData.entrance={dash,follow,declined:false}
  f.k.home=true
  f.s.finish=1
  f.sim.moon=0
  f.walk(-68.7)
  f.walk(-68.7,9)
  assert.ok(f.caption.hidden)
  assert.equal(f.spoken(true,true,false),'A hand strokes Pip’s head.')
  follow.stride=16
  f.walk(-68.7)
  f.walk(-68.7,1)
  assert.ok(f.caption.hidden)
  follow.pivot=true
  follow.direction=-1
  f.walk(-68.7,.4)
  assert.ok(f.caption.hidden)
  follow.pivot=false
  follow.direction=1
  f.walk(-68.7,.9)
  f.walk(-68.7,1.1)
  assert.ok(f.caption.hidden)
  f.s.finish=0
  f.walk(-68.7,.5)
  f.s.finish=1
  f.walk(-68.7,.4)
  f.walk(-68.7,71*STEP)
  assert.ok(f.caption.hidden)
  f.walk(-68.7)
  assert.ok(f.caption.hidden)
  dash.touch=3.1
  f.walk(-68.7)
  assert.equal(f.text.textContent,'They both made it home.')
  assert.ok(!f.caption.hidden)
  f.s.finish=0
  f.walk(-68.7)
  f.s.finish=1
  f.walk(-68.7,.9)
  assert.ok(f.caption.hidden)
  f.walk(-68.7,1.3)
  assert.ok(f.caption.hidden)
  for(const mode of ['reduced','declined']){
    f.reset()
    dash.active=follow.active=false
    f.ctx.scene.userData.entrance.declined=mode==='declined'
    f.controls.reduced=mode==='reduced'
    f.walk(-68.7)
    assert.equal(f.text.textContent,'They both made it home.')
    assert.ok(!f.caption.hidden)
  }
})

test('the skiff describes the problem before the controls and leaves early calls alone',()=>{
  const f=bend()
  f.walk(-17)
  f.s.callAt=f.sim.time
  f.walk(-22)
  assert.ok(f.caption.hidden)
  f.s.stop='skiff'
  f.walk(-26)
  assert.equal(f.text.textContent,'Pip’s skiff is aground.')
  assert.equal(f.spoken(false,false,false),'Press Home to float the skiff.')
  f.render(true)
  assert.equal(f.text.textContent,'Lower the moon to float the skiff.')
  f.controls.reduced=true
  f.render()
  assert.equal(f.text.textContent,'Lower the moon to float the skiff.')
  f.controls.reduced=false
  for(let i=0;i<169;i++)f.walk(-26)
  assert.equal(f.text.textContent,'Lower the moon to float the skiff.')
  f.sim.moon=0
  f.walk(-26)
  assert.equal(f.text.textContent,'Wait for the skiff to float.')
  f.s.afloat=true
  for(let i=0;i<24;i++)f.walk(-26)
  assert.equal(f.text.textContent,'A red float on the line.')
  assert.equal(f.spoken(false,false,false),'Hold Space to haul the skiff.')
  assert.ok(!f.trace.hidden&&!f.text.dataset.key)
  f.render(true)
  assert.equal(f.text.dataset.key,'Hold Space')
  f.controls.reduced=true
  f.render()
  assert.equal(f.text.textContent,'Pull Pip’s skiff closer.')
  f.controls.reduced=false
  for(let i=0;i<128;i++)f.walk(-26)
  assert.equal(f.text.textContent,'Pull Pip’s skiff closer.')
  f.s.haul=.94
  f.walk(-26)
  assert.ok(f.caption.hidden&&f.trace.hidden&&!f.text.dataset.key)
  f.s.haul=1
  f.walk(-26)
  assert.ok(f.caption.hidden&&f.trace.hidden)
  f.s.secured=true
  f.walk(-26)
  assert.ok(f.caption.hidden)
  for(let i=0;i<179;i++)f.walk(-26)
  assert.equal(f.text.textContent,'Raise the moon to bring Pip ashore.')
  f.sim.moon=1
  f.walk(-26)
  assert.ok(f.caption.hidden&&f.trace.hidden)
})

test('the skiff cue waits for the boat, yields to a held line and stays still on request',()=>{
  for (const held of [false,true]) {
    const f=bend()
    f.s.stop='skiff'
    f.s.skiff.set(0,1,-27)
    f.sim.moon=0
    f.walk(-26)
    f.s.afloat=true
    if(held)f.data.dragging='story'
    for(let tick=1;tick<17;tick++){
      f.walk(-26)
      assert.ok(f.trace.hidden)
    }
    f.walk(-26)
    assert.equal(f.trace.hidden,held)
    if(held){
      for(let i=0;i<85;i++)f.walk(-26)
      assert.ok(f.trace.hidden)
      delete f.data.dragging
      f.render()
    }
    assert.ok(!f.trace.hidden)
    f.controls.reduced=true
    f.render()
    assert.equal(f.trace.dataset.still,'true')
    assert.ok(!f.trace.hidden)
    f.s.afloat=false
    f.walk(-26)
    assert.ok(f.trace.hidden)
  }
})

test('the flooded landing leaves one look at Pip before pointing back to the moon',()=>{
  const make=()=>{
    const f=bend()
    f.s.stop='skiff'
    f.s.haul=f.s.hauled=1
    f.s.afloat=f.s.secured=true
    f.sim.moon=.37
    f.walk(-26)
    return f
  }
  const lift='Raise the moon to bring Pip ashore.'
  const status='Skiff secured. Press End to bring Pip ashore.'
  const clue='The tide’s too high for Pip.'
  const f=make()
  for(let frame=1;frame<=181;frame++){
    if(frame>1)f.walk(-26)
    assert.equal(f.spoken(false,false,true),status)
    assert.equal(f.text.textContent,frame<33?'':frame<180?clue:lift)
    assert.equal(f.caption.hidden,frame<33)
    assert.ok(f.trace.hidden&&!f.text.dataset.key)
  }
  for(const mode of ['keyboard','reduced','orbit','zoom','manual','hiddenMoon','drag','pulse','undo']){
    const g=make()
    for(let i=0;i<37;i++)g.walk(-26)
    assert.equal(g.text.textContent,clue)
    if(mode==='reduced')g.controls.reduced=true
    if(mode==='orbit')g.controls.yaw=.012
    if(mode==='zoom')g.controls.zoom=1.08
    if(mode==='manual')g.data.follow='off'
    if(mode==='hiddenMoon')g.ctx.moonPosition.x=90
    if(mode==='drag'){
      g.data.dragging='moon'
      g.walk(-26)
      assert.ok(g.caption.hidden)
      delete g.data.dragging
    }
    if(mode==='pulse'||mode==='undo'){
      g.sim.moon=mode==='pulse'?.41:.61
      g.walk(-26)
      if(mode==='undo')assert.ok(g.caption.hidden)
      g.sim.moon=.37
    }
    g.walk(-26)
    assert.equal(g.spoken(false,mode==='keyboard',false),status)
    assert.equal(g.text.textContent,lift,mode)
    assert.equal(g.button.hidden,mode!=='manual'&&mode!=='hiddenMoon')
  }
})

test('a tap between ticks unlocks the same hint and moves each mechanism only once',()=>{
  for(const kind of ['skiff','signal'] as const)for(const touch of [true,false]){
    const f=bend(), {ctx,s}=f
    const canvas=Object.assign(new EventTarget(),ctx.canvas,{
      getBoundingClientRect:()=>({left:0,top:0,width:960,height:540}),
      style:{},focus(){},setPointerCapture(){},hasPointerCapture:()=>false,
    })
    ctx.canvas=canvas
    ctx.scene=new Scene()
    ctx.moonPosition.set(-21,15,-38)
    s.stop=kind
    s.rescued=kind==='signal'
    f.walk(s.rescued?-36:-26)
    const clue=s.rescued?'The lighthouse has gone dark.':'Pip’s skiff is aground.'
    assert.equal(f.text.textContent,clue)
    const p=(s.rescued?stations[0]:s.skiff).clone().project(ctx.camera)
    const send=(type:string)=>canvas.dispatchEvent(Object.assign(new Event('pointer'+type),{
      clientX:(1+p.x)*480,clientY:(1-p.y)*270,pointerId:1,button:0,pointerType:touch?'touch':'mouse',
    }))
    const prior=Object.getOwnPropertyDescriptor(globalThis,'window')
    Object.defineProperty(globalThis,'window',{value:new EventTarget(),configurable:true})
    try{
      stationInput(ctx,new AbortController().signal,()=>false,undefined,undefined,f.stationTried)
    }finally{
      if(prior)Object.defineProperty(globalThis,'window',prior)
      else Reflect.deleteProperty(globalThis,'window')
    }
    send('down')
    send('cancel')
    f.render()
    assert.equal(f.text.textContent,clue)
    send('down')
    send('up')
    f.render()
    assert.equal(f.text.textContent,s.rescued?'Drag the beam to the next lens.':'Lower the moon to float the skiff.')
    const single=opening()
    single.stop=kind
    crank(single,kind,0,.21)
    assert.equal(s.aim[0],single.aim[0])
    assert.equal(s.tilt[0],single.tilt[0])
    assert.equal(s.haul,0)
    assert.equal(s.callAt,-100)
    if(kind==='skiff'){
      // A stroke can outlive the tie. Letting go is not an attempt to
      // change the tide, even when the contact ends between updates.
      f.sim.moon=.37
      s.afloat=true
      f.walk(-26)
      send('down')
      assert.equal(f.data.dragging,'story')
      s.haul=s.hauled=1
      s.secured=true
      ctx.moonPosition.set(0,2,-50)
      for(let i=0;i<48;i++)f.walk(-26)
      assert.ok(f.caption.hidden)
      send('up')
      f.render()
      assert.equal(f.text.textContent,'The tide’s too high for Pip.')
    }
  }
})

test('a tug on the grounded boat or a short pull gets the full action immediately',()=>{
  const f=bend()
  f.s.stop='skiff'
  f.data.dragging='story'
  f.walk(-26)
  assert.ok(f.caption.hidden)
  delete f.data.dragging
  f.render()
  assert.equal(f.text.textContent,'Lower the moon to float the skiff.')
  f.sim.moon=0
  f.s.afloat=true
  f.walk(-26)
  assert.equal(f.text.textContent,'A red float on the line.')
  f.s.haul=.17
  f.walk(-26)
  assert.equal(f.text.textContent,'Pull Pip’s skiff closer.')
  f.reset()
  f.s.haul=0
  f.s.afloat=false
  f.sim.moon=1
  f.walk(-26)
  assert.equal(f.text.textContent,'Pip’s skiff is aground.')
})

test('the pointer invitation waits for the loop to clear the coat, without delaying the whistle',()=>{
  const f=bend()
  f.s.lit[0]=true
  f.walk(-43.5)
  assert.ok(f.caption.hidden && f.trace.hidden && f.receiver.hidden)
  assert.equal(f.spoken(false,false,false),'Press P to send Pip to the cord.')
  f.render(true)
  assert.equal(f.text.textContent,'Send Pip to the red cord.')
  f.walk(-45.81)
  assert.ok(f.caption.hidden&&f.trace.hidden&&f.receiver.hidden)
  for(let i=0;i<58;i++)f.walk(-46)
  assert.equal(f.text.textContent,'A red loop at nose height.')
  assert.ok(f.trace.hidden&&f.receiver.hidden)
  assert.equal(f.text.dataset.key,undefined)
  f.render(true)
  assert.equal(f.text.dataset.key,'P')
  f.render()
  for(let i=0;i<75;i++)f.walk(-46)
  assert.ok(f.trace.hidden&&!f.receiver.hidden)
  for(let i=0;i<90;i++)f.walk(-46)
  assert.equal(f.text.textContent,'Tap Pip to pull the red cord.')
  assert.equal(f.caption.dataset.at,'cord')
  f.controls.reduced=true
  f.walk(-45.81)
  assert.ok(f.caption.hidden)
  f.walk(-46)
  assert.equal(f.text.textContent,'Tap Pip to pull the red cord.')
})

test('the dark headland precedes the lamp controls, with an immediate switch or aiming attempt',()=>{
  const f=bend()
  f.s.rescued=true
  f.s.stop='signal'
  f.walk(-36)
  assert.equal(f.text.textContent,'The lighthouse has gone dark.')
  assert.equal(f.spoken(false,false,true),'Hold Space to aim the lamp.')
  assert.equal(f.text.dataset.key,undefined)
  assert.ok(f.trace.hidden&&f.receiver.hidden)
  f.render(true)
  assert.equal(f.text.textContent,'Drag the beam to the next lens.')
  assert.equal(f.text.dataset.key,'Hold Space')
  f.controls.reduced=true
  f.render()
  assert.equal(f.text.textContent,'Drag the beam to the next lens.')
  f.controls.reduced=false
  for(let i=0;i<105;i++)f.walk(-36)
  assert.ok(f.trace.hidden&&!f.receiver.hidden)
  f.data.dragging='story'
  f.walk(-36)
  assert.ok(f.caption.hidden&&!f.receiver.hidden)
  delete f.data.dragging
  f.render()
  assert.equal(f.text.textContent,'Drag the beam to the next lens.')
  f.reset()
  f.walk(-36)
  assert.equal(f.text.textContent,'The lighthouse has gone dark.')
  f.data.follow='off'
  assert.equal(f.render(),'Show the lamps')
  assert.equal(f.text.textContent,'Drag the beam to the next lens.')
})

test('a small orbit at the loop keeps the pattern if both lamps are clearly in frame',()=>{
  const f=bend()
  const c=f.ctx.camera
  f.s.stop='beacon'
  f.s.lit[0]=true
  f.s.pipLine=1
  f.controls.pitch=.089
  const clue='Two short flashes. One long.'
  const tap='Tap the brass lamp twice.'
  const check=(expected:string)=>{
    f.render()
    assert.equal(f.text.textContent,expected)
    assert.equal(f.spoken(false,false,false),'Hold Space to finish the signal.')
    assert.equal(f.text.textContent,expected)
  }
  f.walk(-51)
  check(clue)
  f.data.follow='off'
  check(tap)
  assert.equal(f.render(),'Show the lamps')
  f.data.follow='on'
  f.controls.reduced=true
  check(tap)
  f.controls.reduced=false
  f.render(true)
  assert.equal(f.text.textContent,'Signal the lighthouse.')
  // Clip the tower only, then the foreground lens only.
  c.position.x=-25
  c.updateMatrixWorld()
  check(tap)
  c.position.x=54
  c.updateMatrixWorld()
  check(tap)
  c.position.x=0
  c.updateMatrixWorld()
  check(clue)
  // A panned view can still contain both centers on a short screen.
  Object.assign(f.ctx.canvas,{clientWidth:480,clientHeight:208})
  check(tap)
  Object.assign(f.ctx.canvas,{clientWidth:960,clientHeight:540})
  c.position.copy(stations[1]).lerp(stations[2],-.5)
  c.lookAt(stations[2])
  c.updateMatrixWorld()
  check(tap)
  c.position.set(0,2,0)
  c.rotation.set(0,0,0)
  c.updateMatrixWorld()
  check(clue)
  for(let i=0;i<210;i++)f.walk(-51)
  check(tap)
  f.s.shutter.ordered=1
  check(clue)
  assert.ok(f.trace.hidden)
  c.rotation.y=Math.PI
  c.updateMatrixWorld()
  check('Tap the lamp once more.')
  assert.equal(f.render(),'Show the lamps')
  assert.ok(f.trace.hidden)
  c.rotation.y=0
  c.updateMatrixWorld()
  check(clue)
  f.s.shutter.sent=1
  for(let i=0;i<111;i++)f.walk(-51)
  check('Tap the lamp once more.')
  assert.ok(!f.trace.hidden)
})

test('the relay plate gets a first look only when both lamps and the marks are clear',()=>{
  function mark(width:number,height:number){
    const f=bend(),camera=f.ctx.camera
    f.s.stop='beacon'
    f.s.lit[0]=true
    f.s.pipLine=1
    Object.assign(f.ctx.canvas,{clientWidth:width,clientHeight:height})
    camera.aspect=width/height
    const pose=track(51,camera.aspect,0)
    camera.position.set(pose.x,pose.y,pose.z)
    camera.rotation.set(pose.pitch,pose.yaw,0,'YXZ')
    camera.fov=pose.fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    return f
  }
  const f=mark(1440,900)
  const pattern='Two short flashes. One long.'
  for(let i=1;i<=208;i++){
    f.walk(-51)
    assert.equal(f.spoken(false,false,true),'Hold Space to finish the signal.')
    assert.equal(f.text.textContent,i<84?'':i<208?pattern:'Tap the brass lamp twice.')
    if(i<84)assert.ok(f.caption.hidden&&f.trace.hidden&&f.receiver.hidden)
  }
  const phone=mark(393,852)
  phone.walk(-51)
  assert.equal(phone.text.textContent,pattern)
  const early=mark(1440,900)
  early.walk(-51)
  pressLamp(early.s,true)
  early.s.shutter.age=.25
  early.render()
  assert.equal(early.text.textContent,'Release to send the flash.')
  releaseLamp(early.s,false)
  early.walk(-51)
  assert.equal(early.text.textContent,pattern)
  const key=mark(1440,900)
  key.walk(-51)
  key.render(true)
  assert.equal(key.text.textContent,'Signal the lighthouse.')
  key.controls.reduced=true
  key.walk(-51)
  assert.equal(key.text.textContent,'Tap the brass lamp twice.')
  const side=mark(1440,900)
  side.ctx.camera.rotation.y=Math.PI
  side.ctx.camera.updateMatrixWorld(true)
  assert.equal(side.walk(-51),'Show the lamps')
  side.ctx.camera.rotation.y=track(51,1440/900,0).yaw
  side.ctx.camera.updateMatrixWorld(true)
  side.walk(-51)
  assert.equal(side.text.textContent,pattern)
})

test('the pilot states the pattern once, keeps every slot playable and offers a specific next action on a pause',()=>{
  const f=bend()
  f.s.stop='beacon'
  f.s.lit[0]=true
  f.s.pipLine=1
  const r=f.s.shutter
  const repeat=(count:number)=>{for(let i=0;i<count;i++)f.walk(-51)}
  const call='Two short flashes. One long.'
  repeat(120)
  assert.equal(f.text.textContent,call)
  assert.equal(f.spoken(false,false,true),'Hold Space to finish the signal.')
  assert.equal(f.text.dataset.key,undefined)
  assert.ok(!f.trace.hidden&&f.receiver.hidden)
  repeat(100)
  assert.equal(f.text.textContent,'Tap the brass lamp twice.')
  for(const count of [1,2,3]){
    r.ordered=r.held=count
    r.age=.75
    f.render()
    assert.equal(f.text.textContent,'Release to send the flash.')
    assert.equal(f.spoken(false,false,true),f.text.textContent)
    assert.equal(f.spoken(false,false,false),f.text.textContent)
    r.held=r.age=0
    f.render()
    assert.equal(f.text.textContent,count===3?'':call)
    r.sent=count
    repeat(45)
    assert.equal(f.text.textContent,count===3?'':call)
    repeat(75)
    assert.equal(f.text.textContent,count===1?'Tap the lamp once more.':count===2?'Hold the lamp for a long flash.':'')
  }
})

test('a cancelled grip keeps the first flash, then Space finishes without a manual release cue',()=>{
  const f=bend(),s=f.s
  s.stop='beacon'
  s.lit[0]=true
  s.pipLine=1
  f.walk(-51)
  pressLamp(s,true)
  releaseLamp(s,true)
  for(let i=0;i<60;i++)advanceStory(f.ctx,STEP)
  assert.equal(s.shutter.sent,1)
  pressLamp(s,true)
  for(let i=0;i<30;i++)advanceStory(f.ctx,STEP)
  assert.equal(f.spoken(false,false,true),'Release to send the flash.')
  releaseLamp(s,false)
  assert.equal(s.shutter.ordered,1)
  const hold='Hold Space to finish the signal.'
  assert.equal(f.spoken(false,false,false),hold)
  pressLamp(s)
  for(let i=0;i<180&&!s.lit[1];i++){
    assert.equal(f.spoken(false,true,false),hold)
    advanceStory(f.ctx,STEP)
    crank(s,'beacon',1,STEP)
  }
  assert.equal(s.shutter.sent,3)
  assert.equal(f.spoken(false,true,false),'The lighthouse answered.')
})

test('the normal crossing keeps the original Pip lines and no finder or extra marker',()=>{
  const f=bend()
  for(const z of [-13,-14,-15.7])assert.equal(f.walk(z),'')
  assert.ok(f.caption.hidden)
  assert.equal(f.walk(-18.75),'')
  assert.equal(f.text.textContent,'Pip’s in the last boat.')
  assert.equal(f.walk(-21),'')
  assert.equal(f.text.textContent,'Tap the keeper to call Pip.')
  assert.equal(f.render(true),'')
  assert.equal(f.text.textContent,'Whistle for Pip.')
  assert.equal(f.text.dataset.key,'P')
  assert.ok(f.trace.hidden&&f.receiver.hidden)
})

test('the portrait introduction waits for Pip to clear the edge without delaying a call',()=>{
  const f=bend(), camera=f.ctx.camera
  const line='Pip’s in the last boat.'
  Object.assign(f.ctx.canvas,{clientWidth:390,clientHeight:844})
  camera.aspect=390/844
  const pose=track(18,camera.aspect,0)
  camera.position.set(pose.x,pose.y,pose.z)
  camera.rotation.set(pose.pitch,pose.yaw,0,'YXZ')
  camera.fov=pose.fov
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
  f.s.pet.set(.85,.08,-27.2)
  f.walk(-17)
  assert.equal(f.spoken(false,false,false),line)
  assert.ok(f.caption.hidden&&f.trace.hidden&&f.receiver.hidden)
  f.render(true)
  assert.equal(f.text.textContent,line)
  f.controls.reduced=true
  f.render()
  assert.equal(f.text.textContent,line)
  f.controls.reduced=false
  f.controls.yaw=.1
  f.render()
  assert.equal(f.text.textContent,line)
  f.controls.yaw=0
  f.walk(-18.36)
  assert.equal(f.text.textContent,'Pip barks from the skiff.')
  f.s.pet.set(-.93,0,.99).unproject(camera)
  f.s.pet.y-=.26
  f.walk(-18.75)
  assert.equal(f.spoken(false,false,false),line)
  assert.ok(f.caption.hidden)
  f.s.pet.set(.85,.08,-27.2)
  f.render()
  assert.equal(f.text.textContent,'Pip barks from the skiff.')
  f.walk(-21)
  assert.equal(f.text.textContent,'Tap the keeper to call Pip.')
  assert.equal(f.spoken(false,false,false),'Press P to whistle for Pip.')
  const early=bend()
  early.ctx.camera.aspect=camera.aspect
  early.walk(-17)
  assert.ok(early.caption.hidden&&callPip(early.ctx))
  early.walk(-21)
  assert.ok(early.caption.hidden)
})

test('a pin offers the existing follow action in time for the bark and yields to the skiff',()=>{
  const f=bend()
  f.data.follow='off'
  assert.equal(f.walk(-12.99),'')
  assert.equal(f.walk(-13),find)
  assert.equal(f.button.dataset.do,'follow')
  assert.equal(f.text.textContent,'')
  assert.equal(f.walk(-15.7,2.39),find)
  assert.equal(f.walk(-18.75,2),find)
  assert.equal(f.render(true),find)
  assert.equal(f.text.dataset.key,undefined)
  assert.ok(f.trace.hidden&&f.receiver.hidden)
  assert.equal(f.walk(-21),find)
  assert.equal(f.render(true),find)
  assert.equal(f.text.dataset.key,'P')
  assert.equal(f.walk(-25.6),'')
  f.s.stop='skiff'
  assert.equal(f.walk(-26),'Show the moon')
  f.s.afloat=true
  assert.equal(f.render(),'Show the skiff')
})

test('only the lost subject matters during manual framing, with no second request on Follow',()=>{
  const f=bend()
  f.controls.yaw=.4
  assert.equal(f.walk(-14),'')
  f.s.pet.x=40
  assert.equal(f.render(),find)
  assert.equal(f.walk(-17),find)
  f.controls.yaw=0
  assert.equal(f.render(),'')
  f.controls.zoom=1.2
  assert.equal(f.render(),find)
  assert.equal(f.walk(-22),'')
  f.k.x=35
  f.s.pet.x=0
  assert.equal(f.render(),find)
  f.controls.zoom=1
  assert.equal(f.render(),'')
  // Repeated idle renders must not write even unchanged button values.
  for(const node of [f.text,f.caption,f.button]){Object.freeze(node.dataset);Object.freeze(node)}
  assert.equal(f.render(),'')
})

test('camera gestures, hidden controls, inspection and Help suppress the finder',()=>{
  const f=bend()
  f.data.follow='off'
  for(const z of [-14,-18,-22]){
    assert.equal(f.walk(z),find)
    for(const mode of ['orbit','zoom','moon','gate','story']){
      f.data.dragging=mode
      assert.equal(f.render(),'',mode)
    }
    delete f.data.dragging
    f.controls.hidden=true
    assert.equal(f.render(),'')
    f.controls.hidden=false
    f.controls.inspect=true
    assert.equal(f.render(),'')
    f.controls.inspect=false
    f.help.open=true
    assert.equal(f.render(),'')
    f.help.open=false
    assert.equal(f.render(),find)
  }
})

test('the standalone lead is bounded and cannot restart on returning from shelter',()=>{
  for(const reason of ['time','whistle','retreat','shelter','stopped']){
    const f=bend()
    f.data.follow='off'
    assert.equal(f.walk(-13.4),find)
    if(reason==='whistle')f.s.callAt=f.sim.time
    if(reason==='shelter')setShelter(f.k,-13)
    if(reason==='stopped')f.k.speed=0
    assert.equal(f.walk(reason==='retreat'?-13.3:-13.6,reason==='time'?2.41:STEP),'',reason)
    setShelter(f.k,null)
    f.k.speed=1.68
    assert.equal(f.walk(-14),'',reason)
    f.reset()
    f.s.callAt=-100
    assert.equal(f.walk(-13),find)
  }
})

test('a whistle retires the standalone finder even before the next tick',()=>{
  const f=bend()
  f.data.follow='off'
  assert.equal(f.walk(-13.4),find)
  f.s.callAt=f.sim.time
  assert.equal(f.render(),'')
  assert.ok(f.caption.hidden)
  assert.equal(f.walk(-14),'')
})

test('backing across the court edge cannot reissue the standalone finder',()=>{
  const f=bend()
  f.data.follow='off'
  assert.equal(f.walk(-13.01),find)
  assert.equal(f.walk(-12.99),'')
  assert.equal(f.walk(-13.01),'')
  assert.equal(f.walk(-14),'')
})

test('a manual shot with Pip visible can lose the keeper until the invitation',()=>{
  const f=bend()
  f.controls.yaw=.35
  f.k.x=35
  assert.equal(f.walk(-14),'')
  assert.equal(f.walk(-18.75),'')
  assert.equal(f.text.textContent,'Pip’s in the last boat.')
  assert.equal(f.walk(-20.99),'')
  assert.equal(f.walk(-21),find)
  assert.equal(f.text.textContent,'Tap the keeper to call Pip.')
})

test('an early welcome leaves the live farewell in place before the run',()=>{
  const f=bend()
  f.k.home=true
  f.s.bell=1
  f.s.welcomeAt=0
  f.s.finish=1
  f.sim.moon=0
  f.ctx.scene=new Scene()
  f.ctx.scene.userData.entrance={dash:{active:true,direction:1,stride:1,pat:0}}
  f.walk(-68.7)
  f.walk(-68.7,.32)
  assert.equal(f.spoken(true,true,false),'They both made it home.')
  f.walk(-68.7,1.49)
  assert.equal(f.spoken(true,true,false),'Pip runs up to the door.')
})

test('an unchanged visible finder needs no button or caption writes',()=>{
  for(const z of [-14,-18.75,-22]){
    const f=bend()
    f.data.follow='off'
    assert.equal(f.walk(z),find)
    for(const node of [f.text,f.caption,f.button]){
      Object.freeze(node.dataset)
      Object.freeze(node)
    }
    for(let frame=0;frame<3;frame++)assert.equal(f.render(),find)
  }
})
