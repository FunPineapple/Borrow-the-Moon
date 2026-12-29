import test from 'node:test'
import assert from 'node:assert/strict'
import { STEP } from '../api'
import { createSim } from '../sim'
import { tidePull } from './tidePull'

function fixture() {
  function parameter(value = 0) {
    const targets: {value: number, at: number, timeConstant: number}[] = []
    return { value, targets, setTargetAtTime(x: number, at: number, timeConstant: number) {
      this.value = x
      targets.push({value: x, at, timeConstant})
    } }
  }
  class Wire {
    gain = parameter()
    frequency = parameter()
    Q = parameter()
    type = ''
    output!: Wire
    connect(to: Wire) { return this.output = to }
    disconnect() {}
  }
  function createBuffer(count: number, length: number, rate: number) {
    const channels = Array.from({length: count}, () => new Float32Array(length))
    return {channels, length, rate, duration: length / rate, getChannelData: (i: number) => channels[i]}
  }
  class Source extends Wire {
    playbackRate = parameter(1)
    buffer!: ReturnType<typeof createBuffer>
    loop = false
    loopStart = 0
    loopEnd = 0
    at!: number
    offset!: number
    initialGain!: number
    stops: number[] = []
    start(at: number, offset: number) {
      this.at = at
      this.offset = offset
      this.initialGain = this.output.gain.value
      assert.ok(this.loop)
      if (this.buffer.rate === 8000) pressure.push(this)
      else {
        assert.equal(this.buffer.rate, 24000)
        inrush.push(this)
      }
    }
    stop(at: number) { this.stops.push(at) }
  }
  const pressure: Source[] = [], inrush: Source[] = [], filters: Wire[] = []
  const surf = parameter(1), out = new Wire()
  const ac = {
    currentTime: 0, createBuffer,
    createGain: () => new Wire(), createBufferSource: () => new Source(),
    createBiquadFilter() {
      const filter = new Wire()
      filters.push(filter)
      return filter
    },
  }
  const pull = tidePull(ac as unknown as BaseAudioContext, out as unknown as AudioNode, {gain: surf} as unknown as GainNode)
  return {
    pull, pressure, inrush, surf, filters, out,
    get starts() { return pressure.map(x => x.at) },
    get stops() { return pressure.flatMap(x => x.stops) },
    get gain() { return inrush.at(-1)!.output.output.gain },
    get boost() { return filters.filter(x => x.type === 'peaking').at(-1)!.gain },
  }
}

test('Inrush starts with the pressure and eases from a quick attack into its stereo loop', () => {
  const f = fixture()
  f.pull.reset(0, 0, 0)
  f.pull.update(.25, 1, 0)
  const [rush] = f.inrush
  assert.deepEqual(f.starts, [.25])
  assert.equal(rush.at, f.starts[0])
  assert.equal(rush.offset, .57)
  assert.equal(rush.loopStart, 1.39)
  assert.equal(rush.loopEnd, rush.buffer.duration)
  assert.ok(rush.loopEnd - rush.loopStart > .6)
  assert.equal(rush.buffer.channels.length, 2)
  for (const channel of rush.buffer.channels) {
    function rms(at: number) {
      const start = Math.round(at * rush.buffer.rate), n = rush.buffer.rate / 10
      let sum = 0
      for (let i = start; i < start + n; i++) sum += channel[i] ** 2
      return Math.sqrt(sum / n)
    }
    const onset = rms(rush.offset)
    assert.ok(onset > .04 && rms(rush.loopStart) > onset * 1.5)
  }
  const trim = rush.output.gain
  assert.equal(rush.initialGain, 1.06)
  assert.ok(trim.value > 2.3 && trim.value < 2.5)
  assert.equal(trim.targets[0].timeConstant, .022)
  f.pull.update(.65, 1, -.1)
  assert.ok(trim.value > 1.4 && trim.value < 1.8)
  assert.equal(trim.targets.at(-1)!.timeConstant, .032)
  f.pull.update(1.6, 1, -.2)
  assert.ok(trim.value > .72 && trim.value < .74)
  assert.equal(f.inrush.length, 1)
  assert.deepEqual(rush.stops, [])
})

