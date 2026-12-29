import assert from 'node:assert/strict'
import test from 'node:test'
import type { Context } from '../api'
import sound from './index'

test('the first press reaches sound before a station grab but Mute waits for the button click', t => {
  // Drive the registered listeners directly. Count device requests only.
  let attempts = 0
  class Device {
    constructor() { attempts++; throw Error('Unavailable test device') }
  }
  class Hit {
    constructor(readonly mute: boolean, readonly button?: Hit) {}
    closest(selector: string) {
      return this.mute && selector === '#ui .guide nav button[data-do=mute]' ? this.button ?? this : null
    }
  }
  const listeners = new Map<string, (event: object) => void>()
  function install(key: string, value: unknown) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, {configurable: true, value})
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const capture: string[] = []
  install('window', {AudioContext: Device, addEventListener(type: string, listener: (event: object) => void,
    options: AddEventListenerOptions) {
    if (options.capture) capture.push(type)
    listeners.set(type, listener)
  }})
  install('document', new EventTarget())
  install('AudioContext', Device)
  install('Element', Hit)
  const controls = {muted: false}
  const audio = sound({controls, sim: {moon: 0}, canvas: new EventTarget()} as unknown as Context)
  t.after(() => audio.dispose?.())
  // Station grabs stop pointerdown. Key and click must follow the mute controls.
  assert.deepEqual(capture, ['pointerdown'])
  const button = new Hit(true), icon = new Hit(true, button), outside = new Hit(false)
  function check(type: string, requests: boolean, props: object = {}) {
    const before = attempts
    listeners.get(type)!({type, isTrusted: true, target: icon, pointerType: 'mouse',
      isPrimary: true, button: 0, buttons: 1, ...props})
    assert.equal(attempts - before, Number(requests), type + ' ' + JSON.stringify(props))
  }
  check('pointerdown', false, {target: button})
  controls.muted = true
  check('click', false)
  check('pointerdown', false)
  controls.muted = false
  check('click', true)
  check('pointerdown', false)
  check('click', true, {target: outside})
  check('pointerdown', false, {pointerType: 'touch'})
  check('pointerdown', false, {pointerType: 'pen'})
  check('touchend', false)
  check('pointerdown', true, {pointerType: 'touch', target: outside})
  check('pointerdown', true, {pointerType: 'pen', target: outside})
  check('touchend', true, {target: outside})
  for (const props of [{target: outside}, {isPrimary: false},
    {button: 2}, {buttons: 3}, {shiftKey: true}, {altKey: true}, {metaKey: true}, {ctrlKey: true},
    {defaultPrevented: true}, {isTrusted: false}]) check('pointerdown', true, props)
  for (const key of ['Tab', 'Shift']) check('keydown', false, {key, target: outside})
  for (const key of ['Enter', ' ']) {
    check('keydown', false, {key, target: button})
    check('keydown', true, {key, target: outside})
  }
  for (const key of ['?', '/', 'ArrowUp']) check('keydown', true, {key})
  controls.muted = true
  check('keydown', false, {key: 'm'})
  controls.muted = false
  check('keydown', true, {key: 'm'})
  Reflect.deleteProperty(globalThis, 'Element')
  check('pointerdown', true)
})
