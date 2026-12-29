import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DefaultLoadingManager as manager, LinearFilter, LinearMipmapLinearFilter,
  Mesh, Scene, SRGBColorSpace, type WebGLRenderer,
} from 'three'
import { releaseGPU } from '../releaseGPU'
import { createCheckpoints } from '../story/checkpoints'
import { roomAtlas } from './roomAtlas'

type Atlas=ReturnType<typeof roomAtlas>
class Picture extends EventTarget {
  src=''
  constructor(public naturalWidth:number,public naturalHeight:number){super()}
}
function fallback(atlas:Atlas) {
  assert.ok(atlas.map.value===null && atlas.active.value===0)
}

// Use Three's real image loader and asset transaction, stubbing only the DOM.
function request(low:boolean, check:(atlas:Atlas,image:Picture)=>void) {
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  const {onStart,onLoad}=manager
  let count=0,starts=0,ends=0
  const image=low?new Picture(512,256):new Picture(1024,512)
  Object.defineProperty(globalThis,'document',{configurable:true,value:{
    createElementNS(){count++;return image},
  }})
  manager.onStart=()=>{starts++}
  manager.onLoad=()=>{ends++}
  try {
    const atlas=roomAtlas(low)
    fallback(atlas)
    assert.equal(image.src,'./village/rooms/'+(low?'low':'high')+'.webp')
    assert.equal(starts,1)
    assert.equal(ends,0)
    check(atlas,image)
    assert.equal(ends,1)
    assert.equal(count,1)
    atlas.dispose()
    fallback(atlas)
  } finally {
    Object.assign(manager,{onStart,onLoad})
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else Reflect.deleteProperty(globalThis,'document')
  }
}

test('one room atlas survives context loss before and after delivery on each tier',()=>{
  for(const low of [true,false])request(low,(atlas,image)=>{
    const scene=new Scene()
    scene.add(new Mesh())
    const uniforms={roomMap:atlas.map,roomActive:atlas.active}
    const renderer={properties:{get:()=>({uniforms})},shadowMap:{}} as unknown as WebGLRenderer
    releaseGPU(scene,renderer)
    fallback(atlas)
    image.dispatchEvent(new Event('load'))
    const texture=uniforms.roomMap.value
    assert.ok(texture && texture.image===image && texture.version>0)
    assert.equal(uniforms.roomActive.value,1)
    assert.equal(texture.colorSpace,SRGBColorSpace)
    assert.equal(texture.minFilter,LinearMipmapLinearFilter)
    assert.equal(texture.magFilter,LinearFilter)
    assert.equal(texture.anisotropy,low?1:4)
    assert.ok(texture.generateMipmaps && !texture.flipY && !texture.premultiplyAlpha)
    let releases=0
    texture.addEventListener('dispose',()=>{releases++})
    releaseGPU(scene,renderer)
    assert.equal(releases,1)
    assert.ok(atlas.map.value===texture && texture.image===image && atlas.active.value===1)
    atlas.dispose()
    atlas.dispose()
    assert.equal(releases,2)
  })
})

test('absent DOM, unsupported image, wrong layout and late completion keep the wall',()=>{
  const offline=roomAtlas(false)
  fallback(offline)
  offline.dispose()
  for(const cause of ['error','layout','oversize','mips','disposed'])request(true,(atlas,image)=>{
    if(cause==='layout')image.naturalWidth++
    if(cause==='oversize'){image.naturalWidth=4096;image.naturalHeight=2048}
    if(cause==='mips'){image.naturalWidth=768;image.naturalHeight=384}
    if(cause==='disposed')atlas.dispose()
    image.dispatchEvent(new Event(cause==='error'?'error':'load'))
    fallback(atlas)
  })
})

