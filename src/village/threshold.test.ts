import assert from 'node:assert/strict'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import { Box3, BufferAttribute, Matrix4, Mesh, Vector3 } from 'three'
import { geometryCode } from './ambient/layout'
import { Batch } from './batch'
import { entrance } from './domestic'
import { threshold } from './threshold'

for(const low of [false,true])test('hinged entrance, clearance and reset / '+(low?'low':'high'),()=>{
  // Build just the entrance at the actual quay scale and yaw. Keep
  // stationary joinery at both ends of the moving vertex range.
  const batch=new Batch(low)
  batch.push(14*.973+1.05,4.05,-80.68,0)
  batch.scale(.9,.86,.88)
  batch.push(0,0,0,-.11)
  const frame=batch.localFrame().multiply(new Matrix4().makeTranslation(0,0,1.92))
  const inverse=frame.clone().invert(),pin=new Vector3(-.387,0,.176).applyMatrix4(frame)
  batch.box(1.1,1,.1,.2,1,.2,0x887564,0,0,0,'joinery')
  entrance(batch,3.84,11,0x3f7780,0x3f4a61,true,true)
  batch.pop()
  batch.pop()
  const model=batch.finish()
  try{
    const layer=(key:string)=>model.group.getObjectByName('Headland · '+key) as Mesh
    const wood=layer('joinery'),stone=layer('stone')
    const code=geometryCode(wood),masonry=geometryCode(stone)
    const buffers=['joinery','home','pane','reply'].flatMap(key=>{
      const g=layer(key).geometry
      return ['position','normal'].filter(name=>g.hasAttribute(name)).map(name=>{
        const a=g.getAttribute(name) as BufferAttribute
        return {key,name,a,rest:a.clone()}
      })
    })
    const turn=threshold(batch,model.group)
    const {first,end,bounds}=wood.geometry.userData.swing
    assert.ok(bounds instanceof Box3 && first>0 && end<wood.geometry.attributes.position.count)
    turn(0)
    assert.ok(buffers.every(({a})=>a.version===0))
    const axis=new Vector3(0,1,0), v=new Vector3(),actual=new Vector3()
    const volume=new Box3()
    for(const open of [.01,.2,.47,.69,.85,1]){
      turn(open)
      for(const {key,name,a,rest} of buffers){
        assert.equal(a.updateRanges.length,1,'a culled draw must not queue extra uploads')
        const {start,count}=a.updateRanges[0]
        if(key==='joinery'){
          assert.equal(start,first*3)
          assert.equal(count,(end-first)*3)
        }
        if(key==='pane'||key==='reply')assert.equal(count,12)
        if(key==='home' && open===.01){
          // The deferred indices contain the fixed hall followed by two
          // panes and a cross rail. Only those last six triangles turn.
          const g=layer('home').geometry, ix=g.index!
          for(let j=g.drawRange.count;j<ix.count;j++){
            const k=3*ix.getX(j)
            assert.equal(k>=start && k<start+count,j>=ix.count-18)
          }
        }
        for(let i=start/3;i<(start+count)/3;i++){
          actual.fromBufferAttribute(a,i)
          v.fromBufferAttribute(rest,i)
          if(name==='normal'){
            v.applyAxisAngle(axis,-1.4*open)
            assert.ok(v.distanceTo(actual)<.007,'packed normal did not turn with the leaf')
            continue
          }
          if(key==='joinery'){
            // Every affected 128-triangle block must contain this sweep.
            assert.ok(bounds.containsPoint(actual))
            v.applyMatrix4(inverse)
            v.y=Math.max(.245,Math.min(1.921,v.y))
            v.z=Math.max(.13,v.z)
            v.applyMatrix4(frame)
          }
          v.sub(pin).applyAxisAngle(axis,-1.4*open).add(pin)
          assert.ok(v.distanceTo(actual)<.00001,'hardware, glass and glow share one rigid swing')
          if(key==='joinery' && open===1)volume.expandByPoint(actual.applyMatrix4(inverse))
        }
      }
    }
    assert.ok(volume.min.y>.241 && volume.max.y<1.925,'clear the step and lintel')
    assert.ok(volume.max.x<-.2 && volume.max.z>.94,'clear the person on the sill')
    assert.equal(geometryCode(stone),masonry)
    const full=buffers.map(({a})=>a.array.slice())
    const versions=buffers.map(({a})=>a.version)
    for(const {a} of buffers)a.clearUpdateRanges()
    turn(1)
    assert.ok(buffers.every(({a},i)=>a.version===versions[i] && !a.updateRanges.length))
    turn(0)
    assert.equal(geometryCode(wood),code)
    assert.ok(buffers.every(({a,rest})=>isDeepStrictEqual(a.array,rest.array)))
    turn(1) // Reduced motion skips straight to the same final pose.
    assert.ok(buffers.every(({a},i)=>isDeepStrictEqual(a.array,full[i])))
    turn(.37)
    turn(0)
    assert.ok(buffers.every(({a,rest})=>isDeepStrictEqual(a.array,rest.array)))
  }finally{model.dispose()}
})
