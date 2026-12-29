import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../api'
import { callPip } from '../interaction/whistle'
import journey from '../journey'
import { routeWater } from '../journey/safety'
import createKeeper from '../keeper'
import { createSim } from '../sim'
import { opening } from '../story/state'
import terrier from './index'

test('a palm brushes Pip’s ears after the shake and releases them on a flood',()=>{
  function trial(interrupt:boolean){
    const scene=new Scene(), sim=createSim(), story=opening()
    const keeper:Keeper={x:0,y:0,z:0,yaw:0,speed:0,stride:0,raise:0,
      waiting:false,home:false,lantern:new Vector3()}
    const ctx={scene,sim,story,keeper,quality:'low',controls:{reduced:false}} as unknown as Context
    const path=journey(ctx), actor=createKeeper(ctx), dog=terrier(ctx)
    const near=scene.getObjectByName('Starboard ear')!, far=scene.getObjectByName('Port ear')!
    const eyes=scene.getObjectByName('Eyes')!, jaw=scene.getObjectByName('Jaw')!
    function step(){
      sim.step(STEP)
      path.update!(STEP)
      actor.update!(STEP)
      dog.update!(STEP)
    }
    // Remove just the hand signal at the same phase of the shake,
    // breath and ear twitch. Measure each local fold about its hinge.
    function compare(reduced=false){
      ctx.controls.reduced=reduced
      const stroke=scene.userData.keeperStroke
      scene.userData.keeperStroke=0
      dog.render!(STEP,1)
      const x=near.rotation.x,y=near.rotation.y,other=far.rotation.x,mouth=jaw.rotation.x
      scene.userData.keeperStroke=stroke
      dog.render!(STEP,1)
      ctx.controls.reduced=false
      return {sweep:near.rotation.x-x,back:near.rotation.y-y,trail:far.rotation.x-other,
        close:jaw.rotation.x-mouth,eye:eyes.scale.y}
    }
    try{
      story.skiff.set(7,.17,-26)
      story.haul=story.hauled=1
      story.secured=true
      // At full ebb, lowering the moon does not sound the alarm until
      // the rising water reaches −.38 m. Start the interruption at −.22 m.
      sim.gateTarget=1
      sim.moon=interrupt ? .70 : 1
      for(let i=0;i<2400 && !story.rescued;i++)step()
      assert.ok(story.rescued)
      let previous=0
      for(let i=1;i<=141;i++){
        if(interrupt && i===53)sim.moon=0
        step()
        if(interrupt && i===53)assert.ok(routeWater(sim).alarm && keeper.speed>.02,'first escaping step')
        actor.render!(STEP,1)
        const d=compare()
        assert.ok(Math.abs(d.sweep-previous)<(interrupt && i>=53 ? .27 : .09),'ear jump '+i)
        previous=d.sweep
        if(i<=33 || i>=117 || (interrupt && i>=56)){
          assert.equal(Math.abs(d.sweep)+Math.abs(d.back)+Math.abs(d.trail)+Math.abs(d.close),0)
        }
        if(i===39)assert.ok(d.sweep>.06 && !d.trail,'near ear first')
        if(i===52){
          assert.ok(d.sweep>.33 && d.back<-.27 && d.trail>.09 && d.trail<d.sweep*.5)
          assert.ok(d.eye<.12 && d.close>.1,'soft lids and jaw')
          const still=compare(true)
          assert.equal(Math.abs(still.sweep)+Math.abs(still.back)+Math.abs(still.trail)+Math.abs(still.close),0)
        }
      }
      if(interrupt)return
      story.lit[0]=story.lit[1]=true
      story.pipLine=story.beacon=story.bell=1
      for(let i=0;i<3200 && !keeper.home;i++)step()
      assert.ok(keeper.home)
      for(let i=0;i<210;i++)step()
      assert.ok(callPip(ctx))
      for(let i=0;i<99;i++)step()
      actor.render!(STEP,1)
      const d=compare()
      assert.ok(d.sweep>.18 && d.sweep<.30 && !d.trail,'gentler, one ear at home')
      assert.equal(compare(true).sweep,0)
    }finally{
      dog.dispose!()
      actor.dispose!()
    }
  }
  trial(false)
  trial(true)
})