test('stream rooms once after paint, even through hide, seek and disposal',async()=>{
  const before=new Map<string,PropertyDescriptor|undefined>()
  function stub(key:string,value:unknown) {
    before.set(key,Object.getOwnPropertyDescriptor(globalThis,key))
    Object.defineProperty(globalThis,key,{configurable:true,value})
  }
  const frames=new Map<number,FrameRequestCallback>(), location={search:''}
  let serial=0,created=0,starts=0,near=false
  function paint() {
    const due=[...frames.values()]
    frames.clear()
    for(const frame of due)frame(0)
  }
  const image=new Picture(1024,512)
  const page={hidden:false,createElementNS(){created++;return image}}
  const start=manager.onStart
  const open=(completed=false)=>roomAtlas(false,()=>near,createCheckpoints(location.search,()=>({
    getItem:()=>completed?'true':null, setItem:()=>assert.fail('loading a room cannot complete a crossing'),
  })))
  const marks:string[]=[]
  try {
    stub('window',{performance:{mark:(key:string)=>marks.push(key)}})
    stub('document',page)
    stub('location',location)
    stub('requestAnimationFrame',(cb:FrameRequestCallback)=>{frames.set(++serial,cb);return serial})
    stub('cancelAnimationFrame',(id:number)=>frames.delete(id))
    manager.onStart=()=>{starts++}
    const removed=open()
    removed.render(0)
    paint()
    removed.dispose()
    assert.equal(frames.size,0)
    const atlas=open()
    atlas.render(0);atlas.render(0);paint()
    assert.equal(created,0)
    page.hidden=true
    paint();atlas.render(.1)
    assert.equal(created,0)
    page.hidden=false
    atlas.render(0);paint();paint()
    assert.equal(created,1)
    assert.equal(starts,0)
    assert.equal(marks.length,0)
    near=true
    image.dispatchEvent(new Event('load'))
    assert.ok(atlas.map.value)
    assert.deepEqual(marks,['moon-details'])
    assert.equal(atlas.active.value,0)
    atlas.render(30)
    assert.ok(atlas.active.value>0 && atlas.active.value<.16)
    for(let i=0;i<21;i++)atlas.render(1/60)
    assert.equal(atlas.active.value,1)
    atlas.dispose()
    near=false
    const ready=open()
    ready.render(0);paint();paint()
    image.dispatchEvent(new Event('load'))
    assert.equal(ready.active.value,1)
    ready.dispose()
    // A locked bookmark or the shorter classic crossing still starts at sea.
    for(const search of ['?chapter=return','?classic&chapter=bell','?chapter=invalid']) {
      location.search=search
      const locked=open(search!=='?chapter=return')
      locked.render(0)
      assert.equal(frames.size,1)
      assert.equal(created,2)
      locked.dispose()
      assert.equal(frames.size,0)
    }
    for(const search of ['?chapter=return','?quality=capture','?manual']) {
      location.search=search
      const direct=open(search==='?chapter=return')
      image.dispatchEvent(new Event('load'))
      assert.equal(direct.active.value,1)
      direct.dispose()
    }
    assert.equal(starts,3)
    assert.equal(created,5)
    assert.equal(marks.length,5)
    location.search=''
    for(const cause of ['error','size','disposed']) {
      const failed=open()
      failed.render(0);paint();paint()
      if(cause==='size')image.naturalWidth++
      if(cause==='disposed')failed.dispose()
      image.dispatchEvent(new Event(cause==='error'?'error':'load'))
      image.naturalWidth=1024
      fallback(failed)
      failed.dispose()
    }
    assert.deepEqual(marks,Array(7).fill('moon-details'))
    // Decoding a distant plate leaves time for input and cannot hold up
    // a chapter jump, even if an in-flight decode has not finished.
    let unblock=()=>{}
    Object.assign(image,{decode:()=>new Promise<void>(resolve=>{unblock=resolve})})
    for(const event of ['complete','held','seek','disposed']){
      near=false
      const late=open()
      late.render(0);paint();paint()
      image.dispatchEvent(new Event('load'))
      fallback(late)
      if(event==='complete'){unblock();await Promise.resolve()}
      if(event==='seek')near=true
      if(event==='disposed')late.dispose()
      late.render(1/60)
      if(event==='seek')assert.equal(late.active.value,.05)
      else fallback(late)
      for(let i=1;i<6;i++){
        late.render(1/60)
        if(event==='held' && i<5)fallback(late)
        if(event==='complete')assert.equal(late.active.value,1)
      }
      if(event==='held')assert.equal(late.active.value,1)
      late.dispose()
      unblock()
      await Promise.resolve()
      fallback(late)
    }
    assert.equal(marks.length,10)
    assert.equal(frames.size,0)
  } finally {
    manager.onStart=start
    for(const [key,descriptor] of before) {
      if(descriptor)Object.defineProperty(globalThis,key,descriptor)
      else Reflect.deleteProperty(globalThis,key)
    }
  }
})
