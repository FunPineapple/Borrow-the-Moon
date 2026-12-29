import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { createSim } from '../sim'
import { advanceWindlass } from '../sim/windlass'
import { createGate } from '../street/gate'
import { handwheels, visibleOutlet, windlass, WHEEL_X, WHEEL_Y, WHEEL_Z, WHEEL_RADIUS, WHEEL_TRAVEL } from '../street/gatePose'
import { gestures } from './gestures'
import { grabWheel, onWheel } from './wheel'

test('a windlass grazing the eye plane cannot intercept sky or water in the skiff view',()=>{
  const r={left:0,top:0,width:495,height:871} as DOMRect
  const camera=new PerspectiveCamera(2*Math.atan(435.5/868.91236)*180/Math.PI,495/871,.075,650)
  const ctx={camera} as Context
  // View-space hub at tick 1901 after zooming and lowering the moon.
  for (const depth of [.12481274246,.07501,-.1]) {
    camera.position.set(WHEEL_X+1.00758,WHEEL_Y+5.98546,WHEEL_Z+depth)
    camera.updateMatrixWorld()
    for(const touch of [true,false])for(const x of [1,248,411,494])for(const y of [1,244,435,662,870])
      assert.equal(onWheel(ctx,x,y,touch,r),false)
  }
})

test('a partly visible rim keeps its full mouse and finger padding on every edge',()=>{
  for(const [width,height] of [[495,871],[1600,900]]) {
    const r={width,height,left:11.5,top:23.25} as DOMRect
    const camera=new PerspectiveCamera(42,width/height,.075,650)
    const ctx={camera} as Context
    const m=camera.projectionMatrix.elements
    m[8]=-.13
    m[9]=.21
    const focal=.5*height*m[5]
    for (const [u,v] of [[1,0],[-1,0],[0,1],[0,-1]])for(const d of [9,90]) {
      // Put the hub .32 m past an edge while a section of rim remains.
      const x=(u+m[8])*d/m[0]+u*.32, y=(v+m[9])*d/m[5]+v*.32
      camera.position.set(WHEEL_X-x,WHEEL_Y-y,WHEEL_Z+d)
      camera.updateMatrixWorld()
      const cx=r.left+width*(1+u)/2+u*.32*focal/d
      const cy=r.top+height*(1-v)/2-v*.32*focal/d
      const reach=.64*focal*Math.hypot(x,y,d)/(d*d)
      for (const touch of [true,false]) {
        const pick=(px:number)=>onWheel(ctx,cx-u*px,cy+v*px,touch,r)
        const limit=Math.max(touch?34:25,reach+(touch?14:8))
        assert.ok(pick(WHEEL_RADIUS*focal/d))
        assert.ok(pick(limit-.01))
        assert.ok(!pick(limit+.01))
      }
    }
  }
})

// Test the rendered mechanism and solver together. Render time may be
// anywhere between physics ticks, even on the first draw after release.
function rig(){
  const camera=new PerspectiveCamera(44,16/9,.075,650)
  camera.position.set(4.62,5.3,3.74)
  camera.lookAt(WHEEL_X,WHEEL_Y,WHEEL_Z)
  camera.updateMatrixWorld()
  const scene=new Scene(), sim=createSim()
  const canvas={getBoundingClientRect:()=>({left:0,top:0,width:1920,height:1080})}
  const ctx={camera,scene,canvas,sim,keeper:{waiting:true},controls:{reduced:false},quality:'low'} as unknown as Context
  const gate=createGate(ctx)
  const angle=(name:string)=>scene.getObjectByName(name)!.rotation.z
  const height=(name:string)=>scene.getObjectByName(name)!.position.y
  const pinion=angle('Rack pinion')
  const rim=(a:number):[number,number]=>{
    const p=new Vector3(WHEEL_X+WHEEL_RADIUS*Math.cos(a),WHEEL_Y+WHEEL_RADIUS*Math.sin(a),WHEEL_Z).project(camera)
    return [960*(1+p.x),540*(1-p.y)]
  }
  function check(lift:number,rotation:number,alpha=.5){
    gate.render!(0,alpha)
    const match=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b)
    match(angle('Brass handwheel'),rotation)
    match(height('Drop gate'),-.52+lift*1.5)
    match(height('Lifting rack'),height('Drop gate'))
    match(angle('Rack pinion'),pinion-lift*1.5*2*Math.PI/(13*.089))
  }
  function tick(n:number){
    for(let i=0;i<n;i++){sim.step(STEP);gate.update!(STEP)}
  }
  return {ctx,sim,tick,rim,check,dispose:gate.dispose!}
}

