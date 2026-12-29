import type { Sample, Sim } from '../api'
import { bed, COURT, inCourt, roadX, roadWidth } from '../layout'
import { Flow, spillRate } from './flow'
import { advanceWindlass } from './windlass'
import { WetField, ramp, surfaceAt } from './history'

const GATE_X = 5.45
const courtMid = (COURT.near + COURT.far) / 2
const unit = (x: number) => Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0

/** The graph owns all volume transfers. Sampling is read-only: the renderer
 * cannot change the history by adding, removing, or moving sample points. */
class Harbor implements Sim {
  private readonly h = new Flow()
  private readonly history = new WetField()
  private farSpill = 0
  moon = 0
  gateTarget = 0
  gate = 0
  gateVelocity = 0
  gateByHand = false
  time = 0
  tick = 0

  get sea() { return this.h.near }
  get court() { return this.h.court }
  get flow() { return this.h.gateFlow }

  constructor() { this.reset() }

  reset() {
    this.moon = this.gateTarget = this.gate = this.time = this.tick = 0
    this.gateVelocity = 0
    this.gateByHand = false
    this.h.reset()
    this.farSpill = 0
    this.history.reset(this.h)
  }

  step(dt: number) {
    if (!Number.isFinite(dt) || dt <= 0) return
    this.moon = unit(this.moon)
    this.gateTarget = unit(this.gateTarget)
    advanceWindlass(this, dt, this.court - this.sea)
    this.h.step(dt, this.moon, this.gate)
    // The far sill catches the open tide a little earlier. Froth can
    // already turn there while the near sill still runs the other way.
    // This is a velocity reconstruction only. Flow owns all transfers.
    this.farSpill = spillRate(this.court, surfaceAt(this.h, COURT.far))
    this.time += dt
    ++this.tick
    this.history.advance(this.h, this.time, dt)
  }

  diagnostics() {
    const { outer, mid, near, court, volume, exchange, error, gateFlow, spillFlow,
      outerFlow, midFlow, nearFlow } = this.h
    return { outer, mid, near, court, volume, exchange, error, gateFlow, spillFlow,
      outerFlow, midFlow, nearFlow }
  }

  wetnessAt(z: number, height: number, court: boolean) {
    if (height <= (court ? this.court : surfaceAt(this.h, z))) return 1
    const slot = this.history.index(z, height, court)
    return this.history.wetness(slot, this.history.age(slot, this.time))
  }

  writeWetness(dst: Uint8Array, crests?: Float32Array, settled?: Int16Array) {
    return this.history.write(dst, this.time, crests, settled)
  }

  sample(x: number, z: number): Sample {
    const court = inCourt(x, z)
    const surface = court ? this.court : surfaceAt(this.h, z)
    const ground = bed(x, z)
    const depth = Math.max(0, surface - ground)
    let exposure = 0, wetness = 1, vx = 0, vz = 0
    if (depth <= 0) {
      const slot = this.history.index(z, ground, court)
      exposure = this.history.age(slot, this.time)
      wetness = this.history.wetness(slot, exposure)
    } else {
      // Local velocity is a diagnostic reconstruction from the discharges,
      // not an extra source of transported volume. Positive z is shoreward.
      if (!court) {
        const { outerFlow, midFlow, nearFlow } = this.h
        const q = z < -28
          ? outerFlow + (midFlow - outerFlow) * ramp((z + 55) / 27)
          : midFlow + (nearFlow - midFlow) * ramp((z + 28) / 21)
        vz = 1.8 * Math.tanh(q / 240) * ramp((14 - z) / 22)
        vx = 0.13 * Math.sin(0.35 * z + 0.23 * x) * vz
        // The open-channel field cannot run through a closed retaining wall.
        // Exclude it on the apron so the local signed sluice discharge below
        // sets the direction on *both* sides of a reversing gate.
        const wallX = Math.max(COURT.left-x, x-COURT.right)
        const wallZ = Math.max(COURT.far-z, z-COURT.near)
        vz *= 1 - (1-ramp(wallX/.6)) * (1-ramp((wallZ-.52)/1.33))
        vx *= 1 - (1-ramp(wallZ/.2)) * (1-ramp(wallX/.7))
      }
      // Across the gate, streamlines converge on the upstream side and
      // fan out downstream. Keep the moving jet inside the wall aperture.
      const dz = z - COURT.near
      const dx = x - GATE_X
      if (this.flow !== 0 && Math.abs(dz) < 6 && Math.abs(dx) < 6 &&
          (court || dz >= 0) && x < COURT.right) {
        const width = 0.675 + 0.44 * Math.abs(dz)
        const aperture = ramp(1.6 * (1 - Math.abs(dx) / width))
        const plume = aperture * ramp(1 - Math.abs(dz) / 6) / (1 + 0.52 * Math.abs(dz))
        const jet = plume * 3.4 * Math.tanh(this.flow / 4.3)
        vx += jet * (dz < 0 ? -1 : 1) * dx / width
        vz += jet
      }
      // Use each outward normal with its own signed head.
      if ((this.h.spillFlow || this.farSpill) && x >= COURT.left && x <= COURT.right) {
        const normal = z < courtMid ? -1 : 1
        const sill = normal < 0 ? COURT.far : COURT.near
        const distance = Math.abs(z - sill)
        if (distance < 2.8) {
          const across = Math.abs(x - roadX(sill)) / (roadWidth(sill) * 0.5)
          const spill = normal < 0 ? this.farSpill : this.h.spillFlow
          vz += 1.4 * normal * Math.tanh(spill / 5)
            * ramp(1 - distance / 2.8) * ramp((1 - across) * 3)
        }
      }
      // A moving edge comes to rest as its depth vanishes.
      const wet = ramp(depth / 0.08)
      vx *= wet
      vz *= wet
    }
    return { bed: ground, surface, depth, vx, vz, wetness, exposure, basin: court ? 'court' : 'sea' }
  }
}

export function createSim() { return new Harbor() }

/** CPU and GPU consumers use the same height-indexed film history. */
export function wetnessAt(sim: Sim, z: number, y: number, court: boolean) {
  return (sim as Harbor).wetnessAt(z, y, court)
}

export function writeWetness(sim: Sim, dst: Uint8Array, crests?: Float32Array, settled?: Int16Array) {
  return (sim as Harbor).writeWetness(dst, crests, settled)
}
