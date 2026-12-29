import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene,Vector3} from 'three'
import {type Context, STEP} from '../api'
import {setShelter} from '../journey/safety'
import {roadX,roadY} from '../layout'
import {createSim} from '../sim'
import {advanceStory,direction,opening,pressLamp,releaseLamp,stations,train} from '../story/state'
import keeper from './index'

function landing(i:number,reduced=false){
  const scene=new Scene(),sim=createSim(),story=opening(),z=stations[i].z
  const k={x:roadX(z),y:roadY(z),z,yaw:1.28,speed:0,stride:0,raise:1,
    home:false,waiting:false,lantern:new Vector3()}
  story.stop=i?'beacon':'signal'
  story.lit[0]=!!i
  const ctx={scene,sim,story,keeper:k,controls:{reduced}} as unknown as Context
  const actor=keeper(ctx), find=(name:string)=>scene.getObjectByName(name)!
  const head=find('Storm hood'),eyes=find('Pupils'),wrist=find('Open hand')
  function step(n=1){
    for(let j=0;j<n;j++){
      sim.step(STEP)
      advanceStory(ctx,STEP)
      if(story.stop==='signal' && story.lit[0])story.stop=null
      actor.update!(STEP)
    }
    actor.render!(STEP,1)
    return head.worldToLocal(wrist.getWorldPosition(new Vector3())).y
  }
  function aimed(){
    const target=direction(story,i,new Vector3()).multiplyScalar(-.36).add(stations[i])
    const ray=head.worldToLocal(target).sub(new Vector3(0,.068,-.185)).normalize()
    assert.ok(-ray.z>.996)
  }
  function atBrow(){
    const p=head.worldToLocal(wrist.getWorldPosition(new Vector3()))
    assert.ok(p.distanceTo(new Vector3(-.173,.089,-.254))<.001)
    // The index landmark stays above the brow, just ahead of the brim.
    head.worldToLocal(find('Fingertip').getWorldPosition(p))
    assert.ok(p.y>.15 && p.z<-.18 && p.x<-.075)
  }
  return {actor,sim,story,k,head,eyes,step,find,aimed,atBrow}
}

test('the eyes lead the hood, then track the drum before the detent catches',()=>{
  const {actor,story,head,eyes,step,aimed,atBrow}=landing(0)
  try{
    step(3)
    assert.ok(eyes.position.length()>.0005 && Math.abs(head.rotation.y)<.06)
    assert.ok(step(50)<-.3)
    aimed()
    const angle=head.rotation.x
    story.aim[0]=1
    story.tilt[0]=0
    step()
    assert.ok(eyes.position.y>.0005 && Math.abs(angle-head.rotation.x)<.05)
    step(40)
    aimed()
    train(story,0,stations[1])
    assert.ok(step(15)<-.3 && !story.lit[0])
    step(20)
    assert.ok(story.lit[0])
    atBrow()
    assert.ok(step(19)<-.3)
    assert.equal(eyes.position.length(),0)
  }finally{actor.dispose!()}
})

test('a grazed detent or cancelled press leaves the wrist low',()=>{
  for(const i of [0,1]){
    const {actor,story,step,find}=landing(i)
    try{
      const wrist=find('Open hand'),p=new Vector3()
      step(60)
      const idle=wrist.getWorldPosition(p).y
      for(const ticks of i?[1]:[2,4,6,6,6,10,10,11,11,12,15]){
        if(i)pressLamp(story,true)
        else train(story,0,stations[1])
        step(ticks)
        if(i)releaseLamp(story,false)
        else story.aim[0]=.11
        const pause=i?20:Math.max(4,Math.ceil(ticks*3.8/6.5))
        for(let j=0;j<pause;j++){
          step()
          assert.ok(wrist.getWorldPosition(p).y-idle<.03)
        }
      }
    }finally{actor.dispose!()}
  }
})

test('a relay burst holds one shade, yielding to the whistle, shelter and reduced motion',()=>{
  for(const reduced of [false,true]){
    const {actor,story,sim,step,k,find,eyes,aimed,atBrow}=landing(1,reduced)
    try{
      assert.ok(step(60)<-.3)
      aimed()
      for(let n=0;n<3;n++)pressLamp(story)
      step(24)
      for(let n=0;n<50;n++){
        const y=step()
        if(reduced)assert.ok(y<-.3)
        else atBrow()
      }
      story.callAt=sim.time
      step(18)
      const tip=find('Fingertip').getWorldPosition(new Vector3())
      assert.ok(tip.distanceTo(find('Whistle').getWorldPosition(new Vector3()))<1e-5)
      step(38)
      setShelter(k,k.z)
      assert.ok(step(18)<-.3 && eyes.position.length()===0)
      setShelter(k,null)
      step(22)
      actor.reset!()
      assert.equal(eyes.position.length(),0)
    }finally{actor.dispose!()}
  }
})
