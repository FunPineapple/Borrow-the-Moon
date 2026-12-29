import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { headerSize, readMap, restoreMap, type MapKind } from '../src/mapPacking'
import { packedMaps } from '../tools/packMaps'

const publicDir=fileURLToPath(new URL('../public/',import.meta.url))
const expected=[
  ['sky/lunar','lunar',false],['sky/lunar-low','lunar',true],
  ['village/ambient/high','ambient',false],['village/ambient/low','ambient',true],
] as const
const response=(bytes:Uint8Array)=>new Response(new Uint8Array(bytes))
const flags=globalThis as typeof globalThis & {__PACK_MAPS__?:boolean}

async function requests(run:()=>Promise<void>) {
  const fetch=globalThis.fetch
  const streams=Object.getOwnPropertyDescriptor(globalThis,'DecompressionStream')!
  const define=Object.getOwnPropertyDescriptor(globalThis,'__PACK_MAPS__')
  try {
    flags.__PACK_MAPS__=true
    await run()
  } finally {
    globalThis.fetch=fetch
    Object.defineProperty(globalThis,'DecompressionStream',streams)
    if(define)Object.defineProperty(globalThis,'__PACK_MAPS__',define)
    else delete flags.__PACK_MAPS__
  }
}

test('hosted maps are deterministic, smaller and exact through both decoders',()=>requests(async()=>{
  const first=packedMaps(publicDir), second=packedMaps(publicDir)
  assert.equal(first.length,4)
  for(const [stem,kind,low] of expected) {
    const name=stem+'.pack.bin'
    const bytes=first.find(x=>x.fileName===name)?.source
    const repeat=second.find(x=>x.fileName===name)?.source
    const raw=readFileSync(join(publicDir,stem+'.bin'))
    assert.ok(bytes&&repeat&&Buffer.from(bytes).equals(repeat),'packed bytes '+name)
    assert.ok(bytes.length<raw.length,'size '+name)
    assert.equal(bytes[3],0)
    const inflated=gunzipSync(bytes,{maxOutputLength:raw.length+headerSize})
    assert.ok(raw.equals(restoreMap(inflated,kind,low)),'build round trip '+name)
    const calls:string[]=[]
    globalThis.fetch=async input=>{calls.push(String(input));return response(bytes)}
    const result=await readMap('./nested/'+stem+'.bin',kind,low)
    assert.ok(raw.equals(result),'stream round trip '+name)
    assert.deepEqual(calls,['./nested/'+name])
  }
}))

test('unavailable or malformed packed maps retry the original file once',()=>requests(async()=>{
  const all=packedMaps(publicDir)
  const lunar=all.find(x=>x.fileName==='sky/lunar-low.pack.bin')!.source
  const ambient=all.find(x=>x.fileName==='village/ambient/low.pack.bin')!.source
  const altered=(bytes:Uint8Array,offset:number)=>{
    const data=gunzipSync(bytes,{maxOutputLength:1048576+headerSize})
    data[offset]^=1
    return gzipSync(data)
  }
  async function retry(kind:MapKind,reply:()=>Response) {
    const stem=kind==='lunar'?'sky/lunar-low':'village/ambient/low'
    const raw=readFileSync(join(publicDir,stem+'.bin'))
    const calls:string[]=[]
    globalThis.fetch=async input=>{
      calls.push(String(input))
      return calls.length===1?reply():response(raw)
    }
    const received=await readMap(stem+'.bin',kind,true)
    assert.deepEqual(calls,[stem+'.pack.bin',stem+'.bin'])
    assert.ok(raw.equals(received),'raw fallback '+stem)
  }
  await retry('lunar',()=>new Response(null,{status:404}))
  await retry('lunar',()=>{throw Error('offline')})
  await retry('lunar',()=>response(lunar.subarray(0,-1)))
  await retry('lunar',()=>response(ambient))
  await retry('lunar',()=>response(gzipSync(Buffer.alloc(headerSize+2*288*288+1))))
  for(const offset of [3,4,8,headerSize+30])await retry('lunar',()=>response(altered(lunar,offset)))
  for(const offset of [0,4,12])await retry('ambient',()=>response(altered(ambient,headerSize+offset)))
  globalThis.fetch=async()=>new Response(null,{status:404})
  await assert.rejects(readMap('missing.bin','lunar',true),/Missing map/)
}))

test('dev, offline and browsers without gzip streams request only the original',()=>requests(async()=>{
  const calls:string[]=[]
  globalThis.fetch=async input=>{calls.push(String(input));return response(new Uint8Array(3))}
  delete flags.__PACK_MAPS__
  await readMap('original.bin','ambient',false)
  flags.__PACK_MAPS__=false
  await readMap('data:application/octet-stream;base64,AAAA','ambient',false)
  flags.__PACK_MAPS__=true
  Object.defineProperty(globalThis,'DecompressionStream',{value:undefined,configurable:true})
  await readMap('original.bin','lunar',true)
  assert.deepEqual(calls,['original.bin','data:application/octet-stream;base64,AAAA','original.bin'])
}))

test('aborting an ambient request never starts a raw retry',()=>requests(async()=>{
  const controller=new AbortController()
  const calls:string[]=[]
  globalThis.fetch=async(input,init)=>{
    calls.push(String(input))
    if(init?.signal===controller.signal)controller.abort()
    throw Error('cancelled')
  }
  for(let i=0;i<2;i++) {
    await assert.rejects(readMap('ambient.bin','ambient',true,controller.signal),{name:'AbortError'})
  }
  assert.deepEqual(calls,['ambient.pack.bin'])
}))
