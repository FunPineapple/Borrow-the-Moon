import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, ShaderLib, type Material, type WebGLRenderer } from 'three'
import { Batch } from './batch'
import { kitchenLight } from './kitchen'

test('Both slate programs keep the window glow and omit the kitchen spill', () => {
  assert.ok(kitchenLight.includes('doorOpen.x>0.) && surfaceID!=2.'))
  for (const low of [false,true]) {
    const batch = new Batch(low)
    batch.box(0,0,0,1,1,1,0x888888)
    batch.box(0,1,0,1,1,1,0x777777,0,0,0,'roof')
    batch.glow(0,0,0,1,0xffffff,true)
    batch.behindDoor(()=>batch.box(0,0,0,1,1,1,0xffffff,0,0,0,'home'))
    const model = batch.finish()
    try {
      const compile = (kind:'roof'|'stone') => {
        const mesh = model.group.getObjectByName('Headland · '+kind)
        assert.ok(mesh instanceof Mesh)
        const material = mesh.material as MeshStandardMaterial | MeshLambertMaterial
        const slate = kind==='roof', standard = slate && !low
        assert.ok(standard ? material instanceof MeshStandardMaterial : material instanceof MeshLambertMaterial)
        const {vertexShader,fragmentShader} = standard ? ShaderLib.standard : ShaderLib.lambert
        const shader = {uniforms:{},vertexShader,fragmentShader} as Parameters<Material['onBeforeCompile']>[0]
        material.onBeforeCompile(shader,{} as WebGLRenderer)
        for (const source of [shader.vertexShader,shader.fragmentShader]) {
          assert.equal(source.includes('const float surfaceID=2.0;'),slate)
          assert.equal(/uniform float [^;]*\bsurfaceID\b/.test(source),!slate)
        }
        const fragment = shader.fragmentShader
        assert.equal(fragment.includes('#define HEADLAND_ROOF'),slate)
        const start = fragment.indexOf('#ifdef HEADLAND_ROOF')
        assert.ok(start>0 && start<fragment.indexOf('float resolveTile=') &&
          fragment.indexOf('float resolveTile=')<fragment.indexOf('#endif',start))
        assert.equal(fragment.includes(kitchenLight),!slate)
        assert.equal(shader.fragmentShader.includes('uniform vec3 doorOpen;'),!slate)
        assert.ok(shader.fragmentShader.includes('localLamp') && shader.vertexShader.includes('jointRelief=.006'))
        if (slate) {
          assert.ok(shader.fragmentShader.includes('wetSlate'))
          assert.deepEqual(Object.keys(shader.uniforms).sort(),['answerTime','homeLight'])
        } else {
          assert.equal(shader.uniforms.surfaceID.value,0)
          assert.ok(shader.uniforms.intoKitchen)
        }
        return {material,uniforms:shader.uniforms}
      }
      const roof = compile('roof'), wall = compile('stone')
      const glass = (kind:'home'|'reply') => {
        const mesh = model.group.getObjectByName('Headland · '+kind)
        assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshBasicMaterial)
        const {vertexShader,fragmentShader} = ShaderLib.basic
        const shader = {uniforms:{},vertexShader,fragmentShader} as Parameters<Material['onBeforeCompile']>[0]
        mesh.material.onBeforeCompile(shader,{} as WebGLRenderer)
        return {mesh,uniforms:shader.uniforms}
      }
      const hall = glass('home'), reply = glass('reply')
      const door = wall.uniforms.doorOpen
      assert.equal(reply.uniforms.doorOpen,door)
      assert.equal(roof.uniforms.doorOpen,undefined)
      assert.equal(hall.mesh.geometry.drawRange.count,0)
      assert.ok(roof.material.map && roof.material.map === wall.material.map)
      assert.notEqual(roof.material.customProgramCacheKey(),wall.material.customProgramCacheKey())
      model.setReply(.75,2,4,5,.6,.7,.4,3)
      assert.equal(roof.uniforms.homeLight.value,.75)
      assert.equal(roof.uniforms.answerTime.value,2)
      assert.equal(wall.uniforms.welcomeTime.value,5)
      assert.equal(wall.uniforms.kitchenLantern.value,.6)
      assert.equal(reply.uniforms.welcomeTime.value,5)
      assert.equal(hall.uniforms.welcomeTime.value,3)
      assert.equal(hall.mesh.geometry.drawRange.count,Infinity)
      assert.equal(door.value.x,.7)
      assert.ok(door.value.y<.377)
      assert.equal(door.value.z,.4)
      model.setReply(0)
      assert.equal(hall.mesh.geometry.drawRange.count,0)
      assert.equal(door.value.x,0)
      assert.equal(door.value.z,0)
      assert.equal(roof.uniforms.homeLight.value,0)
    } finally {
      model.dispose()
    }
  }
})
