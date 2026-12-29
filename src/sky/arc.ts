import { MathUtils, Vector3 } from 'three'
import type { Context } from '../api'
import { signature } from '../camera'
import { skyRise } from '../camera/track'

const distance = 191
const { lerp, smoothstep, degToRad } = MathUtils

/**
 * A bearing on the same celestial sphere as the clouds. Calculate the two
 * limits of the player's reach with the fixed opening composition,
 * never the moving camera. A single rise during the crossing brings the
 * moon above the chimneys. From the outer signal onwards only the player
 * can move it. The lens turns past it on the way to the bell.
 */
export function moonArc(ctx: Context, t: number, out: Vector3): Vector3 {
  const camera = ctx.camera
  // On wider screens leave the full rising disc clear of the west arch.
  const aspect = Math.min(camera.aspect, 2.09)
  const evening = skyRise.get(camera) ?? 0
  const tall = 1 - smoothstep(aspect, .47, .96)
  const broad = smoothstep(aspect, .63, 1.67)
  const bearing = 4.2 + 19.65*broad - 6.5*t
  const height = 23.55 - 1.6*broad + 4.1*tall + (3.2 - .75*broad + 1.65*tall)*t
  let az = degToRad(bearing)
  let el = degToRad(height + .36*t*(1-t))
  // Once the rise is complete, the opening lens no longer contributes.
  if (evening < 1) {
    const { pitch, yaw, fov } = signature(aspect)
    const half = Math.tan(fov * Math.PI / 360)
    const wide = smoothstep(aspect, .6, 1.45)
    const x = lerp(.308, .256, wide) + t * lerp(.166, .104, wide)
    const low = Math.min(.22, .5 + Math.tan(pitch)/(2*half) - lerp(.09,.107,wide))
    const y = lerp(low, .122, t) - .018*t*(1-t)
    const dx = (1-2*x) * half * aspect
    const v = (1-2*y) * half
    const cp = Math.cos(pitch), sp = Math.sin(pitch)
    const dy = v*cp + sp
    const dz = cp - v*sp
    const west = yaw + Math.atan2(dx, dz)
    const altitude = Math.atan2(dy, Math.hypot(dx, dz))
    az = lerp(west, az, evening)
    el = lerp(altitude, el, evening)
  }
  const ce = Math.cos(el)
  return out.set(-Math.sin(az)*ce, Math.sin(el), -Math.cos(az)*ce)
    .multiplyScalar(distance).add(camera.position)
}

export function moonSize(ctx: Context): number {
  const aspect = ctx.camera.aspect
  const half = Math.tan(signature(aspect).fov * Math.PI / 360)
  const scale = lerp(Math.min(.151, aspect * .32), .194, smoothstep(aspect, .55, 1.45))
  return distance * half * scale * .952
}
