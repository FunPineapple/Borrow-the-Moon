/** Local surface history indexed by hydraulic reach and elevation. The sea
 * is lofted along z. Within one reach, every stone at the same elevation
 * has the same inundation history. The court always has its own row. */
export interface Levels {
  outer: number
  mid: number
  near: number
  court: number
}

export function ramp(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)
}

export function surfaceAt(h: Levels, z: number) {
  return z < -28
    ? h.outer + (h.mid - h.outer) * ramp((z + 55) / 27)
    : h.mid + (h.near - h.mid) * ramp((z + 28) / 21)
}

const BANDS = 256
const REACHES = 64
const COURT_ROW = REACHES
const Z_SCALE = (REACHES - 1) / 48
const FLOOR = -1
const DRY_AGE = 120

// Assemble the fill words in the host's byte order.
const submerged = new Uint32Array(Uint8Array.of(255, 128, 0, 0).buffer)[0]
const dry = new Uint32Array(Uint8Array.of(0, 128, DRY_AGE * 510 >>> 8, DRY_AGE * 510 & 255).buffer)[0]

function band(y: number) {
  return Math.floor((y - FLOOR) * 100 + 1e-7)
}

/** A surface film drains in seconds. Water held in cracks dries more slowly.
 * Repeated soaks charge the slow reservoir. */
function remaining(age: number, reservoir: number) {
  if (age <= 0) return 1
  if (age >= DRY_AGE) return 0
  return (1 - reservoir) * Math.exp(-age / 4.8) + reservoir * Math.exp(-age / 25)
}

// The two reservoir curves are shared by all submerged bands.
// Linear interpolation at 60 Hz bounds the absolute error of the
// faster exponential by 0.000002 even as a stone has just emerged.
const drains = new Float32Array(2 * (DRY_AGE * 60 + 1))
for (let i = 0; i <= DRY_AGE * 60; ++i) {
  drains[i*2] = 255 * Math.exp(-i / (60 * 4.8))
  drains[i*2 + 1] = 255 * Math.exp(-i / (60 * 25)) - drains[i*2]
}

function filmByte(age: number, pores: number) {
  if (age <= 0) return 255
  const t = 60 * age
  // The writer caps age at 120 s, so truncation gives the lower sample.
  const k = t | 0
  const j = k*2
  const a = drains[j] + pores*drains[j+1]
  const b = drains[j+2] + pores*drains[j+3]
  return a + (t-k)*(b-a)
}

export class WetField {
  private readonly exposed = new Float64Array(BANDS * (REACHES + 1))
  private readonly pores = new Float32Array(BANDS * (REACHES + 1))
  private readonly levels = new Float64Array(REACHES + 1)

  // Keep the last 1.75 seconds of open-water levels. A shader can replay
  // the same crest at a handful of recent instants along a sloping shore.
  // History advances at the fixed 60 Hz physics step, never on a draw.
  private readonly reach = new Float32Array(4 * 106)
  private head = 0

  private remember(h: Levels, now: number) {
    this.head = (this.head + 4) % this.reach.length
    this.reach[this.head] = h.outer
    this.reach[this.head + 1] = h.mid
    this.reach[this.head + 2] = h.near
    this.reach[this.head + 3] = now
  }

  reset(h: Levels) {
    this.head = 0
    for (let i = 0; i < this.reach.length / 4; ++i) this.remember(h, 0)
    this.exposed.fill(-DRY_AGE)
    this.pores.fill(0)
    for (let row = 0; row <= COURT_ROW; ++row) {
      this.levels[row] = row === COURT_ROW ? h.court : surfaceAt(h, row / Z_SCALE - 55)
    }
  }

  advance(h: Levels, now: number, dt: number) {
    this.remember(h, now)
    for (let row = 0; row <= COURT_ROW; ++row) {
      const y = row === COURT_ROW ? h.court : surfaceAt(h, row / Z_SCALE - 55)
      const old = this.levels[row]
      this.levels[row] = y
      if (y >= old) continue
      // Only newly uncovered centimetres need writes. Time the waterline
      // crossing within this tick, even when a fast jet exposes several.
      const lowest = Math.max(0, band(y) + 1)
      for (let i = Math.min(BANDS - 1, band(old)); i >= lowest; --i) {
        const slot = row * BANDS + i
        const fraction = Math.max(0, Math.min(1, (FLOOR + i / 100 - y) / (old - y)))
        const when = now - dt * fraction
        const memory = Math.exp((this.exposed[slot] - when) / 32)
        this.pores[slot] = 0.33 + 0.26 * memory
        this.exposed[slot] = when
      }
    }
  }

