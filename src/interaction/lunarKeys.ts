import { STEP, type Context } from '../api'

/** Endpoint keys command the tide immediately. Only the visible disc and
 * its light take the short way round the existing sky arc. */
export function lunarKeys(ctx: Context) {
  const { sim, canvas, controls } = ctx
  let from = 0, to = 0, age = 0, duration = 0
  const finish = () => { ctx.displayMoon = undefined }
  // Fractional frames use the same fixed-time trajectory as the simulation.
  // Reversals and pointer pickup start at the bearing actually displayed.
  ctx.sampleMoon = (alpha) => {
    if (ctx.displayMoon === undefined || controls.reduced) return sim.moon
    const t = Math.max(0,age - STEP*(1-alpha)) / duration
    return ctx.displayMoon = from + (to-from) * t * t * (3-2*t)
  }
  function aim(target: 0 | 1) {
    if (sim.moon === target) return
    from = ctx.displayMoon ?? sim.moon
    sim.moon = to = target
    if (controls.reduced || canvas.dataset.dragging === 'moon' || from === to) return finish()
    // Short reversals settle sooner. Repeated keys never restart a trip.
    duration = 16 * STEP * Math.sqrt(Math.abs(to - from))
    age = 0
    ctx.displayMoon = from
  }
  function step(dt: number) {
    if (ctx.displayMoon === undefined) return
    age += dt
    if (controls.reduced || sim.moon !== to || age + 1e-8 >= duration) return finish()
    ctx.sampleMoon!(1)
  }
  return { aim, step, finish }
}
