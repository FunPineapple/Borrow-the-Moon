import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DataTexture, Group, Mesh, MeshLambertMaterial, MeshStandardMaterial, Scene, ShaderChunk, ShaderLib,
  type Material, type Object3D, type WebGLRenderer,
} from 'three'
import { displayPass, shadowSampling, skipMoonShadow } from './display'
import { createSim } from './sim'
import { addLandfall } from './terrain/landfall'
import { skerries } from './terrain/skerries'
import { wetMap } from './terrain/wetMap'
import { Batch } from './village/batch'
import { moonFacing } from './village/hurricane'
import { addGranite } from './village/cliffs'

const renderer = {} as WebGLRenderer

// Remove only the two lighting insertions. All remaining stock code,
// including the shadow-map fetches for both lights, must match byte for byte.
function checkLanding(fragment: string) {
  const moon = 'getDirectionalLightInfo( directionalLight, directLight );'
  const split = fragment.split(moon + moonFacing)
  assert.equal(split.length, 2, 'missing or repeated solid wall response')
  fragment = split.join(moon)
  const stock = ShaderChunk.lights_fragment_begin
  const call = 'getPointLightInfo( pointLight, geometryPosition, directLight );'
  const parts = stock.split(call)
  assert.equal(parts.length, 2, 'Three point light hook changed')
  const start = fragment.indexOf(parts[0] + call)
  assert.ok(start >= 0, 'missing stock point light loop')
  const from = start + parts[0].length + call.length
  const to = fragment.indexOf(parts[1], from)
  assert.ok(to > from, 'missing lamp response or changed shadow loop')
  const response = fragment.slice(from, to)
  assert.ok(response.includes('wickShade(') && response.includes('directLight.color*='))
  assert.ok(/\bpool\s*\*=[^;]*\bshade\b/.test(fragment), 'missing doorway shadow')
  const restored = fragment.slice(0, from) + fragment.slice(to)
  assert.equal(restored.split(stock).length, 2)
  assert.ok(restored.includes('getPointShadow( pointShadowMap['))
  assert.ok(restored.includes('getShadow( directionalShadowMap['))
  assert.ok(restored.includes(shadowSampling))
}

function check(object: Object3D | undefined, omit: boolean, landing = false) {
  assert.ok(object instanceof Mesh)
  const material = object.material
  assert.ok(material instanceof MeshLambertMaterial || material instanceof MeshStandardMaterial)
  if (omit) assert.equal(object.receiveShadow, false)
  const base = material instanceof MeshLambertMaterial ? ShaderLib.lambert : ShaderLib.standard
  const shader = { ...base, uniforms: {} } as Parameters<Material['onBeforeCompile']>[0]
  material.onBeforeCompile(shader, renderer)
  for (const stage of [shader.vertexShader, shader.fragmentShader]) {
    assert.equal(stage.split('#undef USE_SHADOWMAP').length, omit ? 2 : 1, object.name)
  }
  assert.equal(shader.fragmentShader.split('#include <lights_fragment_begin>').length, landing ? 1 : 2)
  if (landing) checkLanding(shader.fragmentShader)
  assert.equal(shader.uniforms.moonDisplay.value, false)
  return material.customProgramCacheKey()
}

test('A receiving owner added at a later warmup restores the shared program once', () => {
  const scene = new Scene(), shared = new MeshStandardMaterial(), ordinary = new MeshStandardMaterial()
  skipMoonShadow(shared)
  const wall = new Mesh(undefined, shared), control = new Mesh(undefined, ordinary)
  scene.add(wall, control)
  const paint = displayPass(scene, renderer)
  const key = check(control, false)
  assert.notEqual(check(wall, true), key)
  const version = shared.version
  const late = new Mesh(undefined, [ordinary, shared])
  late.receiveShadow = true
  scene.add(late)
  paint.prepare()
  paint.prepare()
  assert.equal(shared.version, version + 1)
  assert.equal(check(wall, false), key)
  late.receiveShadow = false
  shared.dispose()
  paint.prepare()
  assert.equal(check(wall, false), key)
})

for (const low of [true, false]) test('Moon map ownership on the mainland and headland / ' + (low ? 'low' : 'high'), () => {
  const scene = new Scene(), sim = createSim(), grit = new DataTexture()
  const parent = new Group(), islands = skerries(sim)
  const shore = addLandfall(parent, low, grit, sim)
  const b = new Batch(low)
  for (const layer of ['stone', 'lime', 'roof'] as const) b.tri([0,0,0], [1,0,0], [0,1,0], 0x999999, layer)
  const village = b.finish()
  const release = addGranite(village.group, low, sim)
  scene.add(parent, islands, village.group)
  try {
    const roof = village.group.getObjectByName('Headland · roof')
    assert.ok(roof instanceof Mesh && !Array.isArray(roof.material))
    assert.ok(roof.material.customProgramCacheKey().startsWith('headland-roof-'))
    displayPass(scene, renderer).prepare()
    check(islands, true)
    check(shore.group.getObjectByName('Headland · stone'), true)
    check(shore.group.getObjectByName('Headland · schist'), true)
    check(village.group.getObjectByName('Tern Head · granite and gorse'), true)
    check(roof, true)
    const receiver = village.group.getObjectByName('Headland · lime')
    assert.ok(receiver?.receiveShadow)
    const stone = village.group.getObjectByName('Headland · stone')
    assert.equal(stone?.receiveShadow, false)
    assert.equal(check(receiver, false, true), check(stone, false, true))
  } finally {
    release()
    village.dispose()
    shore.dispose()
    islands.material.dispose()
    islands.geometry.dispose()
    wetMap(sim).dispose()
    grit.dispose()
  }
})
