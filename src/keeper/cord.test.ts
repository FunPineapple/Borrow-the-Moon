import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene, Vector3 } from 'three'
import { type Context, STEP } from '../api'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import keeper from './index'

function landing(){
  const scene=new Scene(), sim=createSim(), story=opening(), controls={reduced:false}
  const k={x:roadX(-46),y:roadY(-46),z:-46,yaw:1.42,speed:0,stride:0,raise:.19,
    home:false,waiting:false,lantern:new Vector3()}
  story.pet.set(k.x-.82,k.y,k.z+.56)
  const dog={a:{pull:0},b:{pull:0}}
  scene.userData.terrier=dog
  const actor=keeper({scene,sim,story,keeper:k,controls} as unknown as Context)
  const find=(name:string)=>scene.getObjectByName(name)!
  const root=find('The keeper'), hand=find('Open hand')
  const index=find('Forefinger'), outer=find('Little finger')
  const folds=find('Coattails').children.filter(node=>node.type==='Bone')
  function pose(p:number,line=p){
    story.pipLine=line
    dog.a.pull=dog.b.pull
    dog.b.pull=p
    actor.render!(STEP,1)
    const wrist=root.worldToLocal(hand.getWorldPosition(new Vector3()))
    return {wrist,pitch:find('Reefer').rotation.x,elbow:find('Elbow').rotation.x,
      index:index.rotation.z,outer:outer.rotation.z,tip:outer.getObjectByName('Curl')!.rotation.z,
      tail:folds.reduce((sum,bone)=>sum+bone.rotation.y,0)}
  }
  function step(){
    sim.step(STEP)
    actor.update!(STEP)
  }
  return {k,actor,controls,pose,step}
}

test('shoulder leads a loose curl as Pip backs up, then the hand opens again',()=>{
  const {actor,controls,pose}=landing()
  try{
    const rest=pose(0), early=pose(.29), load=pose(.6), late=pose(.87), done=pose(1)
    assert.ok(early.pitch<rest.pitch-.01 && early.outer===0)
    assert.ok(load.wrist.z<rest.wrist.z-.05 && load.wrist.distanceTo(rest.wrist)<.15)
    assert.ok(load.elbow>early.elbow+.12 && load.tail>rest.tail+.01)
    assert.ok(load.index>0 && load.outer>load.index && load.tip>.25)
    assert.ok(late.outer>0 && late.outer<load.outer && late.elbow<load.elbow)
    assert.ok(done.outer===0 && done.tip===0 && done.elbow===rest.elbow && done.tail===rest.tail)
    controls.reduced=true
    const still=pose(0), quiet=pose(.6)
    assert.ok(quiet.outer>0 && quiet.outer<.3*load.outer)
    assert.ok(quiet.elbow>still.elbow && quiet.elbow-still.elbow<.3*(load.elbow-rest.elbow))
  }finally{actor.dispose!()}
})

test('a second interrupted draw unwinds from the current load, even with an earlier lamp latched',()=>{
  const {actor,pose,step}=landing()
  try{
    const rest=pose(0), load=pose(.54,.8)
    let last=load
    for(let i=1;i<=17;i++){
      // Keeper samples the previous terrier step before the line recoils.
      step()
      const next=pose(Math.max(0,.54-.064*i),.8)
      assert.ok(next.elbow<=last.elbow && last.elbow-next.elbow<.035)
      if(i===1)assert.ok(next.outer>.9*load.outer)
      last=next
    }
    assert.ok(last.elbow===rest.elbow && !last.outer && !last.tip)
  }finally{actor.dispose!()}
})

test('rear pleats trail the successful turn only through the first part of the step',()=>{
  for(const delay of [0,42]){
    const {k,actor,pose,step}=landing()
    try{
      // Replay the same change in heading immediately and after a wait.
      // Compare the rear folds against the unlatched pose at each step.
      function drift(){
        const rest=pose(0)
        return pose(0,1).tail-rest.tail
      }
      assert.equal(drift(),0)
      pose(.85)
      step()
      pose(1)
      step()
      assert.equal(drift(),0)
      for(let i=0;i<delay;i++)step()
      for(const travel of [.04,.37]){
        k.z=-46-travel
        k.yaw-=.05
        k.speed=.58
        step()
        const extra=drift()
        assert.ok(!delay && travel<.1 ? extra>.025 : extra===0)
      }
    }finally{actor.dispose!()}
  }
})
