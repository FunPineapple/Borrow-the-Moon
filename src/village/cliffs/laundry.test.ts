import test from 'node:test'
import assert from 'node:assert/strict'
import type { Mesh } from 'three'
import { Batch } from '../batch'
import { washing } from './laundry'
import { scarf } from './scarf'

for(const low of [false,true]){
  const tier=low?'low':'high'
  test('Four garments meet the line at eight distinct pegs on '+tier,()=>{
    const b=new Batch(low)
    washing(b)
    assert.ok(b.count<=(low?300:600),'clothesline triangle budget '+b.count)
    const drawing=b.finish()
    try{
      const data=(name:string)=>(drawing.group.getObjectByName('Headland · '+name) as Mesh).geometry.getAttribute('position')
      const line=data('joinery'),cloth=data('lime')
      const pegs=new Set<number>()
      for(let i=0;i<cloth.count;i++) {
        const x=cloth.getX(i),y=cloth.getY(i),z=cloth.getZ(i)
        assert.ok(y>5.52&&z< -75.2,'cloth under pump or over lane')
        for(let j=0;j<line.count;j++){
          if(Math.abs(line.getX(j)-x)>.01)continue
          if(Math.hypot(line.getX(j)-x,line.getY(j)-y,line.getZ(j)-z)<.0101){
            pegs.add(Math.round(x*100))
            break
          }
        }
      }
      assert.equal(pegs.size,8)
    } finally {drawing.dispose()}
  })

  test('Both scarf tails clear the inclined handrail on '+tier,()=>{
    const b=new Batch(low)
    scarf(b)
    const drawing=b.finish()
    try{
      const mesh=drawing.group.getObjectByName('Headland · joinery') as Mesh
      const p=mesh.geometry.getAttribute('position')
      const slope=.1625/.344
      let near=Infinity,left=0,right=0
      for(let i=0;i<p.count;i++){
        const dx=p.getX(i)-19.27
        const dy=p.getY(i)-4.026+(71.12+p.getZ(i))*slope
        near=Math.min(near,Math.hypot(dx,dy/Math.hypot(1,slope)))
        if(dx<0)left=Math.max(left,-dy)
        else right=Math.max(right,-dy)
      }
      assert.ok(near>.039&&near<.043,'crown misses the grip')
      assert.ok(left>.34&&right>left+.025,'tails hang at the same length')
    } finally {drawing.dispose()}
  })
}
