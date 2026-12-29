import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual as same } from 'node:util'
import { Box3, Matrix4, Mesh, Scene, Vector3, type BufferAttribute } from 'three'
import type { Context } from '../api'
import { addressState, doorAnchors, IMPACT_DELAY, knockDoor } from '../terrain/address'
import { Batch } from './batch'
import { entrance } from './domestic'
import { hardware } from './ironwork'
import { numberLight } from './number'
import { threshold } from './threshold'

function fixture(low:boolean){
  const b=new Batch(low)
  b.push(14*.973+1.05,4.05,-80.68,0)
  b.scale(.9,.86,.88)
  b.push(0,0,0,-.11)
  const frame=b.localFrame().multiply(new Matrix4().makeTranslation(0,0,1.92))
  entrance(b,3.84,11,0x3f7780,0x3f4a61,true,true)
  b.pop()
  b.pop()
  // The inn is built later in this same batch. Never animate its ring.
  b.markMetal(()=>hardware(b,false,3))
  const {group,dispose}=b.finish()
  const plate=numberLight(b,group),turn=threshold(b,group)
  const geometry=(group.getObjectByName('Headland · joinery') as Mesh).geometry
  const attrs=['position','normal','harborLamps'].map(key=>geometry.getAttribute(key) as BufferAttribute)
  const base=attrs.map(a=>a.clone())
  const matches=(i:number)=>same(attrs[i].array,base[i].array)
  const restored=()=>assert.ok(attrs.every((_,i)=>matches(i)),'restore every position, normal and lamp byte')
  const versions=()=>attrs.map(a=>a.version)
  const ctx={scene:new Scene(),sim:{time:1},controls:{reduced:false}} as Context
  const door={open:0}
  ctx.scene.userData.entrance=door
  const state=addressState(ctx.sim)
  const press=(at:number)=>{
    ctx.sim.time=at
    assert.ok(knockDoor(ctx,13))
    plate(ctx)
  }
  const sample=(t:number)=>{
    ctx.sim.time=state.thirteen+t
    turn(door.open)
    plate(ctx)
  }
  return {dispose,attrs,base,plate,frame,turn,door,press,sample,ctx,versions,matches,restored,
    swing:geometry.userData.swing}
}

