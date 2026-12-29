import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Group, Mesh, MeshStandardMaterial, Raycaster } from 'three'
import { ashlar, CourtStones } from './ashlar'
import { bond } from './bond'

for(const low of [false,true]){
  test('Shells follow the nearest stone and lime on all four faces, '+(low?'low':'high'),()=>{
    const bed=new CourtStones()
    // An out-of-range block from the previous post must not catch any roots.
    bed.core(0,0,0,.81,.82,.81,0x393139)
    const start=bed.indices.length
    bed.core(0,0,0,.603,.79,.603,0x322733)
    for(const y of [-.176,.176])
      ashlar(bed,low,0,y,0,.704,.326,.704,0x706765,65171,y>0,z=>z*.061)
    const size=bed.indices.length-start
    const place=bond(bed.positions,bed.indices,start,start+size,2)
    const group=new Group(),material=new MeshStandardMaterial({side:DoubleSide})
    bed.finish(group,'Damp faces',material)
    const mesh=group.children[0]
    assert(mesh instanceof Mesh)
    mesh.geometry.setDrawRange(start,size)
    const ray=new Raycaster()
    for(const axis of [2,-2,1,-1] as const){
      const sign=axis>0?1:-1, across=Math.abs(axis)===2
      ray.ray.direction.set(across?0:-sign,0,across?-sign:0)
      for(const u of [-.213,.031,.273])for(const y of [-.147,0,.187,.311]){
        const x=across?u:sign*.355, z=across?sign*.355:u
        ray.ray.origin.set(x,y,z).addScaledVector(ray.ray.direction,-.18)
        const hit=ray.intersectObject(mesh)[0]
        assert(hit,'missing support')
        const along=across?hit.point.z:hit.point.x
        assert(Math.abs(place(x,y,z,axis)-along)<.00001,'shell misses nearest stone')
      }
      const fallback=place(.1,.91,.2,axis)
      assert.equal(fallback,(across?.2:.1)-sign*.045)
    }
    mesh.geometry.dispose()
    material.dispose()
  })
}