test('equal strokes keep a similar pressure level in both directions with a slight lift at high water', () => {
  function stroke(ebb: boolean, sea: number) {
    const f = fixture()
    f.pull.reset(0, ebb ? 0 : 1, sea)
    f.pull.update(.1, ebb ? 1 : 0, sea)
    const stone = f.filters.find(x => x.type === 'peaking')!, bed = stone.output
    assert.equal(bed.gain.value, .47)
    assert.equal(bed.output, f.inrush[0].output.output)
    assert.equal(bed.output.output, f.out)
    assert.equal(f.pressure[0].playbackRate.value, ebb ? 1 : .89)
    assert.equal(f.inrush[0].playbackRate.value, ebb ? 1 : .965)
    assert.equal(f.gain.targets[0].timeConstant, .028)
    return bed.gain.value * f.gain.value
  }
  const high = stroke(true, 1.46), low = stroke(true, 0)
  assert.equal(stroke(false, 0), low)
  assert.equal(stroke(false, 1.46), low)
  assert.ok(low > .12 && low < .125)
  assert.ok(high > low * 1.01 && high < low * 1.03)
})

test('a deliberate reversal or a fresh pull crossfades only Inrush, keeping the pressure continuous', () => {
  const {pull, pressure, inrush} = fixture()
  pull.reset(0, 0, 0)
  pull.update(0, .6, 0)
  pull.update(.1, .8, 0)
  pull.update(.2, .9, 0)
  pull.update(.3, .85, 0)
  assert.equal(inrush.length, 1)
  pull.update(.35, .8, .2)
  pull.update(.4, 1, .2)
  assert.equal(inrush.length, 2)
  assert.equal(inrush[1].playbackRate.value, .965)
  pull.update(.8, 1, 0)
  assert.equal(inrush[1].playbackRate.value, 1)
  assert.equal(inrush.length, 2)
  pull.update(.9, .98, 0)
  assert.deepEqual(inrush.map(x => x.at), [0, .35, .9])
  for (const i of [1, 2]) {
    const prev = inrush[i - 1], next = inrush[i]
    assert.equal(next.buffer, prev.buffer)
    assert.equal(next.initialGain, 0)
    assert.ok(next.output.gain.targets[0].value > 1)
    assert.equal(next.output.gain.targets[0].at, next.at)
    assert.deepEqual(prev.output.gain.targets.at(-1), {value: 0, at: next.at, timeConstant: .14 / 6})
    assert.deepEqual(prev.stops, [next.at + .14])
  }
  assert.equal(pressure.length, 1)
  assert.deepEqual(pressure[0].stops, [])
  pull.reset(1, 0, 0)
  assert.deepEqual(inrush[2].stops, [1 + .018])
  assert.deepEqual(pressure[0].stops, inrush[2].stops)
})

test('a small steady drag and one deliberate fine turn both keep the full pressure', () => {
  const steady = fixture(), turn = fixture()
  for (const {pull} of [steady, turn]) pull.reset(0, .5, 0)
  // At low water with no current the same travel has the same weight
  // on either side of the turn. Binary fractions keep the steps exact.
  for (let i = 1; i <= 120; i++) {
    steady.pull.update(i / 60, .5 + i / 1024, 0)
    turn.pull.update(i / 60, .5 + Math.min(i, 120 - i) / 1024, 0)
    assert.equal(turn.gain.value, steady.gain.value)
    assert.ok(steady.gain.value > 0)
  }
  assert.deepEqual(turn.starts, [1 / 60])
})

test('a wavering hold settles without repeatedly starting the pressure loop', () => {
  for (const [hz, span] of [[30, 1], [60, 1], [60, 3], [120, 6]]) {
    const f = fixture(), {pull, surf} = f
    pull.reset(0, .5, 0)
    for (let i = 1; i <= 4 * hz; i++) {
      const moon = Math.floor((i - 1) / span) % 2 ? .5 : .51
      pull.update(i / hz, moon, 0)
    }
    assert.deepEqual(f.starts, [1 / hz])
    assert.equal(f.stops.length, 1)
    assert.ok(f.stops[0] < 2)
    assert.deepEqual(f.inrush.map(x => x.at), f.starts)
    assert.deepEqual(f.inrush[0].stops, f.stops)
    assert.equal(f.gain.value, 0)
    assert.equal(surf.value, 1)
  }
})

test('a drag that advances despite little backsteps keeps its weight', () => {
  const rough = fixture(), smooth = fixture()
  for (const {pull} of [rough, smooth]) pull.reset(0, .25, 0)
  for (let i = 1; i <= 120; i++) {
    const moon = .25 + .007 * Math.floor(i / 2)
    rough.pull.update(i / 60, moon + (i % 2 ? .01 : 0), 0)
    smooth.pull.update(i / 60, .25 + i * .0035, 0)
  }
  assert.equal(rough.starts.length, 1)
  assert.ok(Math.abs(rough.gain.value / smooth.gain.value - 1) < .15)
})

