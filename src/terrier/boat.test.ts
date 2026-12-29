import assert from 'node:assert/strict'
import test from 'node:test'
import { Euler, Quaternion, Scene, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../api'
import { callPip } from '../interaction/whistle'
import { BOATS, roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import terrier from './index'

test('a single yap from the skiff raises the muzzle without shifting the seated dog',()=>{
  const sim=createSim(), {x,z,yaw}=BOATS[2]
  const hull={position:new Vector3(x,-.35,z),rotation:new Quaternion().setFromEuler(new Euler(.03,yaw,.08,'YXZ'))}
  const keeper:Keeper={x:0,y:0,z:-17,yaw:0,speed:1.68,stride:0,raise:0,home:false,
    waiting:false,lantern:new Vector3()}
  function rig(){
    const scene=new Scene(), story=opening()
    scene.userData.boats=[null,null,hull]
    const ctx={scene,sim,keeper,story,controls:{reduced:false},quality:'low'} as unknown as Context
    const dog=terrier(ctx)
    const head=scene.getObjectByName('Lookout')!, ear=scene.getObjectByName('Port ear')!
    const jaw=scene.getObjectByName('Jaw')!
    const paws=[0,1,2,3].map(i=>scene.getObjectByName('Paw '+i)!)
    const nose=()=>head.localToWorld(new Vector3(0,.042,-.205))
    return {ctx,story,dog,head,ear,jaw,paws,nose}
  }
  const pip=rig(), control=rig()
  const pair=[pip,control]
  function approach(reduced=false,whistle=Infinity,stalled=false){
    for(const r of pair){
      Object.assign(r.story,opening(r.story))
      r.ctx.controls.reduced=reduced
      r.dog.reset!()
    }
    // The control hears a real whistle exactly two seconds before the
    // usual yap. Its own response finishes just before the sniff peaks.
    sim.time=6
    assert.ok(callPip(control.ctx))
    for(let i=-60;i<=150;i++){
      sim.time=8+i*STEP
      // Approach, retreat and approach again. In the stalled case the
      // keeper halts between the sniff and the yap on both approaches.
      const tick=i<=24?i:i<=96?48-i:i-144
      keeper.z=-18.75-(stalled?Math.min(tick,-18):tick)*STEP*keeper.speed
      keeper.x=roadX(keeper.z)
      keeper.y=roadY(keeper.z)
      for(const r of pair){
        r.dog.update!(STEP)
        r.dog.render!(STEP,1)
        r.ctx.scene.updateMatrixWorld(true)
      }
      for(let j=0;j<4;j++)
        assert.ok(pip.paws[j].matrixWorld.equals(control.paws[j].matrixWorld),'shifted paw '+j)
      assert.ok(pip.head.getWorldPosition(new Vector3()).distanceTo(control.head.getWorldPosition(new Vector3()))<1e-9)
      const nose=pip.nose(), other=control.nose()
      const rise=nose.y-other.y
      if(i===whistle){
        for(const r of pair){
          assert.ok(callPip(r.ctx))
          r.dog.render!(STEP,1)
        }
        assert.ok(nose.distanceTo(pip.nose())<1e-9,'jump at whistle '+i)
      }
      if(i>=96 || (stalled&&i>=18) || (reduced&&((i>=-20&&i<=0)||i>=11)) || i>=whistle+20){
        assert.ok(nose.distanceTo(other)<1e-9,'unexpected look at tick '+i)
        assert.ok(Math.abs(pip.ear.rotation.z-control.ear.rotation.z)<1e-9)
        assert.ok(Math.abs(pip.jaw.rotation.x-control.jaw.rotation.x)<1e-9)
      }else if(!reduced&&i>=-15&&i<=-7&&i<whistle){
        assert.ok(rise<-.05 && rise>-.09 && nose.distanceTo(other)>.09,'sniff depth '+rise)
        assert.ok(pip.jaw.rotation.x>-.06,'closed jaw over the stern')
      }else if(!reduced&&!stalled&&i===3){
        assert.ok(pip.ear.rotation.z<control.ear.rotation.z-.2 && rise<.04,'ears lead the nose')
        assert.ok(pip.jaw.rotation.x<-.32,'first yap')
      }else if(!reduced&&!stalled&&i>=16&&i<=40&&i<whistle){
        assert.ok(rise>.06 && rise<.105,'held nose rise '+rise)
        assert.ok(pip.jaw.rotation.x>-.06,'listen with jaw closed')
      }
    }
  }
  approach()
  approach(true)
  approach(false,Infinity,true)
  for(const tick of [-18,5,24,71])approach(false,tick)
  for(const r of pair)r.dog.dispose!()
})

test('the first cleat drop draws a glance without moving the paw or delaying a whistle',()=>{
  const sim=createSim()
  const keeper:Keeper={x:11.3,y:2.22,z:-26,yaw:0,speed:0,stride:0,raise:0,
    waiting:true,home:false,lantern:new Vector3()}
  const story=opening(),scene=new Scene()
  const ctx={sim,keeper,story,scene,quality:'low',controls:{reduced:false}} as unknown as Context
  const dog=terrier(ctx)
  const head=scene.getObjectByName('Lookout')!,ear=scene.getObjectByName('Port ear')!
  const jaw=scene.getObjectByName('Jaw')!
  const paw=scene.getObjectByName('Paw 0')!
  function approach(tie:boolean,reduced=false,at=Infinity){
    Object.assign(story,opening(story))
    story.stop='skiff'
    story.skiff.set(6.63,.41,-26)
    story.hauled=story.haul=1
    ctx.controls.reduced=reduced
    dog.reset!()
    const samples=[]
    for(let i=-120;i<=120;i++){
      sim.time=8+i*STEP
      if(!i)story.secured=tie
      if(i===at)assert.ok(callPip(ctx))
      dog.update!(STEP)
      if(i<0)continue
      dog.render!(STEP,1)
      samples.push({nose:head.localToWorld(new Vector3(0,.036,-.205)),ear:ear.rotation.z,
        jaw:jaw.rotation.x,paw:paw.getWorldPosition(new Vector3())})
    }
    return samples
  }
  const plain=approach(false),look=approach(true)
  assert.ok(look[11].ear<plain[11].ear-.2)
  assert.ok(look[35].nose.y<plain[35].nose.y-.12&&look[35].jaw>-.06)
  for(let i=0;i<look.length;i++)assert.ok(look[i].paw.equals(plain[i].paw))
  const same=(a:typeof look,b:typeof look,start:number)=>{
    for(let i=start;i<a.length;i++)assert.ok(a[i].nose.equals(b[i].nose)&&a[i].ear===b[i].ear&&a[i].jaw===b[i].jaw)
  }
  same(plain,look,87)
  same(approach(false,true),approach(true,true),0)
  for(const at of [-15,7,23,56])same(approach(false,false,at),approach(true,false,at),Math.max(0,at+14))
  dog.dispose!()
})
