import assert from 'node:assert/strict'
import test from 'node:test'
import { ShaderChunk } from 'three'
import { path } from './hurricane'

test('The solid wall occludes the moon before the relief catches it',()=>{
  // A shader library update must not silently detach the visibility test.
  const incoming=path.indexOf('getDirectionalLightInfo( directionalLight, directLight );')
  const horizon=path.indexOf('dot(nonPerturbedNormal,directLight.direction)')
  const diffuse=path.indexOf('RE_Direct( directLight',incoming)
  assert.ok(ShaderChunk.normal_fragment_begin.includes('vec3 nonPerturbedNormal = normal;'))
  assert.ok(incoming>=0&&incoming<horizon&&horizon<diffuse)
  const gate=path.slice(incoming,horizon)
  assert.ok(gate.includes('UNROLLED_LOOP_INDEX == 0'))
  assert.ok(gate.includes('surfaceID==0.')&&gate.includes('upright>.92'))
})
