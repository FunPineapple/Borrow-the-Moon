import type { Sim } from '../api'

type Gate = Pick<Sim, 'time' | 'gate' | 'court' | 'sea' | 'flow'>

/** The low rush belongs to the slot. Most of the upper band comes from
 * water striking the receiving pool. Like water/jet, keep the parcels in
 * flight when the slot shuts. Audio replays have no scene or water mesh.
 * At the coast's 32 ms minimum interval, 26 taps cover the longest fall
 * (0.10 s on the apron plus 1.92 m of free fall) and its two neighbours. */
export function outfall() {
  const log = new Float64Array(26 * 4)
  let count = 0, direction = 0, last = -1, launched = -1
  const spray = { level: 0, offset: 0 }
  function reset() {
    count = direction = 0
    last = launched = -1
  }
  function update(s: Gate, water: number) {
    const {time, gate, court, sea, flow} = s
    const sign = Math.sign(flow)
    const down = Math.min(court, sea)
    const lip = Math.min(Math.max(court, sea), gate * 1.5 - .52)
    const fresh = last < 0 || time < last || time - last > .2
    last = time
    // A reversing jet now feeds the other pool. Do not carry a splash
    // through the gate or reintroduce a tail after a seek or interruption.
    if (fresh || (sign && direction !== sign) || time - launched > .8) count = 0
    if (sign) direction = sign
    const exposed = Math.min(1, Math.max(0, (lip - down - .005) / .103))
    const energy = exposed * water
    spray.level = water
    spray.offset = sign * .62
    if (!energy && !count) return spray
    if (energy) launched = time
    const speed = Math.min(4, Math.abs(flow) / (2.45 * 1.35 * Math.max(.001, lip + .52)))
    count = Math.min(log.length, count + 4)
    log.copyWithin(4, 0, count - 4)
    log[0] = time
    log[1] = lip
    log[2] = energy
    log[3] = speed
    // Audio can unlock mid-stream. Join it at its present strength.
    if (fresh) {
      log.copyWithin(4, 0, 4)
      log[4] -= .85
      count = 8
    }
    let prior = lip - down, arrival = 0, distance = 0
    for (let i = 4; i < count; i += 4) {
      const age = Math.max(0, time - log[i] - .1)
      const gap = log[i+1] - down - 4.905 * age * age
      if (prior > 0 && gap <= 0) {
        const f = prior / (prior - gap)
        const hit = (1 - f) * log[i-2] + f * log[i+2]
        if (hit > arrival) {
          arrival = hit
          const exit = (1 - f) * log[i-1] + f * log[i+3]
          const height = (1 - f) * log[i-3] + f * log[i+1] - down
          distance = .24 + .664 * exit * Math.sqrt(Math.max(0, height) / 4.905)
        }
      }
      prior = gap
    }
    // A submerged slot keeps its original, immediate boil. Only the
    // exposed sheet trades its bright hiss for a delayed landing.
    spray.level = .2 * water + .8 * Math.max(water - energy, arrival)
    if (arrival) spray.offset = direction * distance
    return spray
  }
  return {update, reset}
}
