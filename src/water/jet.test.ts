import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Group, Mesh, Scene, ShaderMaterial, Vector4 } from 'three'
import { STEP, type Context, type Quality } from '../api'
import { createSim } from '../sim'
import { handwheels, windlass } from '../street/gatePose'
import { makeJet } from './jet'

// Exercise the actual uniforms and visibility decisions without a GPU.
function fixture(quality: Quality) {
  const sim=createSim()
  const group=new Group(), cells=new DataTexture()
  const ctx: Partial<Context>={sim,quality,scene:new Scene(),canvas:{height:720} as HTMLCanvasElement}
  const system=makeJet(ctx as Context,group,cells)
  const sheet=group.getObjectByName('Free jet')
  const fan=group.getObjectByName('Outfall')
  const spray=group.getObjectByName('Sluice spray')
  assert.ok(sheet instanceof Mesh && sheet.material instanceof ShaderMaterial && fan && spray)
  const uniforms=sheet.material.uniforms
  const run=uniforms.run.value as Vector4, head=uniforms.head.value as Vector4
  const step=()=>{
    sim.step(STEP)
    system.update!(STEP)
    system.render!(STEP,1)
  }
  function reset(){
    sim.reset()
    system.reset!()
    assert.ok(group.children.every(m=>!m.visible))
  }
  function settle(){
    reset()
    sim.moon=1
    for(let i=0;i<480;i++)step()
    assert.ok(sim.court>sim.sea+1 && !fan!.visible)
  }
  function dispose(){
    system.dispose!()
    cells.dispose()
  }
  const plunge='plunge' in system?system.plunge:undefined
  return {ctx:ctx as Context,system,uniforms,sim,fan,spray,sheet,run,head,plunge,step,reset,settle,dispose}
}

test('spray follows the falling stream and the foam drains after the blade shuts',()=>{
  for(const quality of ['high','low'] as const){
    const j=fixture(quality)
    try {
      for(const lift of [.148,.45,1]){
        j.settle()
        j.sim.gateTarget=lift
        j.step()
        assert.ok(j.sim.flow>0 && !j.spray.visible)
        // The first, millimetre-wide aperture drips below the sheet's
        // visibility threshold. The next slice can feed visible foam.
        j.step()
        assert.ok(j.sheet.visible && !j.spray.visible)
        const lip=Math.min(j.sim.court,j.sim.gate*1.5-.52)
        let landing=0,firstFoam=0,spray=0,tail=0,afterStop=false
        for(let i=1;i<=210;i++){
          if(i===60)j.sim.gateTarget=0
          j.step()
          // First slug spends 0.1 s on the stone apron before free fall.
          const flight=Math.max(0,i*STEP-.1)
          if(!landing && lip-4.905*flight*flight<=j.sim.sea)landing=i
          if(!spray && j.spray.visible)spray=i
          if(j.fan.visible){
            if(!firstFoam)firstFoam=i
            tail=j.run.z
            if(j.sim.gate===0)afterStop=true
          }
        }
        assert.ok(landing>0 && Math.abs(firstFoam-landing)<=1)
        assert.ok(spray>=firstFoam && spray-firstFoam<=2)
        assert.ok(afterStop && tail>0 && tail<.02,'foam should fade after the last landing')
        assert.ok(!j.sheet.visible && !j.fan.visible && !j.spray.visible)
      }
    } finally { j.dispose() }
  }
})

test('the outfall strengthens smoothly through the opening and follows reversing flow',()=>{
  const j=fixture('high')
  try {
    j.settle()
    j.sim.gateTarget=1
    let last=0,reverse=false
    for(let i=1;i<=440;i++){
      if(i===127)j.sim.moon=0
      j.step()
      if(i>42 && i<=126){
        const change=j.run.w-last
        assert.ok(change>=-.002 && change<.06,'impact pulse at opening tick '+i)
      }
      last=j.run.w
      if(j.sim.flow<-.1 && j.fan.visible){
        reverse=true
        assert.equal(j.head.z,-1)
      }
    }
    assert.ok(reverse)
    j.settle()
    assert.equal(j.run.z,0)
  } finally { j.dispose() }
})

