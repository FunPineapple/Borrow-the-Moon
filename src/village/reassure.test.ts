import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import { BufferGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, Vector3, Vector4 } from 'three'
import { STEP, type Context } from '../api'
import { opening } from '../story/state'
import { atDoor, homecoming } from './homecoming'
import { emptyDash, readDash } from './reunion'

function rehearsal(){
  const ctx={keeper:{home:true},story:opening(),controls:{reduced:false},sim:{time:8,moon:0}} as Context
  ctx.story!.callAt=ctx.story!.welcomeAt=0
  const walk=homecoming(ctx),room=new Matrix4().makeScale(.9,.86,.88).multiply(new Matrix4().makeRotationY(-.11))
  function tick(){ctx.sim.time+=STEP;walk.update(STEP)}
  function take(){
    const rig=new InstancedMesh(new BufferGeometry(),new MeshBasicMaterial(),24)
    const eyes=new Vector4(),pose=atDoor(rig,room,undefined,eyes)
    const part=new Matrix4(),finger=new Vector3(),face=new Vector3()
    let entering=true
    function sample(alpha:number){
      pose(walk,ctx.controls.reduced?0:ctx.sim.time,-1,0,0,0,entering,alpha)
      entering=false
      rig.getMatrixAt(15,part)
      finger.setFromMatrixPosition(part)
      rig.getMatrixAt(9,part)
      face.setFromMatrixPosition(part)
      return Math.atan2(part.elements[1]/.096,part.elements[5]/.124)
    }
    function close(){rig.dispose();rig.material.dispose();rig.geometry.dispose()}
    return {rig,eyes,finger,face,sample,close}
  }
  return {ctx,walk,tick,take}
}

// doorstep.test checks boot contact, both arm spans, the absolute pad
// position and lamp travel. Here compare phases of the same gesture.
test('the eyes lead the chin, then two unequal strokes follow one blink',()=>{
  const {walk,tick,take}=rehearsal(),live=take(),sparse=take(),frame=emptyDash()
  let noticed=false,caught=0,tilt=0,blinks=0,closed=false,peak=0,smile=0
  let high=0,low=0,first=0,second=0,start=0,settled=false
  const hand=new Matrix4(),axis=new Vector3()
  let invited=false,acknowledged=false,back=false
  try{
    for(let i=0;i<1100;i++){
      tick()
      if(walk.entry<=1.30)continue
      const angle=live.sample(.5),{eyes,finger,face}=live
      readDash(walk,frame,.5)
      if(i%17===0){
        sparse.sample(.5)
        assert.ok(sparse.eyes.equals(eyes))
        assert.ok(isDeepStrictEqual(sparse.rig.instanceMatrix.array,live.rig.instanceMatrix.array),'sparse pose')
      }
      assert.ok(Math.abs(eyes.x)<=.04&&eyes.y>=-.056&&eyes.y<=.024)
      assert.ok(eyes.z>=0&&eyes.z<=1&&eyes.w>=0&&eyes.w<=1)
      if(frame.stride>2.79&&frame.stride<3)noticed=eyes.y<-.020
      if(frame.stride>10.25&&frame.stride<10.46&&eyes.x<-.024)caught=angle
      if(frame.stride>12.1&&frame.stride<12.8)tilt=angle
      if(frame.stride>12.86&&frame.stride<13.03){
        live.rig.getMatrixAt(15,hand)
        axis.setFromMatrixColumn(hand,1).normalize()
        invited=axis.z>.8&&axis.y>.35&&axis.y<.47&&Math.abs(finger.y+.198)<.006
      }
      if(!closed&&eyes.z>.5)blinks++
      closed=eyes.z>.5
      peak=Math.max(peak,eyes.z)
      if(frame.pat<1)continue
      assert.equal(eyes.z,0)
      if(frame.touch<=1.60 || frame.touch>=2.49){
        assert.ok(eyes.y<-.049&&eyes.x<-.004)
      }
      if(frame.touch>2.04 && frame.touch<2.21){
        live.rig.getMatrixAt(9,hand)
        axis.setFromMatrixColumn(hand,2).normalize()
        assert.ok(axis.x>.41 && axis.y>-.20 && eyes.x>.027 && eyes.y>.009)
        acknowledged=true
      }
      smile=Math.max(smile,eyes.w)
      if(frame.touch<.25){start=finger.z;high=face.y}
      else if(frame.touch<.70){first=finger.z-start;low=face.y}
      else if(frame.touch<1.06)start=finger.z
      else if(frame.touch<1.62)second=finger.z-start
      if(frame.touch>2.84){
        live.rig.getMatrixAt(9,hand)
        axis.setFromMatrixColumn(hand,2).normalize()
        back=axis.y<-.56 && axis.x<.1
        settled=true
        break
      }
    }
    assert.ok(settled&&noticed&&caught>0&&tilt-caught>.07,'first glance and incline')
    assert.ok(invited,'beckoning fingers point toward the terrier')
    assert.ok(acknowledged&&back,'a glance up at the keeper, then back to Pip')
    assert.ok(blinks===1&&peak>.9&&smile>.85&&high-low>.018,'softening at contact')
    assert.ok(first>.03&&second>.018&&second<first-.003,'shorter return stroke')
  }finally{live.close();sparse.close()}
})

test('reversing during the blink leaves the wire in hand and reduced motion at rest',()=>{
  const {ctx,walk,tick,take}=rehearsal(),live=take()
  const face=new Vector3(),finger=new Vector3(),grip=new Vector3(),bail=new Vector3(),part=new Matrix4()
  try{
    for(let i=0;i<1000&&walk.dash.touch<.06;i++)tick()
    live.sample(1)
    assert.ok(live.eyes.z>.9)
    face.copy(live.face)
    finger.copy(live.finger)
    for(let i=0;i<86;i++){
      ctx.sim.moon=i===2||i===3?0:1
      tick()
      for(const alpha of [.5,1]){
        live.sample(alpha)
        assert.ok(face.distanceTo(live.face)<.025&&finger.distanceTo(live.finger)<.022,'smooth release')
        face.copy(live.face)
        finger.copy(live.finger)
        live.rig.getMatrixAt(18,part)
        grip.setFromMatrixPosition(part)
        live.rig.getMatrixAt(21,part)
        assert.ok(bail.set(.115,1.91,0).applyMatrix4(part).distanceTo(grip)<1e-6,'grip')
        if(i>10)assert.equal(live.eyes.z,0)
      }
    }
    ctx.sim.moon=0
    ctx.controls.reduced=true
    tick()
    live.sample(1)
    assert.ok(live.eyes.equals(new Vector4(0,-.012,0,.23)))
    face.copy(live.face)
    finger.copy(live.finger)
    for(let i=0;i<90;i++)tick()
    live.sample(.5)
    assert.ok(face.equals(live.face)&&finger.equals(live.finger)&&!live.eyes.z)
  }finally{live.close()}
})
