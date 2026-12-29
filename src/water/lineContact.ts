import { MathUtils, type Vector4 } from 'three'

// Four stations on the two shoulders and the turn of the bight. Fixed
// fractions of the existing sweep keep them on the same bend on both tiers.
const arc=[.20,.325,.425,.60]

/** First and last water contacts along the packed xyz return line.
 * Shader slots store (x, z, visibility) and (x, z, shallow span weight). */
export function lineContact(path: Float32Array | undefined, levels: Vector4, pair: Float32Array,
  wave?: (x:number,z:number)=>number, bend?: Float32Array): void {
  pair.fill(0)
  bend?.fill(0)
  if (!path || path.length < 3) return

  let previous = 0, nearest = 0, distance = Infinity, deepest = 0
  let slot=0, next=3*(Math.round(arc[0]*path.length/3)-1)
  let found = false
  for (let i = 0; i + 2 < path.length; i += 3) {
    const z = path[i+2]
    // The return stays in the mid-to-near reach of the simulated tide.
    const surface = levels.y + (levels.z - levels.y) * MathUtils.smoothstep(z, -28, -7)
    const gap = path[i+1] - surface - (wave ? wave(path[i],z) : 0)
    if (bend && i===next) {
      bend[3*slot]=path[i]
      bend[3*slot+1]=z
      bend[3*slot+2]=gap
      next=++slot<arc.length ? 3*(Math.round(arc[slot]*path.length/3)-1) : -1
    }
    deepest = Math.max(deepest, -gap)
    if (Math.abs(gap) < distance) {
      distance = Math.abs(gap)
      nearest = i
    }
    // An exact hit belongs to its ring, never to either adjoining span.
    if (gap === 0 || previous * gap < 0) {
      let x = path[i], hitZ = z
      if (gap !== 0) {
        const t = previous / (previous - gap)
        x = MathUtils.lerp(path[i-3], x, t)
        hitZ = MathUtils.lerp(path[i-1], z, t)
      }
      if (!found) {
        pair[0] = x
        pair[1] = hitZ
        pair[2] = 1
        found = true
      }
      pair[3] = x
      pair[4] = hitZ
    }
    previous = gap
  }

  // After the roots meet, let the nearest ring fade on either side of the surface.
  if (!found) {
    if (distance >= .067) return
    pair[0] = pair[3] = path[nearest]
    pair[1] = pair[4] = path[nearest+2]
    pair[2] = 1 - MathUtils.smoothstep(distance, .015, .067)
  }
  // Join the contacts only while the entire bight is close to the surface.
  pair[5] = 1 - MathUtils.smoothstep(deepest, .05, .28)
}