test('a hand arrests assisted travel at the visible lift, then takes the load without teleporting',()=>{
  const {ctx,sim,tick,rim,check,dispose}=rig()
  try {
    sim.moon=1
    tick(550)
    sim.gateTarget=1
    tick(14)
    const last=sim.gate
    tick(1)
    const contact=last+.25*(sim.gate-last)
    check(contact,WHEEL_TRAVEL*contact,.25)
    const grip=grabWheel(ctx,...rim(.1),false)
    for(let n=0;n<90;n++){
      tick(1)
      check(contact,WHEEL_TRAVEL*contact,n%10/9)
    }
    assert.ok(Math.abs(sim.gate-contact)<1e-9 && sim.gate===sim.gateTarget)
    assert.ok(sim.flow>0)
    assert.equal(sim.gateVelocity,0)
    // Two commands before a tick change only the target. The wheel,
    // blade, pinion and rack depart together from the intercepted pose.
    grip.move(...rim(.1+(.8-contact)*WHEEL_TRAVEL))
    check(contact,contact*WHEEL_TRAVEL,0)
    assert.ok(Math.abs(sim.gateTarget-.8)<1e-8)
    grip.move(...rim(.1+(.4-contact)*WHEEL_TRAVEL))
    grip.release()
    for(const alpha of [0,.9,.5,1])check(contact,contact*WHEEL_TRAVEL,alpha)
    tick(1)
    assert.ok(sim.gate>contact && sim.gate<contact+.007)
    tick(59)
    check(.4,.4*WHEEL_TRAVEL)
    assert.ok(Math.abs(sim.gate-.4)<1e-8)
    assert.equal(sim.gateVelocity,0)
    assert.ok(Math.abs(sim.diagnostics().error)<1e-7)
  } finally {dispose()}
})

test('fast hand braking keeps the jet at the displayed blade, even between hydraulic ticks',()=>{
  const {ctx,sim,tick,rim,check,dispose}=rig()
  try {
    sim.moon=1
    tick(550)
    const grip=grabWheel(ctx,...rim(0),false)
    grip.move(...rim(.89*WHEEL_TRAVEL))
    tick(44)
    check(.89,.89*WHEEL_TRAVEL)
    assert.ok(sim.flow>9)
    grip.move(...rim(.02*WHEEL_TRAVEL))
    for(let n=0;n<40;n++){
      const previous=sim.gate
      tick(1)
      const {tick:t,flow:q,court,sea,gate}=sim
      assert.ok(gate<=previous && previous-gate<=.047)
      for(const alpha of [0,.25,.5,.75,1]){
        const height=previous+(gate-previous)*alpha
        check(height,height*WHEEL_TRAVEL,alpha)
        const visible=visibleOutlet(ctx)
        const speed=visible.flow/(2.45*1.35*1.5*visible.gate)
        assert.ok(speed>0 && speed<4)
        assert.deepEqual([sim.tick,sim.flow,sim.court,sim.sea],[t,q,court,sea])
      }
    }
    check(.02,.02*WHEEL_TRAVEL)
    grip.move(...rim(0))
    grip.release()
    tick(16)
    check(0,0,1)
    assert.equal(sim.flow,0)
    assert.equal(visibleOutlet(ctx).flow,0)
    assert.ok(Math.abs(sim.diagnostics().error)<1e-7)
  } finally {dispose()}
})

