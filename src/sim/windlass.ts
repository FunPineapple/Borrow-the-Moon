import type { Sim } from '../api'

type Gate = Pick<Sim, 'gate' | 'gateTarget' | 'gateVelocity' | 'gateByHand'>

/** Normalized rack travel per second. Grabbing the rim takes up the
 * clutch. The counterweight makes a tap operable without holding on.
 * Either drive has to start the same heavy blade and brake it before the
 * selected opening. A pressurized gate binds a little more in its guides.
 * These are tuned game-scale rates, not a mechanical load calculation. */
export function advanceWindlass(g: Gate, dt: number, head: number) {
  const distance = Math.abs(g.gateTarget - g.gate)
  const direction = Math.sign(g.gateTarget - g.gate)
  if (distance < .0007) {
    g.gate = g.gateTarget
    g.gateVelocity = 0
    return
  }

  const load = Math.min(1, Math.abs(head) / 2)
  const effort = direction > 0 ? 1 - .115 * load : 1.09 * (1 - .05 * load)
  const top = (g.gateByHand ? 2.56 : 1.6) * effort
  const acceleration = (g.gateByHand ? 19 : 11.5) * effort
  const brake = (g.gateByHand ? 24 : 14) * (direction > 0 ? 1 : 1.09)

  // On reversal the ratchet catches the old stroke before the other
  // pawl takes up the load. Bound the next speed by the remaining
  // stopping distance, including the last half tick. A viscous finish
  // filters finger tremor and seats the rack without any spring-back.
  const halfTick = .5 * brake * dt
  const safe = Math.sqrt(2 * brake * distance + halfTick * halfTick) - halfTick
  const drive = Math.max(0, g.gateVelocity * direction) + acceleration * dt
  const speed = Math.min(top, drive, safe, 24 * distance)
  const travel = speed * dt
  if (distance - travel < .0007) {
    g.gate = g.gateTarget
    g.gateVelocity = 0
  } else {
    g.gateVelocity = direction * speed
    g.gate += g.gateVelocity * dt
  }
}
