import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Group, Mesh, Scene } from 'three'
import { STEP, type Context } from '../api'
import { createSim } from '../sim'
import { handwheels, windlass } from '../street/gatePose'
import { courtInlet } from './court'
import { makeJet } from './jet'

test('a gate speed change advects the inlet from its previous position',()=>{
  const tide=courtInlet(), v=tide.value
  for(let i=0;i<6;i++)tide.update(STEP,9,1.6,1,0,0)
  tide.render(1,9,1,0,0)
  const lip=v.x
  assert.ok(Math.abs(lip-.3)<1e-7)
  assert.equal(v.z,1)
  tide.update(STEP,1,1.6,.6,1,0)
  tide.render(.5,1,.6,1,0)
  const middle=v.x
  assert.ok(middle>lip && middle<lip+.5*STEP)
  assert.equal(v.z,0,'the covered stream cannot carry surface air over the apron')
  const covered=v.y
  tide.render(1,1,0,1,.6)
  assert.ok(v.y>0 && v.y<covered && v.z===0,'weak draw above a submerged gate')
  assert.ok(Math.abs(v.x+lip-2*middle)<1e-7)
  tide.render(.5,1,.6,1,0)
  assert.equal(v.x,middle,'extra renders must not advance the current')
  tide.reset()
  assert.equal(v.lengthSq(),0)
})

test('the pressure response reaches the far pool later and crosses shallow water more slowly',()=>{
  function crossing(depth:number){
    const tide=courtInlet(), h=tide.history
    const rise=new Int16Array(13).fill(-1), fall=rise.slice()
    for(let tick=0;tick<440;tick++){
      const open=tick<210, flow=open?9:0
      tide.update(STEP,flow,depth,open?1:0,0,0)
      tide.render(1,flow,open?1:0,0,0)
      for(let j=0;j<13;j++){
        const draw=h[3*j+1]
        assert.ok(draw>=0 && draw<=1 && h[3*j+2]===draw)
        if(open && draw>.5 && rise[j]<0)rise[j]=tick
        if(!open && draw<.5 && fall[j]<0)fall[j]=tick-210
      }
      if(tick===209 && depth>1){
        // The full-speed phase gradient cancels the shader's fixed
        // correction. The short waves retain their original spacing.
        for(let j=1;j<13;j++)assert.ok(Math.abs(h[3*j]+j*.2-h[0])<.0001)
      }
      if(tick===210){
        assert.equal(tide.value.lengthSq(),0)
        assert.ok(h[22]>.99,'the surface 3.5 m away is still moving')
      }
    }
    assert.equal(rise[0],0)
    assert.equal(fall[0],0)
    for(let j=1;j<13;j++){
      assert.ok(rise[j]>rise[j-1] && fall[j]>fall[j-1])
      assert.ok(Math.abs(rise[j]-fall[j])<=1)
    }
    assert.ok(!tide.active && h.every(sample=>sample===0))
    return rise[7]*STEP
  }
  const deep=crossing(1.65), shallow=crossing(.3)
  assert.ok(deep>=.35 && deep<=.55)
  assert.ok(shallow>deep+.15 && shallow<.95)
})

test('a short closure preserves the phase of moving water and a reversal extinguishes the tail',()=>{
  const tide=courtInlet(), h=tide.history
  function tick(q:number) {
    const load=q>0?1:0
    tide.update(STEP,q,1.6,load,0,0)
    tide.render(1,q,load,0,0)
  }
  for(let i=0;i<100;i++)tick(8)
  const start=h[0], oldFar=h[21]
  for(let i=0;i<12;i++)tick(0)
  assert.equal(h[0],start)
  assert.ok(h[21]>oldFar && h[22]>h[4])
  tick(8)
  assert.ok(h[0]>start && h[0]-start<.051)
  assert.ok(h[1]>.99 && h[4]<.05 && h[22]>.9)
  for(let i=0;i<36;i++)tick(8)
  const previous=h[12]
  tide.update(STEP,3,1.6,.54,1,0)
  tide.render(.5,3,.54,1,0)
  const middle=h[12]
  tide.render(1,3,.54,1,0)
  assert.ok(previous<middle && middle<h[12] && Math.abs(2*middle-previous-h[12])<.00001)
  for(let i=0;i<90;i++){
    tick(-4)
    assert.ok(tide.value.lengthSq()===0 && h[1]===0 && h[2]===0)
  }
  assert.ok(!tide.active)
  tick(8)
  tide.reset()
  assert.ok(h.every(sample=>sample===0) && !tide.active)
})

test('the donor court and jet share a current until the blade closes or the head reverses',()=>{
  for(const quality of ['low','high'] as const){
    const sim=createSim(), group=new Group(), cells=new DataTexture()
    const ctx:Partial<Context>={quality,sim,scene:new Scene(),canvas:{height:720} as HTMLCanvasElement}
    const jet=makeJet(ctx as Context,group,cells), inlet=jet.inlet
    function advance(ticks:number) {
      for(let i=0;i<ticks;i++){
        sim.step(STEP)
        jet.update!(STEP)
        jet.render!(STEP,1)
      }
    }
    try{
      const sheet=group.getObjectByName('Free jet')
      assert.ok(sheet instanceof Mesh && sheet.material.uniforms.inlet.value===inlet)
      const {apronPhase,clock}=sheet.material.uniforms
      sim.moon=1
      advance(480)
      assert.equal(inlet.lengthSq(),0,'no motion through a shut blade')
      sim.gateTarget=.15
      advance(30)
      assert.ok(inlet.x>0 && inlet.y>0 && inlet.z===0)
      // Between solver steps a drag can close or reopen the mouth
      // without altering a single upstream parcel.
      const wheel=windlass(sim)
      handwheels.set(ctx as Context,wheel)
      const h=jet.inletHistory, prior=h[6], pull=h[7]
      for(const fraction of [0,.06,.17,.15]){
        wheel.place(fraction,-1)
        jet.render!(0,1)
        assert.equal(inlet.y>0,fraction>0)
        assert.equal(h[1]>0,fraction>0)
        assert.ok(h[6]===prior && h[7]===pull && pull>0)
        assert.equal(apronPhase.value,h[0],'a stopped blade retains the last passing mark')
      }
      handwheels.delete(ctx as Context)
      sim.gateTarget=0
      advance(30)
      assert.equal(inlet.lengthSq(),0,'surface draw ends even if parcels are still landing')
      sim.gateTarget=1
      advance(100)
      assert.ok(inlet.z>.1 && inlet.y>=inlet.z-1e-7 && inlet.x>0,'free surface reaches the lip')
      const phase=inlet.x
      advance(1)
      const travel=Math.min(3,3.4*Math.tanh(sim.flow/4.3))*STEP
      for(const alpha of [0,.3,.7,1]){
        jet.render!(0,alpha)
        assert.equal(apronPhase.value,inlet.x,'the lip sees the same interpolated ripple')
        assert.ok(Math.abs(apronPhase.value-phase-travel*alpha)<1e-6)
      }
      sim.moon=0
      for(let i=0;i<440 && sim.flow>=-.1;i++)advance(1)
      assert.ok(sim.flow<-.1 && jet.plunge.z===-1)
      assert.equal(inlet.lengthSq(),0,'refilling court is fed by the landing instead')
      for(const alpha of [.25,1]){
        jet.render!(0,alpha)
        assert.equal(apronPhase.value,.74*clock.value,'the return follows the outer current')
      }
    }finally{
      jet.dispose!()
      cells.dispose()
    }
  }
})