test('counterclockwise opening can continue after re-gripping between stops',()=>{
  const {ctx,sim,tick,rim,check,dispose}=rig()
  try {
    let pos=2.74
    for(const [step,from,to] of [[0,0,.36],[.21,.36,.76],[-.42,.76,.26],[.5,.26,1]]){
      pos+=step
      const grip=grabWheel(ctx,...rim(pos),true)
      pos+=(to-from)*Math.PI/2
      grip.move(...rim(pos))
      grip.release()
      check(from,from*Math.PI/2)
      tick(41)
      check(to,to*Math.PI/2)
    }
    sim.gateByHand=false
    sim.gateTarget=0
    tick(19)
    assert.ok(sim.gate>0 && sim.gate<1)
    check(sim.gate,sim.gate*Math.PI/2,1)
    tick(40)
    check(0,0,1)
  } finally {dispose()}
})

test('a short reversal under load and a sustained hold never decouple any moving part',()=>{
  for(const touch of [false,true]) {
    const {ctx,sim,tick,rim,check,dispose}=rig()
    try {
      sim.moon=1
      tick(550)
      const grip=grabWheel(ctx,...rim(0),touch)
      const targets=new Map([[0,1],[14,.12],[21,.72],[47,.57]])
      let first=0,peak=0
      for(let i=0;i<150;i++) {
        const before=sim.gate
        if(targets.has(i))grip.move(...rim(targets.get(i)!*WHEEL_TRAVEL))
        tick(1)
        if(i===0)first=sim.gate
        if(i===14)assert.ok(sim.gate<before,'ratchet should reverse on the next tick')
        if(i>=78)assert.ok(Math.abs(sim.gate-.57)<1e-8)
        peak=Math.max(peak,Math.abs(sim.gate-before))
        for(const a of [0,.25,.5,.75,1]){
          const x=before+(sim.gate-before)*a
          check(x,x*WHEEL_TRAVEL,a)
        }
      }
      grip.release()
      tick(18)
      check(.57,.57*WHEEL_TRAVEL)
      assert.ok(first>0 && first<.007 && peak>.031 && peak<.047)
      assert.ok(Math.abs(sim.diagnostics().error)<1e-7)
    } finally {dispose()}
  }
})

// Input runs in CSS space even when the drawing buffer is three times
// larger and the game is inset. Use the real picker, capture and release.
function pointerRig(touch:boolean,stop:number,stroke?:number) {
  const width=touch?320:1440, height=touch?568:900, dpr=touch?3:1
  const camera=new PerspectiveCamera(44,width/height,.075,650)
  if(stroke){
    const focal=.5*height*camera.projectionMatrix.elements[5]
    camera.zoom=stroke*Math.hypot(8,8,15)/(1.25*WHEEL_RADIUS*focal)
    camera.updateProjectionMatrix()
  }
  camera.position.set(WHEEL_X-8,WHEEL_Y+8,WHEEL_Z+15)
  camera.lookAt(WHEEL_X,WHEEL_Y,WHEEL_Z)
  camera.updateMatrixWorld()
  const captured=new Set<number>()
  const canvas=Object.assign(new EventTarget(),{
    width:width*dpr,height:height*dpr,clientWidth:width,clientHeight:height,
    getBoundingClientRect:()=>({left:11,top:23,width,height}),
    dataset:{} as Record<string,string>,style:{},focus(){},
    setPointerCapture(id:number){captured.add(id)},releasePointerCapture(id:number){captured.delete(id)},
    hasPointerCapture(id:number){return captured.has(id)},
  })
  const sim={gate:stop,gateTarget:stop}
  const ctx={canvas,camera,sim,controls:{yaw:0},moonPosition:new Vector3(0,40,0),moonRadius:1} as unknown as Context
  const hand=windlass(ctx.sim)
  handwheels.set(ctx,hand)
  let taps=0
  gestures(ctx,new AbortController().signal,()=>taps++)
  function send(type:string,x:number,y:number,pointerId=1) {
    const clientX=11+width/2+x, clientY=23+height/2+y
    const event=type==='lostpointercapture'?type:'pointer'+type
    canvas.dispatchEvent(Object.assign(new Event(event),{
      button:0,pointerId,pointerType:touch?'touch':'mouse',clientX,clientY,
    }))
    if(type==='down')assert.equal(canvas.dataset.dragging,pointerId===1?'gate':'zoom')
    if(type==='up') {
      assert.ok(captured.size===0&&!hand.held)
      assert.equal(ctx.controls.yaw,0)
    }
    return sim.gateTarget
  }
  function tick(n:number,alpha=1){
    for(let i=0;i<n;i++){
      advanceWindlass(ctx.sim,STEP,1)
      hand.update()
      hand.show(alpha)
    }
  }
  function rim(angle:number):[number,number]{
    const p=new Vector3(WHEEL_X+WHEEL_RADIUS*Math.cos(angle),WHEEL_Y+WHEEL_RADIUS*Math.sin(angle),WHEEL_Z).project(camera)
    return [width*p.x/2,-height*p.y/2]
  }
  return {send,hand,tick,rim,taps:()=>taps}
}

