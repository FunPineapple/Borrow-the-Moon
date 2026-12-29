import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, ShaderLib,
  type Material, type WebGLRenderer,
} from 'three'
import { displayPass } from './display'

test('Materials arriving in stages share one display switch across early and restored compilation', () => {
  const scene = new Scene()
  const renderer = {} as WebGLRenderer
  const paint = displayPass(scene, renderer)
  function compile(material: Material) {
    const shader = {
      uniforms: {}, fragmentShader: ShaderLib.standard.fragmentShader,
    } as Parameters<Material['onBeforeCompile']>[0]
    material.onBeforeCompile(shader, renderer)
    assert.equal(shader.fragmentShader.match(/uniform bool moonDisplay;/g)?.length, 1)
    return shader.uniforms.moonDisplay
  }
  const shore = new MeshStandardMaterial()
  scene.add(new Mesh(undefined, shore))
  paint.prepare()
  const first = compile(shore)
  assert.equal(first.value, false)
  const key = shore.customProgramCacheKey()
  const village = new MeshStandardMaterial()
  scene.add(new Mesh(undefined, [shore, village]))
  paint.prepare()
  paint.prepare()
  assert.equal(shore.customProgramCacheKey(), key)
  assert.equal(compile(village), first)
  shore.dispose()
  assert.equal(compile(shore), first)
  renderer.render = () => { assert.equal(first.value, true) }
  paint(new PerspectiveCamera())
  assert.equal(first.value, false)
})
