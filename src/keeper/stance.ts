import { MathUtils, type Vector3 } from 'three'
import type { Keeper } from '../api'
import { roadX } from '../layout'

// A landing follows the local chord across the bend.
// Screen direction alone is especially misleading at the last light.
const stops = [-26,-36,-46,-51].map(z => {
  const grade = (roadX(z+.34)-roadX(z-.34))/.68
  return { z, grade, scale: 1/Math.sqrt(1+grade*grade) }
})

/** Leave the heels on the road while turning towards a lamp. Shift
 * the two targets together so the feet do not scissor or lose their
 * spacing. The simulation and interaction anchors stay put. */
export function stance(k: Keeper, sy: number, cy: number, walk: number, offset: Vector3) {
  offset.set(0,0,0)
  const { abs, hypot } = Math
  for (const { z, grade, scale } of stops) {
    const along = abs(k.z-z)
    if (along >= 1.96) continue
    const side = k.x-roadX(k.z)
    if (side >= .42) return 1
    const approach = (1-MathUtils.smoothstep(along,.93,1.96))
      * (1-MathUtils.smoothstep(side,0,.42))
    // Project the boot's elliptical sole and its offset from the
    // ankle on the normal of the first board, 10 cm off centre.
    const nose = (grade*cy-sy)*scale, width = (cy+grade*sy)*scale
    const outer = abs(.136*width+.045*nose) + .057*nose + hypot(.149*nose,.084*width)
    const stride = .199+.038*MathUtils.smoothstep(abs(nose),0,.15)
    const reach = MathUtils.lerp(Math.max(.133,outer),stride,walk)
    const dx = scale*approach*(reach-.069*scale)
    offset.set(-dx,0,grade*dx)
    // Shorten the last transverse step as he turns back onto the
    // lane. Otherwise a trailing heel stays through the bottom board
    // for several ticks after the return to a standing pace.
    return 1-.86*approach*MathUtils.smoothstep(abs(nose),.21,.91)
  }
  return 1
}

// The wet print and wake systems update on either side of the animator.
// Derive a heel strike from the same approach and boot as the gait,
// independent of render interpolation or the previous draw.
export function heelStrike(k: Keeper, step: number, point: Vector3) {
  const sy=Math.sin(k.yaw), cy=Math.cos(k.yaw)
  const dx=step%2===0 ? -.105 : .105
  const stride=stance(k,sy,cy,1,point)
  point.x+=k.x+cy*dx-.365*stride*sy
  point.z+=k.z-sy*dx-.365*stride*cy
  return point
}
