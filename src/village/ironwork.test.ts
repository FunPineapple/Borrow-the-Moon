import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import { Mesh, Vector3, type BufferAttribute } from 'three'
import type { Context } from '../api'
import { addressState } from '../terrain/address'
import { Batch } from './batch'
import { hardware, tiePlate } from './ironwork'
import { numberLight, salvagedNumber } from './number'

for(const low of [false,true])test('the knocker clears the glazing and only the number answers / '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  b.markMetal(()=>hardware(b,true,11))
  const leaf=b.cursor('joinery')
  const wall=1.92
  b.markMetal(()=>tiePlate(b,1.7,1.985,wall,32,true))
  const first=b.cursor('joinery')
  salvagedNumber(b)
  const end=b.cursor('joinery')
  b.quad([0,0,0],[1,0,0],[1,1,0],[0,1,0],0x3f7780,'joinery')
  const model=b.finish()
  try{
    const g=(model.group.getObjectByName('Headland · joinery') as Mesh).geometry
    const p=g.getAttribute('position'),idx=g.index!
    const a=new Vector3(),u=new Vector3(),v=new Vector3()
    for(let i=0;i<idx.count;i+=3){
      a.fromBufferAttribute(p,idx.getX(i))
      u.fromBufferAttribute(p,idx.getX(i+1)).sub(a)
      v.fromBufferAttribute(p,idx.getX(i+2)).sub(a)
      assert.ok(u.cross(v).lengthSq()>1e-16,'collapsed fitting at '+i)
    }
    let grip=0,letters=0
    for(let i=0;i<leaf;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      if(x>.145){
        assert.ok(y<1.037,'keep the pivot below the lead')
        if(x<.5 && y>.79 && y<.92 && z>.12)grip++
      }
    }
    assert.ok(grip>12,'projecting hand grip')
    let threadedEnd=0
    for(let i=leaf;i<first;i++){
      assert.ok(p.getZ(i)>wall,'every fitting must reach the outer face of the wall')
      if(p.getZ(i)>wall+.11)threadedEnd++
    }
    assert.ok(threadedEnd>=6,'the rod passes through the nut and both straps')
    const lamps=g.getAttribute('harborLamps') as BufferAttribute
    const rest=lamps.array.slice(),illuminate=numberLight(b,model.group)
    const ctx={sim:{time:5},controls:{reduced:false}} as Context
    addressState(ctx.sim).replyAt=4.1
    illuminate(ctx)
    assert.equal(lamps.updateRanges.length,1)
    assert.equal(lamps.updateRanges[0].start,first*3)
    assert.equal(lamps.updateRanges[0].count,(end-first)*3)
    for(let i=0;i<lamps.count;i++){
      const number=i>=first&&i<end
      if(number && p.getZ(i)>.062 && p.getY(i)<1.56)letters++
      assert.equal(lamps.getX(i)>0,number)
      assert.equal(lamps.getY(i),0)
      assert.equal(lamps.getZ(i),i<end?1:0)
    }
    assert.ok(letters>40,'ivory strokes should stand clear of the rim')
    illuminate()
    assert.ok(isDeepStrictEqual(lamps.array,rest),'restore every baked channel on reset')
  }finally{model.dispose()}
})