  index(z: number, y: number, court: boolean) {
    const row = court ? COURT_ROW : Math.max(0, Math.min(REACHES - 1, Math.round((z + 55) * Z_SCALE)))
    const i = Math.ceil((y - FLOOR) * 100 - 1e-7)
    return i >= BANDS || i < 0 ? -1 : row * BANDS + i
  }

  age(slot: number, now: number) {
    if (slot < 0) return DRY_AGE
    // A neighboring reach can still be submerged at the receding edge.
    if (slot % BANDS <= band(this.levels[Math.floor(slot / BANDS)])) return 0
    return Math.max(0, Math.min(DRY_AGE, now - this.exposed[slot]))
  }

  wetness(slot: number, age: number) {
    return slot < 0 ? 0 : remaining(age, this.pores[slot])
  }

  /** Texture layout: y = -1 + 0.01 * column, z = -55 + 48 * row / 63.
   * Row 64 belongs to the isolated courtyard. A single channel is the
   * original moisture field. RGBA adds the small moisture residual in
   * green and the exposure age in BA at 510 steps per second. Filtering
   * either pair and then decoding interpolates in physical units.
   * A persistent RGBA texture can supply its own 65 settled row lengths,
   * initialized to -1. Return false when no texels need updating. */
  write(dst: Uint8Array, now: number, crests?: Float32Array, settled?: Int16Array) {
    if (crests) {
      if (crests.length !== 32) throw RangeError('Expected eight levels with sample times')
      // One of each fifteen ticks to span a receding crest.
      for (let i = 0; i < 8; ++i) {
        const p = (this.head + this.reach.length - 60*i) % this.reach.length
        for (let j = 0; j < 4; ++j) crests[i*4 + j] = this.reach[p + j]
      }
    }
    const size = BANDS * (REACHES + 1)
    const timed = dst.length === size * 4
    if (!timed && dst.length !== size) throw RangeError('Wetness texture must be 256 by 65, R or RGBA')
    const pixels = timed && !(dst.byteOffset & 3) ? new Uint32Array(dst.buffer, dst.byteOffset, size) : null
    let changed = false
    for (let row = 0; row <= COURT_ROW; ++row) {
      const start = row * BANDS
      const firstDry = start + Math.max(0, Math.min(BANDS, 1 + band(this.levels[row])))
      let end = start + BANDS
      if (pixels) {
        // Only the exposed film between the tide and the fully dry upper
        // bands needs a per-cell estimate. Check each age at the cutoff.
        while (end > firstDry && now - this.exposed[end - 1] >= DRY_AGE) --end
        if (settled) {
          const wet = firstDry - start
          if (end === firstDry && settled[row] === wet) continue
          settled[row] = end === firstDry ? wet : -1
        }
        pixels.fill(submerged, start, firstDry)
        if (end < start + BANDS) pixels.fill(dry, end, start + BANDS)
      } else if (timed) {
        for (let i = start; i < firstDry; ++i) {
          dst[i * 4] = 255
          dst[i * 4 + 1] = 128
          dst[i * 4 + 2] = dst[i * 4 + 3] = 0
        }
      } else dst.fill(255, start, firstDry)
      changed = true
      for (let i = firstDry; i < end; ++i) {
        const age = now - this.exposed[i]
        let fraction = age >= DRY_AGE ? 0 : filmByte(age, this.pores[i])
        let moisture = (fraction + .5) | 0
        // A nearby integer already proves the estimate is safe. Otherwise
        // check the nearest integer in case the conversion above wrapped.
        if (!(Math.abs(fraction - moisture) < .4995 || Math.abs(fraction - Math.round(fraction)) < .4995)) {
          fraction = 255 * remaining(age, this.pores[i])
          moisture = (fraction + .5) | 0
        }
        if (timed) {
          const elapsed = age >= DRY_AGE ? DRY_AGE * 510 : (age * 510 + .5) | 0
          dst[i * 4] = moisture
          dst[i * 4 + 1] = (128.5 + (fraction - moisture) * 254) | 0
          dst[i * 4 + 2] = elapsed >>> 8
          dst[i * 4 + 3] = elapsed & 255
        } else dst[i] = moisture
      }
    }
    return changed
  }
}
