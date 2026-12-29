import { Vector3 } from 'three'
import type { Keeper, Sim } from '../api'
import { heelStrike } from '../keeper/stance'
import { REFUGES, refugeHalf, roadX } from '../layout'

// The transverse stairs start 10 cm off the road's centreline. Both
// court flights, the first pier and the cord pier are stone. The old
// pier at -31 has replacement wooden treads but kept its granite cap.
export function onTimber(x: number, z: number) {
  for (const site of REFUGES) {
    if (site > -21 || site === -46 || Math.abs(z - site) > refugeHalf(site)) continue
    const side = x - roadX(z)
    return side > .1 && side <= (site === -31 ? 1.84 : 2.65)
  }
  return false
}

/** Read the same landing point and free-water line as water/surf.
 * A damp print can soften the heel without throwing any spray. */
export function bootGround(keeper: Keeper, sim: Sim) {
  const point = new Vector3()
  return (step: number) => {
    const {x, z} = heelStrike(keeper, step, point)
    const {bed, depth, wetness} = sim.sample(x, z)
    const wet = Math.min(1, .21 * wetness + 22 * Math.max(0, depth))
    const splash = keeper.speed > .25 && depth > .004 && depth < .26 ? Math.min(1, 22 * depth) : 0
    return {x, z, height: bed, wet, splash, timber: onTimber(x, z)}
  }
}
