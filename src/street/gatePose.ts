import type { Context, Sim } from '../api'
import { outletRate } from '../sim/flow'

// Shaft centre on the keeper-facing plane. Positive angles are
// counterclockwise as seen from shore. All distances are metres.
export const WHEEL_X = 5.45
export const WHEEL_Y = 1.92
export const WHEEL_Z = -6.54
export const WHEEL_RADIUS = .499
export const HANDLE_OFFSET = Math.PI * 2 / 3 + .38
export const WHEEL_TRAVEL = -Math.PI * .5

/** One linkage for the wheel, gear, rack and blade. A hand can catch
 * the exact pose on screen, even midway through a powered stroke.
 * Subsequent drags move one target. Only the hydraulic tick can advance
 * the mechanism, and every moving part shares its interpolated pose. */
export function windlass(sim: Sim) {
  let previous = sim.gate, current = previous, discharged = previous
  const gear = {
    angle: WHEEL_TRAVEL * current, held: false, lift: current, rotation: -1,
    place(lift: number, rotation: number) {
      gear.rotation = rotation
      gear.angle += (lift - gear.lift) * rotation * Math.abs(WHEEL_TRAVEL)
      gear.held = true
      previous = current = gear.lift = sim.gate = sim.gateTarget = lift
      sim.gateVelocity = 0
      sim.gateByHand = false
    },
    turn(lift: number, rotation: number) {
      gear.rotation = rotation
      sim.gateByHand = true
      sim.gateTarget = lift
    },
    update() {
      previous = current
      current = discharged = sim.gate
    },
    show(alpha: number) {
      const lift = previous + (current - previous) * alpha
      gear.angle += (lift - gear.lift) * gear.rotation * Math.abs(WHEEL_TRAVEL)
      return gear.lift = lift
    },
    reset() {
      previous = current = discharged = gear.lift = sim.gate
      gear.held = false
      gear.rotation = -1
      gear.angle = WHEEL_TRAVEL * current
    },
  }
  // Keep each downstream parcel at its actual departure speed. The new
  // aperture controls only the mouth until the next hydraulic exchange.
  const sample = {gate: 0, flow: 0}
  function outlet() {
    const {court,sea} = sim
    sample.gate = gear.lift
    sample.flow = gear.lift === discharged ? sim.flow :
      Math.sign(court-sea) * outletRate(Math.max(court,sea),Math.min(court,sea),gear.lift)
    return sample
  }
  return Object.assign(gear, {outlet})
}
export const handwheels = new WeakMap<Context, ReturnType<typeof windlass>>()
export function visibleOutlet(ctx: Context) {
  return handwheels.get(ctx)?.outlet() ?? ctx.sim
}
