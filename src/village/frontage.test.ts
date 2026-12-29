import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from './batch'
import { entrance } from './domestic'
import { hardware } from './ironwork'
import { shopHead } from './joinery'

test('The net seller’s grip and flap both enter the Low door leaf',()=>{
  const b=new Batch(true)
  b.markMetal(()=>hardware(b,false,13))
  assert.equal(b.count,29)
  const model=b.finish()
  try{
    const m=model.group.getObjectByName('Headland · joinery')
    assert.ok(m instanceof Mesh)
    const p=m.geometry.getAttribute('position'), ix=m.geometry.index!
    const lamps=m.geometry.getAttribute('harborLamps')
    const root=[0,0], crown=[0,0]
    for(let i=0;i<p.count;i++){
      const k=p.getX(i)<.55?0:1, z=p.getZ(i)
      if(z<.0285)root[k]++
      crown[k]=Math.max(crown[k],z)
      assert.equal(lamps.getZ(i),1)
    }
    assert.ok(root[0]>=4 && root[1]>=5,'each fitting needs a seat in the wood')
    assert.ok(crown[0]>.065 && crown[1]>.15,'lost the flap or handle')
    const a=new Vector3(),u=new Vector3(),v=new Vector3()
    for(let i=0;i<ix.count;i+=3){
      a.fromBufferAttribute(p,ix.getX(i))
      u.fromBufferAttribute(p,ix.getX(i+1)).sub(a)
      v.fromBufferAttribute(p,ix.getX(i+2)).sub(a)
      assert.ok(u.cross(v).lengthSq()>1e-16,'collapsed fitting at '+i)
    }
  }finally{model.dispose()}
})

for(const low of [true,false])test('Continuous lintels on both shop entrances / '+(low?'low':'high'),t=>{
  for(const [seed,x,z,yaw,d] of [[13,9.53,-70.86,.09,3.17],[18,6.28,-69.31,1.39,3.13]]){
    const b=new Batch(low)
    b.push(x*.973+1.05,4.05,z-9,0)
    b.scale(.9,.86,.88)
    b.push(0,0,0,yaw)
    b.push(0,0,d/2,0)
    const frame=b.localFrame(),inverse=frame.clone().invert()
    b.pop()
    entrance(b,d,seed,0x2d515f,0x3f4a61,false,true)
    b.pop()
    b.pop()
    const build=b.finish()
    try{
      const hit=(name:string,x:number,y:number)=>{
        const layer=build.group.getObjectByName('Headland · '+name)
        assert.ok(layer instanceof Mesh)
        const start=new Vector3(x,y,1).applyMatrix4(frame)
        const dir=new Vector3(0,0,-1).transformDirection(frame)
        const first=new Raycaster(start,dir).intersectObject(layer,false)[0]
        return first?first.point.applyMatrix4(inverse).z:-Infinity
      }
      for(const u of [-.565,-.45,0,.45,.565]){
        assert.ok(Math.abs(hit('schist',u,2.02)-.190)<.00003,'lintel gap '+[seed,u])
        const lip=hit('schist',u,1.929)
        assert.ok(lip>.164&&lip<.177,'missing shoulder '+[seed,u])
        assert.equal(hit('schist',u,1.923),-Infinity)
      }
      if(seed===13){
        assert.ok(hit('joinery',.229,1.017)>.267,'missing handle')
        assert.ok(hit('joinery',.002,.998)>.169,'missing mail flap')
      }
    }finally{build.dispose()}
    const cost=new Batch(low)
    cost.push(x*.973+1.05,4.05,z-9,0)
    cost.scale(.9,.86,.88)
    cost.push(0,0,0,yaw)
    cost.push(0,0,d/2,0)
    cost.box(0,2.02,.075,1.137,.19,.23,0xc8b699)
    const old=cost.count
    shopHead(cost,seed===13)
    cost.pop()
    cost.pop()
    cost.pop()
    assert.equal(cost.count-old,18)
    t.diagnostic('Seed '+seed+' lintel triangle delta '+(cost.count-2*old))
  }
})
