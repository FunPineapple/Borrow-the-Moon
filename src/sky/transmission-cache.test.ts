import assert from 'node:assert/strict'
import test from 'node:test'
import type {Texture,Vector3} from 'three'
import {makeTransmission,skyNoiseBytes} from './transmission'

// Observe reads without exposing counters or cache state in the game.
function fixture() {
  let taps=0
  const bytes=skyNoiseBytes()
  const read=new Proxy(bytes,{get(data,key){
    ++taps
    return Reflect.get(data,key,data)
  }})
  const map={flipY:true} as Texture
  const meter=makeTransmission(map,read)
  function sample(d:Vector3,tangent=.075,time=0,dusk=0,hit=false){
    const reference=makeTransmission(map,bytes)
    const expected=reference.sample(d,tangent,time,dusk)
    taps=0
    const actual=meter.sample(d,tangent,time,dusk)
    assert.equal(actual,expected)
    assert.equal(meter.centroid.x,reference.centroid.x)
    assert.equal(meter.centroid.y,reference.centroid.y)
    assert.equal(taps===0,hit,'unexpected weather lookup count')
  }
  return {meter,sample}
}

test('repeated ticks restore both moments without retaining caller-owned vectors',()=>{
  const {meter,sample}=fixture()
  const d={x:-.32,y:.14,z:-.94} as Vector3
  sample(d)
  const original=meter.centroid
  original.x=NaN
  original.y=Infinity
  sample({x:d.x,y:d.y,z:d.z} as Vector3,.075,0,0,true)
  assert.ok(meter.centroid===original)
  d.x+=Number.EPSILON
  sample(d)
  d.y-=Number.EPSILON
  sample(d)
  d.z+=Number.EPSILON
  sample(d)
  sample(d,.075+Number.EPSILON)
  sample(d,.075+Number.EPSILON,1/60)
  sample(d,.075+Number.EPSILON,1/60,.1)
  sample(d,.075+Number.EPSILON,1/60,.1,true)
  sample(d,.075,0,0)
})

test('only a disk completely above the lower bank can reuse exposure through dusk',()=>{
  const {sample}=fixture()
  const high={x:.2,y:.51,z:-.84} as Vector3
  sample(high,.115,0,.1)
  sample(high,.115,0,.9,true)
  const low={x:.2,y:.34,z:-.92} as Vector3
  sample(low,.115,0,.1)
  sample(low,.115,0,.9)
  sample(low,.115,0,.9,true)
  const tangent=.1, boundary=.26*Math.sqrt(1+tangent*tangent)+tangent
  const edge={x:0,y:boundary,z:-1} as Vector3
  sample(edge,tangent)
  sample(edge,tangent,0,1)
  edge.y+=.00001
  sample(edge,tangent)
  sample(edge,tangent,0,1,true)
})

test('a meridian crossing and separate skies have independent cache keys',()=>{
  const one=fixture(), two=fixture()
  const d={x:0,y:.11,z:.99} as Vector3
  one.sample(d)
  two.sample(d)
  d.x=-0
  one.sample(d)
  one.sample(d,.075,0,0,true)
  d.x=0
  two.sample(d,.075,0,0,true)
})
