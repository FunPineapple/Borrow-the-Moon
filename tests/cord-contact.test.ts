import assert from 'node:assert/strict'
import test from 'node:test'
import {Group, Scene, Vector3} from 'three'
import {STEP, type Context} from '../src/api'
import {callPip} from '../src/interaction/whistle'
import journey from '../src/journey'
import {getShelter} from '../src/journey/safety'
import {createSim} from '../src/sim'
import {peg} from '../src/story/cord'
import {advanceStory, opening, stations, train} from '../src/story/state'
import {makePull, throwAt} from '../src/story/pull'
import {finish} from '../src/story/workshop'
import terrier from '../src/terrier'

for(const quality of ['high','low'] as const)
test(`Pip retakes the cord before advancing the latch after a flood (${quality})`,()=>{
  const story=opening(),scene=new Scene(),sim=createSim()
  const keeper={x:0,y:1.72,z:0,yaw:0,speed:0,stride:0,raise:0,waiting:false,home:false,lantern:new Vector3()}
  const ctx={story,scene,sim,keeper,quality,controls:{reduced:quality==='low'}} as unknown as Context
  const route=journey(ctx),dog=terrier(ctx)
  const metal=finish(),root=new Group()
  const pin=peg.clone().add(new Vector3(-.037,.471,-.10))
  const pull=makePull(ctx,story,root,metal,pin)
  const loop=root.getObjectByName('A braided eye in the line')!
  const head=scene.getObjectByName('Lookout')!,jaw=head.getObjectByName('Jaw')!
  const upper=new Vector3(),lower=new Vector3(),prev=new Vector3()
  let contacts=0,last=-1
  function tick(){
    if(story.stop==='skiff'){
      story.skiff.set(7,.17,-26)
      story.secured=true
      story.haul=story.hauled=1
    }
    if(story.stop==='signal')train(story,0,stations[1])
    const locked=story.pipLine
    sim.step(STEP)
    advanceStory(ctx,STEP)
    route.update!(STEP)
    dog.update!(STEP)
    if(keeper.z> -40)return
    dog.render!(STEP,1)
    pull()
    const p=throwAt(ctx,story)
    assert.ok(story.pipLine>=locked)
    if(last>0)assert.ok(loop.position.distanceTo(prev)<.056)
    if(p>.22&&p<.796&&p>last){
      head.localToWorld(upper.set(0,.016,-.170))
      jaw.localToWorld(lower.set(0,0,-.084))
      assert.ok(loop.position.distanceTo(upper.lerp(lower,.46))<.001)
      assert.equal(getShelter(keeper),null)
      contacts++
    }
    prev.copy(loop.position)
    last=p
  }
  function run(ready:()=>boolean,n:number){
    for(let i=0;i<n&&!ready();i++)tick()
    assert.ok(ready())
  }
  sim.gateTarget=1
  sim.moon=.60
  run(()=>keeper.z<=-39,3400)
  assert.ok(callPip(ctx))
  run(()=>story.pipLine>=.65,700)
  sim.moon=0
  run(()=>getShelter(keeper)!==null,80)
  const locked=story.pipLine
  assert.ok(locked<.76&&contacts>30)
  for(let j=0;j<300;j++)tick()
  assert.equal(story.pipLine,locked)
  assert.equal(throwAt(ctx,story),0)
  assert.ok(loop.position.distanceTo(peg)<.016)
  contacts=0
  sim.moon=1
  run(()=>story.pipLine>locked,1200)
  assert.ok(contacts>30)
  run(()=>story.stop==='beacon',640)
  assert.equal(story.pipLine,1)
  dog.dispose!()
  metal.dispose()
})