test('a half-open hub pickup brakes the outward pull as soon as the turn becomes clear',()=>{
  for(const touch of [true,false])for(const sign of [-1,1]) {
    const {send,hand,tick,rim}=pointerRig(touch,0)
    send('down',...rim(.1))
    send('up',...rim(.1+sign*Math.PI/4))
    tick(60)
    assert.ok(Math.abs(hand.lift-.5)<1e-8)
    assert.equal(hand.rotation,sign)
    send('down',0,0)
    // Rounded CSS points from a phone and mouse. The first few points
    // of the phone trace are exactly straight and must respond at once.
    const path=touch ? [[3,1],[6,2],[9,3],[11,5],[13,8],[15,11],[16,15]] :
      [[1,-6],[2,-11],[5,-16],[9,-21],[14,-25],[20,-27],[27,-29]]
    let peak=0
    for(const [i,[x,y]] of path.entries()){
      const before=hand.lift
      send('move',x*sign,y*sign)
      assert.equal(hand.lift,before)
      tick(2)
      if(i===0)assert.ok(sign*(hand.lift-.5)>0)
      peak=Math.max(peak,sign*(hand.lift-.5))
      assert.equal(hand.rotation,sign)
    }
    assert.ok(peak<(touch ? .13 : .07),'travel against the turn '+peak)
    const [x,y]=path[path.length-1]
    send('up',-y*sign,x*sign)
    tick(60)
    assert.equal(hand.lift,sign===1?0:1)
  }
})

test('a wobbling one-pixel pull on a half-open wheel stays linear',()=>{
  for(const touch of [true,false])for(const sign of [-1,1]) {
    const {send,tick}=pointerRig(touch,.5)
    send('down',0,0)
    for(let x=4;x<=30;x++){
      const y=x%4===1?sign:x%4===3?-sign:0
      assert.ok(Math.abs(send('move',x,y)-Math.min(1,.5+x/38))<1e-8)
      tick(2)
    }
    assert.equal(send('up',30,0),1)
  }
})

test('a bend can finish a pull on release, but capture loss or a pinch never restarts it',()=>{
  for(const touch of [true,false])for(const end of ['up','final','straight','cancel','lost','pinch']){
    const {send,tick,hand,taps}=pointerRig(touch,.5)
    send('down',0,0)
    for(const d of [1,2,3]){
      send('move',3*d,-d)
      tick(2)
    }
    const held=hand.lift
    if(end!=='final'){
      const pending=send('move',11,-5)
      assert.equal(pending,held)
      assert.equal(send('move',11,-5),held)
      tick(4)
      assert.equal(hand.lift,held)
    }
    let expected=held
    if(end==='up'||end==='final'){
      expected=.5+1/Math.sqrt(10)
      send('up',11,-5)
    }else if(end==='straight'){
      expected=.5+50/(38*Math.sqrt(10))
      send('move',15,-5)
      send('up',15,-5)
    }else{
      if(end==='pinch'){
        send('down',0,0,2)
        send('up',0,0,2)
      }else if(end==='lost'){
        send('lostpointercapture',0,0)
      }else{
        send('cancel',0,0)
      }
      send('up',80,0)
    }
    tick(60)
    assert.ok(Math.abs(hand.lift-expected)<1e-8,end+' '+hand.lift)
    assert.equal(taps(),0)
  }
})

