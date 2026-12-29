// Metres, seconds and m³. The accelerated tide fills three connected
// reaches. Plan area increases with elevation as the mudflats submerge.
const HIGH = 1.46, LOW = -0.94
export function targetLevel(moon: number) {
  return HIGH + (LOW - HIGH) * moon
}
const FLOOR = -1.5, SLOPE = 0.22
// Equivalent plan areas at the zero datum (m²), not rectangular mesh
// footprints. Each reach gains 22% of its reference area per metre of rise.
const OUTER = 800, MID = 650, NEAR = 450
const SILL = 1.14, INVERT = -0.52
const COURT_FLOOR = -0.57, PAVING = 0.26
const expansion = 16 / (SILL - PAVING)

function storage(y: number) {
  const d = y - FLOOR
  return d * (1 + SLOPE * (y + FLOOR) / 2)
}
function elevation(v: number) {
  const a = 1 + SLOPE * FLOOR
  return FLOOR + 2 * v / (a + Math.sqrt(a * a + 2 * SLOPE * v))
}

// Twenty square metres of deep floor. The remainder is a sloping causeway.
function pool(y: number) {
  const ramp = Math.max(0, Math.min(y, SILL) - PAVING)
  return 20 * (y - COURT_FLOOR) + expansion * ramp * ramp / 2 + 16 * Math.max(0, y - SILL)
}
const lipVolume = pool(SILL), pavingVolume = pool(PAVING)
function poolLevel(v: number) {
  if (v >= lipVolume) return SILL + (v - lipVolume) / 36
  if (v <= pavingVolume) return COURT_FLOOR + v / 20
  return PAVING + 2 * (v - pavingVolume) / (20 + Math.sqrt(400 + 2 * expansion * (v - pavingVolume)))
}

// Integrate stream velocity over a rectangular opening. The submerged
// part feels the difference in heads, the free jet just the upstream head.
function discharge(up: number, down: number, invert: number, width: number, lift: number) {
  const h = up - invert
  if (h <= 0 || lift <= 0) return 0
  const top = Math.min(lift, h)
  const submerged = Math.max(0, Math.min(top, down - invert))
  const free = h - submerged, covered = h - top
  return 0.68 * width * Math.sqrt(2 * 9.81) * (
    submerged * Math.sqrt(Math.min(h, up - down)) +
    (2 / 3) * (free * Math.sqrt(free) - covered * Math.sqrt(covered))
  )
}

const full = storage(HIGH), fullCourt = pool(HIGH)
const initialVolume = full * (OUTER + MID + NEAR) + fullCourt

// Ignore roundoff in the inverse volume curves when water is still.
function difference(a: number, b: number) {
  return Math.abs(a - b) < 1e-12 ? 0 : a - b
}

// The visible slot can change between ticks during a drag. Use the very
// same discharge law to shade the water there, without moving any volume.
export function outletRate(up: number, down: number, gate: number) {
  return 2.45 * discharge(up, down, INVERT, 1.35, gate * 1.5)
}

// The two road openings together have 5.3 m of equivalent width.
// Keep this normalization when reconstructing a local surface speed.
export function spillRate(court: number, sea: number) {
  const sign = Math.sign(difference(court, sea))
  if (!sign) return 0
  return sign * 12 * discharge(Math.max(court, sea), Math.min(court, sea), SILL, 5.3, Infinity)
}

export class Flow {
  // Integrate volumes directly to avoid accumulating inversion errors.
  private outerVolume = OUTER * full
  private midVolume = MID * full
  private nearVolume = NEAR * full
  private courtVolume = fullCourt
  private offshore = HIGH
  private offshoreRate = 0

  outer = HIGH
  mid = HIGH
  near = HIGH
  court = HIGH
  outerFlow = 0
  midFlow = 0
  nearFlow = 0
  gateFlow = 0
  spillFlow = 0
  exchange = 0

  get volume() {
    return OUTER * storage(this.outer) + MID * storage(this.mid) + NEAR * storage(this.near) + pool(this.court)
  }
  get error() { return this.volume - initialVolume - this.exchange }

