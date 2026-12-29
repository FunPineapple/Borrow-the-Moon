import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DepthTexture, LinearFilter, PerspectiveCamera, Scene, Vector3, WebGLRenderTarget,
  type Texture, type Vector2, type WebGLRenderer,
} from 'three'
import type { Context } from './api'
import { fallbackColor } from './fallbackColor'
import { makeFinish } from './finish'

test('Fallback storage stays local to one renderer and releases on the final reader in either order', () => {
  for (const waterFirst of [true, false]) {
    const renderer = {} as WebGLRenderer
    const water = fallbackColor(renderer), finish = fallbackColor(renderer)
    const other = fallbackColor({} as WebGLRenderer)
    const first = water.get(640, 360)
    assert.ok(first === water.get(640, 360) && first === finish.get(640, 360))
    assert.ok(first !== other.get(640, 360))
    assert.equal(first.minFilter, LinearFilter)
    assert.equal(first.magFilter, LinearFilter)
    assert.equal(first.generateMipmaps, false)
    let freed = 0
    first.addEventListener('dispose', () => freed++)
    const resized = water.get(360, 640)
    assert.ok(resized !== first && resized === finish.get(360, 640))
    assert.deepEqual([resized.image.width, resized.image.height, freed], [360, 640, 1])
    resized.addEventListener('dispose', () => freed++)
    const [early, late] = waterFirst ? [water, finish] : [finish, water]
    early.release()
    early.release()
    assert.ok(late.get(360, 640) === resized)
    assert.equal(freed, 1)
    late.release()
    assert.equal(freed, 2)
    other.release()
  }
})

test('The finish copies again after water, survives loss and accepts only a matching depth attachment', () => {
  const canvas = new EventTarget(), camera = new PerspectiveCamera()
  const copies: Texture[] = []
  const renderer = {
    domElement: canvas, render() {}, setRenderTarget() {},
    getDrawingBufferSize: (size: Vector2) => size.set(640, 360),
    copyFramebufferToTexture: (image: Texture) => copies.push(image),
  } as unknown as WebGLRenderer
  const ctx = { camera, renderer, scene:new Scene(), quality:'high',
    keeper:{lantern:new Vector3()}, moonPosition:new Vector3(), sim:{sea:0,tick:0} } as unknown as Context
  const finish = makeFinish(renderer, camera), water = fallbackColor(renderer)
  canvas.addEventListener('webglcontextlost', water.release)
  const first = water.get(640, 360)
  let freed = 0
  first.addEventListener('dispose', () => freed++)
  renderer.copyFramebufferToTexture(first)
  finish.render(ctx, null)
  assert.ok(copies.length === 2 && copies.every(image => image === first))
  canvas.dispatchEvent(new Event('webglcontextlost'))
  assert.equal(freed, 1)

  // Only the finish needs a fallback after restoration.
  const depth = new DepthTexture(640, 360)
  const target = new WebGLRenderTarget(640, 360, { depthTexture: depth })
  finish.render(ctx, null, target.texture)
  const fresh = copies[2]
  assert.ok(fresh !== first && fresh !== target.texture)
  fresh.addEventListener('dispose', () => freed++)
  finish.render(ctx, depth, target.texture)
  assert.ok(copies[3] === target.texture)
  assert.equal(freed, 2)
  finish.dispose()
  target.dispose()
  // A standalone water pass has no dependency on the finish.
  const alone = water.get(640, 360)
  alone.addEventListener('dispose', () => freed++)
  water.release()
  assert.equal(freed, 3)
})