test('an offset circle after a radial start turns from either stop and never cycles back',()=>{
  for(const touch of [false,true])for(const stop of [0,1])for(const sign of [-1,1]) {
    const {send,hand,taps}=pointerRig(touch,stop)
    const scale=touch?1:2, label=[touch,stop,sign].join('/')
    send('down',7*scale,1*scale)
    send('move',11*scale,1*scale)
    function circle(i:number,type='move') {
      const t=sign*i*Math.PI/12
      return send(type,Math.round(scale*(-3+14*Math.cos(t))),Math.round(scale*(1+11*Math.sin(t))))
    }
    let last=0
    for(let i=1;i<=48;i++) {
      const lift=Math.abs(circle(i)-stop)
      assert.ok(lift>=last,label+' backed up at '+i)
      if(i>=8)assert.equal(lift,1,label+' failed to seat at '+i)
      last=lift
    }
    assert.equal(hand.rotation,(stop?1:-1)*sign,label)
    assert.ok(Math.abs(circle(47)-stop)<1,label+' reverse immediately')
    for(let i=46;i>=24;i--)circle(i)
    assert.equal(circle(24,'up'),stop)
    assert.equal(taps(),0)
  }
})

test('a hub press can reach beyond the grip, spiral, then retrace the turn',()=>{
  for(const touch of [true,false])for(const stop of [0,1])for(const sign of [1,-1]){
    const {send,hand,taps}=pointerRig(touch,stop)
    const label=[touch,stop,sign].join('/')
    send('down',0,0)
    for(let d=4;d<=16;d+=4)send('move',d,0)
    function spiral(i:number,type='move') {
      const t=sign*(i+.14*Math.sin(2*i))*Math.PI/20
      const radius=16+i*1.3+Math.sin(i)
      return send(type,Math.round(radius*Math.cos(t)),Math.round(radius*Math.sin(t)))
    }
    for(let i=1;i<=60;i++) {
      const lift=spiral(i)
      if(i>=12)assert.equal(lift,1-stop,label+' at sample '+i)
    }
    assert.equal(hand.rotation,(stop?1:-1)*sign,label)
    assert.ok(Math.abs(spiral(59)-stop)<1)
    for(let i=58;i>=42;i--)spiral(i)
    assert.equal(spiral(42,'up'),stop)
    assert.equal(taps(),0)
  }
})

test('crossing the hub is a pull, and a slightly wavering tangent still pulls and retraces',()=>{
  for(const touch of [true,false])for(const stop of [0,1]) {
    const {send,taps}=pointerRig(touch,stop)
    send('down',-8,0)
    const travel=Math.abs(send('move',8,0)-stop)
    assert.ok(travel>.35&&travel<.5)
    assert.equal(send('up',-8,0),stop)
    send('down',0,-12)
    const pull=(d:number)=>send('move',d,-12+.6*Math.sin(d*.4))
    for(let d=1;d<24;d++)pull(d)
    assert.ok(Math.abs(pull(24)-stop)>.35)
    for(let d=23;d>=1;d--)pull(d)
    assert.equal(send('up',0,-12),stop)
    assert.equal(taps(),0)
    send('down',0,0)
    send('up',1,1)
    assert.equal(taps(),1)
  }
})

test('a sideways bump during a tangent pull cannot turn it into an orbit',()=>{
  for(const touch of [true,false])for(const sign of [-1,1]) {
    const {send}=pointerRig(touch,0)
    send('down',0,-12)
    for(let d=4;d<=24;d+=4)send('move',d,-12)
    send('move',24,-12+3*sign)
    for(let d=28;d<=88;d+=4)send('move',d,-12)
    assert.equal(send('move',92,-12),1)
    assert.ok(send('move',91,-12)<1)
    assert.equal(send('up',0,-12),0)
  }
})

test('a loop tangent to the shaft keeps turning through the press point',()=>{
  for(const touch of [true,false])for(const sign of [-1,1]) {
    const {send}=pointerRig(touch,0)
    const at=(i:number,type='move')=>{
      const t=sign*i*Math.PI/24
      return send(type,Math.round(14*(1-Math.cos(t))),Math.round(14*Math.sin(t)))
    }
    at(0,'down')
    for(let i=1;i<=96;i++){
      const lift=at(i)
      if(i>=30)assert.equal(lift,1,'continued through hub at '+i)
    }
    for(let i=95;i>48;i--)at(i)
    assert.equal(at(48,'up'),0)
  }
})

