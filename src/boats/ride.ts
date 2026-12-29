import { Euler, MathUtils, Vector3, type Quaternion } from 'three'
import { bed, roadWidth, roadX } from '../layout'
import type { Dinghy } from './physics'

const rod = new Vector3(), plane = new Vector3()
const angles = new Euler(0, 0, 0, 'YXZ')
const { smoothstep } = MathUtils

// Ease progressively against the buoyant restoring force. A soft limit
// keeps the movement continuous even as a short, steep crest passes.
function limit(value: number, travel: number) {
  return travel * Math.tanh(value / travel)
}

/** Pass the interpolated mesh pose, never the fixed-step body fields.
 * height is the extra surge alone. The returned plane gives vertical
 * displacement at a local waterline point via dot(plane, vec3(x,1,z)).
 * Supply one persistent output per hull to retain it across calls. */
export function ride(boat: Dinghy, position: Vector3, rotation: Quaternion,
  height: (x: number, z: number) => number, out = plane, scale=1): Vector3 {
  out.set(0, 0, 0)
  let gap = boat.clearance
  if (boat.grounded || gap <= .08 || boat.flotation <= .89) return out

  // The solver's contacts come in port/starboard pairs. Their cross
  // moments cancel, but the transom witnesses shift the mean station aft.
  // Project the actual support rods through the interpolated pitch and heel.
  let sum = 0, xh = 0, zh = 0, xx = 0, zz = 0, sumZ = 0
  const n = boat.contacts.length, length = boat.origin.length
  for (let i = 0; i < n; i++) {
    const c = boat.contacts[i]
    rod.copy(c).applyQuaternion(rotation).add(position)
    if (gap < .53) gap = Math.min(gap, rod.y - bed(rod.x, rod.z))
    const h = height(rod.x, rod.z)
    sum += h
    xh += c.x * h
    zh += c.z * h
    xx += c.x * c.x
    zz += c.z * c.z
    sumZ += c.z
  }
  if (gap <= .08 || !n) return out
  const centre = sumZ / n
  const fore = (zh - centre * sum) / Math.max(.01, zz - centre * sumZ)
  const across = xh / Math.max(.01, xx)
  const rise = limit(sum / n - centre * fore, .12)
  const pitch = limit(-Math.atan(fore), .05)
  const roll = limit(Math.atan(across), .065)
  if (!rise && !pitch && !roll) return out

  let free = scale * smoothstep(gap, .08, .455) * smoothstep(boat.flotation, .89, .995)
  // The landing is on the east side of the transom. Keep both corners
  // clear of the curved curb even when the stern is still turning in.
  if (boat.towed && position.x > 4.6) {
    for (let side = -1; side <= 1; side += 2) {
      rod.set(.44 * side, .54, -.5 * length - .063).applyQuaternion(rotation).add(position)
      const room = roadX(rod.z) - .5 * roadWidth(rod.z) - rod.x
      free = Math.min(free, smoothstep(room, .045, .14))
    }
  }
  // Bound descent by the pitch and heel lever arms of the entire lower
  // shell, including the transom and runners between sampled stations.
  // Scale the whole plane together, reserving 75 mm for the moving bed
  // contacts, existing tow load and the last fraction of a physics tick.
  const descent = length * (.58 * Math.abs(pitch) + .25 * Math.abs(roll)) - rise
  if (descent > 0) free = Math.min(free, (gap - .075) / descent)
  if (!free) return out

  angles.setFromQuaternion(rotation, 'YXZ')
  const oldX = Math.cos(angles.x) * Math.sin(angles.z), oldZ = -Math.sin(angles.x)
  angles.x += free * pitch
  angles.z += free * roll
  rotation.setFromEuler(angles)
  position.y += free * rise
  return out.set(Math.cos(angles.x) * Math.sin(angles.z) - oldX,
    free * rise, -Math.sin(angles.x) - oldZ)
}