test('the surface disturbance starts with the first landing and restarts in the receiving basin',()=>{
  for(const quality of ['high','low'] as const){
    const j=fixture(quality)
    try {
      const p=j.plunge
      assert.ok(p instanceof Vector4,'the jet must publish the surface disturbance')
      j.settle()
      j.sim.gateTarget=1
      let first=0,spray=0,wetTicks=0,reverse=false
      for(let i=1;i<=440;i++){
        if(i===127)j.sim.moon=0
        const basin=p.z
        j.step()
        assert.equal(p.x,j.run.x)
        assert.equal(p.y,j.run.z)
        assert.equal(p.y>.008,j.fan.visible)
        wetTicks=j.fan.visible?(basin===p.z?wetTicks+1:1):0
        assert.ok(Math.abs(p.w-wetTicks*STEP)<1e-9,'splash clock at tick '+i)
        if(!first && j.fan.visible)first=i
        if(!spray && j.spray.visible)spray=i
        if(j.fan.visible && Math.abs(j.sim.flow)>.1){
          assert.equal(p.z,Math.sign(j.sim.flow))
          if(p.z===-1){ reverse=true; break }
        }
      }
      assert.ok(first>1 && spray>=first && spray-first<=2 && reverse)
      j.reset()
      assert.deepEqual(p.toArray(),[0,0,0,0])
    } finally { j.dispose() }
  }
})

test('changing the slot between simulation ticks affects the mouth alone',()=>{
  for(const quality of ['high','low'] as const) {
    const j=fixture(quality)
    try {
      j.settle()
      const {ctx,sim,system,uniforms,head}=j
      const wheel=windlass(sim)
      handwheels.set(ctx,wheel)
      wheel.place(.89,-1)
      for(let i=0;i<9;i++) j.step()
      wheel.update()
      const before=[sim.time,sim.flow,sim.sea,sim.court]
      const log=uniforms.flowLog.value as Float32Array
      const poured=log.slice()
      const mouth=uniforms.issuing.value as Vector4
      assert.ok(sim.flow>6 && log[2]>0)
      for(const lift of [.02,0,.22]) {
        wheel.place(lift,-1)
        for(const alpha of [0,.25,.5,.75]){
          wheel.show(alpha)
          system.render!(STEP/4,alpha)
          assert.equal(mouth.x,1.5*lift-.52)
          assert.equal(head.x,mouth.x)
          assert.equal(mouth.z>0,lift>0)
          if(lift===0) assert.equal(system.jetCover(),0)
          if(lift===.22) assert.equal(system.jetCover(),1)
          if(lift===.02) assert.ok(mouth.y>3 && mouth.y<4)
          assert.ok(j.sheet.visible,'the falling stream should persist')
          assert.deepEqual(log,poured)
          assert.deepEqual([sim.time,sim.flow,sim.sea,sim.court],before)
        }
      }
      wheel.place(0,-1)
      j.step()
      assert.equal(sim.flow,0)
      assert.equal(log[2],0)
      assert.equal(log[6],poured[2])
    } finally { j.dispose() }
  }
})

test('a raised gate opens the water surface only under the current issuing sheet',()=>{
  const sim={time:0,gate:1,flow:0,court:.2,sea:.2}
  const ctx={sim,scene:new Scene(),quality:'low',canvas:{height:720}} as unknown as Context
  const cells=new DataTexture()
  const jet=makeJet(ctx,new Group(),cells)
  function draw(flow:number,court:number,sea:number){
    Object.assign(sim,{flow,court,sea})
    sim.time+=STEP
    jet.update!(STEP)
    jet.render!(STEP,1)
    return jet.jetCover()
  }
  try{
    assert.equal(draw(0,.2,.2),0)
    assert.equal(draw(6,.8,-.4),1)
    // A final outgoing parcel can survive the reversal of the heads.
    assert.equal(draw(6,-.4,.8),0)
    assert.equal(draw(-6,-.4,.8),1)
    assert.equal(draw(-.03,-.39,.8),0)
    assert.equal(draw(0,.2,.2),0)
    jet.reset!()
    assert.equal(jet.jetCover(),0)
  }finally{jet.dispose!();cells.dispose()}
})