for(const low of [false,true]){
  const tier=low?'low':'high'
  test('No. 13 lifts off the seat, strikes on cue and resets / '+tier,()=>{
    const f=fixture(low)
    try{
      const {attrs,base,sample,frame,swing}=f
      const [p,n,lamps]=attrs
      const axis=new Vector3(1,0,0).transformDirection(frame)
      const pin=new Vector3(.002,1.231,.258).applyMatrix4(frame)
      const normal=doorAnchors[13].normal
      const v=new Vector3(),actual=new Vector3()
      assert.ok(n.array instanceof Int8Array&&swing.bounds instanceof Box3)
      const idle=f.versions()
      f.plate(f.ctx)
      f.press(2)
      assert.ok(same(idle,f.versions()),'no upload at rest')
      for(const a of attrs)a.addUpdateRange(0,3)
      sample(.095)
      assert.ok(!f.matches(0)&&!f.matches(1)&&f.matches(2))
      assert.equal(p.updateRanges.length,2)
      const {start,count}=p.updateRanges[1]
      assert.ok(start>3*swing.first&&start+count<3*swing.end&&count<500)
      assert.ok(same(n.updateRanges,p.updateRanges))
      let travel=0,heel=start/3
      for(let i=0;i<p.count;i++){
        if(3*i<start||3*i>=start+count){
          for(let k=0;k<2;k++){
            v.fromBufferAttribute(base[k],i)
            actual.fromBufferAttribute(attrs[k],i)
            assert.ok(v.equals(actual),'the fasteners and all other joinery stay fixed')
          }
          continue
        }
        actual.fromBufferAttribute(p,i)
        assert.ok(swing.bounds.containsPoint(actual),'swept trim bounds')
        v.fromBufferAttribute(base[0],i)
        if(v.y<base[0].getY(heel))heel=i
        travel=Math.max(travel,actual.dot(normal)-v.dot(normal))
        v.sub(pin).applyAxisAngle(axis,-.89).add(pin)
        assert.ok(v.distanceTo(actual)<.00001,'rigid about the eye')
        actual.fromBufferAttribute(n,i)
        v.fromBufferAttribute(base[1],i).applyAxisAngle(axis,-.89)
        assert.ok(v.distanceTo(actual)<.007,'packed normal follows the hoop')
      }
      assert.ok(travel>.119&&travel<.141,'heel travel in metres')
      const rise=()=>p.getY(heel)-base[0].getY(heel)
      const depth=()=>actual.fromBufferAttribute(p,heel).sub(v.fromBufferAttribute(base[0],heel)).dot(normal)
      assert.ok(rise()>.045&&rise()<.055,'lift the heel in the front view')
      const raised=f.versions()
      sample(7/60)
      assert.ok(same(raised,f.versions()),'held pose')
      sample(8/60)
      assert.ok(rise()>.04,'keep the crest visible across a skipped frame')
      const crest=depth()
      sample(11/60)
      assert.ok(depth()>0&&depth()<crest,'fall toward the striker')
      sample(IMPACT_DELAY-.01)
      assert.ok(!f.matches(0)&&f.matches(2))
      sample(IMPACT_DELAY)
      assert.ok(f.matches(0)&&f.matches(1)&&!f.matches(2),'the heel meets the stop as the plate catches light')
      assert.equal(lamps.updateRanges.length,2)
      const plate=lamps.updateRanges[1]
      assert.ok(plate.start>=3*swing.end)
      for(let i=0;i<lamps.array.length;i++){
        const inRange=i>=plate.start&&i<plate.start+plate.count
        const delta=inRange&&i%3===0?47:0
        assert.equal(lamps.array[i],Math.min(255,base[2].array[i]+delta))
      }
      sample(IMPACT_DELAY+.06)
      assert.ok(depth()>.013&&depth()<.019,'first recoil')
      sample(IMPACT_DELAY+.12)
      assert.ok(f.matches(0)&&f.matches(1),'second contact')
      sample(IMPACT_DELAY+.155)
      assert.ok(depth()>.002&&depth()<.005,'last recoil')
      sample(IMPACT_DELAY+.19)
      assert.ok(f.matches(0)&&f.matches(1),'last contact')
      sample(.65)
      f.restored()
      for(const a of attrs){
        assert.equal(a.updateRanges.length,2,'pending span retained once')
        assert.ok(same(a.updateRanges[0],{start:0,count:3}))
      }
      f.press(3)
      sample(IMPACT_DELAY+.05)
      assert.ok(attrs.every((_,i)=>!f.matches(i)))
      f.plate()
      f.restored()
    }finally{f.dispose()}
  })

  test('No. 13 yields to the hinge and to reduced motion / '+tier,()=>{
    const f=fixture(low)
    try{
      const {attrs,ctx,door,sample,turn,plate}=f
      f.press(1)
      sample(.075)
      assert.ok(!f.matches(0))
      ctx.controls.reduced=true
      sample(.10)
      f.restored()
      sample(IMPACT_DELAY)
      assert.ok(f.matches(0)&&f.matches(1)&&!f.matches(2))
      const held=f.versions()
      sample(IMPACT_DELAY+.14)
      assert.ok(same(held,f.versions()),'steady reduced-motion answer')
      ctx.controls.reduced=false
      sample(IMPACT_DELAY+.16)
      assert.ok(f.matches(0)&&f.matches(1),'the interrupted lift stays cancelled')
      sample(.65)
      f.restored()
      f.press(2)
      sample(.082)
      for(const a of attrs)a.clearUpdateRanges()
      // The village calls the hinge before the plate on every frame.
      // Even an instant open and close must not bring back a stale lift.
      for(const open of [.017,1,.4,0]){
        door.open=open
        turn(open)
        const before=attrs.map(a=>a.array.slice())
        const versions=f.versions()
        plate(ctx)
        assert.ok(attrs.every((a,i)=>same(a.array,before[i])),'do not overwrite the moving door')
        assert.ok(same(f.versions(),versions),'no duplicate upload')
      }
      sample(IMPACT_DELAY)
      f.restored()
      f.press(3)
      sample(IMPACT_DELAY+.05)
      assert.ok(!f.matches(0)&&!f.matches(2))
      door.open=1
      turn(1)
      const open=attrs[0].array.slice()
      plate(ctx)
      assert.ok(same(attrs[0].array,open)&&f.matches(2),'hinge owns the door while the catch fades')
      turn(0)
      plate()
      f.restored()
      // A previous reply from 12 and 14 may still be lighting the plate.
      // Keep that light through the local catch and restore it afterwards.
      door.open=0
      ctx.controls.reduced=true
      const state=addressState(ctx.sim)
      state.replyAt=4
      f.press(4.5)
      const reply=attrs[2].array.slice()
      assert.ok(!f.matches(2))
      sample(.095)
      assert.ok(f.matches(0)&&f.matches(1),'no lift when reduced at press')
      sample(IMPACT_DELAY)
      assert.ok(!same(attrs[2].array,reply))
      sample(.65)
      assert.equal(state.replyAt,4)
      assert.ok(same(attrs[2].array,reply),'keep the independent address reply')
      plate()
      f.restored()
    }finally{f.dispose()}
  })
}