test('a drag out of a tremor takes up in full, but a pause or reset discards old travel', () => {
  const clean = fixture()
  for (const mode of ['continue', 'pause', 'reset']) {
    const f = fixture(), {pull} = f
    pull.reset(0, .5, 0)
    for (let i = 1; i <= 240; i++) pull.update(i / 60, i % 2 ? .51 : .5, 0)
    pull.update(4.02, .505, 0)
    pull.update(4.04, .512, 0)
    assert.equal(f.starts.length, 1)
    if (mode === 'reset') pull.reset(4.04, .512, 0)
    const at = mode === 'pause' ? 4.3 : 4.06
    pull.update(at, .55, 0)
    clean.pull.reset(4.04, mode === 'continue' ? .5 : .512, 0)
    clean.pull.update(at, .55, 0)
    assert.equal(f.starts[1], at)
    assert.equal(f.gain.value, clean.gain.value)
  }
})

test('short-screen shake falls silent, and wider repeated turns gain weight gradually', () => {
  const force = [1/42, .026, .032, .039, .042].map(span => {
    const f = fixture(), {pull} = f
    pull.reset(0, 0, 0)
    // At 60 Hz a wide stroke on every draw already hits the pressure cap.
    for (let i = 1; i <= 120; i++) pull.update(i/30, i % 2 ? span : 0, 0)
    return f.gain.value
  })
  assert.equal(force[0], 0)
  for (let i = 1; i < force.length; ++i) assert.ok(force[i] > force[i - 1], force.join(' '))
})

test('a reversal loads the timber while the water still ebbs, then eases into the flood', () => {
  for (const stride of [1, 3]) {
    const f = fixture(), {pull} = f
    const sim = createSim()
    function step(moon: number) {
      sim.moon = moon
      for (let i = 0; i < stride; i++) sim.step(STEP)
      pull.update(sim.time, moon, sim.sea)
    }
    for (let i = 0; i < 120; i += stride) step(1)
    const rate = f.pressure[0].playbackRate, boost = f.boost
    assert.equal(rate.targets.length, 0)
    let rising = 0, eased = 0
    for (let i = stride; i <= 90; i += stride) {
      const before = sim.sea
      step(0)
      if (i === stride) assert.ok(boost.value > 3 && rate.value === 1)
      if (sim.sea > before) rising ||= i
      if (rate.value < 1) eased ||= i
    }
    assert.ok(rising > 0 && eased > rising && eased < 60)
    assert.equal(boost.value, 0)
    assert.equal(rate.value, .89)
    for (let i = 0; i < 90; i += stride) step(1)
    assert.equal(rate.value, 1)
    assert.equal(rate.targets.length, 2)
    assert.equal(f.starts.length, 1)
  }
})

test('the same return pull in rising water stays soft after a reset', () => {
  const f = fixture(), {pull} = f
  pull.reset(0, .8, .1)
  pull.update(.25, .6, 0)
  assert.ok(f.boost.value > 2)
  pull.reset(.25, .8, -.1)
  pull.update(.5, .6, 0)
  assert.equal(f.boost.value, 0)
  assert.equal(f.boost.targets.length, 0)
  assert.equal(f.pressure[1].playbackRate.value, .89)
})

test('first move at unlock and rapid reversals share a bounded voice', () => {
  const f = fixture(), {pull, surf} = f
  pull.reset(0, 0, 1.46)
  pull.update(0, 1, 1.46)
  assert.deepEqual(f.starts, [0])
  assert(f.gain.value > 0 && surf.value < 1)
  for (let i = 0; i <= 600; ++i) {
    const at = i / 120
    pull.update(at, i % 2, 1)
    assert(f.gain.value < .33 && surf.value > .7)
  }
  assert.deepEqual(f.starts, [0])
  assert.deepEqual(f.stops, [])
  for (let i = 1; i <= 240; ++i) pull.update(5 + i / 60, 0, 1.3)
  assert.equal(f.stops.length, 1)
  assert(f.stops[0] <= 9)
  assert.equal(f.gain.value, 0)
  assert.equal(surf.value, 1)
})

