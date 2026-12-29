import assert from 'node:assert/strict'
import {test} from 'node:test'
import {STEP, type Context} from '../src/api'
import {advanceStory, aperture, crank, opening, pilot, pressLamp, releaseLamp, waitingForRelease} from '../src/story/state'
import {stationEvents} from '../src/audio/stations'

test('partial inspection worlds keep the pilot and contacts off without a shutter',()=>{
 const s=opening()
 Reflect.deleteProperty(s,'shutter')
 const audio=stationEvents(s,false,()=>assert.fail('spurious shutter sound'))
 assert.equal(aperture(s),0)
 assert.equal(pilot(s,false),0)
 assert.equal(waitingForRelease(s),false)
 audio.reset(false)
 audio.update(1,false)
})

function outer(){
 const s=opening()
 s.lit[0]=true
 s.stop='beacon'
 const ctx={story:s,keeper:{z:-51},sim:{time:0}} as unknown as Context
 const ticks:string[]=[]
 const audio=stationEvents(s,false,event=>ticks.push(event))
 const advance=(n:number)=>{
   for(let i=0;i<n;i++){
     ctx.sim.time+=STEP
     advanceStory(ctx,STEP)
     audio.update(ctx.sim.time,false)
   }
 }
 return {s,ctx,advance,ticks}
}

test('A fixed bearing and a held drive from another stop never send light',()=>{
 const {s,advance,ticks}=outer()
 for(let i=0;i<1800;i++){
   crank(s,'signal',0,STEP)
   advance(1)
 }
 assert.equal(s.lit[1],false)
 assert.equal(s.shutter.ordered,0)
 assert.equal(pilot(s,false),0)
 assert.equal(aperture(s),0)
 assert.deepEqual(ticks,[])
})

test('The shutter opens and closes three times, then the motor starts after the third return',()=>{
 const {s,advance,ticks}=outer()
 for(let i=0;i<4;i++)pressLamp(s)
 let beam=false, lit=false, rising:number[]=[], returns:number[]=[]
 for(let i=1;i<193;i++){
   advance(1)
   if(aperture(s)>.4&&!beam)rising.push(i)
   if(pilot(s,false)>.5&&!lit)returns.push(i)
   beam=aperture(s)>.4
   lit=pilot(s,false)>.5
   if(i<192)assert.equal(s.beacon,0)
 }
 assert.deepEqual(rising,[4,58,112])
 assert.equal(returns.length,3)
 assert.deepEqual(ticks,[...Array(3).fill(['detent','detent','pilot']).flat(),'lock'])
 assert.equal(s.lit[1],true)
 assert.ok(s.beacon>0)
 assert.ok(returns[2]>rising[2]+45)
 for(let i=0;i<240;i++){advance(1);assert.equal(aperture(s),0)}
 assert.equal(ticks.length,10)
})

test('Releasing a held slot commits one flash and cancelling another leaves that receipt intact',()=>{
 const {s,advance}=outer()
 pressLamp(s,true)
 advance(300)
 assert.ok(waitingForRelease(s))
 assert.equal(s.shutter.sent,0)
 releaseLamp(s,true)
 advance(300)
 assert.equal(s.shutter.sent,1)
 pressLamp(s,true)
 advance(300)
 releaseLamp(s,false)
 advance(90)
 assert.equal(s.shutter.sent,1)
 assert.equal(s.shutter.ordered,1)
 assert.equal(s.shutter.age,0)
 assert.equal(s.beacon,0)
})

test('a stalled rope, restoring the crossing and replay never repeat a strain or latch',()=>{
 const s=opening()
 const heard:string[]=[]
 const events=stationEvents(s,false,e=>heard.push(e))
 let time=0
 function pull(p:number){
   s.pipLine=p
   for(let i=0;i<60;i++)events.update(time+=STEP,false)
 }
 pull(.1)
 pull(.42)
 assert.deepEqual(heard,['lanyard'])
 events.reset(false)
 pull(.42)
 pull(.57)
 pull(1)
 events.reset(false)
 pull(1)
 assert.deepEqual(heard,['lanyard','catch'])
 Object.assign(s,opening(s))
 events.reset(false)
 pull(1)
 assert.deepEqual(heard,['lanyard','catch','lanyard','catch'])
})
test('a long held shutter and cancellation never produce a false answer from the tower',()=>{
 const {s,advance,ticks}=outer()
 pressLamp(s,true)
 advance(330)
 releaseLamp(s,false)
 advance(30)
 assert.equal(ticks.includes('pilot'),false)
 pressLamp(s,true)
 advance(330)
 releaseLamp(s,true)
 advance(7)
 assert.equal(ticks.includes('pilot'),false)
 advance(55)
 assert.equal(ticks.filter(x=>x==='pilot').length,1)
})
