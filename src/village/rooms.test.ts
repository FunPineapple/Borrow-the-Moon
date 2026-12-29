import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh } from 'three'
import { Batch } from './batch'
import { cottage } from './shed'

// Recreate the placement on the lower terrace. One sash crosses the eave.
// Its halo must not start glowing one corner at a time.
for(const low of [false,true])test('each light, halo and wall follow one room on '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  b.push(14*.973+1.05,4.05,-80.68,0)
  b.scale(.9,.86,.88)
  cottage(b,-.11,4.84,3.84,4.11,11,true,true)
  b.pop()
  const model=b.finish()
  try {
    const find=(part:string)=>(model.group.getObjectByName('Headland · '+part) as Mesh).geometry
    const glass=find('home')
    const source=glass.getAttribute('homeBand')
    assert.equal(source.count,glass.getAttribute('position').count)
    const lamps=new Set<number>(),panels=new Set<number>()
    for(let i=0;i<glass.index!.count;i+=3) {
      const room=source.getX(glass.index!.getX(i))
      assert.equal(source.getX(glass.index!.getX(i+1)),room)
      assert.equal(source.getX(glass.index!.getX(i+2)),room)
      panels.add(room)
      // The lower pair are lit later through the kitchen clock. The
      // other four rooms reach the same exterior lamp slots as before.
      if(room<4)lamps.add(room)
      else if(room>=6)lamps.add(Math.min(room-6,2))
    }
    assert.deepEqual([...panels].filter(id=>id>=4).sort(),[4,5,6,7,8,9])
    assert.deepEqual([...lamps].sort(),[0,1,2,3])
    const halo=find('reply')
    const uv=halo.getAttribute('uv')
    const rooms=[]
    for(let i=0;i<halo.drawRange.count/6;i++){
      const k=i*4, band=Math.floor(uv.getX(k)/2)
      rooms.push(band)
      for(let j=0;j<4;j++) {
        assert.equal(uv.getX(k+j)-band*2,Number(j===1||j===2))
        assert.equal(uv.getY(k+j),Number(j>1))
      }
    }
    assert.deepEqual(rooms.sort(),[0,1,2,2,2,3])
    const seen=new Set<number>()
    const wall=find('stone').getAttribute('harborLamps')
    for(let i=0;i<wall.count;i++){
      const code=Math.round(wall.getY(i)*255)
      if(code>0) {
        assert.notEqual(code%64,0)
        seen.add(Math.floor(code/64))
      }
    }
    assert.deepEqual(seen,lamps)
  } finally {model.dispose()}
})
