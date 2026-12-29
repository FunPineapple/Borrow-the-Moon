import assert from 'node:assert/strict'
import test from 'node:test'
import {
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, Scene, ShaderMaterial,
  Vector3, type WebGLRenderer,
} from 'three'
import { STEP, type Context } from '../api'
import { releaseGPU } from '../releaseGPU'
import { opening } from '../story/state'
import { answer } from './answer'
import { homecoming } from './homecoming'

for(const quality of ['low','high'] as const){
  test('the window and doorstep share one pose and one visible draw / '+quality,()=>{
    const scene=new Scene()
    const ctx={scene,quality,controls:{reduced:true},story:opening(),
      sim:{time:9,moon:1},keeper:{home:true}} as Context
    ctx.story!.welcomeAt=ctx.story!.callAt=0
    const walk=homecoming(ctx),watcher=answer(ctx,new Matrix4())
    const figure=scene.getObjectByName('Someone at the window')
    const mesh=scene.getObjectByName('At the kitchen door')
    assert.ok(figure instanceof InstancedMesh&&figure.material instanceof MeshBasicMaterial)
    assert.ok(mesh instanceof Mesh&&mesh.material instanceof ShaderMaterial&&mesh.parent===figure)
    const g=mesh.geometry,m=mesh.material
    let geometries=0,paints=0
    g.addEventListener('dispose',()=>geometries++)
    m.addEventListener('dispose',()=>paints++)
    const step=()=>{
      ctx.sim.time+=STEP
      walk.update(STEP)
      watcher.render(ctx.sim.time,walk)
      assert.ok(figure.visible&&figure.material.visible!==mesh.visible)
    }
    try{
      step()
      assert.ok(!mesh.visible&&!mesh.castShadow&&!mesh.receiveShadow)
      assert.ok(m.uniforms.pose.value===figure.instanceMatrix.array)
      ctx.sim.moon=0
      step()
      assert.ok(mesh.visible)
      assert.equal(figure.count,24)
      const count=g.drawRange.count
      assert.ok(count>=g.index!.count)
      const banked=m.uniforms.wick.value.x
      assert.ok(banked>.2 && banked<1.8)
      const version=figure.instanceMatrix.version
      step()
      assert.equal(version,figure.instanceMatrix.version)
      // Release the WebGL handles on the active outdoor pose. Reuse the
      // same arrays, including the lamp and its wick on the next call.
      const renderer={properties:{get:()=>({})},shadowMap:{}} as unknown as WebGLRenderer
      releaseGPU(scene,renderer)
      assert.ok(geometries===1&&paints===1&&renderer.shadowMap.needsUpdate)
      ctx.controls.reduced=false
      ctx.story!.callAt=ctx.sim.time
      ctx.sim.time+=1.04
      step()
      assert.ok(mesh.visible&&m.uniforms.wick.value.x>2*banked)
      assert.equal(figure.count,24)
      assert.equal(g.drawRange.count,count)
      assert.ok(m.uniforms.pose.value===figure.instanceMatrix.array)
      ctx.sim.time+=4
      step()
      assert.ok(mesh.visible&&m.uniforms.wick.value.x===banked)
      assert.equal(g.drawRange.count,count)
      ctx.sim.moon=1
      ctx.controls.reduced=true
      step()
      assert.ok(!mesh.visible&&figure.material.visible)
    }finally{watcher.dispose()}
    assert.equal(geometries,2)
    assert.equal(paints,2)
    assert.ok(!mesh.parent&&!scene.children.length)
  })

  test('the moving hem, palm and boot soles fit the doorstep bones / '+quality,()=>{
    const ctx={scene:new Scene(),quality} as Context
    const watcher=answer(ctx,new Matrix4())
    try{
      const mesh=ctx.scene.getObjectByName('At the kitchen door')
      assert.ok(mesh instanceof Mesh)
      const g=mesh.geometry,p=g.getAttribute('position'),n=g.getAttribute('normal')
      const dye=g.getAttribute('dye'),idx=g.index!,v=new Vector3()
      assert.ok(idx.count/3<=(quality==='low'?4250:5800))
      const bytes=p.array.byteLength+n.array.byteLength+dye.array.byteLength+idx.array.byteLength
      assert.ok(bytes<=(quality==='low'?74_000:99_000))
      let tip=0,thumb=0,pad=0,hem=1,waist=-1
      const flat=[0,0]
      for(let i=0;i<p.count;i++){
        assert.ok(Number.isFinite(v.fromBufferAttribute(p,i).lengthSq()))
        assert.ok(Math.abs(v.fromBufferAttribute(n,i).lengthSq()-1)<.018)
        const part=dye.getW(i),x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        assert.ok(part>=0&&part<24)
        if(part===0||part===2){
          assert.ok(y>=-1)
          if(y===-1)flat[part/2]++
        }else if(part===4){
          hem=Math.min(hem,y)
          waist=Math.max(waist,y)
        }else if(part===15){
          tip=Math.max(tip,y)
          thumb=Math.max(thumb,x)
          if(Math.abs(x)<.32&&Math.abs(y)<.3)pad=Math.max(pad,z)
        }
      }
      assert.ok(flat.every(count=>count>=8))
      assert.ok(Math.abs(hem+.59)<.015&&waist>.76)
      assert.ok(tip===1&&thumb>1.25&&pad>.65&&pad<.86)
      const hair=(i:number)=>2*dye.getZ(i)>dye.getX(i)
      let locks=0,face=0
      for(let i=0;i<idx.count;i+=3){
        const bone=dye.getW(idx.getX(i))
        assert.ok(bone===dye.getW(idx.getX(i+1))&&bone===dye.getW(idx.getX(i+2)))
        // Mesh order must not control whether a vertex receives the
        // eyelid or the hair shader when a triangle is seen edge-on.
        if(bone===9){
          const strand=hair(idx.getX(i))
          assert.ok(strand===hair(idx.getX(i+1))&&strand===hair(idx.getX(i+2)))
          if(strand)locks++
          else face++
        }
      }
      assert.ok(locks&&face)
    }finally{watcher.dispose()}
  })
}
