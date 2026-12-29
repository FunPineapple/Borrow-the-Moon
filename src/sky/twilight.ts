import { targetLevel } from '../sim/flow'
import type { Sim } from '../api'

const high = targetLevel(0), range = high - targetLevel(1)

/**
 * The disc follows the hand. The sea and the sky take longer to answer.
 * Steer the first shift in exposure on the same fixed ticks as the tide.
 * Let the last part follow the real flood or ebb at the keeper's threshold.
 * No weather state is advanced from a render or an extra mirror pass.
 */
export function twilight(sim: Pick<Sim, 'moon' | 'sea'>) {
  let response = sim.moon
  return {
    update(dt: number) {
      response += (sim.moon - response) * (1 - Math.exp(-dt * 4.15))
    },
    reset() { response = sim.moon },
    // Only the direct term follows the visible disc. The delayed terms
    // still answer the commanded sea on fixed ticks.
    level(visible = sim.moon) {
      const ebb = Math.min(1, Math.max(0, (high - sim.sea) / range))
      return .10 * visible + .63 * response + .27 * ebb
    },
  }
}

// The crossing spends the last daylight. A reverse tide can still warm the
// horizon at the quay, but it cannot return the village to the first evening.
export function eveningProgress(crossing: number, borrowed: number) {
  return .84 * crossing + borrowed * (.48 - .32 * crossing)
}
