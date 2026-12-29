import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { roadX, roadY } from '../layout'
import { emptyFollow } from '../village/follow'
import { porch } from './porch'
import { createFollow } from './follow'

const aligned=(a:number,b:number)=>Math.cos(a-b)>.99999999

for(const low of [false,true])
test('the keeper keeps a planted boot through each stride and every turn '+(low?'low':'high'),()=>{
  const rig=createFollow(low), frame=emptyFollow(),point=new Vector3()
  function sample(s:number,d:1|-1,pivot=false,turn=0,homeTurn=false){
    Object.assign(frame,{active:true,stride:s,direction:d,pivot,turn,homeTurn,moving:!pivot})
    const f=rig.pose(frame,point)
    const shoes=f.shoes.map((p,i)=>({p:p.clone(),yaw:f.yaws[i],pitch:f.toes[i]}))
    assert.ok(shoes[0].p.distanceTo(shoes[1].p)>.145,'close boots at '+s+' / '+turn)
    if(pivot && s===16){
      const toes=shoes.map(({p,yaw,pitch})=>{
        const offset=-.127*Math.cos(pitch)-.08*Math.sin(pitch)
        return new Vector3(p.x+offset*Math.sin(yaw),0,p.z+offset*Math.cos(yaw))
      })
      assert.ok(toes[0].distanceTo(toes[1])>.146,'boot tips cross on the flags at '+turn)
    }
    return {p:point.clone(),yaw:f.yaw,shoes,support:f.support}
  }
  type Pose=ReturnType<typeof sample>
  function same(a:Pose,b:Pose,i:number){
    const l=a.shoes[i],r=b.shoes[i]
    assert.ok(l.p.distanceTo(r.p)<1e-8 && aligned(l.yaw,r.yaw) && aligned(l.pitch,r.pitch),
      'lost boot '+i+' at z='+b.p.z)
  }
  function joins(a:Pose,b:Pose){
    assert.ok(a.p.distanceTo(b.p)<1e-8 && aligned(a.yaw,b.yaw),'broken join at '+b.p.z)
    same(a,b,0)
    same(a,b,1)
  }
  const start=sample(0,1)
  const atFourth=new Vector3(roadX(-68.7),roadY(-68.7),-68.7),stairs=porch()
  stairs.prepare(4,atFourth)
  assert.ok(start.p.distanceTo(atFourth)<1e-8)
  for(const [i,s] of start.shoes.entries()){
    assert.ok(s.p.distanceTo(stairs.shoes[i])<1e-8)
    assert.ok(aligned(s.yaw,i ? -.055 : .055) && !s.pitch)
  }
  joins(start,sample(0,-1,false,0,true))
  const door=sample(16,1)
  assert.ok(door.p.distanceTo(new Vector3(15.58,4.062,-77.28))<1e-8 && aligned(door.yaw,.91))
  for(const d of [1,-1] as const){
    for(let k=1;k<=16;k++){
      const s=d>0?k-1:k,home=d<0 && k===1
      const a=sample(s,d,false,0,home)
      const b=sample(s+d,d,false,0,home)
      const stance=1-k%2
      const contact=sample(s+d*.91,d,false,0,home)
      same(a,contact,stance)
      same(b,contact,1-stance)
      for(let j=1;j<32;j++){
        const m=sample(s+d*j/32,d,false,0,home)
        assert.equal(m.support,stance ? 1 : -1)
        same(a,m,stance)
        if(j>=30)same(b,m,1-stance)
      }
      same(a,b,stance)
      const turnHome=k===1 && d>0
      const incoming=d===1?-1:1
      const dir=turnHome?-1:d
      const before=sample(k,incoming)
      const after=sample(k,dir,false,0,turnHome)
      joins(before,sample(k,dir,true,0,turnHome))
      joins(after,sample(k,dir,true,1,turnHome))
      for(let beat=0;beat<4;beat++){
        const first=sample(k,dir,true,beat/4,turnHome)
        const index=first.support>0?1:0
        const touch=sample(k,dir,true,(beat+.928)/4,turnHome)
        same(touch,sample(k,dir,true,(beat+1)/4,turnHome),1-index)
        for(let j=1;j<=12;j++)same(first,sample(k,dir,true,(beat+j/12)/4,turnHome),index)
      }
    }
  }
})
