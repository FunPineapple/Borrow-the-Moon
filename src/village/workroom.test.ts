import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Vector3 } from 'three'
import { Batch, type Point } from './batch'
import { curtain } from './interior'
import { stock, workroom } from './workroom'

const windows=[
  [3,1.21,0,.28,.08],[7,1.21,0,.21,.01],[4,1.21,0,-.26,-.11],
  [16,1.25,-1,.20,-.08],[18,4.8,-1,.16,.23],[9,1.25,-1,.13,.23],
]

for(const low of [false,true]) {
  const tier=low?'low':'high'
  test('work spaces fit between plaster and curtains without moving the shutter range / '+tier,()=>{
    const p=(u:number,v:number,d:number):Point=>[.77*u,1.04*v,d]
    const b=new Batch(low)
    for(const [seed,y,yaw,lamp,level] of windows) {
      const work=workroom(seed,-1,y,yaw)
      assert.ok(work)
      const start=b.count
      stock(b,p,low,.6,work,work==='balance'?-.226:level-.208,lamp)
      // The scale replaces a pendant and a stand, the ladder replaces
      // an entire lamp and everyone else keeps their table lamp.
      const shelf=low?5:9,stand=low?work==='balance'?0:2:4,folds=low?6:12
      assert.equal(b.count-start,2*(shelf+stand+folds+(work==='ladder'?(low?4:7):0)),work)
    }
    const model=b.finish()
    try{
      const g=(model.group.getObjectByName('Headland · lit') as Mesh).geometry
      const p=g.getAttribute('position'),index=g.index!
      const a=new Vector3(),u=new Vector3(),v=new Vector3()
      for(let i=0;i<p.count;i++){
        assert.ok(p.getZ(i)>.029&&p.getZ(i)<.103,'stock crossed plaster or cloth')
        assert.ok(Math.abs(p.getX(i))<.37 && Math.abs(p.getY(i))<.5,'stock crossed the frame')
      }
      for(let i=0;i<index.count;i+=3){
        a.fromBufferAttribute(p,index.getX(i))
        u.fromBufferAttribute(p,index.getX(i+1)).sub(a)
        v.fromBufferAttribute(p,index.getX(i+2)).sub(a)
        assert.ok(u.cross(v).lengthSq()>1e-13,'collapsed workroom triangle')
      }
    }finally{model.dispose()}
  })

  test('opening the curtains pays for the stock and preserves the shutter draws / '+tier,()=>{
    const b=new Batch(low)
    const draw=(working:boolean)=>{
      const start=b.count
      let draws=0
      curtain(b,(x,y,z)=>[x,y,z],{seed:3,x:-1.38,y:1.21,low,small:false,home:false,
        west:false,near:true,light:.5,lamp:.28,level:.08,working,
        random:()=>{draws++;return .5}})
      return {draws,count:b.count-start}
    }
    const closed=draw(false),open=draw(true)
    assert.equal(open.draws,closed.draws)
    assert.equal(closed.count-open.count,low?12:24)
  })
}
