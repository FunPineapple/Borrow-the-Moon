import test from 'node:test'
import assert from 'node:assert/strict'
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, RedFormat, ShaderLib } from 'three'
import { Batch } from './batch'

test('The quay and the answering sash sample the same one-channel glow, apart from the kitchen spill',()=>{
  const b=new Batch()
  b.glow(0,1,1,1,0xffffff)
  b.glow(1,1,1,1,0xffffff,true)
  const built=b.finish()
  const material=(name:string)=>(built.group.getObjectByName('Headland · '+name) as Mesh).material as MeshBasicMaterial
  const mask=material('halo').map as DataTexture
  assert.equal(mask,material('reply').map)
  assert.equal(mask.format,RedFormat)
  assert.equal(mask.magFilter,LinearFilter)
  assert.equal(mask.minFilter,LinearMipmapLinearFilter)
  assert.equal(mask.generateMipmaps,true)
  const data=mask.image.data as Uint8Array
  assert.equal(data.byteLength,4096)
  for(let i=0;i<data.length;i++){
    const radius=Math.hypot((i%64+.5)/32-1,(Math.floor(i/64)+.5)/32-1)
    assert.equal(data[i],Math.floor(255*(1-Math.min(1,radius))**1.83))
  }
  for(const name of ['halo','reply']){
    const m=material(name)
    const shader={...ShaderLib.basic,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0]
    m.onBeforeCompile(shader,null!)
    assert.match(shader.fragmentShader,/diffuseColor\.a\*=texture2D\(map,vMapUv\)\.r/)
    if(name==='reply')assert.match(shader.fragmentShader,/if\(isSpill>\.5\) diffuseColor\.a=max/)
  }
  let disposals=0
  mask.addEventListener('dispose',()=>disposals++)
  built.dispose()
  assert.equal(disposals,1)
})
