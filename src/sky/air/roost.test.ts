import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { BufferAttribute, PerspectiveCamera } from 'three'
import type { Context } from '../../api'
import { quayRoost } from './roost'

function landing(){
  const camera=new PerspectiveCamera(44,16/9,.075,650)
  camera.position.set(21.5,4.8,-53)
  camera.updateMatrixWorld()
  const story={bell:1,bellStruck:false},sim={tick:0},controls={reduced:false}
  const pair=quayRoost({camera,story,sim,controls,quality:'high'} as Context)
  const position=pair.object.geometry.attributes.position as BufferAttribute
  const rest=position.array.slice()
  const seated=(i:number)=>rest[i]===position.array[i]
  const tick=(n:number)=>{
    sim.tick=n
    pair.update()
    pair.render()
  }
  return {pair,position,story,controls,tick,seated}
}

test('the gulls wait for clapper contact, then leave the coping in succession',()=>{
  const {pair,position,story,tick,seated}=landing()
  try{
    const baseline=position.version
    for(let i=0;i<80;i++)tick(i)
    story.bellStruck=true
    tick(80)
    tick(86)
    assert.equal(position.version,baseline)
    tick(96)
    const half=position.array.length/2
    const onStone=(start:number)=>position.array.slice(start,start+half).every((_,i)=>seated(i+start))
    assert.ok(!onStone(0)&&onStone(half))
    tick(109)
    assert.ok(!onStone(0)&&!onStone(half))
    const airborne=position.version
    pair.render()
    assert.equal(position.version,airborne)
    tick(380)
    assert.ok(!pair.object.visible)
    assert.equal(position.version,airborne)
    story.bellStruck=false
    pair.reset()
    assert.ok(pair.object.visible&&onStone(0)&&onStone(half))
  }finally{pair.dispose()}
})

test('reduced motion hides the roost and consumes the strike without replay',()=>{
  const {pair,position,story,controls,tick}=landing()
  try{
    const baseline=position.version
    controls.reduced=true
    tick(1)
    assert.ok(!pair.object.visible)
    story.bellStruck=true
    tick(2)
    controls.reduced=false
    tick(30)
    assert.ok(!pair.object.visible)
    assert.equal(position.version,baseline)
    story.bellStruck=false
    pair.reset()
    assert.ok(pair.object.visible)
  }finally{pair.dispose()}
})
