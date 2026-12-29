import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Scene } from 'three'
import type { Context, Quality } from '../api'
import { createPavers } from './pavers'

function crowns(quality: Quality) {
  const scene=new Scene(), material=new MeshStandardMaterial()
  const pavers=createPavers({scene,quality} as Context,material)
  const centres:number[]=[]
  try {
    for (const name of ['Harbor setts','Quay causeway']) {
      const road=scene.getObjectByName(name)
      assert.ok(road instanceof Mesh)
      const {position,masonry}=road.geometry.attributes
      const first=centres.length
      for (let i=0;i<position.count;++i) {
        // Both profiles set the rim coordinate to one at the centre.
        if (masonry.getX(i)!==1 || masonry.getZ(i)>=.4) continue
        centres.push(position.getX(i),position.getY(i),position.getZ(i),masonry.getY(i))
      }
      assert.ok(centres.length>first,'missing stone centres in '+name)
    }
  } finally {
    pavers.dispose?.()
    material.dispose()
  }
  return centres
}

test('Each stone retains its crown and mineral pattern across surface detail tiers',()=>{
  const a=crowns('low'), b=crowns('high')
  assert.equal(a.length,b.length)
  const changed=a.findIndex((value,i)=>value!==b[i])
  assert.ok(changed===-1,'mismatch at stone '+Math.floor(changed/4))
})
