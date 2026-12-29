import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Scene } from 'three'
import type { Context } from '../../api'
import { createSim } from '../../sim'
import { createRefuges } from '../refuges'

test('each landing and its fittings occupy one ordered draw range',()=>{
  for(const quality of ['high','low']){
    const scene=new Scene(),stone=new MeshStandardMaterial()
    const system=createRefuges({scene,quality,sim:createSim()} as unknown as Context,stone)
    try{
      const geometry=(scene.children[0] as Mesh).geometry
      const position=geometry.getAttribute('position'),index=geometry.index!.array
      // Round to the nearest landing, starting at z = -16 m.
      const station=(i:number)=>Math.round((-position.getZ(index[i])-16)/5)
      let last=-1
      for(let i=0;i<index.length;i+=3){
        const site=station(i)
        assert.ok(site===last||site===last+1,'disjoint or missing landing')
        assert.ok(station(i+1)===site&&station(i+2)===site,'triangle spans two landings')
        last=site
      }
      assert.equal(last,8,'expected all nine stations through z = -56 m')
    }finally{
      system.dispose?.()
      stone.dispose()
    }
  }
})
