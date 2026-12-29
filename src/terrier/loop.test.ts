import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../api'
import { callPip } from '../interaction/whistle'
import journey from '../journey'
import { createSim } from '../sim'
import { peg } from '../story/cord'
import { opening } from '../story/state'
import terrier from './index'

test('Pip checks the red loop once, yielding to an immediate whistle',()=>{
  function trial(mode:'wait'|'call'|'reduced'){
    const scene=new Scene(), sim=createSim(), story=opening()
    const keeper:Keeper={x:0,y:0,z:0,yaw:0,speed:0,stride:0,raise:0,
      home:false,waiting:false,lantern:new Vector3()}
    const ctx={scene,sim,story,keeper,quality:'low',controls:{reduced:mode==='reduced'}} as unknown as Context
    const route=journey(ctx), dog=terrier(ctx)
    const frames=scene.userData.terrier
    const head=scene.getObjectByName('Lookout')!, ear=scene.getObjectByName('Port ear')!
    const paws=[0,1,2,3].map(i=>scene.getObjectByName('Paw '+i)!)
    const plants=paws.map(()=>new Vector3())
    const point=new Vector3(), neck=new Vector3(), nose=new Vector3()
    function step(){sim.step(STEP); route.update!(STEP); dog.update!(STEP)}
    story.skiff.set(7,.17,-26)
    story.secured=true
    story.haul=story.hauled=1
    sim.gateTarget=sim.moon=1
    for(let i=0;i<5400 && keeper.z> -46;i++){
      if(story.stop==='signal')story.lit[0]=true
      step()
    }
    assert.equal(keeper.z,-46)
    for(let i=0;i<36 && !frames.b.atCord;i++)step()
    assert.ok(frames.b.atCord)
    const chest=new Vector3(keeper.x,keeper.y+1.08,keeper.z)
    for(let i=0;i<=270;i++){
      if(i)step()
      dog.render!(STEP,1)
      head.getWorldPosition(neck)
      head.localToWorld(nose.set(0,.042,-.205)).sub(neck)
      assert.equal(story.pipLine,-1)
      if(i===12 && mode!=='reduced'){
        assert.ok(ear.rotation.z<-.24 && head.rotation.y<0,'ear leads the turn')
      }
      if(i>=39 && i<=63 && mode!=='reduced'){
        const error=nose.angleTo(point.copy(peg).sub(neck))
        assert.ok(error<.20,'muzzle misses the loop by '+error+' radians')
      }
      if(i>=100 || (mode==='reduced' && i>=39)){
        const error=nose.angleTo(point.copy(chest).sub(neck))
        assert.ok(error<.32,'look back to keeper, error '+error)
      }
      if(i===72)paws.forEach((p,j)=>p.getWorldPosition(plants[j]))
      if(i>72)paws.forEach((p,j)=>{
        assert.ok(p.getWorldPosition(point).distanceTo(plants[j])<.004,'foot drift '+j)
      })
      if(mode==='call' && i===45){
        const before=head.quaternion.clone()
        assert.ok(callPip(ctx))
        assert.equal(story.pipLine,0)
        dog.render!(STEP,1)
        assert.ok(before.angleTo(head.quaternion)<1e-6,'snap at whistle')
        step()
        assert.ok(frames.b.pull>0 && !frames.b.atCord,'begin pull on next tick')
        for(let j=0;j<100;j++)step()
        assert.equal(story.pipLine,1)
        break
      }
    }
    dog.dispose!()
  }
  trial('wait')
  trial('call')
  trial('reduced')
})
