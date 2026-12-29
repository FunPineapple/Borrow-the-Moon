import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { MathUtils, Vector3 } from 'three'
import { STEP } from '../api'
import { bed, BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as hull from './hulls'
import { landingEye, mooringLines, returnLine } from './moorings'
import { Dinghy } from './physics'

for(const low of [false,true])test('the belayed bight lands by degrees and refloats '+(low?'low':'high'),()=>{
  const story=opening(), origin=BOATS[2], eye=landingEye()
  const boat=new Dinghy(origin,2,hull,eye,createSim(),hull.sternEye(origin.length))
  const lines=mooringLines([boat],bed,low)
  const path=returnLine(lines.mesh)!.points, {position,uv}=lines.mesh.geometry.attributes
  const span=low?36:56, sides=low?10:13, mouth=(7+span-4)*sides, first=(span+15)*sides
  const palm=new Vector3(), axis=new Vector3(1,0,0)
  const start=new Vector3(), here=new Vector3(), p=new Vector3(), q=new Vector3()
  // Isolate the return. Hold the stern at the berth and let the slider work.
  story.secured=true
  story.haul=story.hauled=1
  boat.rotation.identity()
  boat.position.copy(eye).sub(boat.eye).add(new Vector3(-1.1,.4,.42))
  let tick=0
  function draw(water:number,wave?:(x:number,z:number)=>number) {
    lines.soak(story,water,tick*STEP,tick===0)
    lines.update(0,boat.position,boat.rotation,water,tick*STEP,true,wave)
    lines.belay!(palm,axis,0,0,0,0)
    start.setScalar(0)
    for(let k=0;k<sides-1;k++){
      p.fromBufferAttribute(position,first+k)
      assert.ok(p.distanceTo(q.fromBufferAttribute(position,mouth+k))<.00001,'open traveller')
      start.add(p)
    }
    start.multiplyScalar(1/(sides-1))
    let run=.238*uv.getX(mouth)
    assert.ok(Math.abs(run-.173*uv.getX(first))<.00001,'payout at guide')
    for(let i=0;i<path.length;i+=3){
      here.fromArray(path,i)
      run+=start.distanceTo(here)
      assert.ok(Math.abs(run-.173*uv.getX(first+(i/3+1)*sides))<.00003,'lay at '+i/3)
      start.copy(here)
    }
  }
  try {
    draw(.15)
    const dry=path.slice(), pin=p.fromArray(path,path.length-3).clone()
    let afloat=0, settled=0
    function check(level:number){
      tick++
      draw(level)
      assert.ok(pin.distanceTo(start)<.00001,'pin moved')
      afloat=settled=0
      for(let i=0;i<path.length;i+=3){
        const rest=dry[i+1]
        if(rest>.80)continue
        const y=path[i+1]
        assert.ok(y>=rest-.005,'below stones at '+i/3)
        if(level>rest+.09){
          assert.ok(Math.abs(y-level)<.085,'off surface at '+i/3+' level '+level)
          afloat++
        }else{
          // A section suspended above the stones can still be rounding
          // the water's edge. Only a grounded ring has a fixed bearing.
          const stone=bed(dry[i],dry[i+2])
          const atRest=Math.abs(y-rest)<.01
          if(rest-stone<=.025 && level<=stone+.015)
            assert.ok(atRest,'off dry paving at '+i/3)
          if(level<rest-.05 && atRest)settled++
        }
      }
    }
    for(let i=0;i<=124;i++)check(.97-.005*i)
    assert.ok(settled>=3 && !afloat)
    for(let i=1;i<=34;i++)check(.35+.005*i)
    assert.ok(afloat>=3 && settled>0,'low bend should lift before the shoulders')
    const calm=path.slice(), stop=lines.guide.y
    draw(.52,x=>.08*MathUtils.smoothstep(x,8,8.5))
    assert.equal(lines.guide.y,stop)
    let raised=0
    for(let i=0;i<path.length;i+=3)if(path[i+1]>calm[i+1]+.04)raised++
    assert.ok(raised>=2 && pin.distanceTo(start)<.00001,'local crest at a stationary guide')
    draw(.52)
    assert.ok(calm.every((v,i)=>Math.abs(path[i]-v)<.00001),'crest left a permanent bend')
    for(let i=1;i<=74;i++)check(.52-.005*i)
    assert.ok(path.every((v,i)=>v===dry[i]),'ebb must restore every original return ring')
  } finally {
    lines.mesh.geometry.dispose()
    lines.mesh.material.dispose()
  }
})
