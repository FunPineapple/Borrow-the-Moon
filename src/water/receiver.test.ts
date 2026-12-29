import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Group, Scene } from 'three'
import { STEP, type Context } from '../api'
import { createSim } from '../sim'
import { makeJet } from './jet'
import { receiver } from './receiver'

test('a partial pressure pulse and its release travel at 3.16 m/s in either basin',()=>{
  for(const sign of [1,-1]){
    const wake=receiver(), h=wake.history
    const side=sign>0?0:1
    for(let t=0;t<390;t++){
      const energy=t<120?.3:t<150?.7:t<270?.3:0
      wake.update(energy?sign:0,energy,energy?.9:0)
      wake.render(1)
      for(let i=0;i<17;i++){
        const age=t-Math.round(i*.316/(3.16*STEP))
        const level=h[2+2*i+side]
        assert.equal(h[2+2*i+1-side],0)
        assert.ok(level>=0 && level<=.700001)
        assert.equal(level>.15,age>=0 && age<270)
        assert.equal(level>.5,age>=120 && age<150)
        if(age===135)assert.ok(Math.abs(level-.7)<1e-6)
        if(i>=2 && age===118)assert.ok(level>.32 && level<.5,'front diffuses gradually')
      }
    }
    assert.ok(h.every(v=>v===0))
  }
})

test('old waves retain their centre on closure and cross an independent reversed landing',()=>{
  const wake=receiver(), h=wake.history
  function tick(sign:number,level:number,distance:number){
    wake.update(sign,level,distance)
    wake.render(1)
  }
  for(let i=0;i<110;i++)tick(1,.9,1.2)
  const centre=h[0]
  for(let i=0;i<8;i++)tick(1,.5,0)
  assert.equal(h[0],centre,'the receding fan cannot pull back the waves')
  for(let i=0;i<16;i++)tick(-1,.6,.31)
  assert.equal(h[0],centre)
  assert.ok(h[2]===0 && h[3]>.59 && h[22]>.89 && h[23]===0)
  tick(1,.8,.4)
  const next=h[0]
  assert.ok(centre>next && centre-next<.4*STEP)
  assert.ok(h[2]>.79 && h[3]===0 && h[5]>.5 && h[22]>.89)
  wake.render(.5)
  assert.ok(Math.abs(h[2]-.4)<1e-6 && Math.abs(centre+next-2*h[0])<1e-6)
  wake.render(1)
  assert.equal(h[0],next,'rendering cannot move the impact')
  wake.reset()
  assert.ok(h.every(v=>v===0))
  for(let i=0;i<120;i++)tick(-1,.25,.31)
  assert.ok(h[0]===0 && h[34]===0 && h[35]===.25)
})

test('first receiving motion coincides with the real jet impact and drains after the jet sleeps',()=>{
  for(const quality of ['low','high'] as const){
    const sim=createSim(), group=new Group(), cells=new DataTexture()
    const ctx:Partial<Context>={sim,quality,scene:new Scene(),canvas:{height:720} as HTMLCanvasElement}
    const jet=makeJet(ctx as Context,group,cells), h=jet.receiverHistory
    const fan=group.getObjectByName('Outfall')
    function tick(){
      sim.step(STEP)
      jet.update!(STEP)
      jet.render!(STEP,1)
    }
    try{
      assert.ok(fan)
      sim.moon=1
      for(let i=0;i<480;i++)tick()
      sim.gateTarget=.5
      let impact=0,trail=false
      for(let i=1;i<=380;i++){
        if(i===150)sim.gateTarget=0
        tick()
        assert.equal(h[2]>0,fan.visible)
        if(!impact && fan.visible){
          impact=i
          jet.render!(0,0)
          assert.ok(h[0]>0 && h[2]>0 && h[4]===0)
        }
        if(!impact)assert.ok(h.every(v=>v===0))
        if(impact && !jet.plunge.z && h[22]>.1)trail=true
      }
      assert.ok(impact>6 && trail)
      assert.ok(h.every(v=>v===0))
      sim.gateTarget=.5
      for(let i=0;i<90;i++)tick()
      assert.ok(h[2]>0)
      jet.reset!()
      assert.ok(h.every(v=>v===0))
    }finally{
      jet.dispose!()
      cells.dispose()
    }
  }
})
