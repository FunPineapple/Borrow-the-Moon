import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STEP } from '../src/api'
import { FixedClock } from '../src/clock'
import { bed, COURT, roadX } from '../src/layout'
import { createSim, wetnessAt, writeWetness } from '../src/sim'

type Tide = ReturnType<typeof createSim>
const HIGH = 1.46, LOW = -.94, SILL = 1.14
const CROSSING = -10
const volumeTolerance = 1e-7 // cubic metres for the whole domain
const settleTolerance = .01 // metres

function close(actual: number, expected: number, tolerance: number) {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} outside ${expected} ± ${tolerance}`)
}

function run(s: Tide, seconds: number) {
  for (let i = 0; i < Math.round(seconds / STEP); ++i) s.step(STEP)
}

function ebb() {
  const s = createSim()
  s.moon = 1
  run(s, 15)
  return s
}

function crossing(s: Tide) {
  return s.sample(roadX(CROSSING), CROSSING)
}

test('level water at rest, then a delayed response from mouth to threshold', () => {
  const s = createSim()
  const start = s.diagnostics().volume
  s.gateTarget = 1
  run(s, 10)
  close(s.sea, HIGH, 1e-9)
  close(s.court, HIGH, 1e-9)
  close(s.flow, 0, 1e-9)
  close(s.diagnostics().volume, start, volumeTolerance)
  const still = s.sample(5.45, -6.9)
  close(Math.hypot(still.vx, still.vz), 0, 1e-9)
  s.reset()
  s.moon = 1
  run(s, 1)
  const { outer, mid, near } = s.diagnostics()
  assert.ok(outer < mid && mid < near, 'ebb should arrive from offshore')
  assert.ok(near < HIGH - .02, 'nearest step should respond within one second')
  run(s, 6)
  for (let z = 0; z >= -64; z -= .25) {
    const p = s.sample(roadX(z), z)
    if (p.basin === 'sea') assert.equal(p.depth, 0, `road still immersed at z=${z}`)
  }
})

test('same moon, same sea and same closed gate retain two different histories', () => {
  const s = ebb()
  const retained = crossing(s)
  close(s.sea, LOW, settleTolerance)
  close(s.court, SILL, settleTolerance)
  assert.ok(retained.depth > .5)
  assert.equal(retained.basin, 'court')
  const first = { moon: s.moon, sea: s.sea, gate: s.gate }
  s.gateTarget = 1
  run(s, 5)
  assert.equal(crossing(s).depth, 0, 'gate must free the crossing')
  s.gateTarget = 0
  run(s, 15)
  assert.equal(s.moon, first.moon)
  assert.equal(s.gate, first.gate)
  close(s.sea, first.sea, settleTolerance)
  assert.equal(crossing(s).depth, 0)
  // Refill over the sill with no help from the wheel.
  s.moon = 0
  run(s, 15)
  close(s.court, HIGH, settleTolerance)
  s.moon = 1
  run(s, 15)
  close(crossing(s).depth, retained.depth, settleTolerance)
})

test('closed walls isolate a partly drained court below the sill', () => {
  const s = ebb()
  s.gateTarget = .5
  run(s, 1)
  s.gateTarget = 0
  run(s, 3)
  assert.ok(s.court < SILL - .05, 'partial drawdown must release stored water')
  const level = s.court
  for (const m of [.25, 1, .5, .28, .9]) {
    s.moon = m
    run(s, 6)
    assert.ok(s.sea < SILL)
    close(s.flow, 0, 1e-10)
    close(s.diagnostics().spillFlow, 0, 1e-10)
    close(s.court, level, 1e-10)
  }
  for (const edge of [COURT.left, COURT.right]) {
    const sign = edge === COURT.left ? 1 : -1
    const inside = s.sample(edge + sign * .1, CROSSING)
    const outside = s.sample(edge - sign * .1, CROSSING)
    assert.equal(inside.basin, 'court')
    assert.equal(outside.basin, 'sea')
    close(inside.surface, level, 1e-10)
    assert.ok(outside.surface < inside.surface - .1)
  }
})

test('half-lifted sluice reverses under rising head before the sea reaches the sill', () => {
  const s = ebb()
  s.gateTarget = .5
  run(s, 1.5)
  close(s.gate, .5, 1e-9)
  assert.ok(s.flow > 0 && s.court < SILL - .1)
  const outlet = () => s.sample(5.45, COURT.near - .5)
  const apron = () => s.sample(5.45, COURT.near + .5)
  assert.ok(outlet().vz > 0, 'wet stones near the blade should see an outgoing current')
  assert.ok(apron().vz > 0, 'outlet apron should receive the same outward flow')
  close(s.sample(3.9, COURT.near - .5).vz, 0, 1e-9)
  s.moon = 0
  let reversed = false
  for (let i = 0; i < 12 / STEP; ++i) {
    const before = s.court
    s.step(STEP)
    if (s.sea >= SILL || s.flow >= -.001) continue
    assert.ok(s.court > before && s.sea >= s.court - 1e-9)
    assert.ok(outlet().vz < 0)
    assert.ok(apron().vz < 0, 'the reversing jet also reaches the seaward side')
    close(s.diagnostics().spillFlow, 0, 1e-9)
    reversed = true
    break
  }
  assert.ok(reversed, 'returning tide should enter the open gate')
})

test('flow follows mechanical lift and persists as a raised gate winds closed', () => {
  const full = ebb(), cracked = ebb()
  full.gateTarget = 1
  cracked.gateTarget = .125
  full.step(STEP)
  cracked.step(STEP)
  assert.ok(full.gate > 0 && full.gate < cracked.gateTarget)
  close(full.gate, cracked.gate, 1e-10)
  close(full.flow, cracked.flow, 1e-10)
  run(full, .5)
  run(cracked, .5)
  assert.ok(full.flow > cracked.flow && cracked.flow > 0)
  assert.ok(full.court < cracked.court)
  const raised = full.gate
  full.gateTarget = 0
  full.step(STEP)
  assert.ok(full.gate > 0 && full.gate < raised && full.flow > 0)
  run(full, 1)
  assert.equal(full.gate, 0)
  close(full.flow, 0, 1e-10)
})

test('a film dries from exposure time and remembers the previous soak', () => {
  const s = createSim()
  const stone = () => s.sample(roadX(-5), -5)
  assert.ok(stone().depth > 0)
  assert.equal(stone().wetness, 1)
  assert.equal(stone().exposure, 0)
  s.moon = 1
  run(s, 7)
  const fresh = stone()
  assert.ok(fresh.depth === 0 && fresh.wetness > 0 && fresh.exposure > 0)
  run(s, 3)
  assert.ok(stone().wetness < fresh.wetness)
  close(stone().exposure, fresh.exposure + 3, 1e-8)
  s.moon = 0
  run(s, 12)
  assert.equal(stone().exposure, 0)
  s.moon = 1
  run(s, 7)
  assert.ok(stone().wetness > fresh.wetness, 'second ebb should retain more moisture')
  run(s, 120)
  assert.equal(stone().wetness, 0)
})

test('packed wetness agrees with CPU queries to the nearest byte across both basins', () => {
  const s = createSim()
  const texture = new Uint8Array(256 * 65)
  const threshold = s.sample(roadX(0), 0)
  assert.equal(threshold.exposure, 120)
  assert.equal(threshold.wetness, 0)
  assert.throws(() => writeWetness(s, new Uint8Array(256 * 64)), RangeError)
  for (const [moon, gate, duration] of [[1, 0, 2], [1, 0, 6], [1, 1, 2], [0, 1, 3]]) {
    s.moon = moon
    s.gateTarget = gate
    run(s, duration)
    writeWetness(s, texture)
    for (let row = 0; row < 65; ++row) {
      const z = row === 64 ? CROSSING : -55 + 48 * row / 63
      for (let column = 0; column < 256; ++column) {
        const y = -1 + column / 100
        const film = wetnessAt(s, z, y, row === 64)
        close(texture[row * 256 + column] / 255, film, .5 / 255 + 1e-10)
      }
    }
    const p = crossing(s)
    close(wetnessAt(s, CROSSING, p.bed, true), p.wetness, 1e-9)
  }
})

function snapshot(s: Tide) {
  return [s.moon, s.gate, s.gateTarget, s.tick, s.time, s.sea, s.court,
    s.flow, s.diagnostics(), crossing(s), s.sample(5.45, -6.8), s.sample(roadX(-24), -24)]
}

test('reset mid-drain restores the starting state and exposure history', () => {
  const s = ebb()
  s.gateTarget = 1
  run(s, 1)
  assert.ok(s.flow > 0)
  s.reset()
  const fresh = createSim()
  assert.deepEqual(snapshot(s), snapshot(fresh))
  s.moon = fresh.moon = 1
  run(s, 6)
  run(fresh, 6)
  assert.deepEqual(snapshot(s), snapshot(fresh))
})

// Integer tick commands isolate rendering cadence from hydraulic time. Read
// probes at frame boundaries too, to catch accidental mutation from rendering.
function replay(hz: number) {
  let seed = 0xface145
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
  const s = createSim()
  const frames = []
  const clock = new FixedClock()
  for (let frame = 0; frame <= hz * 24; ++frame) {
    clock.advance(frame * 1000 / hz, () => {
      if (s.tick % 13 === 0) s.moon = random()
      if (s.tick % 23 === 0) s.gateTarget = random()
      s.step(STEP)
      if (s.tick % 37 === 0) frames.push(snapshot(s))
    })
    s.sample(roadX(-5), -5)
    crossing(s)
  }
  assert.equal(s.tick, Math.round(24 / STEP))
  frames.push(snapshot(s))
  return frames
}

test('seeded tick replay matches exactly at 24, 30, 60 and 144 Hz', () => {
  const target = replay(60)
  for (const rate of [24, 30, 144]) assert.deepEqual(replay(rate), target)
})

test('ten tidal cycles with rapid reversals conserve volume and respect bed elevation', () => {
  const s = createSim()
  const initial = s.diagnostics().volume
  // Independently integrate discharge as a recorder would. The enclosed
  // floor covers 20 m². A 16 m² ramp floods between the paving and the sill.
  function stored(h: number) {
    const ramp = Math.max(0, Math.min(h, SILL) - .26)
    return 20 * (h + .57) + 8 * ramp ** 2 / (SILL - .26) + 16 * Math.max(0, h - SILL)
  }
  let expectedCourt = stored(HIGH)
  let boundary = 0
  const phases = [[1, 0, 7], [1, 1, 5], [0, .5, .25], [1, 0, .2], [0, 0, 15]]
  for (let cycle = 0; cycle < 10; ++cycle) {
    for (const [moon, gate, duration] of phases) {
      s.moon = moon
      s.gateTarget = gate
      for (let i = 0; i < Math.round(duration / STEP); ++i) {
        s.step(STEP)
        const d = s.diagnostics()
        expectedCourt -= (s.flow + d.spillFlow) * STEP
        boundary += d.outerFlow * STEP
        close(stored(s.court), expectedCourt, volumeTolerance)
        close(boundary, d.exchange, volumeTolerance)
        close(d.volume - initial, d.exchange, volumeTolerance)
        close(d.error, 0, volumeTolerance)
        assert.ok(d.volume >= 0 && s.gate >= 0 && s.gate <= 1)
        for (const h of [d.outer, d.mid, d.near, s.court]) {
          assert.ok(h >= LOW - 1e-8 && h <= HIGH + 1e-8, `level overshoot ${h}`)
        }
        const z = -(s.tick % 256) / 4
        const x = roadX(z) + 4 * Math.sin(s.tick)
        const p = s.sample(x, z)
        close(p.bed, bed(x, z), 1e-9)
        close(p.depth, Math.max(0, p.surface - p.bed), 1e-9)
        assert.ok(p.depth >= 0 && p.wetness >= 0 && p.wetness <= 1 && p.exposure >= 0)
        assert.ok(Number.isFinite(p.vx) && Number.isFinite(p.vz))
      }
    }
    close(s.court, HIGH, settleTolerance)
  }
})
