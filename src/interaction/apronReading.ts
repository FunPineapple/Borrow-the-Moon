import { DataUtils, MathUtils, type Scene } from 'three'
import type { Sample } from '../api'
import { apron } from '../water/apron'
import { DZ, NX, Z0 } from '../water/runlet'

const { smoothstep, lerp } = MathUtils
const unpack = DataUtils.fromHalfFloat

/** Sample the published sheet for the four ruler marks over the dip.
 * This is the same two-cell interpolation the material sees at midspan.
 * The tide model and keeper continue to use their own hydraulic sample. */
export function apronReading(scene: Scene, station: number, s: Sample) {
  if (station < 3 || station > 6) return s
  const { uApron, uApronWeight, uApronAgeWeight } = apron(scene)
  const map = uApron.value
  if (!map || !(uApronWeight.value || uApronAgeWeight.value)) return s
  const data = map.image.data as Uint16Array
  const z = -station, row = Math.round((z-Z0)/DZ)
  const i = 4 * (NX * row + NX / 2 - 1)
  // The ruler marks land on row centres. Only the highest mark
  // lies in the taper back to the offshore surface.
  const span = 1 - smoothstep(z, -3.125, -2.3125)
  const feed = span * uApronWeight.value
  const y = 1 + .5 * (unpack(data[i]) + unpack(data[i+4]))
  const surface = lerp(s.surface, y, feed)
  const h = surface - s.bed
  if (h > 0) return { ...s, surface, depth: h, wetness: 1, exposure: 0 }

  // Decode after filtering, as in the paving shader. Water can retreat
  // before reaching this stone, or remain here after the sea has fallen.
  const age = Math.min(120, Math.max(0, 12/(unpack(data[i+3]) + unpack(data[i+7])) - 6))
  const conflict = smoothstep(Math.abs(age-s.exposure), .25, 1) * smoothstep(age, .04, .25)
  const blend = span * uApronAgeWeight.value * conflict
  const retained = (.67*Math.exp(-age/4.8) + .33*Math.exp(-age/25)) * (1-smoothstep(age,119,120))
  const touched = feed * smoothstep(h, -.006, .002)
  const exposure = lerp(s.exposure, age, blend) * (1-touched)
  const wetness = lerp(lerp(s.wetness, retained, blend), 1, touched)
  return { ...s, surface, depth: 0, wetness, exposure }
}
