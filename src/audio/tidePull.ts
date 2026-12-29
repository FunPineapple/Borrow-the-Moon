import { lunarVoice } from './voices'

const period = 4.7

/** A pressure wave through the quay and the softer flex of its timbers.
 * This stereo field uses its own random stream. It can never change which
 * rock the swash strikes next, or which foot lands on a stair. */
function strain(ac: BaseAudioContext) {
  const rate = 8000, blend = 640
  const bank = ac.createBuffer(2, rate * period, rate)
  const left = bank.getChannelData(0), right = bank.getChannelData(1)
  let seed = 0x63617065
  function random() {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    return seed / 2147483648
  }
  // An impulse propagates through each cavity with slightly different loss.
  function mode(hz: number, width: number) {
    const angle = 2 * Math.PI * hz / rate, radius = Math.exp(-Math.PI * width / rate)
    const c = 2 * radius * Math.cos(angle), q = radius * radius
    const drive = Math.sin(angle) * Math.sqrt(2 * (1 - q))
    let a = 0, b = 0
    return (v: number) => {
      const next = drive * v + c * a - q * b
      b = a
      a = next
      return a
    }
  }
  // Overlap two heavily damped bands. Their balance changes slowly as
  // water bears against the wall, without a single ringing pitch.
  const deep = mode(82, 98), draw = mode(142, 151), drift = mode(2.7, 4.8)
  const rib = mode(270, 180), lip = mode(473, 283)
  const wall = mode(224, 182), curl = mode(381, 251)
  let pressure = 0, wake = 0
  const length = bank.length
  // Settle the slowest mode before the overlap at the loop boundary.
  for (let i = -rate / 4; i < length + blend; ++i) {
    const roll = Math.max(-.5, Math.min(.5, .45 * drift(random())))
    const weight = (1 + roll) * deep(random()) + (.81 - .3 * roll) * draw(random())
    // A broad contact patch takes up the load over ~40 ms. Only the
    // heavier pushes bring out the soft rub audible on small speakers.
    pressure += .003 * (Math.abs(weight) - pressure)
    const load = Math.max(0, Math.min(1, (pressure - .39) * 4.2))
    const flex = load * load
    const mid = .136 * weight + (.034 + .085 * flex) * rib(random()) + .046 * flex * lip(random())
    // Let the edges fill a little later. Keep the weight in the centre
    // so the wave keeps its shape when the channels fold down to mono.
    wake += .0017 * (flex - wake)
    const edge = .042 * wall(random()) + .059 * wake * curl(random())
    if (i < 0) continue
    if (i < length) {
      left[i] = mid + edge
      right[i] = mid - edge
    } else {
      // Equal power through the join, including the slowest drags.
      const j = i - length, u = j / (blend - 1)
      const w = u * u * (3 - 2 * u)
      const tail = Math.sqrt(1 - w), head = Math.sqrt(w)
      left[j] = head * left[j] + tail * (mid + edge)
      right[j] = head * right[j] + tail * (mid - edge)
    }
  }
  return bank
}

