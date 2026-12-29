import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Keeper, Sim } from '../api'
import { roadX } from '../layout'
import { bootGround, onTimber } from './ground'

test('only the wooden side flights and decks answer with a board', () => {
  for (const site of [-7, -13, -16, -21, -26, -31, -36, -41, -46, -51, -56]) {
    const timber = [-21, -26, -31, -36, -41, -51, -56].includes(site)
    assert.equal(onTimber(roadX(site), site), false)
    assert.equal(onTimber(roadX(site) + .8, site), timber)
    assert.equal(onTimber(roadX(site) + 2.15, site), timber && site !== -31)
    assert.equal(onTimber(roadX(site) + 2.8, site), false)
    assert.equal(onTimber(roadX(site) + .8, site - .36), false)
  }
})

test('a damp heel softens on the stone and only standing water gives spray', () => {
  const keeper = {x: 0, z: 0, yaw: 0, speed: 1.68} as Keeper
  let depth = 0
  const sim = {sample: (x: number, z: number) => {
    assert.equal(z, -.365)
    return {bed: 1.72, depth: x > 0 ? depth : 0, wetness: 1}
  }} as Sim
  const contact = bootGround(keeper, sim)
  assert.equal(contact(1).wet, .21)
  assert.equal(contact(1).splash, 0)
  depth = .004
  assert.equal(contact(1).splash, 0)
  depth = .022
  assert.ok(contact(1).splash > 0)
  assert.equal(contact(2).splash, 0)
  keeper.speed = .2
  assert.equal(contact(1).splash, 0)
})
