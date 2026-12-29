import assert from 'node:assert/strict'
import test from 'node:test'
import { deferRestore, revealHarbor } from './arrival'

function opening(run: (scene: ReturnType<typeof fixture>) => void) {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const scene = fixture()
  Object.defineProperty(globalThis, 'document', { configurable: true, value: scene.document })
  try { run(scene) }
  finally {
    if (prior) Object.defineProperty(globalThis, 'document', prior)
    else Reflect.deleteProperty(globalThis, 'document')
  }
}

function fixture() {
  const animation = { onfinish: null as null | (() => void), oncancel: null as null | (() => void) }
  const world = { inert: true, focused: false, dataset: {} as DOMStringMap, focus() { this.focused = true } }
  const ui = { inert: true }
  const recovery = { hidden: true }
  const arrival = {
    inert: false, removed: false, animated: false,
    animate() { this.animated = true; return animation },
    contains(active: string) { return active === 'late-link' },
    remove() { this.removed = true },
  }
  const nodes = { world, ui, recovery, arrival }
  const document = { hidden: false, activeElement: '', getElementById(id: keyof typeof nodes) {
    return id === 'arrival' && arrival.removed ? null : nodes[id]
  } }
  return { ...nodes, document, animation }
}

test('the first frame accepts input before the dissolve ends', () => {
  for (const end of ['onfinish', 'oncancel'] as const) opening(({ arrival, ui, world, animation }) => {
    revealHarbor(false)
    assert.ok(!world.inert && !ui.inert && !world.focused)
    assert.equal(world.dataset.tabFocus, undefined)
    assert.ok(arrival.inert && arrival.animated && !arrival.removed)
    assert.equal(deferRestore(), false)
    animation[end]!()
    assert.ok(arrival.removed)
  })
})

test('a still or background launch skips animation and a focused retry passes focus to play', () => {
  for (const hidden of [false, true]) opening(({ document, arrival, world, ui }) => {
    document.hidden = hidden
    document.activeElement = 'late-link'
    revealHarbor(!hidden)
    assert.ok(arrival.removed && !arrival.animated)
    assert.ok(!world.inert && !ui.inert && world.focused)
    assert.equal(world.dataset.tabFocus, '1')
  })
})

test('a preflight restoration waits for the first playable frame', () => {
  opening(({ world, ui }) => {
    assert.ok(deferRestore())
    assert.ok(world.inert && ui.inert && !world.focused)
    revealHarbor(true)
    assert.ok(!world.inert && !ui.inert && world.focused)
    assert.equal(deferRestore(), false)
  })
  opening(({ recovery, world, ui }) => {
    recovery.hidden = false
    revealHarbor(false)
    assert.ok(world.inert && ui.inert && !world.focused)
  })
})
