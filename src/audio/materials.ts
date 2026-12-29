/** Short, editable mono samples. Each physical material combines damped
 * modes for the shape of the object and noise for the contact surface. */
export function recorder(ac: BaseAudioContext, noise: AudioBuffer, seed: () => number) {
  const hz = 22050
  const white = noise.getChannelData(0)
  function record(seconds: number) {
    const clip = ac.createBuffer(1, Math.ceil(hz * seconds), hz)
    const data = clip.getChannelData(0)
    // Keep the long, freely decaying bell modes in their own loop. The
    // short noise-driven contacts warm up first on audio unlock.
    function tone(start: number, end: number, a: number, b: number, last: number) {
      let y = 0
      for (let i = start; i < end; i++) {
        const next = a * y - b * last
        data[i] += next
        last = y
        y = next
      }
    }
    // A damped oscillator. Set roughness above zero for noise-driven resonance.
    function ring(delay: number, f: number, decay: number, strength: number, roughness = 0) {
      const p = f * Math.PI * 2 / hz, loss = Math.exp(-1 / (decay * hz))
      const a = 2 * Math.cos(p) * loss, b = loss * loss
      const start = Math.round(hz * delay)
      const end = Math.min(data.length, start + Math.round(hz * decay * 7))
      let y = 0, last = -Math.sin(p) * strength
      let j = Math.floor(seed() * white.length)
      // Draw even for pure modes so the next impact gets the same noise.
      if (!roughness) return tone(start, end, a, b, last)
      let amp = strength * roughness * Math.sin(p)
      for (let i = start; i < end; i++) {
        const next = a * y - b * last + amp * white[j++]
        if (j === white.length) j = 0
        data[i] += next
        last = y
        y = next
        amp *= b
      }
    }
    // Broadband friction between two one-pole filters. Noise-modulated
    // pressure avoids a tonal whistle with the frequent footfall layers.
    function scuff(t: number, attack: number, decay: number, height: number, cutoff: number) {
      const fast = 1 - Math.exp(-2 * Math.PI * cutoff / hz)
      const slow = 1 - Math.exp(-2 * Math.PI * cutoff * .26 / hz)
      let low = 0, top = 0, pressure = 0, j = Math.floor(seed() * white.length)
      let fade = height, onset = 1
      const air = Math.exp(-1 / (decay * hz)), rise = Math.exp(-1 / (attack * hz))
      for (let i = Math.floor(t * hz); i < data.length && fade > .0001; i++) {
        const s = white[j++]
        if (j === white.length) j = 0
        top += fast * (s - top)
        low += slow * (s - low)
        pressure += .023 * (s - pressure)
        data[i] += (top - low) * fade * (1 - onset) * (1 + 3.8 * pressure)
        fade *= air
        onset *= rise
      }
    }
    function finish() {
      let peak = .0001
      // The fade is one between the edges. Keep the smaller gain during
      // the attack in case both edges overlap on a short clip.
      const n = data.length
      for (let i = 0; i < Math.min(n, 40); i++) data[i] *= Math.min(i / 40, (n - i) / 500)
      for (let i = Math.max(40, n - 499); i < n; i++) data[i] *= (n - i) / 500
      for (let i = 0; i < n; i++) {
        peak = Math.max(peak, Math.abs(data[i]))
      }
      for (let i = 0; i < data.length; i++) data[i] /= peak
      return clip
    }
    return { ring, scuff, finish }
  }
  return record
}
