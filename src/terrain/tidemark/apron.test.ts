import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Group, InstancedMesh, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { createSim } from '../../sim'
import { shingleMap } from '../grit'
import { addRockpools } from '../rockpool'
import { wetMap } from '../wetMap'
import { apronContact } from './apron'

test('the crown of the sea star sits on its rendered ledge at both detail levels', () => {
  const sim=createSim(), grit=shingleMap()
  for (const quality of ['low','high'] as const) {
    const group=new Group(), matrix=new Matrix4()
    addRockpools({sim,quality},group,grit)
    const life=group.getObjectByName('Wrack, limpets and sea star')
    assert(life instanceof Mesh)
    const stone=group.children.find(child=>{
      if(!(child instanceof InstancedMesh))return false
      for(let i=0;i<child.count;i++) {
        child.getMatrixAt(i,matrix)
        const m=matrix.elements
        if(Math.hypot(m[12]-2.4,m[14]-3.46)<.0001)return true
      }
      return false
    })
    assert(stone instanceof InstancedMesh)
    const p=new Vector3(.17,.92,0).applyMatrix4(matrix)
    const ray=new Raycaster(new Vector3(p.x-.085,3,p.z+.076),new Vector3(0,-1,0))
    const [rock]=ray.intersectObject(stone,false)
    const [crown]=ray.intersectObject(life,false)
    assert(rock&&crown)
    const rise=rock.distance-crown.distance
    assert(rise>.019 && rise<.031,'star crown clearance '+rise)
    const n=life.geometry.getAttribute('normal'), v=new Vector3()
    for(let i=0;i<n.count;i++) assert(Math.abs(v.fromBufferAttribute(n,i).length()-1)<.016)
  }
  grit.dispose()
  wetMap(sim).dispose()
})

test('the landing contact field ignores submerged fragments and stays inside the patch', () => {
  const points=[2.1,1.6,4.1, 2.12,1.62,4.1, 2.1,1.61,4.12]
  for(const low of [true,false]) {
    const footprint=apronContact(points,low)
    const below=apronContact(points.map((x,i)=>i%3===1?0:x),low)
    const {data,width}=footprint.image
    assert.equal(data.length,width*width)
    assert(data.some(v=>v>128))
    assert(below.image.data.every(v=>v===0))
    for(let i=0;i<width;i++) {
      assert.equal(data[i]+data[i+width*(width-1)]+data[i*width]+data[i*width+width-1],0)
    }
    footprint.dispose()
    below.dispose()
  }
})
