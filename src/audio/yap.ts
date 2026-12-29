/** Two short, irregular expirations. Air pressure drives a pair of unevenly
 * closing folds. The resonances move as the terrier opens and shuts its jaw. */
export function makeYaps(ac: BaseAudioContext, noise: AudioBuffer, seed: () => number):
  [AudioBuffer, AudioBuffer] {
  const rate = 22050, tau = Math.PI * 2
  const air = noise.getChannelData(0)
  const ramp = (t: number) => Math.max(0, Math.min(1, t))

  // Damped resonant cavity with wide skirts for the rasp in the attack.
  function cavity(width: number, closed: number, open: number) {
    const r = Math.exp(-Math.PI * width / rate)
    const c = 2 * r * Math.cos(tau * closed / rate), delta = 2 * r * Math.cos(tau * open / rate) - c
    const gain = Math.sqrt(1 - r)
    let a = 0, b = 0
    return (source: number, jaw: number) => {
      const next = source + (c + jaw * delta) * a - r * r * b
      const result = next - b
      b = a
      a = next
      return result * gain
    }
  }

  function bark(soft: boolean) {
    const out = ac.createBuffer(1, Math.floor(rate * (soft ? .174 : .231)), rate)
    const d = out.getChannelData(0)
    const throat = cavity(203, 478, soft ? 1063 : 944), mouth = cavity(335, 1550, 2018)
    const teeth = cavity(653, 3620, 3950), nose = cavity(975, 5340, 5340)
    let cursor = Math.floor(seed() * air.length)
    let phase = 0, gain = 1, period = 1, alternate = 1
    let low = 0, old = 0, peak = .0001
    for (let i = 0; i < d.length; i++) {
      const t = i / d.length
      const white = air[cursor++]
      if (cursor >= air.length) cursor = 0
      low += .071 * (white - low)
      const open = ramp(t * (soft ? 5.7 : 6.3)) * ramp((.707 - t) * 2.7)
      const press = ramp(t * (soft ? 7.9 : 19)) * ramp(((soft ? .72 : .83) - t) * 1.82)
      const pitch = (soft ? 483 : 351) + (soft ? 154 : 254) * ramp(t * (soft ? 10 : 6.9)) -
        (soft ? 311 : 321) * ramp((t - (soft ? .165 : .21)) * 2.7)
      phase += pitch * (period + low * .13) / rate
      if (phase >= 1) {
        phase -= 1
        alternate *= -1
        gain = .74 + .36 * seed() + alternate * (.19 + .31 * (1 - press))
        period = 1 + (.218 + .26 * (1 - press)) * (seed() - .5)
      }
      const lift = ramp(phase * 2.7) * ramp((.55 + .1 * press - phase) * 7)
      const pulse = 4 * (lift - old) * gain
      old = lift
      const voice = press * (pulse + white * (.063 + .147 * (1 - press)))
      const breath = white * ramp(t * 22) * ramp((1 - t) * 2) * (.091 - .068 * press)
      const drive = voice + breath
      const body = throat(drive, open)
        + .64 * mouth(drive, open)
        + .29 * teeth(drive, open)
        + .14 * nose(drive, open)
      d[i] = Math.tanh(body * (soft ? .45 : .65)) * ramp((1 - t) * 5) * ramp(i / 33)
      peak = Math.max(peak, Math.abs(d[i]))
    }
    for (let i = 0; i < d.length; i++) d[i] /= peak
    return out
  }
  return [bark(false), bark(true)]
}