  reset() {
    this.outerVolume = OUTER * full
    this.midVolume = MID * full
    this.nearVolume = NEAR * full
    this.courtVolume = fullCourt
    this.offshore = HIGH
    this.offshoreRate = 0
    this.outer = this.mid = this.near = this.court = HIGH
    this.outerFlow = this.midFlow = this.nearFlow = this.gateFlow = this.spillFlow = this.exchange = 0
  }

  step(dt: number, moon: number, gate: number) {
    const n = Math.ceil(dt * 60)
    const target = targetLevel(moon)
    for (let i = 0; i < n; i++) this.transfer(dt / n, target, gate)
  }

  private transfer(dt: number, target: number, gate: number) {
    // Effective conductances of 10 000, 5900 and 2800 m²/s model a broad
    // mouth tapering into shallower channels. A rate limit at the mouth
    // scales with wetted area, equivalent to 0.434 m/s over the harbor.
    // At 60 Hz each reach's summed conductance times dt stays below its
    // minimum plan area, bounding the exchange even at the lowest tide.
    const area = OUTER * (1 + SLOPE * this.outer) + MID * (1 + SLOPE * this.mid) + NEAR * (1 + SLOPE * this.near)
    const limit = 0.434 * area
    // The offshore head builds before the whole harbor can move. Dampen
    // its speed over 60 ms and brake over 250 ms for small adjustments.
    // Keep only the head the mouth can carry. A reversal then has no
    // unused pressure to unwind after a long pull.
    const drive = Math.max(-.66, Math.min(.66, (target - this.offshore) / .25))
    const rate = this.offshoreRate + (drive - this.offshoreRate) * -Math.expm1(-dt / .06)
    const maxHead = limit / 10000
    const next = Math.max(LOW, this.outer - maxHead, Math.min(HIGH, this.outer + maxHead, this.offshore + dt * rate))
    this.offshoreRate = (next - this.offshore) / dt
    this.offshore = next
    this.outerFlow = Math.max(-limit, Math.min(limit, difference(next, this.outer) * 10000))
    this.midFlow = difference(this.outer, this.mid) * 5900
    this.nearFlow = difference(this.mid, this.near) * 2800
    this.exchange += dt * this.outerFlow
    this.outerVolume += dt * (this.outerFlow - this.midFlow)
    this.midVolume += dt * (this.midFlow - this.nearFlow)
    this.nearVolume += dt * this.nearFlow
    if (this.outerFlow !== this.midFlow) this.outer = elevation(this.outerVolume / OUTER)
    if (this.midFlow !== this.nearFlow) this.mid = elevation(this.midVolume / MID)
    if (this.nearFlow) this.near = elevation(this.nearVolume / NEAR)

    this.gateFlow = this.spillFlow = 0
    const head = difference(this.court, this.near)
    if (!head) return
    const up = Math.max(this.court, this.near), down = Math.min(this.court, this.near)
    // Explicit time compression. The gate and the two flooded road lips
    // have different hydraulic time scales to keep a cycle playable.
    const outlet = outletRate(up, down, gate)
    const spill = spillRate(up, down)
    const total = outlet + spill
    if (!total) return
    // Use minimum areas on the interval to bound the transfer by the
    // volume needed to equalize heads. No flow below either opening.
    const equalize = Math.abs(head) / (1 / 20 + 1 / (NEAR * (1 + SLOPE * down)))
    const donor = head > 0 ? pool : storage
    const available = (head > 0 ? 1 : NEAR) * (donor(up) - donor(outlet > 0 ? INVERT : SILL))
    const moved = Math.sign(head) * Math.min(total * dt, equalize, available)
    this.gateFlow = moved / dt * (outlet / total)
    this.spillFlow = moved / dt * (spill / total)
    this.courtVolume -= moved
    this.nearVolume += moved
    this.court = poolLevel(this.courtVolume)
    this.near = elevation(this.nearVolume / NEAR)
  }
}
