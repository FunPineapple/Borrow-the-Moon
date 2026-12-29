import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import { InstancedMesh, Matrix4, PerspectiveCamera, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { callPip, friendAt } from '../interaction/whistle'
import { opening } from '../story/state'
import { answer, answeringWindow } from './answer'
import { homecoming } from './homecoming'
import { landingEnd, landingStart } from './interior'

function house(called=false){
  const camera=new PerspectiveCamera(48,1,.05,300)
  camera.updateMatrixWorld()
  const ctx={camera,scene:new Scene(),controls:{reduced:false},keeper:{home:true},
    canvas:{getBoundingClientRect:()=>({top:0,left:0,width:500,height:500})},
    sim:{time:10,moon:1},story:opening(),quality:'high'} as unknown as Context
  const walk=homecoming(ctx), watcher=answer(ctx,new Matrix4().makeTranslation(0,0,-10))
  const figure=ctx.scene.getObjectByName('Someone at the window') as InstancedMesh
  if(called)assert.ok(callPip(ctx))
  ctx.sim.time+=7
  const render=()=>watcher.render(ctx.sim.time-8,walk)
  render()
  const ticks=(count:number,skip=1)=>{
    for(let i=0;i<count;i++){
      ctx.sim.time+=STEP
      walk.update(STEP)
      if((i+1)%skip===0||i+1===count)render()
    }
  }
  const atDoor=()=>!!answeringWindow(ctx)&&figure.matrix.elements[12]>1
  const close=()=>{
    watcher.dispose()
    assert.equal(answeringWindow(ctx),undefined)
    assert.equal(ctx.scene.children.length,0)
  }
  return {ctx,walk,watcher,figure,render,ticks,atDoor,close}
}

for(const called of [false,true])test('the same person leaves the '+(called?'kitchen':'landing')+' for the door',()=>{
  const {ctx,walk,watcher,figure,ticks,render,atDoor,close}=house(called)
  const before=figure.matrix.clone(), welcome=ctx.story!.welcomeAt
  assert.equal(figure.matrix.elements[13],called?-1.99:0)
  ctx.sim.moon=0
  let last=0, landing=false, reached=0, greeting=0
  for(let i=1;i<=336;i++){
    ticks(1)
    const t=walk.landing(render())
    if(t>landingStart&&t<landingEnd){
      landing=true
      assert.equal(atDoor(),false)
    }
    assert.ok(walk.open>=last&&walk.open-last<.021)
    assert.equal(ctx.scene.children.length,1)
    assert.equal(ctx.story!.welcomeAt,welcome)
    assert.equal(ctx.story!.finish,0)
    assert.equal(watcher.warmth,0)
    if(atDoor()&&!reached)reached=i
    greeting=Math.max(greeting,walk.wave)
    last=walk.open
  }
  assert.equal(landing,!called)
  assert.ok(called?reached>=78&&reached<=80:reached>=145&&reached<=147)
  assert.equal(walk.open,1)
  assert.equal(greeting,1)
  assert.equal(walk.wave,0)
  assert.equal(figure.count,24)
  const p=new Vector3().setFromMatrixPosition(figure.matrix).project(ctx.camera)
  for(const touch of [false,true])assert.equal(friendAt(ctx,(1+p.x)*250,(1-p.y)*250,touch),'watcher')
  ctx.sim.moon=1
  ticks(280)
  assert.equal(walk.open,0)
  assert.ok(before.equals(figure.matrix))
  assert.equal(figure.count,18)
  close()
})

test('a first call after the door opens leaves no second figure on the landing when reversing',()=>{
  const {ctx,walk,atDoor,ticks,render,close}=house()
  ctx.sim.moon=0
  ticks(266)
  assert.ok(atDoor()&&callPip(ctx))
  ticks(154)
  ctx.sim.moon=1
  for(let i=0;i<320;i++){
    ticks(1)
    const t=walk.landing(render())
    assert.ok(t<=landingStart||t>=landingEnd)
    const pos=answeringWindow(ctx)
    assert.ok(!pos||pos.elements[13]<-1)
  }
  assert.equal(answeringWindow(ctx)?.elements[13],-1.99)
  close()
})

test('a call commits the stair crossing even when the tide and motion setting change on that tick',()=>{
  for(const reverse of [false,true])for(const call of [false,true])for(const reduced of [false,true]){
    const {ctx,walk,figure,ticks,render,close}=house()
    try{
      ctx.sim.moon=0
      ticks(66)
      let last=walk.landing(render())
      assert.ok(last>landingStart&&last<landingEnd)
      if(call)assert.ok(callPip(ctx))
      ctx.controls.reduced=reduced
      ctx.sim.moon=reverse?1:0
      if(!reduced)assert.equal(walk.landing(render()),last,'press before the next update')
      for(let i=0;i<180;i++){
        if(i===1)ctx.controls.reduced=false
        if(i===18||i===41||i===76||i===91)ctx.sim.moon=1-ctx.sim.moon
        ticks(1)
        const t=walk.landing(render())
        if(call){
          if(t>=0)assert.ok(t>=last,'the same person continues down the stairs')
          assert.ok(!figure.visible||figure.matrix.elements[13]!==0,'no second upstairs wave')
        }else if(!i&&!reduced)assert.equal(t<last,reverse)
        last=t
      }
      ctx.sim.moon=1
      ticks(245,13)
      assert.equal(walk.open,0)
      assert.ok(figure.visible)
      assert.equal(figure.matrix.elements[13],call?-1.99:0)
    }finally{close()}
  }
})

test('a whistle during departure leaves the moving head in place and the next step continuous',()=>{
  for(const reverse of [false,true]){
    const quiet=house(), called=house()
    const head=(f:ReturnType<typeof house>)=>f.figure.instanceMatrix.array[4*16+12]
    try{
      for(const f of [quiet,called]){
        f.ctx.sim.moon=0
        f.ticks(20)
      }
      assert.ok(callPip(called.ctx))
      called.render()
      assert.equal(head(called),head(quiet))
      for(const f of [quiet,called]){
        if(reverse)f.ctx.sim.moon=1
        f.ticks(1)
      }
      assert.ok(Math.abs(head(called)-head(quiet))<.001)
    }finally{quiet.close();called.close()}
  }
})

test('a call at the edge of the upstairs pane does not bring the face back into view',()=>{
  const {ctx,walk,figure,ticks,render,close}=house()
  try{
    ctx.sim.moon=0
    ticks(39)
    const head=()=>figure.instanceMatrix.array[4*16+12]
    let x=head()
    assert.ok(x>.48&&figure.visible)
    assert.ok(callPip(ctx))
    ctx.sim.moon=1
    for(let i=0;i<40;i++){
      ticks(1)
      if(!figure.visible)break
      assert.ok(head()>=x-.001)
      x=head()
    }
    assert.ok(!figure.visible&&walk.landing(render())>landingStart)
  }finally{close()}
})

test('restoring motion after the stairs cannot put a shadow above the occupied kitchen',()=>{
  const {ctx,walk,figure,ticks,render,close}=house()
  try{
    assert.ok(callPip(ctx))
    ticks(169)
    assert.ok(walk.landing(render())>landingStart)
    ctx.controls.reduced=true
    ticks(6)
    assert.ok(figure.visible&&figure.matrix.elements[13]===-1.99)
    ctx.controls.reduced=false
    ctx.sim.moon=0
    for(let i=0;i<160;i++){
      ticks(1)
      const t=walk.landing(render())
      assert.ok(t<=landingStart||t>=landingEnd)
    }
    assert.ok(walk.open===1)
  }finally{close()}
})

test('the two shorts and long can still be answered while holding the door',()=>{
  const {ctx,walk,watcher,figure,ticks,close}=house(true)
  ctx.sim.moon=0
  ticks(280)
  assert.ok(callPip(ctx))
  const bands:number[]=[]
  let raised=false
  for(let i=0;i<219;i++){
    ticks(1)
    assert.equal(walk.open,1)
    if(watcher.warmth>.66){
      if(!raised)bands.push(0)
      bands[bands.length-1]++
      assert.equal(figure.count,24)
    }
    raised=watcher.warmth>.66
  }
  assert.equal(bands.length,3)
  assert.ok(Math.abs(bands[0]-bands[1])<=1&&bands[0]>=14&&bands[2]>=43)
  assert.equal(figure.count,24)
  close()
})

test('a mid-push reversal, a brief slip at the stop and sparse rendering share one clock',()=>{
  const fast=house(true),slow=house(true)
  for(const [moon,n] of [[0,90],[.08,7],[.43,24],[0,58],[1,75],[0,150],[1,29],[1,250]]){
    const before=fast.walk.open
    for(const f of [fast,slow]){
      f.ctx.sim.moon=moon
      f.ticks(n,f===fast?1:16)
    }
    if(moon===.08)assert.ok(fast.walk.open>before)
    if(moon===.43)assert.ok(fast.walk.open<before&&fast.walk.open>0)
    assert.equal(fast.walk.open,slow.walk.open)
    assert.equal(fast.figure.visible,slow.figure.visible)
    if(fast.figure.visible){
      assert.ok(fast.figure.matrix.equals(slow.figure.matrix))
      const end=fast.figure.count*16
      assert.ok(isDeepStrictEqual(fast.figure.instanceMatrix.array.slice(0,end),
        slow.figure.instanceMatrix.array.slice(0,end)))
    }
  }
  assert.equal(fast.walk.open,0)
  fast.close()
  slow.close()
})

test('reduced motion settles once, reset clears the visit and classic keeps its upstairs wave',()=>{
  const {ctx,walk,watcher,figure,ticks,atDoor,close}=house()
  ctx.sim.moon=0
  ticks(84)
  ctx.controls.reduced=true
  ticks(1)
  assert.ok(atDoor())
  assert.equal(walk.open,1)
  const v=figure.instanceMatrix.version
  ticks(201)
  assert.equal(figure.instanceMatrix.version,v)
  ctx.controls.reduced=false
  ticks(1)
  assert.equal(walk.wave,0)
  ctx.story=opening(ctx.story)
  ctx.keeper.home=false
  walk.reset()
  watcher.render(0)
  assert.equal(walk.open,0)
  assert.equal(answeringWindow(ctx),undefined)
  ctx.story=undefined
  ctx.keeper.home=true
  ticks(280)
  assert.equal(walk.open,0)
  assert.equal(answeringWindow(ctx)?.elements[13],0)
  close()
})
