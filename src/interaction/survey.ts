import type { Sample } from '../api'
import { roadX, roadY } from '../layout'

// Equal longitudinal steps match the chart. The stone marked as the
// default at z = -10 sits at the center of the retained court.
export const courtStone = 10
export const lastStone = 64
export const centerline = Array.from({length: lastStone + 1}, (_, i) => roadX(-i))
const chainage = [0]
for (let i = 1; i <= lastStone; ++i) {
  chainage.push(chainage[i-1] + Math.hypot(1, centerline[i] - centerline[i-1], roadY(-i) - roadY(1-i)))
}

export function station(index: number) {
  return Math.max(0, Math.min(lastStone, Math.round(index)))
}

export function reading(index: number, s: Pick<Sample, 'depth'|'exposure'|'wetness'>) {
  const distance = Math.round(chainage[index])
  // Exposure is capped at 120 seconds, including paving above the tide.
  // Do not claim to know when a surface that never flooded last got wet.
  const depth = s.depth > 0 ? Math.max(1,Math.round(100*s.depth)) : 0
  const age = Math.floor(s.exposure)
  const state = depth ? (s.depth < .01 ? '<1' : depth)+' cm deep' : age >= 120 ? 'Dry stone' : 'In air '+age+' s'
  const moisture = Math.round(s.wetness * 100)
  return { distance, state, moisture }
}
