import assert from 'node:assert/strict'
import test from 'node:test'
import {
  type Material, MeshDepthMaterial, RGBADepthPacking, ShaderLib, SkinnedMesh, type WebGLRenderer,
} from 'three'
import { createBody } from './body'
import { createHead } from './head'
import { bindPelt } from './skin'

test('both fur shadows follow one joint and release their depth materials on loss and exit',()=>{
  const {root,torso,tail,bend,tip,plumeCore}=createBody(false)
  torso.add(createHead(false).root)
  const dispose=bindPelt(root,tail,bend,tip,plumeCore)
  const shadows=new Set<MeshDepthMaterial>(),programs=new Set<string>()
  let released=0
  try {
    for(const skin of root.children)if(skin instanceof SkinnedMesh){
      const depth=skin.customDepthMaterial
      assert.ok(depth instanceof MeshDepthMaterial)
      assert.equal(depth.depthPacking,RGBADepthPacking)
      shadows.add(depth)
      programs.add(depth.customProgramCacheKey())
      const {vertexShader,fragmentShader}=ShaderLib.depth
      const shader={uniforms:{},vertexShader,fragmentShader} as Parameters<Material['onBeforeCompile']>[0]
      depth.onBeforeCompile(shader,{} as WebGLRenderer)
      assert.equal(shader.vertexShader.match(/getBoneMatrix\s*\(/g)?.length,1)
      assert.ok(shader.vertexShader.includes('skinIndex.x')&&shader.fragmentShader===fragmentShader)
      depth.addEventListener('dispose',()=>released++)
      assert.ok(!Array.isArray(skin.material))
      skin.material.dispose()
    }
    assert.equal(shadows.size,2)
    assert.equal(programs.size,1)
    assert.equal(released,2)
  } finally {
    dispose()
  }
  assert.equal(released,4)
})
