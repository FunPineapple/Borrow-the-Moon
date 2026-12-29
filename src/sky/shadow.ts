import type { Vector3 } from 'three'
import { roadX } from '../layout'

export const shadowWidth = 28
export const shadowHeight = 18

/** Track the visible street along the camera rail. Snap in the two axes
 * of the moon's actual orthographic view. A metre along the street can
 * cover much less than a metre vertically when the moon is low. */
export function placeShadow(target: Vector3, light: Vector3, mark: number, size: number) {
  const progress = Math.max(0, Math.min(1, (mark - 8) / 9))
  const x = 1.7 + (roadX(-mark) - 1.7) * progress
  const z = -8 + (8 - mark) * progress
  const h = Math.hypot(light.x, light.z)
  const l = light.z / h, m = light.x / h
  const stepX = shadowWidth / size
  const stepZ = shadowHeight / (size * Math.max(.05, Math.abs(light.y) / light.length()))
  const a = Math.round((x * l - z * m) / stepX) * stepX
  const b = Math.round((x * m + z * l) / stepZ) * stepZ
  return target.set(l * a + m * b, .45, -m * a + l * b)
}
