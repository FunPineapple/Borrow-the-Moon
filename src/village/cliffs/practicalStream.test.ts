import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { atlasRows, faceSize, readLampBytes, recoverDepth } from './practicalMap'

test('both streamed lamp maps match all source and texture bytes in place',async()=>{
  for(const low of [true,false]) {
    const side=faceSize(low)
    const name=low?'low':'high'
    const source=readFileSync(new URL('../../../public/village/lamps/'+name+'.bin',import.meta.url))
    const expected=gunzipSync(source)
    const stream=new Response(new Uint8Array(source)).body!.pipeThrough(new DecompressionStream('gzip'))
    const bytes=await readLampBytes(stream,side)
    assert.ok(!stream.locked && expected.equals(bytes))
    const pixels=recoverDepth(bytes,side)
    assert.ok(pixels.buffer===bytes.buffer && pixels.byteOffset===8)
    assert.ok(Buffer.from(recoverDepth(expected,side)).equals(pixels))
  }
})

test('the lamp reader rejects short, oversized and failed streams, including errors after the last pixel',async()=>{
  const side=2, size=8+side*6*side*atlasRows*2
  function chunks(lengths:number[],fail=false) {
    let count=0,cancelled=false
    const stream=new ReadableStream<Uint8Array>({
      pull(controller) {
        if(count<lengths.length)controller.enqueue(new Uint8Array(lengths[count++]).fill(count))
        else if(fail)controller.error(Error('bad trailer'))
        else controller.close()
      },
      cancel(){cancelled=true}
    },{highWaterMark:0})
    return {stream,cancelled:()=>cancelled}
  }
  const split=chunks([1,0,6,2,size-9])
  const bytes=await readLampBytes(split.stream,side)
  assert.deepEqual([...bytes.slice(0,10)],[1,3,3,3,3,3,3,4,4,5])
  assert.ok(!split.stream.locked && !split.cancelled())
  for(const parts of [[size+1],[size,1],[1,size]]) {
    const over=chunks(parts)
    await assert.rejects(readLampBytes(over.stream,side),/Oversized/)
    assert.ok(!over.stream.locked && over.cancelled())
  }
  await assert.rejects(readLampBytes(chunks([size-1]).stream,side),/Truncated/)
  await assert.rejects(readLampBytes(chunks([]).stream,side),/Truncated/)
  await assert.rejects(readLampBytes(chunks([size],true).stream,side),/bad trailer/)
})
