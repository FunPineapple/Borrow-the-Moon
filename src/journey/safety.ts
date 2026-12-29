import type { Keeper, Sim } from '../api'
import { roadX } from '../layout'
import { targetLevel } from '../sim'

// Leave enough ankle clearance for a turn, a run to the nearest refuge
// and both boots on the ramp. The companion must receive the same alarm.
const SAFE_LEVEL = .025
const STOP_LEVEL = SAFE_LEVEL + .022
const ALARM_LEVEL = -.38
const offshoreX = roadX(-55)

// The terrier follows the keeper's actual refuge decision. Inferring the
// destination from the moon can strand them on different ramps if the
// player reverses mid-descent. Independent worlds keep separate decisions.
const shelters = new WeakMap<Keeper, number>()
export function setShelter(keeper: Keeper, z: number | null) {
  if (z === null) shelters.delete(keeper)
  else shelters.set(keeper, z)
}
export function getShelter(keeper: Keeper) {
  return shelters.get(keeper) ?? null
}

export function routeWater(sim: Sim) {
  const target = targetLevel(sim.moon)
  const highWater = Math.max(sim.sea, sim.sample(offshoreX, -55).surface)
  const low = target <= SAFE_LEVEL
  return {
    target, low,
    clear: low && highWater < SAFE_LEVEL + .03,
    alarm: target > STOP_LEVEL && highWater >= ALARM_LEVEL,
  }
}
