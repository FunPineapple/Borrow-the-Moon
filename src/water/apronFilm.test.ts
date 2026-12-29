import assert from 'node:assert/strict'
import test from 'node:test'
import { DataUtils, MeshStandardMaterial, Scene } from 'three'
import { STEP, type Context } from '../api'
import { createPavers } from '../street/pavers'
import { createPosts } from '../street/posts'
import { apron, makeApron } from './apron'
import { DZ, NX, Z0 } from './runlet'

test('a turn short of the middle leaves the stone dry through replay and redraw', () => {
  const scene = new Scene(), sim = { sea: .7 }
  const ctx = { scene, sim, quality: 'low' } as unknown as Context
  const material = new MeshStandardMaterial()
  const paving = createPavers(ctx, material), posts = createPosts(ctx, material)
  const early = apron(scene)
  const front = makeApron(ctx)
  const map = early.uApron.value!
  let disposed = false
  map.addEventListener('dispose', () => { disposed = true })
  try {
    const data = map.image.data as Uint16Array
    const center = 4 * (Math.round((-5 - Z0) / DZ) * NX + NX / 2)
    const age = () => 6 / DataUtils.fromHalfFloat(data[center + 3]) - 6
    const replay = (draw: boolean) => {
      sim.sea = .7
      front.reset()
      for (let i = 0; i < 120; i++) {
        // Even a wave over a low joint cannot cross ten cells in one tick.
        sim.sea = i === 0 ? .936 : .7
        front.update(STEP)
        if (draw) front.render(.3)
      }
      front.render(1)
    }
    replay(true)
    assert.ok(early === apron(scene) && map === early.uApron.value)
    assert.ok(early.uApronWeight.value < .01 && early.uApronAgeWeight.value > .99)
    assert.ok(age() > 119 && Math.abs(1 + DataUtils.fromHalfFloat(data[center]) - .872) < .0001)
    const snapshot = data.slice(), version = map.version
    front.update(0)
    front.render(.1)
    front.render(.9)
    assert.equal(map.version, version)
    replay(false)
    assert.ok(snapshot.every((v, i) => data[i] === v), 'seeking changed the stored film')
    sim.sea = 1.46
    front.reset()
    front.render(1)
    assert.equal(age(), 0)
    assert.equal(early.uApronAgeWeight.value, 0)
  } finally {
    front.dispose()
    paving.dispose?.()
    posts.dispose?.()
    material.dispose()
  }
  assert.ok(disposed && early.uApron.value === null)
})
