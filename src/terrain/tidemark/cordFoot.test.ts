import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Raycaster, Scene, Vector3 } from 'three'
import type { Context } from '../../api'
import { roadWidth, roadX, roadY } from '../../layout'
import { createSim } from '../../sim'
import { createPavers } from '../../street/pavers'
import { createPosts } from '../../street/posts'
import { shingleMap } from '../grit'
import { addRockpools } from '../rockpool'
import { wetMap } from '../wetMap'
import { tidemarkGround } from './ground'

for (const quality of ['high','low'] as const) {
  test('the red cord curb continues under the high stair on '+quality,()=>{
    const scene=new Scene(), material=new MeshStandardMaterial()
    const ctx={scene,quality,sim:createSim()} as unknown as Context
    const road=createPavers(ctx,material), pier=createPosts(ctx,material)
    try {
      const curb=scene.getObjectByName('Quay causeway')
      const stair=scene.getObjectByName('Storm refuges • court headers and tide piers')
      assert(curb instanceof Mesh && stair instanceof Mesh)
      const down=new Raycaster(), up=new Raycaster()
      for (const offset of [-.30,-.13,.13,.30]) {
        const z=-46+offset
        for (const inset of [.065,.162,.223]) {
          const x=roadX(z)+roadWidth(z)*.5-inset
          down.set(new Vector3(x,2,z),new Vector3(0,-1,0))
          const [cap]=down.intersectObject(curb,false)
          assert(cap&&cap.point.y-roadY(z)>.015,'exposed mortar at '+[x,z])
          up.set(cap.point,new Vector3(0,1,0))
          const [soffit]=up.intersectObject(stair,false)
          assert(soffit&&soffit.distance>.03,'curb intersects the stair at '+[x,z])
        }
      }
    } finally {road.dispose?.();pier.dispose?.();material.dispose()}
  })

  test('the three stones at the foot of the stair are grounded on '+quality,()=>{
    const group=new Group(), grit=shingleMap(), sim=createSim()
    const ground=tidemarkGround(quality==='low')
    try {
      addRockpools({sim,quality},group,grit)
      const matrix=new Matrix4(), point=new Vector3()
      let count=0
      for (const mesh of group.children) {
        if (!(mesh instanceof InstancedMesh)) continue
        const p=mesh.geometry.getAttribute('position')
        for (let i=0;i<mesh.count;i++) {
          mesh.getMatrixAt(i,matrix)
          const [x,,z]=point.setFromMatrixPosition(matrix).toArray()
          if (x<9.4||x>11.3||z< -46.15||z> -45.12||
              point.setFromMatrixColumn(matrix,0).length()<.30) continue
          count++
          let buried=0, visible=0
          for (let j=0;j<p.count;j++) {
            point.fromBufferAttribute(p,j).applyMatrix4(matrix)
            const lift=point.y-ground.height(point.x,point.z)
            if (p.getY(j)<-.42) {
              assert(lift<-.01,'daylight under stone at '+[x,z])
              ++buried
            }
            if (lift>.08) ++visible
          }
          assert(buried>=5 && visible>=5)
        }
      }
      assert.equal(count,3)
    } finally {grit.dispose();wetMap(sim).dispose()}
  })
}
