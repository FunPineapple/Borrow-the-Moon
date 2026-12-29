import { fieldTake } from './field'

const prints = [
  'stepPaw1','stepPaw2','stepPaw3','stepPaw4',
  'stepPaw5','stepPaw6','stepPaw7','stepPaw8',
] as const

type Reader = (name: typeof prints[number]) => Float32Array | undefined
type Pads = {dry:AudioBuffer, wet:AudioBuffer}

/** Choose by the planted stride. Skipped frames, interruptions and turns
 * cannot advance a sample counter or move the harbor's random sequence. */
export function pawContacts(ac:BaseAudioContext, pads:Pads,
  measure:(clip:AudioBuffer) => AudioBuffer, read:Reader = fieldTake) {
  const pairs:AudioBuffer[] = []
  return (step:number, wet=false) => {
    // Alternate the order as well as the first take of each group.
    // Neither direction repeats the contact on a turn.
    const lap = Math.floor(step / 8)
    const i = (step * (lap & 1 ? 3 : 1) + 3 * lap) & 7, slot = wet ? i + 8 : i
    if (pairs[slot]) return pairs[slot]
    const base = wet ? pads.wet : pads.dry
    const take = read(prints[i])
    // Retry on the next matching footfall. Never alter a sounding pad.
    if (!take) return base
    const rate = 24000
    const pair = ac.createBuffer(1, .16 * rate, rate)
    const data = pair.getChannelData(0)
    // Keep the recorded spacing between pads, including the soft scrape
    // at the end. The dry stone needs no extra synthesized impacts.
    data.set(take.subarray(0,data.length))
    if (wet) {
      // Carry only the first spray, fading before the fallback's second
      // strike at 39 ms. Resample it into the unchanged field recording.
      const spray = base.getChannelData(0), ratio = base.sampleRate / rate
      let peak = 1
      for (let n = 0; n < .036 * rate; n++) {
        const t = n * ratio, j = Math.floor(t)
        const x = spray[j] + (spray[j+1] - spray[j]) * (t-j)
        data[n] += .35 * x * Math.min(1,(.036*rate - n) / (.019*rate))
        peak = Math.max(peak,Math.abs(data[n]))
      }
      if (peak > 1) for (let n = 0; n < data.length; n++) data[n] /= peak
    }
    return pairs[slot] = measure(pair)
  }
}
