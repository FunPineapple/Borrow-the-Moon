import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DataTexture, type Material, Mesh, MeshStandardMaterial, RGFormat, ShaderChunk, ShaderLib, type WebGLRenderer,
} from 'three'
import { createBody } from './body'
import { createHead } from './head'

test('the two fur atlases share brightness and shadow coverage in one filtered sample',()=>{
  const materials=new Set<MeshStandardMaterial>()
  for(const {root} of [createBody(false),createHead(false)]){
    root.traverse(obj=>{
      if(!(obj instanceof Mesh))return
      assert.ok(obj.material instanceof MeshStandardMaterial)
      materials.add(obj.material)
      obj.geometry.dispose()
    })
  }
  let bytes=0
  for(const mat of materials){
    const map=mat.alphaMap
    assert.ok(map instanceof DataTexture&&map.format===RGFormat&&mat.map===null)
    const {data,width,height}=map.image
    assert.ok(data instanceof Uint8Array&&data.length===width*height*2)
    bytes+=data.byteLength
    let sparse=false, opaque=false
    for(let i=0;i<data.length;i+=2){
      if(i<width*8*2&&(data[i]!==255||data[i+1]!==255))assert.fail('exposed base texel '+i)
      if(data[i+1]<255*mat.alphaTest)sparse=true
      if(data[i+1]===255&&data[i]!==255)opaque=true
    }
    assert.ok(sparse&&opaque)
    const {vertexShader,fragmentShader}=ShaderLib.standard
    const shader={uniforms:{},vertexShader,fragmentShader} as Parameters<Material['onBeforeCompile']>[0]
    mat.onBeforeCompile(shader,{} as WebGLRenderer)
    assert.ok(shader.fragmentShader.includes('texture2D(alphaMap,vAlphaMapUv).rrrg'))
    assert.ok(!shader.fragmentShader.includes('vMapUv')&&!shader.fragmentShader.includes('<alphamap_fragment>'))
    assert.ok(ShaderChunk.alphamap_fragment.includes('vAlphaMapUv ).g'))
    map.dispose()
    mat.dispose()
  }
  assert.equal(materials.size,2)
  assert.equal(bytes,196608)
})
