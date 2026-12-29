import test from 'node:test'
import assert from 'node:assert/strict'
import { waterVoice } from './waterVoice'

function fixture() {
  function param(value: number) {
    return { value, setTargetAtTime(target: number) {
      assert.ok(Number.isFinite(target))
      this.value = target
    } }
  }
  let reads = 0, buffers = 0
  let take: Float32Array | undefined
  const link = {connect(dest: AudioNode) { return dest }, disconnect() {}}
  const starts: { at: number, offset: number, buffer: AudioBuffer }[] = []
  const stops: number[] = []
  const controls: ReturnType<typeof param>[] = []
  const ac = {
    currentTime: 0,
    createBuffer(channels: number, n: number, sampleRate: number) {
      assert.equal(channels, 1)
      const data = new Float32Array(n)
      buffers++
      return {sampleRate, duration: n/sampleRate, getChannelData: () => data}
    },
    createBufferSource() {
      return {...link, buffer: null as AudioBuffer | null, playbackRate: param(1), loop: false,
        start(at: number, offset: number) {
          assert.ok(this.loop && this.buffer && offset >= 0 && offset < this.buffer.duration)
          starts.push({at, offset, buffer: this.buffer})
        },
        stop(at: number) { stops.push(at) },
      }
    },
    createGain() {
      const gain = param(1)
      controls.push(gain)
      return {...link, gain}
    },
    createStereoPanner() { return {...link, pan: param(0)} },
    createBiquadFilter() { return {...link, Q: param(1), frequency: param(350)} },
  }
  const ctx = ac as unknown as BaseAudioContext
  const noise = ctx.createBuffer(1, 96000, 48000)
  const voice = waterVoice(ctx, link as unknown as AudioNode, noise, 'seaGate', 3.76, .077, .92, key => {
    assert.equal(key,'seaGate')
    reads++
    return take
  })
  function step(t: number, level = .2) {
    ac.currentTime = t
    voice.set(t, level, .2, 4500, 280, .95)
  }
  return {starts, stops, noise, controls, voice, step, deliver(pcm: Float32Array) { take = pcm },
    stats() { return {reads,buffers} }}
}

test('a delayed take replaces a moving fallback once, through a short overlap', () => {
  const p = fixture()
  p.step(0)
  assert.equal(p.starts.length, 1)
  assert.equal(p.starts[0].buffer, p.noise)
  assert.ok(p.controls[0].value > 0)
  const take = new Float32Array(48000).fill(.125)
  p.deliver(take)
  p.step(.033)
  assert.equal(p.starts.length, 1)
  p.step(.067)
  assert.equal(p.starts.length, 2)
  assert.equal(p.controls[0].value, 0)
  assert.ok(p.stops[0] > .1 && p.stops[0] < 1.5)
  assert.equal(p.controls[1].value, .2)
  take.fill(0)
  assert.equal(p.starts[1].buffer.getChannelData(0)[0], .125)
  for (let i = 1; i <= 2400; i++) p.step(i / 10)
  assert.equal(p.starts.length, 2)
  assert.deepEqual(p.stats(), {reads:2,buffers:2})
})

test('mute during a handoff stops both signals and restart reuses the take', () => {
  const p = fixture()
  p.step(0)
  p.deliver(new Float32Array(48000))
  p.step(.1)
  p.voice.interrupt()
  assert.ok(p.controls.every(c => c.value === 0))
  assert.ok(p.stops.slice(-2).every(t => t < .13))
  p.step(1)
  assert.equal(p.starts.length, 3)
  assert.equal(p.starts[1].buffer, p.starts[2].buffer)
  assert.equal(p.stats().reads, 2)
  p.voice.dispose()
  p.step(2)
  assert.equal(p.starts.length, 3)
})

test('a closed sluice never decodes and an unavailable recording cannot accumulate sources', () => {
  const p = fixture()
  for (let i = 0; i < 300; i++) p.step(i/30,0)
  assert.equal(p.stats().reads,0)
  assert.equal(p.starts.length,0)
  for (let i = 300; i < 2100; i++) p.step(i/30)
  assert.equal(p.starts.length,1)
  assert.ok(p.stats().reads < 300)
  assert.equal(p.stats().buffers,1)
  p.step(71,0)
  p.step(71.2)
  assert.equal(p.stops.length,0)
  p.step(72,0)
  p.step(74,0)
  assert.equal(p.stops.length,1)
  assert.equal(p.controls[0].value,0)
})