test('a small screen circle can leave a raised crank that projects across the hub',()=>{
  const width=660,height=380
  const camera=new PerspectiveCamera(51,width/height,.075,650)
  camera.position.set(WHEEL_X-8.6,WHEEL_Y+7.8,WHEEL_Z+3.9)
  camera.lookAt(WHEEL_X,WHEEL_Y,WHEEL_Z)
  camera.updateMatrixWorld()
  const canvas={getBoundingClientRect:()=>({left:0,top:0,width,height})}
  for(const stop of [0,1])for(const sign of [-1,1]) {
    const sim={gate:stop,gateTarget:stop}
    const ctx={camera,sim,canvas} as unknown as Context
    const at=(i:number):[number,number]=>{
      const t=Math.PI/4+sign*i*Math.PI/24
      return [width/2+Math.round(4.78*Math.cos(t)),height/2+Math.round(4.78*Math.sin(t))]
    }
    const grip=grabWheel(ctx,...at(0),true)
    for(let i=1;i<=48;i++)grip.move(...at(i))
    assert.equal(sim.gateTarget,1-stop)
    for(let i=47;i>=24;i--)grip.move(...at(i))
    assert.equal(sim.gateTarget,stop)
    grip.release()
  }
})

test('a reversal can catch an unfinished stop command before the blade chases it',t=>{
  let excess=0
  for(const touch of [true,false])for(const stop of [0,1])for(const style of ['pull','arc','arc-back']) {
    const {send,tick,hand,taps,rim}=pointerRig(touch,stop)
    const at=(d:number):[number,number]=>style==='pull'?[60-38*d,0]:
      rim(.1+(style==='arc'?1:-1)*(1-d)*Math.PI/2)
    if(style==='pull')send('down',0,0)
    else send('down',...at(1))
    assert.equal(send('move',...at(0)),1-stop)
    tick(6)
    const visible=Math.abs(hand.lift-stop)
    assert.ok(visible>.09&&visible<.13)
    // Small changes still count, without magnifying a one-pixel tremor.
    if(style==='pull')assert.ok(Math.abs(send('move',59,0)-stop)>.95)
    // Some drivers report this position only at pointerup.
    const target=Math.abs(send('up',...at(12/38))-stop)
    assert.equal(Math.abs(hand.lift-stop),visible)
    assert.ok(target>0,'a catch must not slam the other stop')
    tick(48)
    excess=Math.max(excess,target-visible,Math.abs(hand.lift-stop)-visible)
    assert.equal(taps(),0)
  }
  t.diagnostic('unwanted travel after reversal '+excess)
  assert.ok(excess<1e-9,'unwanted travel after reversal '+excess)
})

test('a stop command never subtracts a return twice or eats a queued stroke',()=>{
  for(const touch of [true,false])for(const stop of [0,1])for(const ticks of [0,14,60]) {
    const {send,tick,hand}=pointerRig(touch,stop)
    send('down',0,0)
    send('move',60,0)
    tick(ticks)
    const travel=ticks===14 ? .12 : ticks===0 ? .68 : 1-1/38
    if(ticks===14)assert.ok(Math.abs(hand.lift-stop)>travel)
    const target=Math.abs(send('up',60-38*(1-travel),0)-stop)
    assert.ok(Math.abs(target-travel)<1e-9)
    tick(60)
    assert.ok(Math.abs(Math.abs(hand.lift-stop)-travel)<1e-9)
  }
})

test('a fractional pickup just beside the hub can brake the same outward reach',t=>{
  let peak=0
  for(const touch of [true,false])for(const sign of [-1,1]) {
    const {send,hand,tick,rim}=pointerRig(touch,0)
    send('down',...rim(.1))
    send('up',...rim(.1+sign*Math.PI/4))
    tick(60)
    assert.ok(Math.abs(hand.lift-.5)<1e-8)
    // Outside the tap slop but still on the shaft, inside the first
    // radius usable for a projected turn. Start three pixels to one side.
    send('down',3*sign,sign)
    for(const [x,y] of [[3,1],[6,2],[9,3],[11,5],[13,8],[15,11],[16,15]]) {
      send('move',(3+x)*sign,(1+y)*sign)
      tick(2)
      peak=Math.max(peak,sign*(hand.lift-.5))
    }
    send('up',-15*sign,16*sign)
    tick(60)
    assert.equal(hand.lift,sign===1?0:1)
  }
  t.diagnostic('travel against the off-centre turn '+peak)
  assert.ok(peak<.13,'travel against the off-centre turn '+peak)
})

