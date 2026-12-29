import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync, gzipSync } from 'node:zlib'
import {
  CubeUVReflectionMapping, DataTexture, DefaultLoadingManager as manager,
  EquirectangularReflectionMapping, HalfFloatType, LinearFilter,
  LinearSRGBColorSpace, RGBAFormat, Scene,
} from 'three'
import { duskBounce } from './bounce'
import { duskWords, prepareDusk } from './prefilter'

const atlas=readFileSync(new URL('../../public/sky/dusk.bin',import.meta.url))
const raw=gunzipSync(atlas)
const url='sky/dusk.bin'
const send=(data:Uint8Array=atlas)=>new Response(new Uint8Array(data))
const sha=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex')
type Pending=NonNullable<ReturnType<typeof prepareDusk>>

function fallback(scene:Scene) {
  const map=scene.environment
  assert.ok(map instanceof DataTexture)
  assert.equal(map.mapping,EquirectangularReflectionMapping)
  assert.ok(map.image.data instanceof Uint8Array)
  assert.equal(sha(map.image.data),'db857e4e23f5b200cffc4789828ff4d5c1be39e8e06af72ddc00ca8fd66de0ac')
}

// Track the real asset transaction while controlling just this request.
async function trial(reply:()=>Response|Promise<Response>,
                     check:(scene:Scene,task:Pending,done:Promise<void>,signal:AbortSignal)=>Promise<void>) {
  const original=globalThis.fetch, start=manager.itemStart, end=manager.itemEnd
  let starts=0, ends=0, calls=0, signal:AbortSignal|undefined
  let finish!:()=>void
  const done=new Promise<void>(resolve=>{finish=resolve})
  const scene=new Scene()
  manager.itemStart=id=>{starts++;start.call(manager,id)}
  manager.itemEnd=id=>{ends++;end.call(manager,id);finish()}
  globalThis.fetch=async(input,init)=>{
    calls++
    assert.equal(String(input),url)
    signal=init?.signal??undefined
    return reply()
  }
  try {
    const task=prepareDusk(scene,url)
    assert.ok(task && signal)
    assert.equal(starts,1)
    assert.equal(calls,1)
    await check(scene,task,done,signal)
    assert.equal(ends,1)
  } finally {
    globalThis.fetch=original
    manager.itemStart=start
    manager.itemEnd=end
    scene.environment?.dispose()
  }
}

test('dusk filter matches its procedural input and all little-endian half words',()=>{
  const source=duskBounce()
  try {
    assert.ok(source.image.data instanceof Uint8Array)
    assert.equal(sha(source.image.data),'db857e4e23f5b200cffc4789828ff4d5c1be39e8e06af72ddc00ca8fd66de0ac')
  } finally {source.dispose()}
  assert.equal(raw.length,336*128*8)
  const canonical=new DataView(raw.buffer,raw.byteOffset,raw.length)
  for(const little of [undefined,false]){
    const words=duskWords(new Uint8Array(raw).buffer,little)
    for(let i=0;i<words.length;i++)if(words[i]!==canonical.getUint16(2*i,true))assert.fail('word '+i)
  }
})

test('preflight already has the final layout and context loss retains the data',async()=>{
  await trial(()=>send(),async(scene,task,done,signal)=>{
    const map=scene.environment
    assert.ok(map instanceof DataTexture)
    assert.equal(map.mapping,CubeUVReflectionMapping)
    assert.equal(map.colorSpace,LinearSRGBColorSpace)
    assert.equal(map.type,HalfFloatType)
    assert.equal(map.format,RGBAFormat)
    assert.equal(map.minFilter,LinearFilter)
    assert.equal(map.magFilter,LinearFilter)
    assert.ok(!map.generateMipmaps && !map.flipY)
    assert.ok(map.image.width===336 && map.image.height===128)
    assert.equal(map.image.data===null,true)
    assert.equal(map.version,0)
    // releaseGPU disposes the texture during a context loss. The loader
    // must still populate it if the loss happened before asset delivery.
    map.dispose()
    await done
    task.prepare()
    assert.ok(scene.environment===map && !signal.aborted)
    const data=map.image.data
    assert.ok(data instanceof Uint16Array && data.byteLength===raw.length)
    const canonical=new DataView(raw.buffer,raw.byteOffset,raw.length)
    for(let i=0;i<data.length;i++)if(data[i]!==canonical.getUint16(2*i,true))assert.fail('upload '+i)
    assert.equal(map.version,1)
    map.dispose()
    task.prepare()
    assert.ok(scene.environment===map && data===map.image.data)
  })
})

test('a failed, corrupt, truncated, oversized or stale atlas falls back before drawing',async()=>{
  for(const response of [
    ()=>Promise.reject(Error('offline')),
    ()=>new Response(null,{status:404}),
    ()=>new Response(null,{status:204}),
    ()=>send(new Uint8Array([1,2,3])),
    ()=>send(atlas.subarray(0,-26)),
    ()=>send(gzipSync(raw.subarray(0,-2))),
    ()=>send(gzipSync(new Uint8Array(raw.length+2))),
    ()=>send(gzipSync(new Uint8Array(raw.length))),
  ]){
    await trial(response,async(scene,task,done)=>{
      await done
      task.prepare()
      const first=scene.environment
      fallback(scene)
      task.prepare()
      assert.ok(first===scene.environment)
    })
  }
})

test('a late response cannot replace the lit scene or revive a cancelled map',async()=>{
  for(const cancelled of [false,true]){
    let release!:(value:Response)=>void
    await trial(()=>new Promise<Response>(resolve=>{release=resolve}),async(scene,task,done,signal)=>{
      const placeholder=scene.environment
      if(cancelled)task.cancel()
      else task.prepare()
      assert.ok(signal.aborted)
      const first=scene.environment
      release(send())
      await done
      assert.ok(first===scene.environment)
      if(cancelled)assert.ok(first===placeholder && first?.version===0)
      else fallback(scene)
    })
  }
})

test('non-browser scenes and engines without a gzip decoder retain the procedural source',()=>{
  const scene=new Scene()
  assert.ok(!prepareDusk(scene))
  fallback(scene)
  scene.environment?.dispose()
  for(const key of ['DecompressionStream','crypto']){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    assert.ok(old?.configurable)
    try {
      Object.defineProperty(globalThis,key,{value:undefined,configurable:true})
      assert.ok(!prepareDusk(scene,url))
      fallback(scene)
      scene.environment?.dispose()
    } finally {Object.defineProperty(globalThis,key,old)}
  }
})
