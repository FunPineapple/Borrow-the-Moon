import assert from 'node:assert/strict'
import test from 'node:test'
import { announcements } from './announcements'

function crossing(){
  const controls={hidden:false, muted:false, inspect:false}
  const messages:string[]=[]
  const status={
    get textContent(){return messages.at(-1)??''},
    set textContent(text:string){messages.push(text)}
  }
  const announce=announcements(status,controls)
  return {controls,messages,announce}
}

test('a stationary cue stays silent between changes, including after muting',()=>{
  const {controls,messages,announce}=crossing()
  const cue='Hold Space to haul the skiff.'
  announce(cue)
  controls.muted=true
  for(let i=0;i<120;i++)announce(cue)
  controls.muted=false
  announce(cue)
  announce('')
  announce(cue)
  assert.deepEqual(messages,[cue,'Sound muted. '+cue,'Sound on. '+cue,'',cue])
})

test('a window reply lasts until the cue changes, leaving Home available once',()=>{
  const home='Press Home to return the moon.'
  const reply='A hand rises at the window.'
  for(const cue of ['',home]){
    const {announce,messages,controls}=crossing()
    announce(cue,false,undefined,reply)
    for(let i=0;i<120;i++)announce(cue)
    assert.deepEqual(messages,[cue?reply+' '+home:reply])
    announce(home)
    if(!cue)assert.equal(messages.at(-1),home)
    controls.muted=true
    announce(home)
    assert.equal(messages.at(-1),'Sound muted. '+home)
  }
})

test('returning from a hidden gauge restores inspection before the current action',()=>{
  const {controls,messages,announce}=crossing()
  controls.inspect=true
  announce('')
  controls.hidden=true
  announce('')
  announce('Lamp lit.')
  controls.hidden=false
  announce('Lamp lit.')
  controls.inspect=false
  announce('Press P to send Pip to the cord.')
  assert.deepEqual(messages,[
    'Tide inspection. Tab to a stone. Press Escape to leave.',
    'Controls hidden. Press Escape to restore them.',
    'Controls restored. Tide inspection. Tab to a stone. Press Escape to leave.',
    'Inspection closed. Press P to send Pip to the cord.'
  ])
})

test('Help silences the crossing and closes on the current checkpoint',()=>{
  const {controls,messages,announce}=crossing()
  controls.hidden=true
  announce('')
  controls.hidden=false
  announce('Lamp lit.',true)
  announce('Press P to send Pip to the cord.',true)
  announce('Hold Space to ring the bell.')
  assert.deepEqual(messages,['Controls hidden. Press Escape to restore them.','','Hold Space to ring the bell.'])
})

test('only the Space key driving this station needs a release, once per result',()=>{
  for(const [station,cue,held] of [
    ['skiff','Skiff secured.','Skiff secured. Release Space.'],
    ['skiff','Skiff secured. Press End to bring Pip ashore.','Skiff secured. Release Space. Press End to bring Pip ashore.'],
    ['signal','Lamp lit.','Lamp lit. Release Space.'],
    ['beacon','The lighthouse answered.','The lighthouse answered. Release Space.'],
    ['bell','The keeper is heading home.','Release Space. The keeper is heading home.'],
  ] as const){
    const {announce,messages,controls}=crossing()
    announce(cue,false,station)
    announce(cue,false,station)
    announce(cue)
    assert.deepEqual(messages,[held])
    controls.muted=true
    announce(cue)
    announce(cue,true)
    announce(cue,false,station==='bell'?'skiff':'bell')
    announce(cue,false,station)
    assert.deepEqual(messages,[held,'Sound muted. '+cue,'',cue])
  }
})
