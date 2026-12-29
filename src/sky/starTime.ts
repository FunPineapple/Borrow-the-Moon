import { STEP, type Context } from '../api'
import { skyPull } from '../camera/track'
import type { Welcome } from '../village/homecoming'

const CUE = .79

/** Sample after the camera. The rail cues one meteor, then the fixed
 * simulation clock carries it across the sky even if the lens stops. */
export function starTime(ctx: Context) {
  let previous = 0, lastTick = 0
  let start: number | undefined
  let spent = false

  function sample(alpha = 1) {
    if (spent || !ctx.keeper.home || !ctx.story) return -1
    const { controls, camera, sim } = ctx
    const tick = sim.tick - 1 + alpha
    if (start === undefined) {
      const walk: Welcome | undefined = ctx.scene.userData.entrance
      const pull = skyPull.get(camera) ?? 0
      if (!pull || controls.reduced || !walk?.dash?.active || walk.declined ||
          walk.dash.retreat || !walk.dash.touch || ctx.canvas.dataset.follow === 'off') {
        previous = 0
        return -1
      }
      // Require an approach to the cue. A cut to the wide shot or a
      // stationary orbit at the end of the rail cannot light the sky.
      if (!previous && pull >= CUE) return -1
      const from = previous, then = lastTick
      previous = pull
      lastTick = tick
      if (pull < CUE || pull >= .85 || pull <= from || tick <= then ||
          ctx.canvas.dataset.dragging || controls.yaw || controls.pitch || controls.zoom !== 1) return -1

      // Interpolate the crossing on the constant-speed leg. If a gesture
      // covered it, the short remaining window starts on release instead.
      start = from >= CUE ? tick : tick - (tick - then) * (pull - CUE) / (pull - from)
    }
    const age = (tick - start) * STEP
    spent = controls.reduced || age >= 1.12
    return spent ? -1 : Math.max(0, age)
  }
  return {
    sample,
    reset() {
      previous = lastTick = 0
      start = undefined
      spent = false
    },
  }
}
