import assert from 'node:assert/strict'
import test from 'node:test'
import {
  InstancedMesh, Mesh, MeshBasicMaterial, MeshDepthMaterial, OrthographicCamera,
  PerspectiveCamera, PlaneGeometry, Scene, type WebGLRenderer,
} from 'three'
import { displayFor, omitEmptyDraws, resizeRenderer } from './renderer'

test('Startup uses reported limits and tablet evidence, keeping landscape phones on the light scene', () => {
  assert.equal(displayFor(false,1080,8,8).quality,'high')
  assert.equal(displayFor(false,768,4).quality,'high')
  assert.equal(displayFor(false,1080,8,2).quality,'low')
  assert.equal(displayFor(false,1080,2,8).quality,'low')
  assert.equal(displayFor(false,1080,8,8,true).quality,'low')
  assert.equal(displayFor(true,390,12,8).quality,'low')
  assert.equal(displayFor(true,820,8).quality,'low')
  assert.equal(displayFor(true,820,8,4).quality,'low')
  assert.equal(displayFor(true,820,8,8).quality,'high')
  assert.equal(displayFor(true,820,8,8,true).quality,'low')
})

test('Capped DPR still scales down, with a legible floor, unchanged CSS dimensions and safe texture edges', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis,'window')
  const view = {devicePixelRatio:3}
  Object.defineProperty(globalThis,'window',{configurable:true,value:view})
  t.after(() => {
    if (original) Object.defineProperty(globalThis,'window',original)
    else Reflect.deleteProperty(globalThis,'window')
  })
  let size = [0,0,0]
  const renderer = {
    capabilities:{maxTextureSize:8192},
    setDrawingBufferSize(w:number,h:number,dpr:number){ size = [w,h,dpr] },
  } as unknown as WebGLRenderer
  for (const [w,h] of [[390,844],[844,390]]) {
    for (const factor of [1,.84,.7]) {
      resizeRenderer(renderer,w,h,'low',factor===1 ? null : {factor})
      assert.deepEqual(size.slice(0,2),[w,h])
      assert.ok(Math.abs(w*h*size[2]**2-1280*800*factor**2)<1)
    }
  }
  view.devicePixelRatio = 1
  resizeRenderer(renderer,320,568,'low',{factor:.7})
  assert.equal(size[2],1)
  resizeRenderer(renderer,900,560,'high',{factor:.7})
  assert.ok(Math.abs(900*560*size[2]**2-400_000)<1)
  resizeRenderer(renderer,5000,300,'high',{factor:2,maxPixels:3840*2160})
  assert.equal(size[2],8192/5000)
  resizeRenderer(renderer,1920,1080,'capture')
  assert.equal(size[2],1)
})

test('Empty passes do not submit, subsequent eye and shadow passes keep their own draw inputs', () => {
  const shape = new PlaneGeometry(), paint = new MeshBasicMaterial(), depth = new MeshDepthMaterial()
  const wall = new Mesh(shape, paint), stones = new InstancedMesh(shape, paint, 4)
  const scene = new Scene(), eye = new PerspectiveCamera(), light = new OrthographicCamera()
  const group = { start: 0, count: 3, materialIndex: 0 }
  let calls = 0
  const renderer = { renderBufferDirect(c, s, g, m, o, pass) {
    assert.ok(this === renderer && g === shape)
    if (calls === 0) assert.ok(c === eye && s === scene && m === paint && o === stones && pass === group)
    else assert.ok(c === light && !s && m === depth && o === wall && pass === null)
    calls++
  }} as WebGLRenderer
  omitEmptyDraws(renderer)
  shape.setDrawRange(0, 0)
  renderer.renderBufferDirect(light, null!, shape, depth, wall, null)
  renderer.renderBufferDirect(eye, scene, shape, paint, stones, group)
  shape.setDrawRange(0, Infinity)
  stones.count = 0
  renderer.renderBufferDirect(eye, scene, shape, paint, stones, group)
  assert.equal(calls, 0)
  stones.count = 3
  renderer.renderBufferDirect(eye, scene, shape, paint, stones, group)
  shape.setDrawRange(3, 3)
  renderer.renderBufferDirect(light, null!, shape, depth, wall, null)
  assert.equal(calls, 2)
})
