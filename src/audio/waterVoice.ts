import { fieldLoop } from './field'

export type ShoreKey = 'seaVillage' | 'seaGate'

/** The sluice, or a sheltered reach of air. Each edited
 * take already has a continuous loop joint. Decode only on first approach.
 * The slot beneath the sluice is pressure alone, without a field take. */
export function waterVoice(ac: BaseAudioContext, output: AudioNode, noise: AudioBuffer,
  key: ShoreKey | undefined, offset: number, response: number, pitch: number, read = fieldLoop) {
  const live = new Map<AudioBufferSourceNode, GainNode>()
  let clip: AudioBuffer | undefined, check = 0, retry = .055, done = false
  let active: ReturnType<typeof begin> | undefined
  let quietSince = -1

  function begin(buffer: AudioBuffer, at: number, time: number, cutoff: number,
    pan: number, rate: number) {
    const source = ac.createBufferSource(), tone = ac.createBiquadFilter()
    const amp = ac.createGain(), place = ac.createStereoPanner()
    const field = buffer !== noise
    source.buffer = buffer
    source.loop = true
    source.playbackRate.value = rate
    tone.type = key ? 'lowpass' : 'bandpass'
    tone.frequency.value = cutoff
    tone.Q.value = field ? -1.5 : key ? -.7 : .71
    amp.gain.value = 0
    place.pan.value = pan
    source.connect(tone).connect(amp).connect(place).connect(output)
    source.onended = () => {
      live.delete(source)
      source.disconnect()
      tone.disconnect()
      amp.disconnect()
      place.disconnect()
    }
    live.set(source, amp)
    source.start(at, (time * rate + offset) % buffer.duration)
    return { source, tone, amp, place, cutoff, level: 0, pan, rate }
  }

  function release(fade: number) {
    if (!active) return
    const now = ac.currentTime
    active.amp.gain.setTargetAtTime(0, now, fade)
    active.source.stop(now + 7 * fade)
    active = undefined
  }

  function set(time: number, gain: number, pan: number, hz: number, body: number, speed: number) {
    if (done) return
    const at = ac.currentTime
    if (gain < .0008) {
      if (!active) return
      if (quietSince < 0) quietSince = at
      if (active.level) active.amp.gain.setTargetAtTime(active.level = 0, at, response)
      // Reuse the moving water through short troughs. Park the stream
      // across dry stretches, in the village, and behind a closed gate.
      if (at - quietSince > Math.max(.9, 6 * response)) release(.008)
      return
    }
    quietSince = -1
    if (key && !clip && at >= check) {
      // A second simultaneous request may have to wait one paint.
      // Back off while waiting for an outstanding or failed download.
      check = at + retry
      retry = Math.min(.21, 2 * retry)
      const pcm = read(key)
      if (pcm && pcm.length >= 24000) {
        clip = ac.createBuffer(1, pcm.length, 24000)
        clip.getChannelData(0).set(pcm)
        release(Math.max(.055, .83 * response))
      }
    }
    // The fallback keeps the same spatial image. Compensate for the
    // changing bandwidth of a filtered-noise source at different rates.
    const rate = clip ? speed : speed * pitch
    const cutoff = clip ? hz : key ? 1.12 * body : body
    const level = clip ? gain : gain * .088 * Math.sqrt((key ? 1.07 : .68) * noise.sampleRate * rate / cutoff)
    const v = active ??= begin(clip ?? noise, at, time, cutoff, pan, rate)
    if (Math.abs(level - v.level) > .0004) v.amp.gain.setTargetAtTime(v.level = level, at, response)
    if (Math.abs(cutoff - v.cutoff) > .008 * cutoff) {
      v.tone.frequency.setTargetAtTime(v.cutoff = cutoff, at, response)
    }
    if (Math.abs(pan - v.pan) > .005) v.place.pan.setTargetAtTime(v.pan = pan, at, .11)
    if (Math.abs(rate - v.rate) > .002) v.source.playbackRate.setTargetAtTime(v.rate = rate, at, .39)
  }

  return {
    set,
    interrupt() {
      // Include any fading fallback, even during a crossfade at unlock.
      const at = ac.currentTime
      for (const [source, amp] of live) {
        amp.gain.setTargetAtTime(0, at, .004)
        source.stop(at + .028)
      }
      active = undefined
      quietSince = -1
    },
    dispose() {
      done = true
      clip = active = undefined
      for (const source of live.keys()) source.stop(ac.currentTime)
      live.clear()
    },
  }
}
