import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BufferGeometry, Float32BufferAttribute, Mesh, Raycaster, Scene } from 'three'
import type { Context } from '../api'
import { COURT, roadWidth, roadX } from '../layout'
import { createSim } from '../sim'
import { courtCaps } from '../street/courtCaps'
import { createGate } from '../street/gate'
import { tideMesh } from './bathymetry'
import { seatCoping } from './coping'

for(const quality of ['high','low'] as const){
  test('the court carries each measured crown across both water faces on '+quality,()=>{
    const scene=new Scene()
    const ctx={scene,quality,sim:createSim(),keeper:{waiting:false},controls:{reduced:false}} as unknown as Context
    const gate=createGate(ctx)
    const mesh=tideMesh(quality==='low'), at=new BufferGeometry()
    try{
      const caps=courtCaps.get(ctx)
      assert.ok(caps?.length===14)
      const points:number[]=[]
      for(const c of caps){
        for(const dz of [.04-c.halfLength,0,c.halfLength-.04])
          points.push(c.x,0,c.z+dz)
      }
      at.setAttribute('position',new Float32BufferAttribute(points,3))
      seatCoping(ctx,at)
      let i=0
      for(const c of caps)for(const expected of [c.farY,c.y,c.nearY]){
        assert.ok(Math.abs(at.attributes.position.getY(i++)-expected)<.000005,'crown '+i)
      }
      seatCoping(ctx,mesh)
      const p=mesh.attributes.position
      const {left,right,near,far}=COURT
      let wet=0
      for(let j=0;j<p.count;j++){
        const x=p.getX(j), z=p.getZ(j), y=p.getY(j)
        const distance=Math.min(Math.max(Math.abs(x-left),far-z,z-near),
          Math.max(Math.abs(x-right),far-z,z-near+.2),
          Math.max(Math.abs(z-far),left+.18-x,x-roadX(far)+roadWidth(far)*.5),
          Math.max(Math.abs(z-near),roadX(near)+2.65-x,x-4.77))
        if(distance<=.42){
          assert.ok(y>1.27&&y<1.39,'unsupported face at '+x+','+z)
          wet++
        }
        if(distance>1.25001)assert.equal(y,0)
      }
      assert.ok(wet>140)
      // Project the two far headers independently, on either side of
      // their joint. Sample the crossing height across each top.
      scene.updateMatrixWorld(true)
      const stone=scene.getObjectByName('Tide-worn court')
      assert.ok(stone instanceof Mesh)
      const ray=new Raycaster()
      ray.ray.direction.set(0,-1,0)
      const samples=[.73,1.03,1.38,2.04]
      at.setAttribute('position',new Float32BufferAttribute(samples.flatMap(x=>[x,0,far]),3))
      seatCoping(ctx,at)
      for(const [k,x] of samples.entries()){
        let crown=-Infinity
        for(let j=-4;j<=4;j++){
          ray.ray.origin.set(x,2,far+j*.05)
          const hit=ray.intersectObject(stone,false)[0]
          if(hit)crown=Math.max(crown,hit.point.y)
        }
        assert.ok(Math.abs(crown-at.attributes.position.getY(k))<.007,'return '+x)
      }
    }finally{
      at.dispose()
      mesh.dispose()
      gate.dispose?.()
    }
  })
}