test('the first movement after catching an unfinished pull goes back under load',()=>{
  for(const touch of [true,false])for(const stop of [0,1]) {
    const {send,tick,hand}=pointerRig(touch,stop)
    send('down',0,0)
    send('move',60,0)
    tick(8)
    const caught=Math.abs(hand.lift-stop)
    for(let x=59;x>=57;x--)send('move',x,0)
    const target=Math.abs(send('up',56,0)-stop)
    assert.ok(target>0 && target<caught)
    assert.equal(Math.abs(hand.lift-stop),caught)
    tick(1)
    assert.ok(Math.abs(hand.lift-stop)<caught)
  }
})

test('a wavering pull beside the hub retains its direction and exact travel',()=>{
  for(const touch of [true,false])for(const sign of [-1,1]) {
    const {send,tick}=pointerRig(touch,.5)
    send('down',3*sign,sign)
    for(let x=4;x<=18;x++){
      const y=x%4===1?1:x%4===3?-1:0
      const target=send('move',(3+x)*sign,(1+y)*sign)
      assert.ok(Math.abs(target-(.5+sign*x/38))<1e-8)
      tick(2)
    }
    assert.ok(Math.abs(send('up',3*sign,sign)-.5)<1e-8)
  }
})

test('a first hydraulic tick can have speed before there is a visible stroke to catch',()=>{
  for(const touch of [true,false])for(const stop of [0,1])for(const alpha of [0,.02,.5,1]) {
    const {send,tick,hand}=pointerRig(touch,stop)
    send('down',0,0)
    send('move',60,0)
    tick(1,alpha)
    const shown=hand.lift
    assert.ok(Math.abs(shown-stop)<.006)
    if(!alpha)assert.equal(shown,stop)
    const target=Math.abs(send('up',56,0)-stop)
    assert.ok(Math.abs(target-(1-4/38))<1e-9)
    assert.equal(hand.lift,shown)
  }
})

test('a barely visible rim movement eases the brake in before a full catch',()=>{
  for(const touch of [true,false])for(const stop of [0,1]) {
    const {send,tick,hand}=pointerRig(touch,stop)
    send('down',0,0)
    send('move',60,0)
    tick(3,.5)
    const shown=Math.abs(hand.lift-stop)
    const target=Math.abs(send('up',56,0)-stop)
    assert.ok(target>shown && target<1-4/38)
  }
})

test('partial and full pulls catch the same moving load across sparse and dense returns',t=>{
  let excess=0
  // The wider stroke was measured on a 1366 by 768 approach to the gate.
  for(const [stroke,peak] of [[47.76,41],[47.76,47],[47.76,48],[38,31],[38,37]])
    for(const touch of [true,false])for(const stop of [0,1])for(const sparse of [true,false]) {
      const {send,tick,hand}=pointerRig(touch,stop,stroke)
      send('down',0,0)
      send('move',peak,0)
      tick(6,sparse?0:1)
      const visible=Math.abs(hand.lift-stop)
      if(!sparse)for(let i=1;i<12;i++)send('move',peak-i,0)
      const requested=Math.abs(send('up',peak-12,0)-stop)
      assert.equal(Math.abs(hand.lift-stop),visible)
      if(sparse)assert.ok(Math.abs(requested-visible)<1e-8)
      tick(48)
      excess=Math.max(excess,requested-visible,Math.abs(hand.lift-stop)-visible)
    }
  t.diagnostic('extra travel after partial and full returns '+excess)
  assert.ok(excess<1e-8)
})

