import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MathUtils, Mesh, Raycaster, Scene } from 'three'
import type { Context } from '../api'
import { COURT, roadY } from '../layout'
import { createSim } from '../sim'
import { createGate } from '../street/gate'
import { fragment } from './glsl'

// Read only the survey values used by the shader. Formatting and comments
// are immaterial, and the reference profile comes from the walking surface.
const shader = fragment.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|\s+/g, '')
function values(pattern: RegExp, count = 1) {
  const match = pattern.exec(shader)
  assert.ok(match, 'missing apron parameter ' + pattern)
  const result = match[1].split(',').map(Number)
  assert.ok(result.length === count && result.every(Number.isFinite), 'invalid ' + pattern)
  return result
}

test('refracted apron follows the road through the far court sill', () => {
  const run = values(/run=vec4\(([^)]+)\)/, 4)
  const rise = values(/rise=vec4\(([^)]+)\)/, 4)
  const station = values(/station-vec4\(([^)]+)\)/, 4)
  const [start] = values(/road=([\d.]+)\+/)
  for (let i = -40; i <= -40 * COURT.far; i++) {
    const s = i / 40
    let y = start
    for (let j = 0; j < run.length; j++) {
      y += rise[j] * MathUtils.smoothstep(s - station[j], 0, run[j])
    }
    assert.ok(Math.abs(y - roadY(-s)) < 1e-5, 'apron height at station ' + s)
  }
})

for (const quality of ['high', 'low'] as const) {
  test('refracted coping and both faces of the court return fit the masonry on ' + quality, () => {
    const [cap] = values(/cap=max\([^,]+,vPoint\.y-([\d.]+)\)/)
    const [outer] = values(/vec2\(bounds\.x([+-][\d.]+),bounds\.z\)/)
    const [inner] = values(/vec2\(bounds\.x([+-][\d.]+),bounds\.w\)/)
    const scene = new Scene()
    const gate = createGate({ scene, quality, sim: createSim(), keeper: { waiting: false },
      controls: { reduced: false } } as unknown as Context)
    try {
      scene.updateMatrixWorld(true)
      const wall = scene.getObjectByName('Tide-worn court')
      assert.ok(wall instanceof Mesh)
      const ray = new Raycaster()
      ray.far = 1
      // Chipped arrises and recessed mortar can displace a single hit.
      // Sample the crown and stagger side hits across three courses below it.
      for (const side of [-1, 0, 1]) {
        const errors: number[] = []
        const face = COURT.left + (side < 0 ? outer : inner)
        ray.ray.direction.set(-side, side ? 0 : -1, 0)
        for (let i = 1; i < 16; i++) {
          const z = MathUtils.lerp(COURT.near, COURT.far, i / 16)
          const y = side ? .99 - .34 * (i % 3) : 2
          ray.ray.origin.set(COURT.left + side * .5, y, z)
          const hit = ray.intersectObject(wall, false)[0]
          assert.ok(hit, 'missing stone on side ' + side + ' at z=' + z)
          errors.push(Math.abs(side ? hit.point.x - face : hit.point.y - cap))
        }
        const median = errors.sort((a, b) => a - b)[Math.floor(errors.length / 2)]
        assert.ok(median < (side ? .022 : .015), 'side ' + side + ' median error ' + median)
      }
    } finally {
      gate.dispose?.()
    }
  })
}
