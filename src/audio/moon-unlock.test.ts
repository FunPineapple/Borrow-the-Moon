import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { STEP, type Context } from '../api'
import { gestures } from '../interaction/gestures'
import { lunarKeys } from '../interaction/lunarKeys'
import journey from '../journey'
import { createSim } from '../sim'
import sound from './index'

// Exercise the actual gesture and mixer ordering with a manually advanced
// audio clock. Each unlock should start the pressure and Inrush together.
function fixture(t: TestContext, running = false) {
  const pulls: number[] = [], inrush: number[] = [], contacts: number[] = []
  t.after(() => assert.deepEqual(inrush, pulls))
  const param = () => ({value: 0, setTargetAtTime() {}})
  function node() {
    return {
      gain: param(), frequency: param(), Q: param(), pan: param(), playbackRate: param(), delayTime: param(),
      buffer: null as AudioBuffer | null, loop: false, onended: null as (() => void) | null,
      connect(to: AudioNode) { return to }, disconnect() {}, stop() {},
      start(at: number) {
        if (!this.loop) {
          contacts.push(at)
          this.onended?.()
        }
        else if (this.buffer?.numberOfChannels === 2) {
          if (this.buffer.sampleRate === 8000) pulls.push(at)
          if (this.buffer.sampleRate === 24000) inrush.push(at)
        }
      },
    }
  }
  const clock = Object.assign(new EventTarget(), {
    sampleRate: 48000, currentTime: 0, state: running ? 'running' : 'suspended',
    destination: node(), createGain: node, createBufferSource: node, createDelay: node,
    createBiquadFilter: node, createStereoPanner: node,
    createBuffer(numberOfChannels: number, length: number, sampleRate: number) {
      const data = Array.from({length: numberOfChannels}, () => new Float32Array(length))
      return {numberOfChannels, length, sampleRate, duration: length / sampleRate, getChannelData: (i: number) => data[i]}
    },
    async resume() {}, async suspend() {}, async close() {},
  })
  function Device() { return clock }
  const win = Object.assign(new EventTarget(), {AudioContext: Device})
  for (const [key, value] of Object.entries({window: win, document: new EventTarget(), AudioContext: Device})) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, {configurable: true, value})
    t.after(() => old ? void Object.defineProperty(globalThis, key, old) : void Reflect.deleteProperty(globalThis, key))
  }
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: 1280, clientHeight: 720, dataset: {}, style: {},
    getBoundingClientRect: () => ({left: 0, top: 0, width: 1280, height: 720}),
    focus() {}, setPointerCapture() {}, hasPointerCapture: () => true, releasePointerCapture() {},
  })
  const sim = createSim()
  const ctx = {
    sim, canvas, camera: new PerspectiveCamera(44, 1280/720, .075, 650),
    scene: {userData: {}}, moonRadius: 1, moonPosition: new Vector3(0,0,-20),
    keeper: {x: 0, y: 0, z: 0, speed: 0, yaw: 0, stride: 0, raise: 0},
    gatePosition: new Vector3(5.45,1.92,-7), controls: {muted: false},
  } as unknown as Context
  const keys = lunarKeys(ctx)
  const cancel = gestures(ctx, new AbortController().signal, () => {})
  win.addEventListener('blur', cancel)
  const audio = sound(ctx)
  t.after(() => audio.dispose?.())
  function send(type: string, key = '') { win.dispatchEvent(Object.assign(new Event(type), {key})) }
  function touch(type: string, x = 640) {
    if (type === 'down') send('pointerdown')
    canvas.dispatchEvent(Object.assign(new Event('pointer' + type), {
      pointerId: 1, button: 0, pointerType: 'touch', clientX: x, clientY: 360,
    }))
    if (type === 'up') send('touchend')
  }
  function state(value: string) {
    clock.state = value
    clock.dispatchEvent(new Event('statechange'))
  }
  function frames(n = 1, route?: ReturnType<typeof journey>) {
    for (let i = 0; i < n; i++) {
      sim.step(STEP)
      route?.update?.(STEP)
      keys.step(STEP)
      if (clock.state === 'running') clock.currentTime += STEP
      audio.render?.(STEP, 1)
    }
  }
  return {audio, ctx, sim, keys, pulls, contacts, send, touch, state, frames}
}

