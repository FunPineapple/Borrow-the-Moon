import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Raycaster, Scene } from 'three'
import type { Context } from '../api'
import { roadWidth, roadX } from '../layout'
import { createPavers } from '../street/pavers'
import { createPosts } from '../street/posts'
import { surveyApron } from './apronSurvey'
import { CUTS, DZ, NX, NZ, Z0 } from './runlet'

// Compare contiguous openings to an independent 0.5 mm survey. Include
// only the throat connected to the middle joint, excluding nearby ones.
function throat(edge:Float32Array,head:number,widthMM:number,centre?:number) {
  const step=DZ/CUTS, start=Z0-DZ/2
  let lo=Math.round((-5-start)/step), hi=lo
  while(lo>0&&edge[lo-1]<=head)lo--
  while(hi<edge.length&&edge[hi]<=head)hi++
  const width=(hi-lo)*step
  assert.ok(Math.abs(width-widthMM*.001)<step+.0005,'width '+width+' at '+head)
  if(centre!==undefined)assert.ok(Math.abs(start+(hi+lo)*step*.5-centre)<step*.5+.0005)
}

for(const quality of ['high','low'] as const){
  test('the two curb openings feed the surveyed road on '+quality,()=>{
    const scene=new Scene(), mat=new MeshStandardMaterial()
    const ctx={scene,quality} as unknown as Context
    const street=createPavers(ctx,mat), piers=createPosts(ctx,mat)
    try{
      const {bed,west,east}=surveyApron(scene)
      assert.equal(bed.length,NX*NZ)
      for(const edge of [west,east]){
        assert.equal(edge.length,NZ*CUTS)
        assert.ok(edge.every(h=>h>.88&&h<1.7))
      }
      assert.ok(bed.every(h=>h>.88&&h<1.7))
      // The last cell straddles the cut corner. It spans both treads
      // and the backing beyond their worn edges.
      assert.ok(east[0]>1.45,'the refuge blocks the east inlet')
      assert.ok(bed[NX-3]>1.30&&bed[NX-3]<1.38,'second tread')
      assert.ok(bed[NX-1]>1.30&&bed[NX-1]<1.34,'worn corner')
      throat(west,.885,17,-5.0023)
      throat(east,.885,12,-4.9997)
      throat(west,.94,17.5)
      throat(east,.94,12)
      throat(west,.97,quality==='high'?277.5:254.5)
      throat(east,.97,24)
      throat(west,.98,quality==='high'?774:790)
      throat(east,.98,quality==='high'?329.5:338)

      const paving=scene.getObjectByName('Harbor setts')
      const steps=scene.getObjectByName('Storm refuges • court headers and tide piers')
      assert.ok(paving instanceof Mesh&&steps instanceof Mesh)
      const ray=new Raycaster()
      ray.ray.direction.set(0,-1,0)
      for(const [r,c] of [[0,NX-3],[0,NX-1],[13,4],[23,17]]){
        let y=0
        for(let i=-2;i<=2;i++){
          const z=Z0+(r+i/5)*DZ
          const x=roadX(z)+(c+.5-NX/2)*(roadWidth(z)-.53)/NX
          ray.ray.origin.set(x,3,z)
          y+=ray.intersectObjects([paving,steps],false)[0].point.y/5
        }
        assert.ok(Math.abs(bed[r*NX+c]-y)<.00001,'bed at '+r+','+c+' '+bed[r*NX+c]+' vs '+y)
      }
    }finally{
      street.dispose?.()
      piers.dispose?.()
      mat.dispose()
    }
  })
}
