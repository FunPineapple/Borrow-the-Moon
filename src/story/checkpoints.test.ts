import assert from 'node:assert/strict'
import test from 'node:test'
import { STEP, type Context } from '../api'
import { createCheckpoints } from './checkpoints'
import { advanceStory, opening, stops } from './state'

const key = 'borrow-the-moon.completed.v1'

function profile(initial: string | null = null) {
  const reads: string[] = [], writes: string[][] = []
  const storage = {
    getItem(name: string) {
      reads.push(name)
      return name === key ? initial : null
    },
    setItem(name: string, value: string) {
      writes.push([name, value])
      if (name === key) initial = value
    },
  }
  return { reads, writes, visit: (search = '') => createCheckpoints(search, () => storage) }
}

test('all seven bookmarks require exactly the saved completion value', () => {
  for (const name of stops) {
    const url = '?chapter=' + name + '&quality=low'
    for (const value of [null, '', 'false', '1', 'True', 'true ', '"true"', '{"completed":true}']) {
      const locked = profile(value).visit(url)
      assert.equal(locked.unlocked, false)
      assert.equal(locked.allowed(name), false)
      assert.equal(locked.bookmark, null)
      assert.equal(locked.query.has('chapter'), false)
      assert.equal(locked.query.get('quality'), 'low')
      assert.equal(locked.fixed, false)
    }
    const replay = profile('true').visit(url)
    assert.ok(replay.unlocked && replay.allowed(name))
    assert.equal(replay.bookmark, name)
  }
  for (const invalid of ['', 'home', 'Gate', 'constructor']) {
    const replay = profile('true').visit('?chapter=' + invalid)
    assert.equal(replay.allowed(invalid), false)
    assert.equal(replay.bookmark, null)
  }
  for (const mode of ['manual', 'capture', 'quality=capture']) {
    const fresh = profile().visit('?chapter=bell&' + mode)
    assert.ok(fresh.fixed && !fresh.bookmark && !fresh.allowed('bell'))
  }
})

test('the return must last through the ending cue, then reversal and restart keep replays', () => {
  const player = profile()
  const access = player.visit('?chapter=return')
  const ctx = { story: opening(), keeper: { home: false, z: 0 }, sim: { moon: 0, sea: 1.4 } } as Context
  const step = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      advanceStory(ctx, STEP)
      access.observe(ctx)
    }
  }
  step(120)
  ctx.keeper.home = true
  ctx.sim.moon = 1
  step(120)
  ctx.sim.moon = 0
  ctx.sim.sea = 1.345
  step(120)
  assert.equal(ctx.story!.finish, 0)
  ctx.sim.sea = 1.4
  step(52)
  ctx.sim.moon = .1
  step(1)
  assert.equal(ctx.story!.finish, 0)
  ctx.sim.moon = 0
  step(52)
  assert.ok(!access.unlocked && stops.every(name => !access.allowed(name)))
  assert.deepEqual(player.writes, [])
  step(1)
  assert.ok(access.unlocked && stops.every(name => access.allowed(name)))
  assert.equal(access.bookmark, null, 'the ignored URL cannot pull the player away from the ending')
  step(120)
  ctx.sim.moon = 1
  step(1)
  ctx.story = opening()
  ctx.keeper.home = false
  step(1)
  assert.ok(access.allowed('gate'))
  assert.deepEqual(player.reads, [key])
  assert.deepEqual(player.writes, [[key, 'true']])
  assert.equal(player.visit('?chapter=return').bookmark, 'return')
  assert.equal(profile().visit('?chapter=return').bookmark, null, 'another profile starts fresh')
})

test('classic can neither use nor earn story checkpoints', () => {
  const ctx = { keeper: { home: true }, story: { finish: 10 } } as Context
  for (const value of [null, 'true']) {
    const player = profile(value)
    const classic = player.visit('?classic&chapter=return')
    classic.observe({ keeper: ctx.keeper })
    classic.observe(ctx)
    assert.ok(!classic.unlocked && !classic.bookmark && !classic.allowed('return'))
    assert.deepEqual(player.reads, [])
    assert.deepEqual(player.writes, [])
  }
})

test('blocked storage, denied reads and quota failures allow replay for this page only', () => {
  for (const failure of ['unavailable', 'getter', 'read', 'quota']) {
    let attempts = 0
    const visit = () => createCheckpoints('?chapter=bell', () => {
      if (failure === 'unavailable') return
      if (failure === 'getter') throw new DOMException('Blocked', 'SecurityError')
      return {
        getItem() {
          if (failure === 'read') throw new DOMException('Blocked', 'SecurityError')
          return null
        },
        setItem() {
          attempts++
          throw new DOMException('Full', 'QuotaExceededError')
        },
      }
    })
    const page = visit()
    assert.ok(!page.bookmark && !page.allowed('bell'))
    const ctx = { keeper: { home: true }, story: { finish: 1 } } as Context
    page.observe(ctx)
    page.observe(ctx)
    ctx.keeper.home = false
    ctx.story = opening()
    page.observe(ctx)
    assert.ok(page.allowed('bell') && !visit().allowed('bell'))
    assert.equal(attempts, failure === 'quota' || failure === 'read' ? 1 : 0)
  }
})
