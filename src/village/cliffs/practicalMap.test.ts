import assert from 'node:assert/strict'
import test from 'node:test'
import {mapVersion,atlasRows,recoverDepth} from './practicalMap'

test('lamp depth predictor reconstructs both bytes without crossing a subarray boundary',()=>{
  const side=3, width=side*6, height=side*atlasRows
  const storage=new Uint8Array(8+width*height*2+2).fill(91)
  const bytes=storage.subarray(1,-1)
  const words=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  words.setUint32(0,mapVersion,true)
  words.setUint32(4,side,true)
  const depth=(x:number,y:number)=>x<0||y<0?0:((x*59791+y*3113)^(x*y*4733))&65535
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
    const slope=depth(x,y)-depth(x-1,y)-depth(x,y-1)+depth(x-1,y-1)
    words.setUint16(8+2*(x+width*y),slope,true)
  }
  const decoded=recoverDepth(bytes,side)
  assert.ok(decoded.buffer===bytes.buffer&&decoded.byteOffset===9&&decoded.length===2*width*height)
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=2*(x+width*y)
    assert.equal(decoded[i]+256*decoded[i+1],depth(x,y))
  }
  assert.equal(storage[0],91)
  assert.equal(storage.at(-1),91)
  assert.throws(()=>recoverDepth(bytes,side+1),/Invalid quay/)
  assert.throws(()=>recoverDepth(bytes.subarray(0,-1),side),/Invalid quay/)
  bytes[0]^=1
  assert.throws(()=>recoverDepth(bytes,side),/Invalid quay/)
})
