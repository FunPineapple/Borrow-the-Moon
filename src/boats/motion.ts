import type { Sim } from '../api'
import type { makeGravity } from '../water/gravity'

// The water system owns the interpolated poses. Let the fleet and Pip
// read the same transforms without loading the water renderer.
export const hullMotion = new WeakMap<Sim, ReturnType<typeof makeGravity>>()
