function ease(x: number) {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}

/** One startled expiration. The larger bird gives a broad rising kip.
 * The smaller one catches high and cuts off as it leaves the stone. */
export function cry(ac: BaseAudioContext, noise: AudioBuffer, outer: boolean): AudioBuffer {
  const rate = 22050, length = Math.round(rate * (outer ? .203 : .158))
  const clip = ac.createBuffer(1, length, rate)
  const out = clip.getChannelData(0), air = noise.getChannelData(0)
  let cursor = (outer ? 2689 : 15737) % air.length
  let wind = 0, drift = 0, phase = 0, period = 1, strength = 1, side = 1
  let a = 0, b = 0, peak = .0001
  for (let i = 0; i < length; i++) {
    const t = i / (length - 1), w = air[cursor++]
    if (cursor === air.length) cursor = 0
    wind += .53 * (w - wind)
    drift += .039 * (wind - drift)
    const rise = ease(t * (outer ? 4.2 : 6.4))
    const fall = outer ? ease((t - .34) * 1.94) : ease((t - .21) * 1.63)
    const pressure = ease((t - .025) * 9) * ease((.86 - t) * (outer ? 2.45 : 4.1))
    const pitch = outer ? 697 + 339 * rise - 307 * fall : 806 + 431 * rise - 381 * fall

    // Unequal cycles rasp most at low pressure. A smooth, short pulse
    // leaves a little air between closures of the syrinx.
    phase += pitch * (period + .17 * drift) / rate
    if (phase >= 1) {
      phase -= 1
      side = -side
      period = 1 + w * (.037 + .064 * (1 - pressure))
      strength = 1 + .29 * wind + side * (.08 + .16 * (1 - pressure))
    }
    const x = Math.min(1, phase * (3.81 - .38 * pressure) - 1)
    const lip = 1 - x * x
    const pulse = 4 * x * lip * lip * strength * pressure * (1 - .38 * t + .51 * drift)
    const source = pulse + (.53 - .27 * pressure) * (wind - drift)

    // A broad moving resonance colours both breath and voice. The bill
    // relaxes before the last puff of air. Taper both ends to silence.
    const next = source + ((outer ? 1.58 : 1.51) - .2 * rise * (1 - fall)) * a - .7921 * b
    out[i] = (.78 * source + .049 * (next - b)) * ease(t * 26) * ease((1 - t) * 3.9)
    b = a
    a = next
    peak = Math.max(peak, Math.abs(out[i]))
  }
  for (let i = 0; i < length; i++) out[i] /= peak
  return clip
}