test('a cold first End survives a slow device without scheduling on the stopped clock', t => {
  const f = fixture(t)
  f.keys.aim(1)
  f.send('keydown', 'End')
  f.frames(18)
  assert.deepEqual(f.pulls, [])
  f.state('running')
  f.frames()
  assert.deepEqual(f.pulls, [0])
})

test('touch release wakes a slow drag or a held endpoint once, including at the pool', t => {
  const f = fixture(t)
  for (const [i, hold] of [0, 51, 300].entries()) {
    if (i) {
      f.ctx.keeper.z = -7
      f.state('interrupted')
    }
    f.touch('down')
    const dx = i % 2 ? -4 : 4
    for (let j = 1; j <= 51; j++) {
      f.touch('move', 640 + j*dx)
      f.frames()
    }
    f.frames(hold)
    f.touch('up', 640 + 51*dx)
    assert.equal(f.sim.moon, 1 - i%2)
    assert.equal(f.pulls.length, i)
    f.state('running')
    f.send('click')
    f.frames()
    assert.equal(f.pulls.length, i + 1)
  }
})

test('a round trip during an 850 ms unlock keeps a single return stroke', t => {
  const f = fixture(t)
  f.touch('down')
  f.touch('move', 940)
  f.frames(51)
  f.touch('up')
  assert.equal(f.sim.moon, 0)
  f.state('running')
  f.frames()
  assert.deepEqual(f.pulls, [0])
})

test('a quick return between paints reaches the moon without advancing footfalls', t => {
  const f = fixture(t, true)
  f.touch('down')
  Object.assign(f.ctx.keeper, {z: -7, speed: 1.5, stride: Math.PI})
  f.touch('move', 780)
  f.touch('move')
  assert.equal(f.sim.moon, 0)
  assert.deepEqual(f.contacts, [])
  assert.deepEqual(f.pulls, [0])
  f.frames()
  assert.ok(f.contacts.length)
  f.touch('up')
  assert.equal(f.pulls.length, 1)
})

test('the first wet step at the pool leaves the next moon pull available', t => {
  const f = fixture(t, true), route = journey(f.ctx)
  f.keys.aim(1)
  f.send('keydown', 'End')
  let wet = false
  for (let i = 0; i < 900; i++) {
    f.frames(1, route)
    const z = f.ctx.keeper.z
    // The splash follows the heel by 18 ms.
    if (z < -5.65 && z > -8.65 && f.contacts.some(at => Math.abs(at - f.sim.time - .018) < .0001)) {
      wet = true
      break
    }
    if (f.ctx.keeper.waiting) f.sim.gateTarget = 1
  }
  assert.ok(wet)
  const heard = f.contacts.length
  assert.equal(f.pulls.length, 1)
  f.touch('down')
  f.touch('up', 340)
  f.frames()
  assert.equal(f.sim.moon, 0)
  assert.equal(f.pulls.length, 2)
  assert.equal(f.contacts.length, heard)
})

test('mute, long stalls, blur and chapter reset discard pending travel', t => {
  const f = fixture(t)
  for (const reason of ['mute', 'pause', 'blur', 'cancel', 'reset']) {
    f.state('suspended')
    f.touch('down')
    f.touch('move', f.sim.moon ? 340 : 940)
    f.frames()
    if (reason === 'pause') {
      f.touch('up', f.sim.moon ? 940 : 340)
      f.frames(90)
    }
    if (reason === 'cancel') f.touch('cancel')
    if (reason === 'blur') f.send('blur')
    if (reason === 'reset') f.audio.reset?.()
    if (reason === 'mute') {
      f.ctx.controls.muted = true
      f.send('keydown', 'm')
      f.frames()
      f.ctx.controls.muted = false
      f.send('keydown', 'm')
    }
    f.state('running')
    f.frames()
    assert.deepEqual(f.pulls, [], reason)
    f.touch('cancel')
  }
  f.state('interrupted')
  f.frames(60)
  f.touch('down')
  f.touch('up', f.sim.moon ? 340 : 940)
  f.state('running')
  f.frames()
  assert.equal(f.pulls.length, 1)
})
