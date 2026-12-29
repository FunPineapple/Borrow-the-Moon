import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Scene, Vector3 } from 'three'
import { STEP, type Context, type Keeper } from '../src/api'
import { callPip } from '../src/interaction/whistle'
import journey from '../src/journey'
import { getShelter } from '../src/journey/safety'
import { roadX } from '../src/layout'
import { createSim } from '../src/sim'
import { advanceStory, opening, stations, train } from '../src/story/state'
import { peg } from '../src/story/cord'
import { follow } from '../src/terrier/follow'

function setup() {
  const sim:Context['sim']=createSim()
  const story=opening()
  const keeper: Keeper = {
    x:0, y:1.72, z:0, yaw:0, speed:0, stride:0, raise:0,
    waiting:false, home:false, lantern:new Vector3(),
  }
  const ctx={sim,keeper,story,scene:new Scene()} as Context
  const route=journey(ctx),dog=follow(ctx,story)
  const stats={time:0,trials:0,step:0,separation:0,water:0}
  function reset(){
    sim.reset()
    Object.assign(story,opening(story))
    route.reset!()
    dog.reset()
    sim.gateTarget=1
    sim.moon=.60
    stats.trials++
  }
  function tick(){
    if(story.stop==='skiff'){
      story.skiff.set(7,.17,-26)
      story.secured=true
      story.haul=story.hauled=1
    }
    if(story.stop==='signal')train(story,0,stations[1])
    const p=story.pipLine,prev=story.pet.y
    sim.step(STEP)
    advanceStory(ctx,STEP)
    route.update!(STEP)
    dog.update(STEP)
    stats.time+=STEP
    if(!story.rescued)return
    const {x,y,z}=story.pet
    stats.step=Math.max(stats.step,Math.abs(y-prev))
    stats.separation=Math.max(stats.separation,Math.hypot(x-keeper.x,z-keeper.z))
    stats.water=Math.max(stats.water,sim.sample(x,z).depth,sim.sample(keeper.x,keeper.z).depth)
    if(stats.water>=.26||stats.step>=.16||stats.separation>=2.5)
      assert.fail(JSON.stringify({stats,keeper,x,y,z,tick:sim.tick}))
    if(story.pipLine<1)assert.ok(keeper.z>=-46)
    assert.ok(story.pipLine>=p)
    if(story.pipLine>p){
      assert.equal(getShelter(keeper),null)
      assert.ok(story.pet.distanceTo(peg)<.9 && Math.abs(keeper.z+46)<.05)
      assert.ok(Math.abs(keeper.x-roadX(keeper.z))<.03)
    }
  }
  function run(n:number,until?:()=>boolean){
    for(let i=0;i<n;i++){tick();if(until?.())return}
    if(until)assert.fail(JSON.stringify({keeper,story,sea:sim.sea,until:until.toString()}))
  }
  const send=()=>assert.ok(callPip(ctx))
  return {sim,keeper,story,stats,reset,run,send}
}

test('the keeper waits until Pip has actually pulled the line, even after a flood',()=>{
  const {sim,story,keeper,reset,run,send}=setup()
  reset()
  run(3900)
  assert.equal(story.pipLine,-1)
  assert.equal(keeper.z,-46)
  assert.equal(story.stop,null)
  sim.moon=0
  run(480)
  send()
  assert.equal(story.pipLine,0)
  run(420)
  assert.equal(story.pipLine,0)
  assert.ok(story.pet.y>sim.sea&&keeper.y>sim.sea)
  sim.moon=1
  run(1000,()=>story.stop==='beacon')
  assert.ok(story.pipLine===1&&!story.lit[1])
  run(310)
  assert.equal(story.stop,'beacon')
  reset()
  assert.equal(story.pipLine,-1)
})
test('a greeting before the signal cannot solve the cord or swallow a fresh command',()=>{
  const {story,reset,run,send}=setup()
  reset()
  run(3000,()=>story.stop==='signal')
  send()
  run(60,()=>story.lit[0])
  assert.equal(story.pipLine,-1)
  send()
  assert.equal(story.pipLine,0)
  run(1500,()=>story.stop==='beacon')
})
test('at every stage of the pull both travellers abandon the cord for the same refuge',t=>{
  const {sim,story,keeper,stats,reset,run,send}=setup()
  function reverse(atZ:number,level:number){
    reset()
    run(3300,()=>keeper.z<=-38)
    send()
    run(800,()=>keeper.z<=atZ && story.pipLine>=level)
    sim.moon=0
    run(500)
    assert.ok(story.pet.y>sim.sea&&keeper.y>sim.sea)
    sim.moon=1
    run(1550,()=>story.stop==='beacon')
    assert.equal(story.pipLine,1)
    assert.equal(story.lit[1],false)
  }
  for(const p of [0,.125,.25,.39,.50,.685,.8,.94,1])reverse(-46,p)
  for(const z of [-38.8,-41.5,-43.5,-44.25,-45.97,-46.16])reverse(z,0)
  if(process.env.MOON_SWEEP==='1'){
    for(let i=0;i<=100;i++)reverse(-46,i/100)
    for(let i=0;i<128;i++)reverse(-38.1-i*.08,0)
  }
  t.diagnostic(JSON.stringify(stats))
})
