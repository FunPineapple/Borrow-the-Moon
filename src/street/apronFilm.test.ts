import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DataTexture, PerspectiveCamera, Scene, ShaderChunk, ShaderLib, Vector3, type Material, type WebGLRenderer,
} from 'three'
import { STEP, type Context } from '../api'
import { createSim } from '../sim'
import { wetMap } from '../terrain/wetMap'
import { apron } from '../water/apron'
import { apronField } from '../water/apronField'
import { granite } from './film'

type Shader = Parameters<Material['onBeforeCompile']>[0]

// The film must share the directional sample, including receiveShadow
// and Three's unrolled-loop guard. Undo only the two local insertions.
function checkLightLoop(fragment: string) {
  const stock = ShaderChunk.lights_fragment_begin
  const sample = 'getShadow( directionalShadowMap['
  assert.equal(fragment.split(sample).length, 2, 'expected one directional shadow lookup')
  assert.ok(fragment.includes('float moonVisibility=1.;'))
  assert.ok(fragment.includes('moonVisibility=( directLight.visible && receiveShadow ) ? ' + sample))
  assert.ok(fragment.includes('directLight.color*=moonVisibility;'))
  assert.ok(fragment.includes('directLight.color*=oilVisibility;'))
  const restored = fragment
    .replace('\ndirectLight.color*=oilVisibility;', '')
    .replace('moonVisibility=( directLight.visible', 'directLight.color *= ( directLight.visible')
    .replace('\ndirectLight.color*=moonVisibility;', '')
  assert.equal(restored.split(stock).length, 2, 'stock light loop changed')
}

for (const quality of ['high','low'] as const) {
  test('The street shares water registered after compilation on ' + quality, () => {
    const scene = new Scene(), sim = createSim()
    const ctx = {
      scene, sim, quality, camera: new PerspectiveCamera(), moonPosition: new Vector3(2,3,1),
      keeper: { x: 0, y: 1.72, z: 0, lantern: new Vector3() }, controls: { reduced: true },
    } as unknown as Context
    const street = granite(ctx), texture = new DataTexture()
    const bind = () => {
      const { vertexShader, fragmentShader } = ShaderLib.standard
      const shader = { uniforms: {}, vertexShader, fragmentShader } as Shader
      street.material.onBeforeCompile(shader, {} as WebGLRenderer)
      checkLightLoop(shader.fragmentShader)
      assert.equal(shader.fragmentShader.split(apronField).length, 2)
      assert.ok(shader.uniforms.uWetHistory.value === wetMap(sim), 'shared wet history')
      return shader.uniforms
    }
    try {
      const first = bind()
      const water = apron(scene)
      assert.equal(first.uApronWeight.value, 0)
      assert.ok(first.uApron === water.uApron, 'bound inlet texture')
      assert.ok(first.uApronWeight === water.uApronWeight, 'bound water weight')
      assert.ok(first.uApronAgeWeight === water.uApronAgeWeight, 'bound age weight')
      water.uApron.value = texture
      water.uApronWeight.value = 1
      water.uApronAgeWeight.value = 1
      sim.moon = 1
      for (let tick = 0; tick < 60; tick++) sim.step(STEP)
      street.render()
      assert.equal(first.uTime.value, 0)
      assert.equal(first.uTide.value.z, sim.sea)
      assert.ok(first.uApron.value === texture, 'late texture assignment')
      assert.equal(first.uApronWeight.value, 1)
      const rebound = bind()
      assert.ok(rebound.uApron === water.uApron, 'texture retained on recompile')
      water.uApronWeight.value = 0
      assert.equal(rebound.uApronWeight.value, 0)
      assert.equal(first.uApronWeight.value, 0)
      assert.equal(first.uApronAgeWeight.value, 1)
      assert.equal(rebound.uApronAgeWeight.value, 1)
      assert.ok(apron(new Scene()).uApron.value === null, 'independent scene starts empty')
    } finally {
      street.dispose()
      wetMap(sim).dispose()
      texture.dispose()
    }
  })
}
