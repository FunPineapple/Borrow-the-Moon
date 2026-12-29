import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Scene, ShaderLib, type Material, type WebGLRenderer } from 'three'
import { displayPass } from './display'
import { gulls } from './sky/air/gull'
import { pilotLights } from './story/pilots'
import { opening } from './story/state'
import { finish } from './story/workshop'

test('The casting and undecorated rigid surfaces share a program but keep independent finishes', () => {
  const scene = new Scene(), renderer = {} as WebGLRenderer
  const flock = gulls(), plain = flock.object.material
  const metal = finish(), mesh = new Mesh(undefined, metal)
  const sources = pilotLights(opening()), pilot = finish(sources)
  scene.add(flock.object, mesh, new Mesh(mesh.geometry, pilot))
  const paint = displayPass(scene, renderer)
  try {
    assert.equal(flock.object.geometry.getAttribute('alloy'), undefined)
    assert.ok('defaultAttributeValues' in plain)
    assert.deepEqual(plain.defaultAttributeValues, { alloy:[0] })
    assert.equal(plain.roughness, .88)
    for (let i = 0; i < 2; ++i) {
      paint.prepare()
      type Program = Parameters<Material['onBeforeCompile']>[0]
      const [casting, gull, line]:Program[] = [metal, plain, pilot].map((material:Material):Program => {
        const shader = { ...ShaderLib.standard, uniforms:{} } as Program
        material.onBeforeCompile(shader, renderer)
        material.dispose()
        return shader
      })
      assert.equal(metal.customProgramCacheKey(), plain.customProgramCacheKey())
      assert.equal(metal.customProgramCacheKey(), pilot.customProgramCacheKey())
      assert.ok(casting.vertexShader === gull.vertexShader && casting.fragmentShader === gull.fragmentShader)
      assert.ok(casting.vertexShader === line.vertexShader && casting.fragmentShader === line.fragmentShader)
      assert.ok(line.uniforms.uPilot.value === sources)
      sources[0].w = .25 + .5*i
      assert.equal(line.uniforms.uPilot.value[0].w, .25 + .5*i)
      assert.deepEqual(casting.uniforms.uPilot.value, new Float32Array(12))
      assert.deepEqual(gull.uniforms.uPilot.value, new Float32Array(12))
      assert.ok(casting.fragmentShader.includes('if(uCasting)'))
      assert.equal(casting.uniforms.uCasting.value, true)
      assert.equal(gull.uniforms.uCasting.value, false)
      assert.ok(casting.uniforms.moonDisplay === gull.uniforms.moonDisplay)
    }
  } finally { flock.dispose(); mesh.geometry.dispose() }
})
