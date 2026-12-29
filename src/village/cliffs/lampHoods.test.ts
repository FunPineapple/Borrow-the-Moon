import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from '../batch'
import { pierLight } from './lamps'

for(const low of [false,true])test('Recessed flues, enamel and rolled brass stay distinct on '+(low?'low':'high'),()=>{
  const posts=[
    [11.63,2.663,-68.426,1.64],[19.27,2.663,-68.426,1.64],[10.66,4.05,-64.21,1.92],
  ] as const
  const batch=new Batch(low)
  for(const [x,y,z,h] of posts)pierLight(batch,x,y,z,h)
  const model=batch.finish()
  try {
    const metal=model.group.getObjectByName('Headland · joinery')
    assert.ok(metal instanceof Mesh)
    const color=metal.geometry.getAttribute('color')
    assert.ok(color.count<=(low?8552:15688),'post vertex budget')
    assert.ok(metal.geometry.index!.count/3<=(low?5662:12156),'post triangle budget')
    for(const [x,y,z,h] of posts)for(let i=0;i<6;i++){
      // Sight between the seams, clear of both the chimney straps and hinges.
      const a=.228+(i+.5)*Math.PI/3, dir=new Vector3(Math.sin(a),0,Math.cos(a))
      const sample=(height:number)=>{
        const eye=new Vector3(x,y+h+height,z).addScaledVector(dir,.3)
        const hit=new Raycaster(eye,dir.clone().negate(),0,.3).intersectObject(metal,false)[0]
        assert.ok(hit?.face && hit.barycoord,'open hood at '+height)
        // Decode the packed albedo before interpolation, just as the vertex shader does.
        const read=(index:number)=>{
          const rgb=new Vector3().fromBufferAttribute(color,index)
          return rgb.multiply(rgb)
        }
        const w=hit.barycoord, f=hit.face
        const rgb=read(f.a).multiplyScalar(w.x).addScaledVector(read(f.b),w.y).addScaledVector(read(f.c),w.z)
        return {r:rgb.x,g:rgb.y,b:rgb.z,radius:.3-hit.distance}
      }
      const lip=sample(.196),hood=sample(.247),neck=sample(.283),vent=sample(.341)
      assert.ok(lip.radius>hood.radius && hood.radius>neck.radius && neck.radius>vent.radius,'hood return')
      assert.ok(lip.r>1.5*lip.b && hood.g>1.4*hood.r,'warm rim and cool roof')
      assert.ok(hood.g>1.35*neck.g && neck.g>2*vent.g,'shade beneath the collar and cap')
    }
  } finally {model.dispose()}
})
