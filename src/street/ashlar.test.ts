import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Raycaster, Scene } from 'three'
import type { Context } from '../api'
import { COURT, roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { createGate } from './gate'
import { createPosts } from './posts'

for (const quality of ['high','low'] as const) {
  test('worn court retains its stone beds, staple seats and footings on '+quality, () => {
    const scene = new Scene()
    const ctx = { scene, quality, sim:createSim(), keeper:{waiting:false},
      controls:{reduced:false} } as unknown as Context
    const film = new MeshStandardMaterial()
    const posts = createPosts(ctx,film)
    const gate = createGate(ctx)
    try {
      scene.updateMatrixWorld(true)
      const wall = scene.getObjectByName('Tide-worn court')
      const landing = scene.getObjectByName('Storm refuges • court headers and tide piers')
      assert.ok(wall instanceof Mesh && landing instanceof Mesh)
      const ray = new Raycaster()
      // Test the joints from both sides, including between iron straps.
      const door = scene.getObjectByName('Drop gate')
      assert.ok(door instanceof Mesh)
      for (const side of [-1,1]) {
        ray.ray.direction.set(0,0,-side)
        ray.far = .6
        for (let joint=-3;joint<=3;joint++) {
          for (let h=.001;h<1.94;h+=.047) {
            ray.ray.origin.copy(door.position)
            ray.ray.origin.x+=joint*.171
            ray.ray.origin.y+=h
            ray.ray.origin.z+=side*.3
            const point=ray.intersectObject(door,false)[0]
            assert.ok(point,'daylight through stave joint '+joint+' at '+h.toFixed(3))
          }
        }
      }
      const height = (mesh:Mesh, x:number, z:number) => {
        ray.ray.origin.set(x,3,z)
        ray.ray.direction.set(0,-1,0)
        ray.far=3
        const hit=ray.intersectObject(mesh,false)[0]
        assert.ok(hit,'unsupported fitting at '+[x,z])
        return hit.point.y
      }
      for (const side of [-1,1]) {
        const x=side<0 ? COURT.left : COURT.right
        // Each return must carry the corner of the pool even where
        // the last vertical joint meets a chipped shoulder.
        for(const z of [COURT.near+.004,COURT.far-.004]) {
          for(const offset of [-.11,0,.11]){
            assert.ok(height(wall,x+offset,z)>1.24,'exposed pool corner at '+[x+offset,z])
          }
        }
        for (const reach of [1.15,4.43]) {
          assert.ok(height(wall,x,COURT.near-reach-.15*side)>1.33)
        }
        for (const end of [-1,1]) {
          assert.ok(height(wall,5.45+side*.9+.081*end*Math.cos(.32),
            COURT.near-.081*end*side*Math.sin(.32))>2.337)
        }
        // Test the retaining wall on both sides of its wetting range.
        ray.ray.direction.set(side,0,0)
        ray.far=.9
        for (const y of [-.16,.32,1.12]) for (let i=0;i<12;i++) {
          ray.ray.origin.set(x-side*.45,y,COURT.far+.17+.48*i)
          assert.ok(ray.intersectObject(wall,false).length,'gap behind coping')
        }
      }
      for (const z of [COURT.near,COURT.far]) for (let step=0;step<5;step++) {
        const top=step===4 ? 1.69 : roadY(z)+(1.69-roadY(z))*(step+.5)/4
        for (const offset of [-.29,0,.29]) {
          const x=roadX(z+offset)+.325+.45*step
          assert.ok(Math.abs(height(landing,x,z+offset)-top)<.015,'uneven tread')
        }
      }
    } finally {
      gate.dispose?.()
      posts.dispose?.()
      film.dispose()
    }
  })
}
