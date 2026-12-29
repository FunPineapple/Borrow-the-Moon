import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DepthTexture, PerspectiveCamera, type WebGLRenderer, type WebGLRenderTarget,
} from 'three'
import { makeOcclusion } from './index'

function fixture() {
  const canvas = new EventTarget()
  const state = { bound: null as WebGLRenderTarget | null, drew: false }
  const renderer = {
    domElement: canvas,
    setRenderTarget(target: WebGLRenderTarget | null) { state.bound = target },
    render() {
      assert.ok(state.bound, 'contact drew to the display')
      state.drew = true
    },
  } as unknown as WebGLRenderer
  const contact = makeOcclusion(renderer, new PerspectiveCamera(44, 1, .075, 650))
  const { shelterMap, shelterDepth, shelterStrength } = contact.uniforms
  function draw(depth: DepthTexture) {
    const { width, height } = depth.image
    state.drew = false
    contact.render(width, height, depth)
    const target = shelterMap.value?.renderTarget
    assert.ok(target && state.drew && !state.bound, 'missing contact output or display restore')
    assert.ok(target.width === width && target.height === height, 'contact size')
    assert.ok(shelterDepth.value === depth && shelterStrength.value > 0, 'stale depth')
    return target
  }
  function withoutDepth() {
    state.drew = false
    contact.render(641, 359, null)
    assert.ok(!state.drew && !state.bound && shelterStrength.value === 0, 'missing depth')
  }
  function released() {
    assert.ok(!shelterMap.value && !shelterDepth.value && shelterStrength.value === 0, 'stale bindings')
  }
  return { canvas, contact, draw, withoutDepth, released }
}

test('Contact follows the view depth through missing frames and odd-sized rotation', () => {
  const { contact, draw, withoutDepth, released } = fixture()
  const wide = new DepthTexture(641, 359), tall = new DepthTexture(359, 641)
  try {
    withoutDepth()
    released()
    const first = draw(wide)
    let resized = false
    first.addEventListener('dispose', () => { resized = true })
    withoutDepth()
    draw(wide)
    assert.ok(!resized, 'reallocated at the same size')
    draw(tall)
    assert.ok(resized, 'old size retained after rotation')
  } finally {
    contact.dispose()
    wide.dispose()
    tall.dispose()
  }
  released()
})

test('Loss and final disposal release contact targets without taking ownership of the scene depth', () => {
  const { canvas, contact, draw, withoutDepth, released } = fixture()
  const before = new DepthTexture(509, 283), after = new DepthTexture(509, 283)
  let lost = false, disposed = false, freedDepth = false
  before.addEventListener('dispose', () => { freedDepth = true })
  after.addEventListener('dispose', () => { freedDepth = true })
  draw(before).addEventListener('dispose', () => { lost = true })
  canvas.dispatchEvent(new Event('webglcontextlost'))
  assert.ok(lost, 'contact target survived context loss')
  released()
  withoutDepth()
  draw(after).addEventListener('dispose', () => { disposed = true })
  contact.dispose()
  assert.ok(disposed && !freedDepth, 'incorrect buffer ownership')
  released()
  disposed = false
  canvas.dispatchEvent(new Event('webglcontextlost'))
  assert.ok(!disposed, 'stale loss listener')
  before.dispose()
  after.dispose()
})
