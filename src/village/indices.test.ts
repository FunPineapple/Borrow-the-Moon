import assert from 'node:assert/strict'
import test from 'node:test'
import type { Mesh } from 'three'
import { Batch, type Point } from './batch'

test('wall index growth preserves fans and reserves the primitive restart value',()=>{
  const corners:[Point,Point,Point,Point]=[[0,0,0],[1,0,0],[1,1,0],[0,1,0]]
  const quad=[0,1,2,0,2,3]
  for(const vertices of [65535,65536]){
    const b=new Batch(true)
    for(let i=0;i<16383;i++)b.quad(...corners,0x778090,'schist')
    if(vertices===65535)b.tri(corners[0],corners[1],corners[2],0x778090,'schist')
    else b.quad(...corners,0x778090,'schist')
    const model=b.finish()
    try{
      const mesh=model.group.getObjectByName('Headland · schist') as Mesh
      const data=mesh.geometry.index!.array
      assert.equal(mesh.geometry.attributes.position.count,vertices)
      assert.equal(data.length,vertices===65535?98301:98304)
      assert.equal(data.buffer.byteLength,data.byteLength)
      assert.ok(vertices===65535 ? data instanceof Uint16Array : data instanceof Uint32Array)
      for(let k=0;k<data.length;k++)assert.equal(data[k],4*Math.floor(k/6)+quad[k%6])
    } finally {
      model.dispose()
    }
  }
})
