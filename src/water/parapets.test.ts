import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Scene, ShaderMaterial, Vector4 } from 'three'
import type { Context } from '../api'
import { createSim } from '../sim'
import { courtCaps } from '../street/courtCaps'
import { createGate } from '../street/gate'
import { capFlow } from './parapets'

for(const quality of ['high','low'] as const){
  test('the two retaining walls spill over their own coping and the raised blade on '+quality,()=>{
    const scene=new Scene()
    const ctx={scene,quality,sim:createSim(),keeper:{waiting:false},controls:{reduced:false}} as unknown as Context
    const gate=createGate(ctx)
    const bladeFoot={value:-.52}
    const tide=new Mesh(undefined,new ShaderMaterial({uniforms:{bladeFoot}}))
    tide.name='Tide and perched water'
    tide.renderOrder=-10
    scene.add(tide)
    const reaches=new Vector4()
    const sheet=capFlow(ctx,reaches)
    try{
      const flow=tide.getObjectByName('Spill over the walls')
      assert.ok(flow instanceof Mesh && flow.material instanceof ShaderMaterial)
      assert.ok(flow.material.uniforms.bladeFoot===bladeFoot && flow.material.uniforms.reaches.value===reaches)
      assert.ok(flow.renderOrder>tide.renderOrder && flow.material.forceSinglePass)
      const {position:p,survey:s,drift:d}=flow.geometry.attributes
      const caps=courtCaps.get(ctx)
      assert.ok(caps && caps.length===14)
      const found=new Set<number>(), blade=new Set<number>()
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
        assert.ok(Number.isFinite(x+y+z+s.getW(i)) && Math.hypot(s.getX(i),s.getY(i))===1)
        if(d.getX(i)!==0)continue
        if(d.getY(i)){
          assert.ok(z===-7 && Math.abs(y-1.42)<1e-6 && Math.abs(x-5.45)<.67)
          blade.add(x)
        }else if(s.getX(i)!==0){
          const k=caps.findIndex(c=>Math.abs(c.x-x)<1e-6 && Math.abs(c.z-z)<1e-6)
          if(k<0)continue
          const cap=caps[k]
          assert.ok(Math.abs(y-cap.y)<1e-6 && Math.abs(s.getZ(i)-cap.halfWidth)<1e-6)
          assert.equal(s.getX(i),x<3?1:-1)
          found.add(k)
        }
      }
      assert.equal(found.size,14)
      assert.ok(blade.size>8)
      for(const [mid,near,pool,expected] of [
        [1.46,1.46,1.46,false],[-.94,-.94,1.145,false],
        [1.46,1.40,.11,true],[.99,1.24,1.38,true],
        [1.46,1.32,1.32,true],[1.46,1.46,1.46,false],
      ] as const){
        reaches.set(mid,mid,near,pool)
        sheet.render()
        assert.equal(flow.visible,expected)
      }
    }finally{
      sheet.dispose()
      assert.equal(tide.children.length,0)
      tide.material.dispose()
      tide.geometry.dispose()
      gate.dispose?.()
    }
  })
}