export function tidePull(ac: BaseAudioContext, out: AudioNode, surf?: GainNode) {
  const bank = strain(ac)
  const rush = lunarVoice(ac)
  const rate = (ebb: boolean) => ebb ? 1 : .89
  let offset = 0
  function start(at: number, ebb: boolean) {
    const source = ac.createBufferSource(), gain = ac.createGain()
    const hp = ac.createBiquadFilter(), air = ac.createBiquadFilter()
    const stone = ac.createBiquadFilter()
    stone.type = 'peaking'
    stone.frequency.value = 287
    stone.Q.value = .77
    stone.gain.value = 0
    source.buffer = bank
    source.loop = true
    source.playbackRate.value = rate(ebb)
    hp.type = 'highpass'
    hp.frequency.value = 44
    hp.Q.value = -2
    air.type = 'lowpass'
    air.frequency.value = 232
    air.Q.value = -1
    gain.gain.value = 0
    source.connect(hp).connect(air).connect(stone)
    const sweep = rush(stone, gain, at, rate(ebb))
    gain.connect(out)
    source.onended = () => {
      source.disconnect()
      hp.disconnect()
      air.disconnect()
      stone.disconnect()
      sweep.disconnect()
      gain.disconnect()
    }
    // Repeated pulls should catch different parts of the same swell.
    // Advance only on a fresh voice, independently of the render clock.
    source.start(at, (offset + (ebb ? 0 : .937)) % period)
    offset = (offset + 1.793) % period
    return { source, sweep, air, gain, stone, ebb, boost: 0 }
  }
  let voice: ReturnType<typeof start> | undefined
  let last = 0, prevMoon = 0, prevSea = 1.46
  let stress = 0, tension = 0, turn = 0, current = 0, done = false
  let stroke = 0, reversed = -1, buffered: number | undefined
  // One small turn is a real pull. Repeated short retraces under a
  // fingertip should not keep winding up the pressure with every pixel.
  function travel(at: number, delta: number) {
    // A pixel on a short landscape screen can travel 1/42 of the lift.
    const idle = .025, full = .04, interval = .12
    if (stroke * delta < 0) {
      if (at - reversed < interval && Math.abs(stroke) < full) buffered ??= 0
      else buffered = undefined
      reversed = at
      stroke = 0
    }
    stroke += delta
    if (buffered === undefined) return delta
    if (at - reversed >= interval || Math.abs(delta) >= full) {
      buffered = undefined
      return delta
    }
    // Keep the net progress of a drag even with small backsteps.
    buffered += delta
    const span = Math.max(Math.abs(buffered), Math.abs(stroke))
    if (span <= idle) return 0
    const force = Math.min(1, (span - idle) / (full - idle))
    const net = buffered * force
    buffered = force < 1 ? buffered - net : undefined
    return net
  }
  function release(at: number) {
    if (!voice) return
    voice.gain.gain.setTargetAtTime(0, at, .003)
    voice.source.stop(at + .018)
    voice.sweep.stop(at)
    surf?.gain.setTargetAtTime(1, at, .025)
    voice = undefined
    stress = tension = turn = current = 0
  }
  function reset(at: number, moon: number, sea: number) {
    release(at)
    last = at
    prevMoon = moon
    prevSea = sea
    stroke = 0
    reversed = -1
    buffered = undefined
  }
  return {
    reset,
    update(at: number, moon: number, sea: number) {
      if (done || at < last || (at === last && moon === prevMoon && sea === prevSea)) return
      const dt = at - last, ds = prevSea - sea
      const dm = moon === prevMoon ? 0 : travel(at, moon - prevMoon)
      last = at
      prevMoon = moon
      prevSea = sea
      if (!voice) {
        if (!dm) return
        voice = start(at, dm > 0)
      }
      // A small, fast response under the hand. The slower one strains as
      // long as the sea is trying to catch up. A reversal keeps the load.
      stress = Math.min(.46, stress * Math.exp(-dt / .27) + Math.abs(dm))
      tension = Math.min(.91, tension * Math.exp(-dt / .56) + Math.abs(dm))
      turn = Math.max(-1, Math.min(1, turn * Math.exp(-dt / .43) + 3.2 * dm))
      current = Math.max(-1, Math.min(1, current * Math.exp(-dt / .31) + 7.25 * ds))
      if (tension < .001 && !dm) {
        release(at)
        return
      }
      const brisk = 1 - Math.exp(-7 * stress), held = 1 - Math.exp(-4.7 * tension)
      const water = Math.abs(current)
      const drive = .39 * brisk + .61 * held * (.78 + .22 * water)
      // The moorings follow the water at the quay. Let the same fibres
      // ease through slack (about 4 cm/s either way) before changing pace.
      if (water > .1 && voice.ebb !== (current > 0)) {
        voice.ebb = current > 0
        voice.source.playbackRate.setTargetAtTime(rate(voice.ebb), at, .18)
      }
      // The first pull has the full head of water against the quay.
      // When it drains, the same effort moves through a lighter load.
      const head = Math.max(0, Math.min(1, (sea - .52) / .67)) * Math.sqrt(Math.max(0, turn))
      // A pull against the outgoing swell briefly loads the timbers again.
      const boost = Math.max(4.5 * head, -6 * turn * current)
      if (boost !== voice.boost) {
        voice.boost = boost
        voice.stone.gain.setTargetAtTime(boost, at, .07)
      }
      // On the way back the load changes direction before the sea moves.
      // Preserve the contrast in colour, but carry the same force in both
      // directions. A brief flick releases sooner than a long pull.
      voice.sweep.update(at, dm, rate(voice.ebb), brisk)
      const level = .310 + .007 * head
      voice.gain.gain.setTargetAtTime(level * drive, at, .028)
      // A fresh stroke opens up the sound under the fingers. Once the
      // sea moves with the hand the high edge subsides into the weight.
      const catchUp = Math.max(0, turn * current)
      const grip = Math.max(0, brisk - catchUp)
      voice.air.frequency.setTargetAtTime(175 + 380 * brisk + 120 * water * held + 126 * turn + 270 * grip, at, .114)
      // Let the far surf recede slightly, keeping footsteps and rope clear.
      surf?.gain.setTargetAtTime(1 - .242 * drive, at, .123)
    },
    dispose() {
      done = true
      release(ac.currentTime)
    },
  }
}
