import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { BufferAttribute, Vector3 } from 'three'
import { BOATS } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import * as hull from './hulls'
import { landingEye, mooringLines, towPath } from './moorings'
import { Dinghy } from './physics'
import { TOW } from './wear'

test('a dry stationary tow waits for the last wet fibres and a fresh visible path',()=>{
  const palm=new Vector3(),axis=new Vector3(1,0,0)
  for(const low of [false,true]) {
    const story=opening(),origin=BOATS[2],end=landingEye()
    const boat=new Dinghy(origin,2,hull,end,createSim(),hull.sternEye(origin.length))
    const lines=mooringLines([boat],()=>-2,low)
    const {position,normal,uv,stock}=lines.mesh.geometry.attributes
    const tail=low?51*10:71*13,limit=tail+(low?31*10:41*13),picks=towPath(lines.mesh)
    boat.rotation.identity()
    function soak(metres:number,water:number,t:number,reset=false) {
      boat.position.copy(end).sub(boat.eye)
      boat.position.y+=.202
      boat.position.x-=metres
      story.haul=story.hauled=(6-metres)/6
      lines.soak(story,water,t,reset)
    }
    function draw(t:number,expected:'all'|'stock'|'none',water=.1) {
      lines.update(0,boat.position,boat.rotation,water,t)
      lines.belay!(palm,axis,0,0,0,0)
      for(const attr of [position,normal,uv,stock]){
        assert.ok(attr instanceof BufferAttribute)
        const write=expected==='all'||(expected==='stock'&&attr===stock)
        assert.equal(attr.updateRanges.length,Number(write),'pending at '+t)
        if(expected==='stock' && attr===stock)assert.ok(attr.updateRanges[0].start>=tail*2)
        attr.onUploadCallback()
      }
    }
    function wet(first:number,last:number) {
      for(let i=first;i<last;i++)if(stock.getX(i)<TOW)return true
      return false
    }
    try {
      for(const order of [[1.35,5.7],[5.7,1.35]]) {
        // Two separate dips. The second one is fully saturated at time 3.
        for(const [i,m] of order.entries()) {
          soak(m,.48,2*i,i===0)
          soak(m,.48,2*i+1)
        }
        soak(5.7,.1,4)
        draw(4,'all')
        assert.ok(wet(0,tail) && wet(tail,limit))
        soak(5.7,.1,26.9)
        draw(26.9,'all')
        const active=order[1]===1.35?'all':'stock'
        soak(5.7,.1,26.99)
        draw(26.99,active)
        assert.equal(wet(0,tail),order[1]===1.35)
        assert.equal(wet(tail,limit),order[1]===5.7)
        soak(5.7,.1,27)
        draw(27,active)
        assert.ok(!wet(0,limit))
        soak(5.7,.1,28)
        draw(28,'none')
        // A short dip during a missed draw can put water back in the main
        // span even when its next visible shape has not changed.
        soak(1.35,.48,29)
        soak(1.35,.48,30)
        soak(5.7,.1,31)
        draw(31,'all')
        assert.ok(wet(0,tail))
        soak(5.7,.1,54)
        draw(54,'all')
        assert.ok(!wet(0,limit))
        draw(55,'none')
        const stern=picks[0].clone()
        const displaced=boat.position.clone().addScalar(.04)
        lines.update(0,displaced,boat.rotation,.1,56,false)
        assert.ok(!picks[0].equals(stern))
        draw(57,'all')
        assert.ok(picks[0].equals(stern))
        draw(58,'none')
        draw(59,'all',1.1)
        draw(60,'all')
        draw(61,'none')
      }
    } finally {
      lines.mesh.geometry.dispose()
      lines.mesh.material.dispose()
    }
  }
})
