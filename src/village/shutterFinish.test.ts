import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Mesh, MeshBasicMaterial, ShaderLib, Texture, Vector3, type WebGLRenderer } from 'three'
import { Batch } from './batch'
import { stormShutters } from './shutters'

for(const low of [false,true])test('shutter paint follows both hinges through relighting and reset / '+(low?'low':'high'),()=>{
  const batch=new Batch(low)
  const room=new Matrix4().makeRotationY(.38).scale(new Vector3(.74,.91,.84)).setPosition(13,7,-64)
  batch.panel([0,0,0],[1,0,0],[1,1,0],[0,1,0],0x74654a,[1,1,1,1],'joinery')
  const shutters=stormShutters(batch,room)
  const model=batch.finish()
  try{
    const swing=shutters(model.group)
    const lit=model.group.getObjectByName('Headland · lit') as Mesh
    const material=lit.material as MeshBasicMaterial
    const compile=()=>{
      const shader={...ShaderLib.basic,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
      material.onBeforeCompile(shader,{} as WebGLRenderer)
      assert.ok(shader.vertexShader.includes('gl_VertexID>=leafFirst'))
      assert.ok(shader.fragmentShader.includes('texture2D(leafMap'))
      assert.ok(shader.uniforms.leafMap.value instanceof Texture)
      assert.ok(shader.uniforms.lightClock)
      return shader.uniforms
    }
    const uniforms=compile()
    const {first,end}=lit.geometry.userData.swing
    const positions=lit.geometry.getAttribute('position')
    assert.equal(uniforms.leafFirst.value,first)
    const p=new Vector3()
    function sample(i:number){
      p.fromBufferAttribute(positions,i).applyMatrix4(uniforms.leafRoom.value)
      const axes=uniforms.leafAxes.value,k=p.x<0?0:2
      const x=.394-Math.abs(p.x),z=p.z-.27
      return new Vector3(x*axes[k]+z*axes[k+1],p.y,z*axes[k]-x*axes[k+1])
    }
    const rest=Array.from({length:end-first},(_,i)=>sample(first+i))
    for(const age of [.85,1.8,2.65,3.3,6,0]){
      swing(age,age>2?1:0)
      for(let i=first;i<end;i++)assert.ok(sample(i).distanceTo(rest[i-first])<.00002,
        'drift on vertex '+i+' after '+age+' seconds')
    }
    assert.ok(compile().leafAxes.value===uniforms.leafAxes.value)
  }finally{model.dispose()}
})
