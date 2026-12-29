import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Scene, type Vector4 } from 'three'
import { STEP, type Context } from '../api'
import { callPip } from '../interaction/whistle'
import { opening } from '../story/state'
import { answer } from './answer'
import { homecoming } from './homecoming'
import { sashActor } from './sashActor'

for(const quality of ['low','high'] as const){
  test('one watcher lights the occupied room, including both lamp grips and the return / '+quality,()=>{
    const story=opening(),scene=new Scene()
    const ctx={story,keeper:{home:true},controls:{reduced:false},sim:{time:0,moon:1},
      scene,quality} as Context
    const actor=sashActor(),walk=homecoming(ctx)
    const person=answer(ctx,new Matrix4(),undefined,undefined,undefined,actor)
    const rig=scene.getObjectByName('Someone at the window')
    assert.ok(rig instanceof InstancedMesh)
    const show=(time:number)=>{
      ctx.sim.time=time
      person.render(time,walk)
    }
    const dark=()=>{
      assert.equal(actor.sashBody.value.w,0)
      assert.equal(actor.sashHead.value.w,0)
      assert.equal(actor.sashFlame.value.w,0)
    }
    const match=(p:Vector4,i:number)=>{
      const m=rig.instanceMatrix.array,j=i*16+12
      assert.ok(Math.abs(p.x+1.4762-m[j])<1e-6)
      assert.ok(Math.abs(p.y-3.2-rig.matrix.elements[13]-m[j+1])<1e-6)
      assert.ok(Math.abs(p.z-m[j+2])<1e-6)
    }
    const occupied=(id:number,n:number)=>{
      assert.ok(rig.visible)
      assert.equal(rig.count,n)
      assert.equal(actor.sashBody.value.w,id)
      assert.equal(rig.matrix.elements[10],1)
      match(actor.sashBody.value,0)
      match(actor.sashHead.value,4)
      match(actor.sashElbow.value,11)
      match(actor.sashPalm.value,12)
      if(n>18)match(actor.sashFlame.value,n-2)
      else assert.equal(actor.sashFlame.value.w,0)
      const m=rig.instanceMatrix.array
      for(let i=0;i<16*n;i+=16){
        const r=Math.hypot(m[i+2],m[i+6],m[i+10])
        assert.ok(m[i+14]-r>-.735 && m[i+14]+r<-.245,'clear of rail and linen')
      }
    }
    try{
      show(0); dark()
      show(1.8); occupied(6,18)
      show(4.5); occupied(6,22)
      assert.ok(actor.sashFlame.value.w>.95)
      assert.ok(callPip(ctx))
      show(7.39); dark()
      show(10.3); occupied(4,18)
      assert.ok(callPip(ctx))
      show(11.45); occupied(4,24)
      assert.ok(actor.sashFlame.value.w>1.8)
      ctx.controls.reduced=true
      show(11.47); occupied(4,18)
      ctx.controls.reduced=false
      show(11.48); occupied(4,18)
      show(14.3); occupied(4,18)
      assert.ok(person.warmth>0,'the sill retains its own banked light')
      const pass=(moon:number)=>{
        ctx.sim.moon=moon
        for(let i=0;i<100;i++){
          ctx.sim.time+=STEP
          walk.update(STEP)
          person.render(ctx.sim.time,walk)
          if(!rig.visible || walk.entry>1.30)dark()
        }
      }
      pass(0)
      assert.ok(rig.visible && walk.entry>1.30)
      pass(1)
      occupied(4,18)
      Object.assign(story,opening(story))
      walk.reset()
      show(0); dark()
      show(4.5); occupied(6,22)
      ctx.controls.reduced=true
      show(4.6); occupied(6,18)
      show(0); dark()
      show(.6); occupied(6,18)
    }finally{person.dispose()}
    dark()
  })
}