test('a partial turn arrests the rendered wheel, blade, rack and pinion together',()=>{
  for(const stop of [0,1])for(const sign of [-1,1]){
    const {ctx,sim,tick,rim,check,dispose}=rig()
    try {
      sim.gateTarget=stop
      tick(100)
      check(stop,stop*WHEEL_TRAVEL,1)
      const at=(degrees:number)=>rim(.1+sign*degrees*Math.PI/180)
      const grip=grabWheel(ctx,...at(0),false)
      grip.move(...at(84))
      assert.ok(Math.abs(Math.abs(sim.gateTarget-stop)-84/90)<1e-8)
      tick(8)
      const shown=sim.gate,angle=stop*WHEEL_TRAVEL+sign*Math.abs(shown-stop)*Math.PI/2
      check(shown,angle,1)
      grip.move(...at(54),true)
      grip.release()
      assert.equal(sim.gateTarget,shown)
      check(shown,angle,1)
      tick(40)
      check(shown,angle)
    } finally {dispose()}
  }
})

test('one grip can brake again when the return passes through the starting lift',()=>{
  for(const touch of [true,false])for(const sign of [-1,1]){
    const {send,hand,tick}=pointerRig(touch,.5)
    send('down',0,0)
    send('move',18*sign,0)
    tick(6)
    const first=hand.lift
    assert.equal(send('move',9*sign,0),first)
    send('move',-13*sign,0)
    tick(6)
    assert.ok(Math.abs(hand.lift-.5)<.02)
    assert.equal(send('up',-4*sign,0),hand.lift)
  }
})

test('fine adjustments, late trim and same-frame retargeting retain the exact partial stroke',()=>{
  for(const touch of [true,false])for(const stop of [0,1]){
    for(const [peak,ticks,end] of [[37,5,36],[31,5,26],[17,9,11],[17,9,5],[37,0,25]]){
      const {send,tick,hand}=pointerRig(touch,stop)
      send('down',0,0)
      send('move',peak,0)
      tick(ticks)
      for(const x of [peak-1,peak-1,peak,end]){
        assert.ok(Math.abs(Math.abs(send('move',x,0)-stop)-x/38)<1e-8)
      }
      send('up',end,0)
      tick(60)
      assert.ok(Math.abs(Math.abs(hand.lift-stop)-end/38)<1e-8)
    }
  }
})

test('a small sideways slip on the hub cannot swallow the straight pull that follows',()=>{
  for(const touch of [true,false])for(const stop of [0,1])for(const sign of [1,-1])
    for(const x of [0,touch?3.25:2]){
      const {send,taps,tick,hand}=pointerRig(touch,stop)
      send('down',x,0)
      send('move',x,touch?3:2)
      for(let d=5;d<60;d+=5)send('move',x+sign*d,0)
      assert.equal(send('up',x+sign*60,0),1-stop,[touch,stop,sign,x].join('/'))
      tick(60)
      assert.equal(hand.lift,1-stop)
      assert.equal(taps(),0)
    }
})

test('a corrected hub grip takes up a partial stroke only once, then trims and retraces',()=>{
  for(const touch of [true,false])for(const sign of [1,-1])for(const final of [true,false])
    for(const y of [0,touch?3.25:2]){
      const {send,tick,hand}=pointerRig(touch,.5,38)
      send('down',0,y)
      send('move',touch?3:2,y)
      tick(3)
      const lift=.5+sign*12/38
      const moved=send(final?'up':'move',0,y-12*sign)
      assert.ok(Math.abs(moved-lift)<1e-8)
      tick(60)
      assert.ok(Math.abs(hand.lift-lift)<1e-8)
      if(!final){
        assert.equal(send('move',0,y-12*sign),moved)
        assert.ok(Math.abs(send('move',0,y-11*sign)-(lift-sign/38))<1e-8)
        assert.ok(Math.abs(send('up',0,y)-.5)<1e-8)
      }
    }
})

test('a shaft pickup retains the brake on a bend and the original axis on reversal',()=>{
  for(const touch of [true,false]){
    const x=touch?3.25:2
    const {send,tick,hand}=pointerRig(touch,.5,38)
    send('down',x,0)
    for(const d of [1,2,3]){
      send('move',x+3*d,-d)
      tick(2)
    }
    const held=hand.lift
    assert.equal(send('move',x+11,-5),held)
    assert.equal(send('cancel',x,0),held)
    const reverse=pointerRig(touch,0,38).send
    reverse('down',x,0)
    reverse('move',x+(touch?3:2),0)
    assert.equal(reverse('up',x-12,0),0)
  }
})
