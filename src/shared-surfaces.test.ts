import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DataTexture, DoubleSide, Group, Mesh, MeshStandardMaterial, Scene, ShaderLib,
  type Material, type WebGLRenderer,
} from 'three'
import boats from './boats'
import { displayPass } from './display'
import { createSim } from './sim'
import { opening } from './story/state'
import { foulCourt } from './street/gateFouling'
import { loft } from './terrain/quayhouse/loft'
import { coat } from './terrain/tidemark/life'
import { wetMap } from './terrain/wetMap'

type Shader = Parameters<Material['onBeforeCompile']>[0]
const renderer = {} as WebGLRenderer
function materialOf(scene: Scene, name: string) {
  const mesh = scene.getObjectByName(name)
  assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial, name)
  return mesh.material as MeshStandardMaterial
}

function checkFamily(materials: MeshStandardMaterial[]) {
  const shaders = materials.map(material => {
    const { vertexShader, fragmentShader } = ShaderLib.standard
    const shader = { uniforms:{}, vertexShader, fragmentShader } as Shader
    material.onBeforeCompile(shader, renderer)
    return shader
  })
  const first = shaders[0]
  for (const [i, shader] of shaders.entries()) {
    assert.ok(materials[i].customProgramCacheKey() === materials[0].customProgramCacheKey(), 'surface key')
    assert.ok(shader.vertexShader === first.vertexShader, 'vertex source')
    assert.ok(shader.fragmentShader === first.fragmentShader, 'fragment source')
    assert.ok(shader.uniforms.moonDisplay === first.uniforms.moonDisplay, 'reflection transfer')
    assert.equal(shader.uniforms.moonDisplay.value, false)
  }
  return shaders
}

test('The mooring lines and piles share the fitting program while only the piles receive brine', () => {
  const scene = new Scene(), sim = createSim()
  const fleet = boats({ scene, sim, story:opening(), quality:'low' })
  try {
    const piles = materialOf(scene, 'Mooring irons'), lines = materialOf(scene, 'Hemp moorings')
    displayPass(scene, renderer).prepare()
    const [post, rope] = checkFamily([piles, lines])
    assert.equal(post.uniforms.uPiles.value, true)
    assert.equal(rope.uniforms.uPiles.value, false)
    assert.ok(post.uniforms.uWetHistory.value === wetMap(sim))
    assert.ok(rope.uniforms.uWetHistory.value === wetMap(sim))
    assert.ok(piles.map && piles.map === lines.map)
    assert.ok(rope.fragmentShader.includes('if(uPiles)') && rope.fragmentShader.includes('vFinish'))
  } finally {
    fleet.dispose?.()
  }
})

test('Wrack, slate and gate growth keep independent textures and colour transfers across recompiles', () => {
  const scene = new Scene(), group = new Group(), grit = new DataTexture(), wet = new DataTexture()
  const pool = new MeshStandardMaterial({ side:DoubleSide, vertexColors:true, roughness:.38 })
  coat(pool, grit, wet)
  loft(group, grit, () => .5)
  const gate = foulCourt(group, true)
  scene.add(new Mesh(undefined, pool), group)
  const slate = materialOf(scene, 'The net loft | slate roof, pulley and gable')
  const paint = displayPass(scene, renderer)
  for (let i = 0; i < 2; ++i) {
    paint.prepare()
    const shaders = checkFamily([pool, slate, gate])
    for (const [index, shader] of shaders.entries()) {
      const u = shader.uniforms
      assert.equal(u.uCoating.value, [1, 2, 0][index])
      assert.ok(u.uGrain.value === (index === 2 ? null : grit))
      assert.ok(u.uWetHistory.value === (index === 0 ? wet : null))
      assert.ok(shader.vertexShader.includes('if(uCoating==1)vColor.rgb*=vColor.rgb'))
      assert.ok(shader.fragmentShader.includes('outgoingLight+=edgeLight'))
    }
    for (const material of [pool, slate, gate]) material.dispose()
  }
})
