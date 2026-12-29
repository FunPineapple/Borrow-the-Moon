import assert from 'node:assert/strict'
import test from 'node:test'
import {Mesh, MeshStandardMaterial, Raycaster, Scene} from 'three'
import type {Context} from '../api'
import {COURT,roadX} from '../layout'
import {createPosts} from './posts'
import {createPavers} from './pavers'

for(const quality of ['high','low'] as const){
  test('Each bonded stone has a single quarry key through every face on '+quality,()=>{
    const scene=new Scene(),material=new MeshStandardMaterial()
    const ctx={scene,quality,sim:{sea:1.46}} as unknown as Context
    const flags=createPavers(ctx,material),wall=createPosts(ctx,material)
    try{
      const near=new Set<number>(),far=new Set<number>()
      for(const mesh of scene.children){
        assert(mesh instanceof Mesh)
        const p=mesh.geometry.getAttribute('position')
        const mark=mesh.geometry.getAttribute('masonry')
        const index=mesh.geometry.getIndex()!
        // Test the actual uploaded attributes. Road edges interpolate
        // through the header tag, but no curb vertex has that value.
        const tag=(i:number)=>Math.abs(mark.getW(i)-.15)<.0001 &&
            mark.getZ(i)>.16 && mark.getZ(i)<.57
        for(let i=0;i<index.count;i+=3){
          const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
          const selected=tag(a)
          if(tag(b)!==selected||tag(c)!==selected)assert.fail('A triangle crosses two courses')
          if(!selected)continue
          assert(mesh.name.includes('court headers'))
          assert.equal(mark.getY(a),mark.getY(b))
          assert.equal(mark.getY(a),mark.getY(c))
          const z=p.getZ(a),key=mark.getY(a)
          if(Math.abs(z-COURT.near)<.55)near.add(key)
          else if(Math.abs(z-COURT.far)<.55)far.add(key)
          else assert.fail('A stair surface is outside the court')
        }
      }
      assert(near.size>=15&&far.size>=15)
    }finally{flags.dispose?.();wall.dispose?.();material.dispose()}
  })

  test('The third stair is bedded continuously over the seaward edge of the curb on '+quality,()=>{
    const scene=new Scene(),material=new MeshStandardMaterial()
    const wall=createPosts({scene,quality} as unknown as Context,material)
    try{
      const mesh=scene.children[0]
      const sight=new Raycaster()
      sight.ray.direction.set(0,0,-1)
      sight.far=.55
      const z=COURT.near
      for(const [dx,levels] of [
        [1.018,[1.17,1.222,1.275,1.30]],[1.085,[1.17,1.226,1.27,1.304]],
        [1.221,[1.285,1.30]],[1.383,[1.291,1.301]],[1.458,[1.288,1.304]],[1.532,[1.293,1.308]],
      ] as const){
        for(const y of levels){
          sight.ray.origin.set(roadX(z+.42)+dx,y,z+.76)
          const hit=sight.intersectObject(mesh,false)[0]
          assert(hit&&hit.point.z-z>.389,'Open joint at '+[dx,y])
        }
      }
    }finally{wall.dispose?.();material.dispose()}
  })
}
