import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,MeshLambertMaterial,Scene,ShaderLib, type WebGLRenderer} from 'three'
import {Batch} from '../batch'
import {optic} from '../lighthouse/phase'
import {dressQuay} from './quayLight'

test('gallery and wet stones follow the live optic, bell and kitchen clocks in either tier',()=>{
  for(const low of [false,true]) {
    const scene=new Scene(), batch=new Batch(low)
    batch.box(48.4,18.08,-89,1,1,1,0x777777)
    const model=batch.finish(), release=dressQuay(model.group,{value:1},low)
    try {
      scene.add(model.group)
      const stone=model.group.getObjectByName('Headland · stone')
      assert.ok(stone instanceof Mesh&&stone.material instanceof MeshLambertMaterial)
      const material=stone.material as MeshLambertMaterial
      const shader={...ShaderLib.lambert,uniforms:{...ShaderLib.lambert.uniforms}} as Parameters<typeof material.onBeforeCompile>[0]
      material.onBeforeCompile(shader,{} as WebGLRenderer)
      const u=shader.uniforms
      assert.ok(u.gallery===optic(scene))
      assert.ok(u.gallery!==optic(new Scene()))
      assert.ok(shader.vertexShader.includes('gallery.xy')&&shader.fragmentShader.includes('intoKitchen*vec4(P,1.)'))
      model.setReply(.34,1.13,24,4.43,.88)
      assert.equal(u.answerTime.value,1.13)
      assert.equal(u.welcomeTime.value,4.43)
      assert.equal(u.homeLight.value,.34)
      assert.equal(u.kitchenLantern.value,.88)
      model.setReply(0)
      assert.equal(u.homeLight.value,0)
      assert.equal(u.welcomeTime.value,-1)
    } finally {release();model.dispose()}
  }
})
