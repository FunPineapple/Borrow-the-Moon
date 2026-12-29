import test from 'node:test'
import assert from 'node:assert/strict'
import type { Keeper, Sim } from '../api'
import { opening } from '../story/state'
import { setShelter } from '../journey/safety'
import { advice } from './advice'

function visit() {
  const story=opening(), keeper={waiting:false,home:false} as Keeper
  const sim={gateTarget:0,moon:1,sea:0,sample:()=>({surface:0})} as unknown as Sim
  return {story,keeper,sim,read:(returned=false,knock=false)=>advice({story,keeper,sim},'shore',returned,knock)}
}

test('Help follows the wheel and skiff without giving away the next stop',()=>{
  const {story,keeper,sim,read}=visit()
  assert.equal(read(),'shore')
  keeper.waiting=true
  assert.match(read(),/pool blocks the road.*press G/)
  sim.gateTarget=.14
  assert.match(read(),/further to drain the pool/)
  sim.gateTarget=1
  assert.match(read(),/sluice is open.*pool drain into the harbor/)
  keeper.waiting=false
  story.stop='skiff'
  assert.match(read(),/float the skiff/)
  story.afloat=true
  assert.match(read(),/Pull the skiff/)
  story.haul=.939
  assert.match(read(),/Pull the skiff/)
  story.haul=.94
  assert.equal(read(),'The skiff is coming in. Keep the moon low.')
  story.haul=1
  story.afloat=false
  assert.match(read(),/float the skiff/)
  story.afloat=true
  assert.equal(read(),'The skiff is coming in. Keep the moon low.')
  story.secured=true
  story.afloat=false
  sim.moon=.37
  assert.match(read(),/uncover the landing/)
})

test('the tied skiff needs a lift only while the target tide is too high',()=>{
  const {story,sim,read}=visit()
  story.stop='skiff'
  story.secured=true
  for (const n of [.37,.575,.5979166]){
    sim.moon=n
    assert.match(read(),/Raise the moon/)
  }
  for (const n of [.5979167,.5999999668,.6000001044,1]){
    sim.moon=n
    assert.equal(read(),'The skiff is tied. Pip will jump when the stones are clear.')
  }
  sim.moon=.17
  story.rescued=true
  assert.equal(read(),'Pip is on his way ashore.')
})

test('Help counts flashes already ordered and respects a retreat before the cord',()=>{
  const {story,keeper,read}=visit()
  story.stop='signal'
  assert.match(read(),/small lens/)
  story.stop=null
  story.lit[0]=true
  setShelter(keeper,-41)
  assert.match(read(),/covered the road/)
  setShelter(keeper,null)
  assert.match(read(),/red cord/)
  story.pipLine=1
  story.stop='beacon'
  for (const [count,cue] of [/two short flashes/,/once more/,/One long flash/,/last flash/].entries()){
    story.shutter.ordered=count
    assert.match(read(),cue)
  }
  story.stop='bell'
  assert.match(read(),/brass ring/)
})

test('Home explains the first flood, then keeps the greeting and the return visit',()=>{
  const {story,keeper,sim,read}=visit()
  keeper.home=true
  const greeting=/Tap the person at the house to whistle.*Hold Pip or P to scratch his ears.*Drag sideways to look through the glass/
  assert.match(read(),/^Lower the moon.*press Home/)
  assert.match(read(),greeting)
  sim.moon=0
  assert.match(read(),/^Wait for the tide/)
  story.finish=1
  assert.match(read(),greeting)
  assert.match(read(),/Raise the moon to revisit the quay/)
  sim.moon=.16
  assert.match(read(true),/Raise the moon/)
  sim.moon=.17
  assert.match(read(true),/Lower the moon again/)
  sim.moon=1
  story.finish=0
  assert.match(read(true),/Lower the moon again to bring back the tide/)
  assert.doesNotMatch(read(true),/Raise the moon/)
})

test('A knock at home is an option only while the closed door is in view',()=>{
  const {keeper,sim,read}=visit()
  assert.equal(read(false,true),'shore')
  keeper.home=true
  assert.match(read(false,true),/^Lower the moon.*press Home.*Tap the person at the house to whistle.*Tap the door ring or press K to knock.*scratch his ears/)
  sim.moon=0
  assert.match(read(false,true),/^Wait for the tide.*press K/)
  assert.match(read(true,true),/^Tap the person.*press K.*scratch his ears.*revisit the quay/)
  assert.doesNotMatch(read(true,false),/press K|knock|door ring/)
  assert.match(read(true,false),/Tap the person.*scratch his ears/)
  sim.moon=1
  assert.match(read(true,true),/^Tap the person.*whistle.*press K.*scratch his ears.*Lower the moon again/)
})
