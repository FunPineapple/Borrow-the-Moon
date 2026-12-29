import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from '../batch'
import { market } from './market'
import {arrivalFlag,marketMortar} from './arrivalFlags'

// The treads converge at the same height. Past the last one each
// quality tier has a different gauge and pattern of repairs.
const seats=[
  // x, z, high and low bearing (millimetres above the terrace datum)
  [14.348,-73.743,65,60],[14.477,-73.530,65,61],
  [14.355,-74.369,65,65],[14.485,-74.156,64,60],
  [14.361,-74.994,63,62],[14.491,-74.782,66,65],
  [14.368,-75.621,58,65],[14.497,-75.408,65,62],
  [14.378,-76.247,61,58],[14.505,-76.033,64,65],
  [14.394,-76.875,58,61],[14.516,-76.658,63,58],
  [14.430,-77.504,59,59],[14.539,-77.280,66,61],
  [14.606,-77.906,66,59],[14.495,-78.138,66,64],
  [14.635,-78.122,66,64],[14.471,-77.958,66,59],[14.618,-77.942,66,59],
]
for(const low of [false,true])test('worn market flags support the last bounds / '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  market(b)
  const model=b.finish()
  try{
    const slabs=model.group.getObjectByName('Headland · schist') as Mesh
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    for(const [x,z,highY,lowY] of seats){
      ray.ray.origin.set(x,4.12,z)
      const hit=ray.intersectObject(slabs,false)[0]
      assert.ok(hit&&Math.abs(hit.point.y-4-.001*(low?lowY:highY))<.004,
        'bearing at '+x+', '+z+' was '+hit?.point.y)
    }
  }finally{model.dispose()}
})

for(const low of [false,true])test('split flag shoulders close over the lime bed / '+(low?'low':'high'),()=>{
  const batch=new Batch(low)
  const shade=()=>1, width=low?1.08:.67, depth=low?.62:.373
  marketMortar(batch,shade)
  let split=0
  // A run uphill of the iron grates, with both sides of the walk.
  for(let i=0;i<(low?6:10);i++){
    const x=10.91+i*width, before=batch.count
    arrivalFlag(batch,x,x+width,-76.46,-76.46-depth,low?6:9,4.062,0x817d79,shade)
    if(batch.count-before>8)split++
    assert.ok(batch.count-before<=16,'one split and four closed edges per stone')
  }
  assert.ok(split>0,'exercises a chipped corner')
  const model=batch.finish()
  try{
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    const slabs=model.group.getObjectByName('Headland · schist') as Mesh
    for(let j=0;j<13;j++)for(let i=0;i<(low?6:10);i++)for(let k=0;k<15;k++){
      const x=10.91+i*width+.012*k-.021
      const z=-76.46+.04-.015*j
      ray.ray.origin.set(x,4.10,z)
      const y=ray.intersectObject(slabs,false)[0]?.point.y
      assert.ok(y>=4.0554 && y<=4.065,'exposed edge at '+x+', '+z+' was '+y)
    }
  }finally{model.dispose()}
})
