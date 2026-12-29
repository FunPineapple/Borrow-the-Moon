import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, type Mesh } from 'three'
import { Batch, type Point } from './batch'

for(const layer of ['stone','roof','schist','joinery','lime'] as const) {
  test(layer+' keeps panel gains and UV precision through stream growth',()=>{
    const batch=new Batch(true)
    const paint=new Color(1,.53,.27)
    const grey=(paint.r+paint.g+paint.b)/3
    const mineral=layer==='lime'||layer==='stone'
    const pigment=paint.toArray().map(x=>mineral?x*.68+grey*.32:x)
    const scale=mineral?[.72,.79,.92]:[1,1,1]
    const repeat={stone:.268,roof:.27,schist:.16,joinery:.24,lime:.24}[layer]
    // 129 quads exceed the initial 1024 components in both streams.
    const count=129, rgb=new Uint8Array(count*12), uv=new Int16Array(count*8)
    for(let i=0;i<count;i++){
      // Each pair straddles a rounding boundary lost in Float32. The
      // other edge wraps past the signed coordinate range in both directions.
      const d=i%2 ? 1e-11 : -1e-11
      const x=(128.5+d)*32/32767/repeat, far=i%2 ? 209 : -209
      const points:[Point,Point,Point,Point]=[[x,4,0],[far,4,0],[far,-.5,0],[x,-.5,0]]
      const gain=[(.25+d)/(pigment[0]*scale[0]),-.1,6,.713]
      batch.panel(...points,paint,gain,layer)
      for(let j=0;j<4;j++){
        const vertex=i*4+j, [u,v]=points[j]
        const shadow=Math.min(1,Math.max(.32,.52+v*.17))
        for(let k=0;k<3;k++){
          const value=pigment[k]*shadow*scale[k]*gain[j]
          rgb[vertex*3+k]=Math.round(Math.sqrt(Math.max(0,Math.min(1,value)))*255)
        }
        uv[vertex*2]=Math.round(u*repeat*32767/32)
        uv[vertex*2+1]=Math.round(v*repeat*32767/32)
      }
    }
    const model=batch.finish()
    try{
      const mesh=model.group.getObjectByName('Headland · '+layer) as Mesh
      for(const [name,expected] of [['color',rgb],['uv',uv]] as const){
        const attr=mesh.geometry.getAttribute(name)
        assert.ok(attr.normalized && attr.array.constructor===expected.constructor)
        assert.equal(attr.count,count*4)
        assert.equal(attr.array.buffer.byteLength,expected.byteLength)
        for(let k=0;k<expected.length;k++)assert.equal(attr.array[k],expected[k],name+' component '+k)
      }
    } finally {
      model.dispose()
    }
  })
}

test('roof courses retain their atlas offset, height shade and corner gains',()=>{
  for(const low of [true,false]){
    const batch=new Batch(low), gains=[.23,.51,.94,1.36]
    batch.course([0,2,0],[0,1,1],[1,1,1],[1,2,0],0xffffff,7,28,27,9,gains)
    const model=batch.finish()
    try{
      const mesh=model.group.getObjectByName('Headland · roof') as Mesh
      const {color,uv}=mesh.geometry.attributes
      for(let i=0;i<4;i++){
        const foot=i===1||i===2
        const value=(.52+(foot?1:2)*.17)*gains[i]
        assert.equal(color.array[3*i],Math.round(Math.sqrt(Math.min(1,value))*255))
        assert.equal(uv.array[2*i],Math.round(((low?26:22)+(i<2 ? .5 : 2))*32767/32))
        assert.equal(uv.array[2*i+1],Math.round((foot ? .5 : 1.5)*32767/32))
      }
    } finally {
      model.dispose()
    }
  }
})
