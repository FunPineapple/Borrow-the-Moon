import { STEP } from './api'

/** Wall time drives how many whole steps to run. A delayed frame never
 * enlarges a step, and a background tab cannot build up a time debt. */
export class FixedClock {
  private previous: number | undefined
  private remainder = 0
  dropped = 0
  alpha = 0

  pause() { this.previous = undefined }

  reset() {
    this.pause()
    this.remainder = this.alpha = this.dropped = 0
  }

  advance(nowMs: number, tick: () => void) {
    const elapsed = Math.max(0, nowMs - (this.previous ?? nowMs)) / 1000
    this.previous = nowMs
    const dt = Math.min(12 * STEP, elapsed)
    this.dropped += elapsed - dt
    this.remainder += dt
    while (this.remainder + 1e-10 >= STEP) {
      this.remainder -= STEP
      tick()
    }
    this.alpha = Math.max(0, this.remainder / STEP)
    return dt
  }
}
