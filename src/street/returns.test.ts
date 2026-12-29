import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, Raycaster, Scene } from 'three'
import type { Context } from '../api'
import { COURT } from '../layout'
import { createSim } from '../sim'
import { createGate } from './gate'

for(const quality of ['high','low'] as const){
  test('The three exposed returns keep the court water inside the stone on '+quality,()=>{
    const scene=new Scene(),sim=createSim()
    const gate=createGate({scene,sim,quality,keeper:{waiting:false},controls:{reduced:false}} as unknown as Context)
    try{
      scene.updateMatrixWorld(true)
      const stone=scene.getObjectByName('Tide-worn court')
      assert(stone instanceof Mesh)
      const ray=new Raycaster()
      // The outer channel exposes a deeper foundation under the apron.
      for(const y of [-.79,-.88,-.98,-1.066]) {
        ray.ray.origin.set(5.544,y,COURT.near+.49)
        ray.ray.direction.set(0,0,-1)
        ray.far=.55
        assert(ray.intersectObject(stone,false).length,'open foundation at '+y)
      }
      // At the deepest cut the outer face must extend at least 5 cm
      // into the sand. Sight from the channel, below the dressed stone.
      ray.ray.origin.set(COURT.right+.4,-1.44,COURT.near-1)
      ray.ray.direction.set(-1,0,0)
      const foot=ray.intersectObject(stone,false)[0]
      assert(foot && Math.abs(foot.point.x-COURT.right-.158)<.00001,'undercut east wall')
      ray.far=.53
      for(const [x,z] of [[COURT.left,COURT.near],[COURT.left,COURT.far],[COURT.right,COURT.far]]){
        const out=z===COURT.near ? 1 : -1
        for(const dx of [-.066,.066]){
          // Sight obliquely into four beds and the joints between them.
          // An exposed end can pass a normal ray just inside the court.
          for(const y of [-.84,-.54,-.203,.143,.478,.823,1.16,1.218]){
            ray.ray.origin.set(x+dx*1.7,y,z+.32*out)
            ray.ray.direction.set(-.7*dx,0,-.32*out).normalize()
            const hit=ray.intersectObject(stone,false)[0]
            assert(hit,'missing return at '+[x,y,z])
            const margin=(hit.point.z-z)*out
            assert(margin>.007 && margin<.045,'end projection '+margin+' at '+[x,y,z])
          }
          // The bed must stay below the dressed coping at the corner.
          ray.ray.origin.set(x+dx,1.6,z)
          ray.ray.direction.set(0,-1,0)
          const hit=ray.intersectObject(stone,false)[0]
          assert(hit && hit.point.y>1.27,'exposed mortar at '+[x,z])
        }
      }
    }finally{gate.dispose?.()}
  })
}
