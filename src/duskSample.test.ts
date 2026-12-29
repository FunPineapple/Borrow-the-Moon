import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Mesh, MeshLambertMaterial, MeshStandardMaterial, REVISION, Scene, ShaderLib,
  type Material, type WebGLRenderer,
} from 'three'
import { displayPass } from './display'
import { duskSample } from './duskSample'

test('Only the supported CubeUV layout uses the dusk atlas coordinates', () => {
  const rider = new MeshStandardMaterial(), stone = new MeshLambertMaterial()
  const scene = new Scene(), renderer = {} as WebGLRenderer
  const mesh = new Mesh(undefined, [rider, stone])
  scene.add(mesh)
  const paint = displayPass(scene, renderer)
  try {
    assert.equal(duskSample('other layout'), 'other layout')
    for (const height of [null, 128, 256, 128]) {
      paint.prepare()
      for (const material of [rider, stone]) {
        const lib = material === rider ? ShaderLib.standard : ShaderLib.lambert
        const shader = { ...lib, uniforms: {}, envMapCubeUVHeight:height } as Parameters<Material['onBeforeCompile']>[0]
        material.onBeforeCompile(shader, renderer)
        const expected = REVISION === '180' && material === rider && height === 128
        assert.equal(shader.fragmentShader.includes('readDusk('), expected)
        if (material === rider) assert.equal(shader.fragmentShader.includes('#include <cube_uv_reflection_fragment>'), !expected)
        assert.equal(shader.uniforms.moonDisplay.value, false)
        material.dispose()
      }
    }
  } finally { mesh.geometry.dispose() }
})
