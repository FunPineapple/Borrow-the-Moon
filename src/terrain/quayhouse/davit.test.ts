import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DataTexture, Group, Mesh, Raycaster } from 'three'
import { loft } from './loft'

test('The loft hoist has two full rope sections and a grooved sheave',()=>{
  const root=new Group(),grit=new DataTexture()
  loft(root,grit,()=>.34)
  const shell=root.getObjectByName('The net loft | slate roof, pulley and gable')
  assert(shell instanceof Mesh)
  try{
    const ray=new Raycaster()
    ray.ray.direction.set(0,0,-1)
    ray.far=.4
    const layers=(x:number,y:number)=>{
      ray.ray.origin.set(x,y,-2.235)
      return ray.intersectObject(shell,false).map(hit=>hit.point.z+2.435)
    }
    // Cut through the suspended fall and the return to the wall cleat.
    for(const [x,y] of [[2.411,3.27],[2.411,5.34],[1.522,4.013],[1.910,4.987]]){
      const hits=layers(x,y)
      assert(hits.some(v=>v>.009&&v<.018)&&hits.some(v=>v<-.009&&v>-.018),
        'missing line at '+[x,y])
    }
    // At the crown both flanges, the line and the two carriage straps
    // must be present in that order from either side of the sheave.
    const crown=layers(2.289,5.708)
    for(const sign of [-1,1])for(const offset of [.015,.032,.084]){
      assert(crown.some(v=>Math.abs(v-sign*offset)<.004),'missing layer '+sign*offset)
    }
  }finally{
    root.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();o.material.dispose()}})
    grit.dispose()
  }
})
