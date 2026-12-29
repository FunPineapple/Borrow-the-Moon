import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DepthTexture, FramebufferTexture, PerspectiveCamera, RedFormat, RGFormat, type WebGLRenderer,
} from 'three'
import { makeOcclusion } from './index'

test('Only the prior native exposure is available after a continuous high-quality draw', () => {
  const canvas = new EventTarget()
  const renderer = {domElement:canvas, setRenderTarget() {}, render() {}} as unknown as WebGLRenderer
  const contact = makeOcclusion(renderer, new PerspectiveCamera(44, 1, .075, 650))
  const { shelterMap, historyMap, historyReady } = contact.uniforms
  const depth = new DepthTexture(641, 359)
  const image = new FramebufferTexture(641, 359)
  function draw(tick: number, ready: boolean, keep=true) {
    const before = shelterMap.value
    contact.render(641, 359, depth, keep ? image : null, tick)
    const current = shelterMap.value
    assert.ok(current && current.format === (keep ? RGFormat : RedFormat), 'target format')
    assert.ok(historyReady.value === ready, 'unexpected frame age')
    if (ready) assert.ok(historyMap.value === before && current !== before, 'history aliases the current draw')
    return current
  }
  try {
    const first = draw(12, false)
    const second = draw(13, true)
    assert.ok(first === draw(14, true), 'failed to reuse the older target')
    draw(18, false)
    draw(0, false)
    draw(1, true)
    draw(1, false)
    draw(1.5, true)
    contact.reset()
    assert.ok(!historyReady.value && !historyMap.value, 'history after clock reset')
    draw(1.75, false)
    draw(2, true)
    const freed = new Set()
    for (const view of [first, second]) view.renderTarget?.addEventListener('dispose', () => freed.add(view))
    draw(2, false, false)
    assert.ok(freed.has(first) && freed.has(second) && !historyMap.value, 'native targets left allocated')
    draw(3, false)
    draw(4, true)
    contact.render(641, 359, null)
    assert.ok(!historyReady.value && !historyMap.value, 'history after failed depth')
    draw(5, false)
    draw(6, true)
    canvas.dispatchEvent(new Event('webglcontextlost'))
    assert.ok(!historyReady.value && !historyMap.value, 'history after loss')
    draw(7, false)
  } finally {
    contact.dispose()
    depth.dispose()
    image.dispose()
  }
})
