import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Raycaster, Vector3 } from 'three'
import { tidemarkGround } from '../../terrain/tidemark/ground'
import { Batch } from '../batch'
import { waterfront } from './waterfront'

for(const low of [false,true]) {
  test('The quay and both returns meet the submerged shelf on '+(low?'low':'high'),()=>{
    const batch=new Batch(low)
    waterfront(batch)
    const model=batch.finish()
    try {
      const stone=model.group.getObjectByName('Headland · stone') as Mesh
      const {height}=tidemarkGround(low)
      const ray=new Raycaster()
      // Start just outside the masonry so the pier, rubble and outer facing
      // cannot mask missing stone. Also check the old sightline at -3.02 m.
      function meets(x:number,y:number,z:number,dx:number,dy:number,dz:number) {
        const direction=new Vector3(dx,dy,dz).normalize()
        ray.set(new Vector3(x,y,z).addScaledVector(direction,-.01),direction)
        ray.far=.011
        const hits=ray.intersectObject(stone)
        assert.ok(hits.some(hit=>Math.abs(hit.distance-.01)<.00002),
          'Missing quay stone at '+[x,y,z].join(', '))
      }
      for(const x of [-5.99,0,8,12.5,16,19.8,23.5,27,31.99]){
        meets(x,-3.02,-64,.32,.08,-1)
        meets(x,height(x,-64)-.25,-64,0,0,-1)
        meets(x,2.077,-67,0,-1,0)
      }
      for(const x of [-6,32])for(const z of [-64.01,-68.65,-73.29])
        meets(x,height(x,z)-.25,z,x<0?1:-1,0,.35)
    } finally {model.dispose()}
  })
}
