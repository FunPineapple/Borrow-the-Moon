import { readCut } from './layers'

function swell(t: number, rise: number, fall: number) {
  const x = t / (t < 0 ? rise : fall)
  const a = Math.max(0, 1 - x * x)
  return a * a
}

/** One continuous sweep of the wing. Both bands are driven by air,
 * with the faster, thinner stream through the tips trailing the wrist. */
export function quill(ac: BaseAudioContext, noise: AudioBuffer, outer: boolean): AudioBuffer {
  const rate = 22050, back = outer ? .217 : .205
  const clip = ac.createBuffer(1, Math.ceil((back + .044) * rate), rate)
  const d = clip.getChannelData(0), white = noise.getChannelData(0)
  const tips = new Float32Array(d.length)
  readCut?.(outer ? 'outerWing' : 'innerWing', tips)
  let j = (outer ? 12013 : 23921) % white.length
  let pressure = 0, flow = 0, wake = 0, bend = 0, slip = 0, silk = 0, peak = .0001
  for (let i = 0; i < d.length; ++i) {
    const t = i / rate, r = t - back
    const down = swell(t - .056, .056, .143), up = swell(r, .094, .043)
    // The air under the broad wing rolls off the trailing edge. Let
    // the eddies grow through the stroke, dropping from ~190 to 65 Hz.
    const f = (outer ? .017 : .021) + .036 * swell(t - .035, .072, .111) + .029 * up
    pressure += f * flow
    flow += f * (white[j++] - pressure - .87 * flow)
    if (j === white.length) j = 0
    wake += .117 * (flow - wake)

    // Two close ripples ride the same stream. The tips sweep back up
    // through a brighter band as the primaries separate on recovery.
    const tip = t - (outer ? .07 : .061)
    const k = .129 + .31 * swell(tip + .038, .054, .114) + .29 * swell(r - .008, .09, .03)
    bend += k * slip
    slip += k * (white[j++] - bend - .86 * slip)
    if (j === white.length) j = 0
    silk += .57 * (slip - silk)
    const fan = .096 * swell(tip, .059, .125) + .117 * swell(tip + .016, .021, .017)
      + .146 * swell(tip - .022, .011, .037) + .098 * up + .047 * swell(r + .019, .011, .016)
    const air = (down + .31 * up) * wake + fan * silk
    // Round the rare pressure spikes before normalizing so the broad
    // part of the stroke keeps its weight at the same peak level.
    d[i] = air / Math.sqrt(1 + 11 * air * air)
    peak = Math.max(peak, Math.abs(d[i]))
  }
  for (let i = 0; i < d.length; ++i) d[i] = .91 * d[i] / peak + (outer ? .44 : .68) * tips[i]
  return clip
}
