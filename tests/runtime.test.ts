import { test } from 'node:test'
import { equal, ok } from 'node:assert/strict'
import { FixedClock } from '../src/clock'
import { STEP } from '../src/api'

test('the clock interpolates and advances exactly 3600 ticks per uninterrupted minute', () => {
  for (const fps of [12, 24, 30, 50, 60, 75, 90, 120, 144]) {
    let count = 0
    const clock = new FixedClock()
    const tick = () => { count++ }
    for (let i = 0; i <= 60 * fps; i++) {
      clock.advance(i * 1000 / fps, tick)
      ok(clock.alpha >= 0 && clock.alpha < 1)
      ok(Math.abs(count + clock.alpha - i / fps / STEP) < 1e-8)
    }
    equal(count, 3600)
    equal(clock.dropped, 0)
  }
})

test('a background pause, a foreground stall and a replay have distinct clock behavior', () => {
  const clock = new FixedClock()
  let count = 0
  const tick = () => { count++ }
  clock.advance(0, tick)
  clock.advance(25, tick)
  clock.pause()
  clock.advance(100_000, tick)
  equal(count, 1)
  ok(Math.abs(clock.alpha - 0.5) < 1e-8)
  equal(clock.dropped, 0)
  clock.advance(101_000, tick)
  equal(count, 13)
  ok(Math.abs(clock.dropped - .8) < 1e-8)
  clock.reset()
  equal(clock.alpha, 0)
  equal(clock.dropped, 0)
  clock.advance(102_000, tick)
  equal(count, 13)
})
