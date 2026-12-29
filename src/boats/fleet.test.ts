import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Mesh, Vector3 } from 'three'
import { BOATS, bed } from '../layout'
import { createSim } from '../sim'
import * as clinker from './hulls'
import { tiePoint } from './moorings'
import { Dinghy } from './physics'

test('The three hulls settle, pivot, rise, and retain cable slack at low tide', () => {
  const sim = createSim()
  const boats = BOATS.map((origin, i) => new Dinghy(origin, i, clinker, tiePoint(i, bed), sim))
  assert.equal(boats.length, 3)
  const observations = boats.map(() => ({
    slack: 0, tension: 0, heel: 0, pivot: 0, angle: 0, contact: Infinity,
  }))
  const world = new Vector3()
  const euler = new Euler(0, 0, 0, 'YXZ')
  for (let i = 0; i < 1440; i++) {
    sim.moon = i < 720 ? 1 : 0
    sim.step(1 / 60)
    boats.forEach((b, j) => {
      const s = observations[j]
      b.step(sim, 1 / 60)
      for (const c of b.contacts) {
        world.copy(c).applyQuaternion(b.rotation).add(b.position)
        s.contact = Math.min(s.contact, world.y - bed(world.x, world.z))
      }
      euler.setFromQuaternion(b.rotation)
      const length = world.copy(b.eye).applyQuaternion(b.rotation).add(b.position).distanceTo(b.anchor)
      s.slack = Math.max(s.slack, b.cable - length)
      s.tension = Math.max(s.tension, b.tension)
      assert.ok(length <= b.cable + .16)
      assert.ok(Math.abs(b.position.y - b.previous.y) < .065)
      if (i === 719) {
        assert.ok(b.grounded)
        s.angle = euler.x
        s.heel = Math.abs(euler.z)
      }
      if (i > 719 && b.grounded && b.flotation > 0) {
        s.pivot = Math.max(s.pivot, Math.abs(euler.x - s.angle))
      }
      if (i === 1439) {
        assert.ok(!b.grounded && b.flotation === 1)
        assert.ok(Math.abs(b.position.y - sim.sea) < .06)
      }
    })
  }
  observations.forEach((s, i) => {
    assert.ok(boats[i].contacts.length >= 21)
    assert.ok(s.slack > .2 && s.tension > .05)
    assert.ok(s.heel > .04 && s.pivot > .003)
    assert.ok(s.contact > -.002)
  })
})

test('Stern clears the sandbar on approach and timber reaches the beach at rest', () => {
  const sim = createSim()
  const bodies = BOATS.map((origin, i) => new Dinghy(origin, i, clinker, tiePoint(i, bed), sim))
  const hulls = bodies.map((body, i) => clinker.createHull(i, body.origin.length))
  function minimumHeight(body: Dinghy, i: number) {
    const p = new Vector3()
    let lowest = Infinity
    hulls[i].traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const positions = obj.geometry.getAttribute('position')
      for (let j = 0; j < positions.count; j++) {
        p.fromBufferAttribute(positions, j)
        if (p.y > 0) continue
        p.applyQuaternion(body.rotation).add(body.position)
        lowest = Math.min(lowest, p.y - bed(p.x, p.z))
      }
    })
    return lowest
  }
  sim.moon = 1
  for (let j = 0; j < 780; j++) {
    sim.step(1 / 60)
    for (const body of bodies) body.step(sim, 1 / 60)
    // Plover's transom used to cross the beach by 31 mm halfway through the ebb.
    if (j === 296) assert.ok(minimumHeight(bodies[2], 2) > -.02)
  }
  bodies.forEach((body, i) => {
    const lowest = minimumHeight(body, i)
    // Allow the runner corners to sink a little into shingle between probes.
    assert.ok(lowest < .02 && lowest > -.02, 'Hull ' + i + ' signed mesh gap ' + lowest)
  })
})

test('Original clinker models use batched finite geometry with attached bow eyes', () => {
  BOATS.forEach((origin, i) => {
    const hull = clinker.createHull(i, origin.length)
    const eye = clinker.bowEye(origin.length)
    const point = new Vector3()
    let triangles = 0, calls = 0, distance = Infinity
    hull.updateMatrixWorld()
    hull.traverse(obj => {
      if (!(obj instanceof Mesh)) return
      const g = obj.geometry, pos = g.getAttribute('position')
      calls += Array.isArray(obj.material) ? g.groups.length : 1
      triangles += (g.index?.count ?? pos.count) / 3
      assert.ok(pos.array.every(Number.isFinite))
      assert.ok(g.getAttribute('normal').array.every(Number.isFinite))
      for (let k = 0; k < pos.count; k++) {
        point.fromBufferAttribute(pos, k).applyMatrix4(obj.matrixWorld)
        distance = Math.min(distance, point.distanceTo(eye))
      }
    })
    assert.ok(calls > 0 && calls <= 4)
    assert.ok(triangles > 1000 && triangles <= 24000)
    assert.ok(distance < .05)
  })
})
