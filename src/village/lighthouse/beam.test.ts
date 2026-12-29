import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Scene, Vector3 } from 'three'
import type { Context } from '../../api'
import { Batch } from '../batch'
import { landmarks } from '../landmarks'
import { clockRoof } from './beam'
import { optic } from './phase'

test('The shaft opens just clear of the Fresnel waist throughout a turn', () => {
  for (const quality of ['low','high'] as const) {
    const ctx={ quality, scene:new Scene(), sim:{time:0}, controls:{reduced:false} } as Context
    const sweep=landmarks(ctx,new Batch(quality==='low'))
    try {
      const shaft=ctx.scene.getObjectByName('Headland • revolving optic')
      const glass=ctx.scene.getObjectByName('Headland · beacon')
      assert(shaft instanceof Mesh && glass instanceof Mesh)
      const phase=optic(ctx.scene)
      assert.ok(shaft.material.uniforms.phase===phase && glass.material.uniforms.phase===phase)
      for (let i=0; i<24; i++) {
        sweep(36*i/24)
        ctx.scene.updateMatrixWorld(true)
        const {x,y}=phase.value
        const axis=new Vector3(x,-.025,y).normalize()
        // Probe a few millimetres off-axis to avoid the shared vertex
        // at the center of the cap and the radial triangle boundaries.
        const start=new Vector3(-.004*y,.002,x*.004).add(glass.position)
        const exit=new Raycaster(start,axis,0,1).intersectObject(shaft,false)[0]
        assert(exit && Math.abs(exit.distance-.88)<.002, `${quality} aperture at step ${i}`)
        // Cast back from the exit, inside the air mesh. The faceted
        // glass must stop short of the beam without a visible gap.
        const lens=new Raycaster(exit.point,axis.negate(),0,.045).intersectObject(glass,false)[0]
        assert(lens && lens.distance>.01, `${quality} lens clearance at step ${i}`)
      }
    } finally {
      sweep.dispose()
    }
  }
})

test('The shaft meets all four slopes of the modeled clock roof on both tiers', () => {
  for (const quality of ['low','high'] as const) {
    const ctx={ quality, scene:new Scene(), sim:{time:0}, controls:{reduced:false} } as Context
    const batch=new Batch(quality==='low')
    const sweep=landmarks(ctx,batch)
    const model=batch.finish()
    try {
      const light=ctx.scene.getObjectByName('Headland • revolving optic')
      const roof=model.group.getObjectByName('Headland · roof')
      assert(light && roof instanceof Mesh)
      model.group.updateMatrixWorld(true)
      const peak=light.position.clone().sub(new Vector3(...clockRoof.toLamp))
      const down=new Raycaster(undefined,new Vector3(0,-1,0),0,clockRoof.rise+.55)
      // Cast near the ridge and the eaves on either side of each axis.
      // A shifted parent group or changed roof pitch must invalidate the
      // survey even when the lighthouse and its drive still agree.
      for (const [x,z] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        for (const f of [.19,.96]) {
          const r=f*clockRoof.run
          down.ray.origin.set(peak.x+x*r,peak.y+.5,peak.z+z*r)
          const hit=down.intersectObject(roof,false)[0]
          assert(hit && Math.abs(hit.distance-(.5+f*clockRoof.rise))<.005,
            `${quality} roof at ${x*r}, ${z*r} relative to the pinnacle`)
        }
      }
    } finally {
      sweep.dispose()
      model.dispose()
    }
  }
})
