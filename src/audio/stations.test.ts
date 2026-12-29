import assert from 'node:assert/strict'
import test from 'node:test'
import { opening } from '../story/state'
import { stationEvents } from './stations'

test('optical drums produce travel ticks and one clearance per lock', () => {
  const s = opening(), heard: string[] = []
  const events = stationEvents(s, false, (event, i) => heard.push(event + i))
  s.aim[0] += .03
  events.update(.1, false)
  assert.equal(heard.length, 0)
  s.aim[0] += .01
  events.update(.2, false)
  s.aim[0] += .2
  s.aim[1] -= .1
  events.update(.21, false)
  assert.deepEqual(heard, ['detent0', 'detent1'])
  s.lit[0] = true
  events.update(.5, false)
  s.lit[1] = true
  events.update(.6, false)
  s.aim[0] = 0
  for (let i = 1; i < 100; i++) events.update(i, false)
  assert.deepEqual(heard, ['detent0', 'detent1', 'lock0', 'lock1'])
})

test('bell follows the clapper, only once even when the rope is worked again', () => {
  const s = opening(), heard: string[] = []
  const events = stationEvents(s, false, event => heard.push(event))
  s.pull = .9
  events.update(.5, false)
  s.pull = 1
  s.bell = .99
  events.update(.8, false)
  assert.deepEqual(heard, ['pull', 'pull'])
  s.bell = 1
  events.update(1, false)
  s.bell = 0
  s.pull = 0
  events.update(2, false)
  s.bell = 1
  events.update(3, true)
  events.update(4, true)
  assert.deepEqual(heard, ['pull', 'pull', 'bell', 'answer'])
})

test('a fast bell pull slides between grips and a fresh pull takes up immediately', () => {
  const s = opening(), grips: boolean[] = []
  const events = stationEvents(s, false, (event, _, sliding) => {
    if (event === 'pull') grips.push(!sliding)
  })
  for (let i = 1; i <= 3; i++) {
    s.pull = i * .18
    events.update(i * .11, false)
  }
  s.pull = 0
  events.update(.37, false)
  s.pull = .2
  events.update(.44, false)
  assert.deepEqual(grips, [true, false, true, true])
})

test('restored checkpoints are silent and starting again re-arms the bell', () => {
  const s = opening(), heard: string[] = []
  const events = stationEvents(s, false, event => heard.push(event))
  s.lit = [true, true]
  s.aim = [.4, .52]
  s.bell = s.pull = 1
  events.reset(true)
  events.update(8, true)
  assert.equal(heard.length, 0)
  Object.assign(s, opening(s))
  events.reset(false)
  events.update(.02, false)
  s.bell = 1
  events.update(.8, false)
  assert.deepEqual(heard, ['bell'])
})
