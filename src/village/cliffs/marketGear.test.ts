import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from '../batch'
import { fishStall } from './awningGear'
import { fishCrates } from './fishCrates'
import { sailmakersCart } from './marketCart'

for(const low of [false,true]){
  const quality=low?'low':'high'
  test('The catch leaves its work light on the trestle and the quay seed intact on '+quality,()=>{
    const b=new Batch(low),lights:Vector3[]=[]
    let draws=0
    fishStall(b,()=>{draws++;return 0},(x,y,z)=>{
      lights.push(new Vector3(x,y,z).applyMatrix4(b.localFrame()))
    })
    const table=new Matrix4().makeRotationY(-.219).setPosition(22.54,4.045,-67.79)
    assert.equal(lights.length,1)
    assert.ok(lights[0].distanceTo(new Vector3(1.281,.876,.311).applyMatrix4(table))<1e-6)
    assert.equal(draws,low?60:288)
    assert.ok(b.localFrame().equals(new Matrix4()))
  })

  test('Both empty fish boxes have open handholds and solid cheeks on '+quality,()=>{
    const b=new Batch(low)
    fishCrates(b,()=>0,()=>{})
    const model=b.finish()
    try{
      for(const [x,y,z,yaw] of [[-1.158,.004,.978,.315],[-1.171,.209,.981,.235]]){
        const box=new Matrix4().makeRotationY(yaw).setPosition(x,y,z)
        const through=(offset:number)=>new Raycaster(
          new Vector3(-.47,.1375,offset).applyMatrix4(box),
          new Vector3(1,0,0).transformDirection(box),0,.94
        ).intersectObject(model.group,true)
        assert.equal(through(0).length,0)
        for(const offset of [-.163,.163]){
          const cheek=through(offset)
          assert.ok(cheek.some(h=>h.distance<.08)&&cheek.some(h=>h.distance>.86))
        }
      }
    }finally{model.dispose()}
  })

  test('The handcart rests on both tyres, supports the lamp and clears the stair on '+quality,()=>{
    const b=new Batch(low)
    sailmakersCart(b)
    const model=b.finish()
    try{
      const joinery=model.group.getObjectByName('Headland · joinery') as Mesh
      const p=joinery.geometry.getAttribute('position')
      const frame=new Matrix4().makeRotationY(-.32).setPosition(9.3,4.066,-74.65)
      const v=new Vector3(),tyres=new Set<number>()
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i)
        if(Math.abs(v.x+.39)<.04&&Math.abs(Math.abs(v.z)-.621)<.056&&v.y<-.005)
          tyres.add(Math.sign(v.z))
        v.applyMatrix4(frame)
        assert.ok(Math.hypot(v.x-11.63,v.z+72.994)>.85,'shaft obstructs the top of the stair')
      }
      assert.equal(tyres.size,2)
      const deck=new Raycaster(new Vector3(.733,.75,.347),new Vector3(0,-1,0),0,.12)
        .intersectObject(model.group,true)[0]
      assert.ok(deck&&Math.abs(deck.point.y-.659)<.006)
    }finally{model.dispose()}
  })
}
