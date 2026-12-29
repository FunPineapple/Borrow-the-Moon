import assert from 'node:assert/strict'
import test from 'node:test'
import { type BufferAttribute, type Mesh, Vector3 } from 'three'
import { Batch } from '../batch'
import { washing } from './laundry'
import { laundryWind } from './laundryWind'

for(const low of [false,true]){
  const tier=low?'low':'high'
  test('Clothesline pegs hold across gusts and reduced motion restores the bake on '+tier,()=>{
    const b=new Batch(low)
    const wall=()=>b.tri([0,0,0],[0,1,0],[1,1,0],0xdaad89,'lime')
    wall()
    washing(b)
    wall()
    const clothEnd=b.cursor('lime')-3
    assert.ok(clothEnd<(low?300:800),'excess cloth vertices')
    const drawing=b.finish()
    try{
      const dry=laundryWind(b,drawing.group)
      const g=(drawing.group.getObjectByName('Headland · lime') as Mesh).geometry
      const p=g.getAttribute('position') as BufferAttribute
      const n=g.getAttribute('normal') as BufferAttribute
      const {first,end,bounds}=g.userData.swing
      assert.ok(first===3&&end===clothEnd,'incorrect moving span')
      const rest=p.array.slice(),normal=n.array.slice(),v=new Vector3()
      const still=new Uint8Array(end).fill(1)
      let peak=0
      for(let i=1;i<=72;i++){
        const time=i*.233
        dry(time)
        const version=p.version
        dry(time)
        assert.equal(p.version,version)
        for(let k=first;k<end;k++){
          v.fromBufferAttribute(p,k)
          assert.ok(bounds.containsPoint(v)&&g.boundingSphere!.containsPoint(v),'gust outside culling envelope')
          const travel=Math.abs(v.x-rest[k*3])
          if(travel)still[k]=0
          peak=Math.max(peak,travel)
          const length=v.fromBufferAttribute(n,k).length()
          assert.ok(length>.98&&length<1.02,'invalid packed normal')
        }
      }
      assert.ok(peak>.016&&peak<=.063,'unexpected gust '+peak)
      assert.ok(still.slice(first,end).reduce((n,x)=>n+x,0)>=8,'loose pegs')
      for(const a of [p,n]){
        assert.ok(a.updateRanges.length===1,'unconsumed update ranges accumulated')
        const range=a.updateRanges[0]
        assert.ok(range.start===3*first&&range.count===3*(end-first),'updated adjacent masonry')
      }
      dry(0)
      assert.ok(p.array.every((x,i)=>x===rest[i]),'rest pose drift')
      assert.ok(n.array.every((x,i)=>x===normal[i]),'rest normal drift')
    } finally {drawing.dispose()}
  })
}
