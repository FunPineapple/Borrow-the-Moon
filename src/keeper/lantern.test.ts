import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshBasicMaterial, PointLight, ShaderMaterial, Sprite, Vector3 } from 'three'
import type { Context } from '../api'
import { createLantern } from './lantern'

for (const quality of ['high','low'] as const) {
  test('the wick stays inside the glass and the front wall resolves over the haze on '+quality, () => {
    const lantern=new Vector3()
    const lamp=createLantern({
      quality, keeper:{lantern}, controls:{reduced:false}, moonPosition:new Vector3(-12,20,-80),
    } as unknown as Context)
    const parts=lamp.root.children[0].children
    const glass=parts.find(p=>p instanceof Mesh && p.material instanceof ShaderMaterial)
    const flame=parts.find(p=>p instanceof Mesh && p.material instanceof MeshBasicMaterial)
    const halo=parts.find(p=>p instanceof Sprite)
    const light=parts.find(p=>p instanceof PointLight)
    assert.ok(glass instanceof Mesh && glass.material instanceof ShaderMaterial)
    assert.ok(flame instanceof Mesh && flame.material instanceof MeshBasicMaterial)
    assert.ok(light && halo)
    assert.ok(halo.material.depthTest && !halo.material.depthWrite)
    assert.ok(glass.material.transparent && glass.renderOrder>halo.renderOrder)
    assert.ok(glass.material.uniforms.wick.value===flame.matrix)

    const {position,color}=flame.geometry.attributes
    assert.ok(flame.material.vertexColors && color.count===position.count)
    const p=new Vector3()
    let width=0, wick=false, hot=false
    for(let i=0;i<position.count;i++) {
      p.fromBufferAttribute(position,i)
      width=Math.max(width,2*Math.hypot(p.x,p.z))
      if(p.y>.007 && p.y<.011 && color.getX(i)<.1)wick=true
      if(Math.abs(p.y-.033)<.001 && color.getY(i)>4)hot=true
    }
    assert.ok(wick && hot && width>.024 && width<.032)
    let left=0,right=0
    for(let frame=0;frame<96;frame++) {
      lamp.update(frame/30)
      lamp.root.updateMatrixWorld(true)
      const peak=p.set(0,.033,0).applyMatrix4(flame.matrix)
      assert.ok(peak.distanceTo(light.position)<.005 && halo.position.equals(light.position))
      assert.ok(light.getWorldPosition(p).distanceTo(lantern)<1e-8)
      for(let i=0;i<position.count;i++) {
        p.fromBufferAttribute(position,i).applyMatrix4(flame.matrix)
        // Allow the flame to lean, keeping clear of the 48 mm throat
        // and the underside of the cap at 189 mm.
        assert.ok(p.x*p.x+p.z*p.z<.048**2 && p.y<.189)
        if(position.getY(i)>.08) {
          left=Math.min(left,p.x)
          right=Math.max(right,p.x)
        }
      }
    }
    assert.ok(left<-.004 && right>.004)
    halo.material.map?.dispose()
    halo.material.dispose()
    for(const part of parts)if(part instanceof Mesh) {
      part.geometry.dispose()
      part.material.dispose()
    }
  })
}
