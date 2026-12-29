import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from './batch'
import { cottage } from './shed'

for(const low of [false,true])test('the two dormers open through the slate into a closed loft / '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  b.push(14*.973+1.05,4.05,-80.68,0)
  b.scale(.9,.86,.88)
  const house=b.localFrame().multiply(new Matrix4().makeRotationY(-.11))
  cottage(b,-.11,4.84,3.84,4.11,11,true,true)
  b.pop()
  const model=b.finish()
  try{
    const surfaces=model.group.children.filter((m):m is Mesh=>m instanceof Mesh)
    const roof=surfaces.filter(m=>/ · (stone|lime|roof)$/.test(m.name))
    const room=surfaces.filter(m=>m.name==='Headland · home')
    const first=(Math.imul(104*7919,1664525)+1013904223)>>>0
    const rise=1.92*Math.tan(.822+.03*(first/4294967296-.5))
    const ray=new Raycaster(),target=new Vector3()
    for(const x of [-1.1428,1.1858]){
      const origin=house.clone().multiply(new Matrix4().makeTranslation(x,4.11+.19*rise+.487,1.5552))
      const inverse=origin.clone().invert()
      function depth(objects:Mesh[],u:number,y:number,z:number,du=0,dy=0){
        ray.ray.origin.set(u,y,z).applyMatrix4(origin)
        target.set(u+du,y+dy,z-1).applyMatrix4(origin)
        ray.ray.direction.subVectors(target,ray.ray.origin).normalize()
        const hit=ray.intersectObjects(objects,false)[0]
        return hit?-hit.point.applyMatrix4(inverse).z:Infinity
      }
      for(const u of [-.196,-.071,.071,.196]){
        for(const y of [-.243,-.09,.12,.243]){
          assert.ok(depth(roof,u,y,.003)>1.4,'slate or render inside dormer '+[x,u,y])
        }
      }
      for(const u of [-.63,.63]){
        const d=depth(roof,u,0,.003)
        assert.ok(d>.22&&d<.6,'missing adjoining slate '+[x,u,d])
      }
      // Start inside the sash, beyond the hem. A level sightline reaches
      // the far wall. Views from below and each side meet solid returns.
      assert.ok(Math.abs(depth(room,.131,-.15,-.18)-1.70)<.001,'lost rear wall at '+x)
      if(x<0){
        const glass=depth(room,.05784,.11188,-.14),stand=depth(room,-.074,-.033,-.14)
        assert.ok(glass>.17&&glass<.20,'missing telescope lens')
        assert.ok(stand>.235&&stand<.32,'missing telescope mount')
      }
      for(const [du,dy] of [[0,.58],[-.71,0],[.71,0],[0,-.74]]){
        const d=depth(room,0,-.04,-.18,du,dy)
        assert.ok(d>.18&&d<=1.701,'open lining at '+[x,du,dy,d])
      }
    }
  }finally{model.dispose()}
})
