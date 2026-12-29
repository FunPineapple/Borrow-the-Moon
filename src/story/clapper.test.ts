import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { STEP } from '../api'
import { stationEvents } from '../audio/stations'
import { warningBell } from './bell'
import { opening } from './state'

function rig(low:boolean) {
  const root=new Group(),metal=new MeshStandardMaterial(),story=opening()
  root.rotation.y=.31
  const bell=warningBell(root,metal,low,story)
  const stock=root.getObjectByName('Verdigris and burnished lip')!
  const rod=root.getObjectByName('Bell clapper')!
  const at=new Vector3(),eye=new Vector3()
  let tick=0,hits=0
  const sound=stationEvents(story,false,event=>{if(event==='bell')hits++})
  function step(pull:number) {
    if(!story.bell){
      story.pull=pull
      if(pull>=.78)story.bell=1
    }
    bell.update!(STEP)
    sound.update(++tick*STEP,false)
    bell.render!(STEP,1)
    // Measure in the moving shell. An independently rotating mesh can
    // still appear rigid if its angular velocity follows the stock.
    rod.getWorldPosition(eye)
    stock.localToWorld(at.set(0,-.165,0))
    assert.ok(at.distanceTo(eye)<1e-9,'detached clapper hinge')
    stock.worldToLocal(rod.localToWorld(at.set(0,-.611,0)))
    return {pitch:rod.rotation.x,travel:at.z,hits,angle:Math.abs(rod.rotation.x-stock.rotation.x)}
  }
  function dispose(){
    root.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose()})
    metal.dispose()
  }
  return {step,dispose}
}

test('a small uncommitted tug sets the clapper swinging from its moving staple',()=>{
  const {step,dispose}=rig(false)
  try{
    for(let i=0;i<12;i++)assert.equal(step(0).pitch,0)
    assert.ok(step(.23).pitch<0,'the striker should lag the first tug')
    let low=0,high=0
    for(let i=0;i<160;i++){
      const {pitch,hits,angle}=step(i<54?.23:0)
      assert.equal(hits,0)
      assert.ok(angle<.43)
      if(i>=54){
        low=Math.min(low,pitch)
        high=Math.max(high,pitch)
      }
    }
    assert.ok(low<-.025&&high>.025,'the free return should pass both sides of vertical')
  }finally{dispose()}
})

test('after one audible contact the clapper crosses the shell and settles under gravity',()=>{
  for(const low of [false,true])for(const reverse of [false,true]){
    const {step,dispose}=rig(low)
    try{
      let first=-1,left=0,right=0,side=0,crossings=0
      for(let i=0;i<600;i++){
        const pull=reverse?(i<13?.76:i<26?0:1):Math.min(1,(i+1)*1.85*STEP)
        const {angle,hits,travel,pitch}=step(pull)
        assert.ok(angle<=.4325+1e-9)
        if(angle>=.4325-1e-9){
          assert.equal(first,-1,'a second hard contact would need another strike')
          first=i
        }
        assert.equal(hits,Number(first>=0))
        if(first>=0&&i-first<=120){
          const next=Math.abs(travel)>.04?Math.sign(travel):0
          if(next&&side&&next!==side)crossings++
          if(next)side=next
          if(i-first>=45){
            left=Math.min(left,travel)
            right=Math.max(right,travel)
          }
        }
        if(i>540)assert.ok(Math.abs(pitch)<.04,'free swing failed to settle')
      }
      assert.ok(first>=25&&first<34,'missing or late strike')
      assert.ok(crossings>=3&&left<-.15&&right>.15,'clapper followed the shell too closely')
    }finally{dispose()}
  }
})
