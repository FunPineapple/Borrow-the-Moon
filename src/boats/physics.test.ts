import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Vector3 } from 'three'
import type { Sim } from '../api'
import { Dinghy } from './physics'
import { Watermark } from './watermark'
import { bollards, mooringLines, tiePoint } from './moorings'

const dt = 1 / 60
const synthetic = {
  beam: () => 1.4,
  hullBed: (x: number, z: number) => Math.abs(x) > .3 && z > 1.5 ? Infinity : -.34 + .06 * z * z + Math.abs(x) * .6,
  bowEye: () => new Vector3(0, .42, 2),
}
const berth = { x: -4.4, z: -5.1, length: 4, yaw: -.68 }
const floor = (x: number, z: number) => -.5 + .03 * Math.sin(x + z) - .04 * (z + 5)

function fixture() {
  const sim: Sim = {
    moon: 0, gateTarget: 0, gate: 0, gateByHand: false, gateVelocity: 0,
    sea: 1.46, court: 1, flow: 0, time: 0, tick: 0,
    reset() { this.tick = this.time = 0; this.sea = 1.46 },
    step(dt) { this.time += dt; this.tick++ },
    sample(x, z) {
      const bed = floor(x, z)
      return { bed, surface: this.sea, depth: Math.max(0, this.sea - bed),
        vx: 0, vz: 0, basin: 'sea', wetness: 0, exposure: 0 }
    },
  }
  const boat = new Dinghy(berth, 0, synthetic, tiePoint(0, floor), sim)
  const tick = () => {sim.step(dt); boat.step(sim, dt)}
  return { sim, boat, tick }
}

test('Bows lift and pivot during repeat tides, no sample crosses the bed', () => {
  const { sim, boat, tick } = fixture()
  const world = new Vector3()
  let taut = 0, slack = 0, partial = 0, pivot = 0
  const angles = new Euler(0, 0, 0, 'YXZ')
  const dry = new Euler(0, 0, 0, 'YXZ')
  for (let cycle = 0; cycle < 10; cycle++) {
    for (let t = 0; t <= 960; t++) {
      sim.sea = 1.46 - 2.4 * Math.min(1, t / 360, (960 - t) / 360)
      tick()
      for (const contact of boat.contacts) {
        world.copy(contact).applyQuaternion(boat.rotation).add(boat.position)
        assert.ok(world.y >= floor(world.x, world.z) - .001)
      }
      const length = world.copy(boat.eye).applyQuaternion(boat.rotation).add(boat.position).distanceTo(boat.anchor)
      taut = Math.max(taut, boat.tension)
      slack = Math.max(slack, boat.cable - length)
      assert.ok(length <= boat.cable + .14)
      if (t === 600) {
        assert.ok(boat.grounded)
        assert.equal(boat.flotation, 0)
        dry.setFromQuaternion(boat.rotation)
      }
      if (t > 600 && boat.grounded && boat.flotation > 0 && boat.flotation < 1) {
        partial++
        angles.setFromQuaternion(boat.rotation)
        pivot = Math.max(pivot, Math.abs(angles.x - dry.x))
      }
      if (t === 960) {
        assert.ok(!boat.grounded && boat.flotation === 1)
        assert.ok(Math.abs(boat.position.y - sim.sea) < .07)
      }
    }
  }
  assert.ok(taut > .1)
  assert.ok(slack > .25)
  assert.ok(partial > 10)
  assert.ok(pivot > .008)
})

test('Wet bilge follows hull roll, dries gradually and clears on reset', () => {
  const { boat, sim } = fixture()
  const mark = new Watermark(1.4, 4)
  mark.soak(boat, sim, 0)
  assert.deepEqual(mark.film.toArray(), [0,0,0,0])
  boat.rotation.setFromEuler(new Euler(0, 0, .18))
  mark.soak(boat, sim, dt)
  assert.ok(mark.film.x > .1 && Math.abs(mark.film.y + .011 * dt) < 1e-6)
  sim.sea = -.94
  const start = mark.film.x
  for (let i = 0; i < 600; i++) mark.soak(boat, sim, dt)
  assert.ok(Math.abs(mark.film.x - (start - .11)) < .001)
  sim.reset()
  boat.reset(sim)
  mark.soak(boat, sim, 0)
  assert.deepEqual(mark.film.toArray(), [0,0,0,0])
})

test('Mooring buffers stay finite and allocated once, reset reproduces first heave', () => {
  const { boat, sim, tick } = fixture()
  const lines = mooringLines([boat], floor)
  const posts = bollards([boat])
  assert.ok(posts.geometry.getAttribute('position').count > 100)
  const first = lines.mesh.geometry.getAttribute('position')
  function sample() {
    for (let i = 0; i < 240; i++) {
      tick()
      lines.update(0, boat.position, boat.rotation)
    }
    return [boat.position.toArray(), boat.rotation.toArray(), boat.tension]
  }
  const pose = sample()
  sim.reset()
  boat.reset(sim)
  assert.deepEqual(sample(), pose)
  assert.equal(first, lines.mesh.geometry.getAttribute('position'))
  assert.ok(first.array.every(Number.isFinite))
})