test('seeking or muting drops the old load and leaves the moving sea alone', () => {
  const f = fixture(), {pull, surf} = f
  pull.reset(0, .4, .7)
  pull.update(1, .4, .5)
  assert.deepEqual(f.starts, [])
  pull.update(1, .3, .5)
  pull.reset(1.2, .9, -.5)
  assert.equal(surf.value, 1)
  pull.update(1.3, .9, -.6)
  assert.deepEqual(f.starts, [1])
  assert.equal(f.stops.length, 1)
  pull.update(1.4, .7, -.5)
  assert.deepEqual(f.starts, [1, 1.4])
  pull.dispose()
  pull.update(1.5, .8, -.5)
  assert.equal(f.starts.length, 2)
  assert.equal(f.stops.length, 2)
  assert.deepEqual(f.inrush.map(x => x.at), f.starts)
  assert.deepEqual(f.inrush.flatMap(x => x.stops), f.stops)
  assert.equal(surf.value, 1)
})

test('the edge opens on a fresh stroke and softens when the sea catches up', () => {
  function cutoff(sea: number) {
    const {pull, filters} = fixture()
    pull.reset(0, 0, .3)
    pull.update(.1, .5, sea)
    return filters.find(f => f.type === 'lowpass')!.frequency.value
  }
  assert.ok(cutoff(.3) > cutoff(.1) + 100)
  assert.ok(cutoff(.5) > cutoff(.3))
})

test('successive strokes catch different parts of the swell independently of idle draws', () => {
  function sequence(idle: boolean) {
    const {pull, pressure, inrush} = fixture()
    pull.reset(0, 0, 0)
    for (let i = 0; i < 10; i++) {
      pull.update(5 * i, i % 2 ? 0 : 1, 0)
      if (idle) pull.update(5 * i + .1, i % 2 ? 0 : 1, 0)
      pull.update(5 * i + 4, i % 2 ? 0 : 1, 0)
    }
    const offsets = pressure.map(x => x.offset), bank = pressure[0].buffer
    assert.equal(new Set(offsets).size, 10)
    assert.deepEqual(inrush.map(x => x.at), pressure.map(x => x.at))
    for (const x of inrush) assert.equal(x.offset, .57)
    for (const x of offsets) assert.ok(x >= 0 && x * bank.rate < bank.channels[0].length)
    return offsets
  }
  assert.deepEqual(sequence(true), sequence(false))
})

test('the stereo field folds down to broad pressure with a little phone detail and little hiss', () => {
  const {pull, pressure} = fixture()
  pull.update(0, 1, 1.46)
  const {channels, rate} = pressure[0].buffer
  const [left, right] = channels
  assert.equal(channels.length, 2)
  assert.ok(left.byteLength + right.byteLength <= 304000)
  let centre = 0, sides = 0
  for (let i = 0; i < left.length; i++) {
    centre += ((left[i] + right[i]) / 2) ** 2
    sides += ((left[i] - right[i]) / 2) ** 2
  }
  const rms = Math.sqrt(centre / left.length), width = Math.sqrt(sides / centre)
  assert.ok(rms > .075 && rms < .13 && width > .15 && width < .45, JSON.stringify({rms, width}))
  // Average the mono spectrum in 20 Hz bins over successive 50 ms
  // Hann windows. A single loud line can hide in a healthy band total.
  const n = rate / 20
  const taper = Float64Array.from({length: n}, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / n))
  const frame = new Float64Array(n), power = new Float64Array(n / 2)
  for (let start = 0; start + n <= left.length; start += n) {
    for (let i = 0; i < n; i++) frame[i] = taper[i] * (left[start + i] + right[start + i])
    for (let k = 1; k < power.length; k++) {
      const c = 2 * Math.cos(2 * Math.PI * k / n)
      let a = 0, b = 0
      for (let i = 0; i < n; i++) {
        const next = frame[i] + c * a - b
        b = a
        a = next
      }
      power[k] += a * a + b * b - c * a * b
    }
  }
  const total = power.reduce((sum, x) => sum + x, 0)
  function share(from: number, until: number) {
    return power.subarray(from / 20, until / 20).reduce((sum, x) => sum + x, 0) / total
  }
  const bass = share(60, 200), detail = share(240, 560), hiss = share(1000, rate / 2)
  const line = Math.max(...power) / total
  assert.ok(bass > .35 && detail > .055 && detail < .3 && hiss < .008 && line < .2,
    JSON.stringify({bass, detail, hiss, line}))
})
