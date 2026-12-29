import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Color, FogExp2, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, ShaderLib,
  type Material, type WebGLRenderer,
} from 'three'
import { displayPass } from './display'

type Shader = Parameters<Material['onBeforeCompile']>[0]
function compile(material: Material, renderer: WebGLRenderer) {
  const shader = { uniforms: {}, fragmentShader: ShaderLib.standard.fragmentShader } as Shader
  material.onBeforeCompile(shader, renderer)
  return shader
}

test('Display shading keeps custom surface hooks and honors opt-outs from tone mapping', () => {
  const scene = new Scene(), renderer = {} as WebGLRenderer
  const lit = new MeshStandardMaterial(), unlit = new MeshStandardMaterial({toneMapped: false})
  let calls = 0
  lit.customProgramCacheKey = () => 'tarnish'
  lit.onBeforeCompile = shader => { calls++; shader.uniforms.tarnish = {value: .75} }
  scene.add(new Mesh(undefined, [lit, unlit]), new Mesh(undefined, lit))
  displayPass(scene, renderer)
  const a = compile(lit, renderer), b = compile(unlit, renderer)
  assert.equal(calls, 1)
  assert.match(lit.customProgramCacheKey(), /tarnish/)
  assert.equal(a.uniforms.tarnish.value, .75)
  assert.match(a.fragmentShader, /ACESFilmicToneMapping/)
  assert.doesNotMatch(b.fragmentShader, /ACESFilmicToneMapping/)
  assert.match(a.fragmentShader, /sRGBTransferOETF/)
  assert.match(b.fragmentShader, /sRGBTransferOETF/)
  assert.equal(a.uniforms.moonDisplay, b.uniforms.moonDisplay)
  assert.equal(compile(lit, renderer).uniforms.moonDisplay, a.uniforms.moonDisplay)
})

test('Linear fog, background and reflection state survive both normal and failed display draws', () => {
  const scene = new Scene(), camera = new PerspectiveCamera()
  const lit = new MeshStandardMaterial()
  scene.add(new Mesh(undefined, lit))
  const sky = scene.background = new Color(0x8667a9)
  const fog = scene.fog = new FogExp2(0x967b94, .003)
  const haze = fog.color
  let fail = false
  const renderer = {} as WebGLRenderer
  renderer.render = () => {
    assert.equal(shader.uniforms.moonDisplay.value, true)
    assert.deepEqual(scene.background, sky.clone().convertLinearToSRGB())
    assert.deepEqual(fog.color, haze.clone().convertLinearToSRGB())
    if (fail) throw Error('stopped frame')
  }
  const paint = displayPass(scene, renderer)
  const shader = compile(lit, renderer)
  paint(camera)
  assert.equal(shader.uniforms.moonDisplay.value, false)
  assert.equal(fog.color, haze)
  assert.equal(scene.background, sky)
  haze.setHex(0x673958)
  fail = true
  assert.throws(() => paint(camera), /stopped frame/)
  assert.equal(shader.uniforms.moonDisplay.value, false)
  assert.equal(fog.color, haze)
  assert.equal(scene.background, sky)
})
