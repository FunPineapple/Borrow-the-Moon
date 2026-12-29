import { strict as assert } from 'node:assert'
import test from 'node:test'
import { ShaderChunk } from 'three'
import { shadowSampling } from './display'

test('Only the moon shadow fades at the moving coverage boundary', () => {
  const chunk = ShaderChunk.shadowmap_pars_fragment
  const original = chunk.slice(chunk.indexOf('float getPointShadow('))
  const coord = shadowSampling.indexOf('shadowCoord.xyz /= shadowCoord.w;')
  const edge = shadowSampling.indexOf('shadowIntensity *= coverage.x * coverage.y;')
  assert.ok(coord > 0 && edge > coord && edge < shadowSampling.indexOf('bool inFrustum'))
  assert.ok(original.length > 200)
  assert.ok(shadowSampling.endsWith(original))
  assert.ok(!chunk.includes('vec2 border'))
})
