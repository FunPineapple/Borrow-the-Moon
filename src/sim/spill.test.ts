import assert from 'node:assert/strict'
import test from 'node:test'
import { STEP } from '../api'
import { COURT, roadX } from '../layout'
import { createSim } from './harbor'

test('each road crest follows its local pressure through quick tide reversals', () => {
  const s = createSim()
  let opposing = 0
  const run = (moon: number, ticks: number) => {
    s.moon = moon
    for (let i = 0; i < ticks; i++) {
      s.step(STEP)
      for (const z of [COURT.near, COURT.far]) {
        const normal = z === COURT.far ? -1 : 1
        const sea = s.sample(0, z).surface
        const p = s.sample(roadX(z) - .26, z - normal * .4)
        if (s.gate !== 0 || p.depth < .005 || Math.abs(s.court - sea) < 1e-9) continue
        if (Math.max(s.court, sea) <= 1.14) assert.equal(p.vz, 0)
        else {
          assert.ok(normal * p.vz * (s.court - sea) > 0, 'uphill current at tick ' + s.tick)
          if ((s.court - sea) * s.diagnostics().spillFlow < -1e-6) opposing++
        }
      }
      assert.ok(Math.abs(s.diagnostics().error) < 1e-7)
    }
  }
  for (let i = 0; i < 10; i++) {
    run(1, 18 + i % 4)
    run(0, 19 + i % 3)
  }
  assert.ok(opposing > 0)
  run(1, 480)
  s.gateTarget = .04
  run(1, 54)
  s.gateTarget = 0
  run(1, 140)
  run(.137, 570)
  s.reset()
  assert.equal(s.sample(roadX(COURT.far), COURT.far + .4).vz, 0)
})
