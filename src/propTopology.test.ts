import assert from 'node:assert/strict'
import test from 'node:test'
import { type BufferGeometry, CylinderGeometry, Quaternion, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { roundedCasting, turnedCasting } from './propTopology'

// Compare in draw order. Seams and the centres of caps may have different
// indices, but each submitted corner must retain its full float precision.
function sameCorners(before:BufferGeometry,after:BufferGeometry,vertices:number){
  const index=after.index!
  assert.equal(after.getAttribute('position').count,vertices)
  assert.equal(index.count,before.index?.count??before.getAttribute('position').count)
  for(const channel of ['position','normal']){
    const a=before.getAttribute(channel).array,b=after.getAttribute(channel).array
    assert.equal(b.length,3*vertices)
    for(let i=0;i<index.count;i++){
      const source=(before.index?.getX(i)??i)*3,target=index.getX(i)*3
      for(let k=0;k<3;k++)if(!Object.is(a[source+k],b[target+k])){
        assert.fail(channel+' at corner '+i+', component '+k)
      }
    }
  }
  before.dispose()
  after.dispose()
}

test('the handwheel washers and pivoting braces share only their flat cap centres',()=>{
  const rotation=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),new Vector3(.17,-.234,.037).normalize())
  for(const sides of [4,6,8,10,12,14,20,24,28,32,36]){
    const pair=(r:number,s:number,h:number,turn:boolean)=>{
      const ref=new CylinderGeometry(r,s,h,sides), pin=turnedCasting(r,s,h,sides)
      if(turn){ref.applyQuaternion(rotation);pin.applyQuaternion(rotation)}
      sameCorners(ref,pin,4*sides+6)
    }
    pair(1,1.15,1,false)
    pair(.004,.004,.012,true)
  }
})

test('the belfry, shoe and signal plates retain the rounded profile at all bevel widths',()=>{
  for(const [w,h,d,r] of [[.231,4.47,.254,.016],[.25,.034,.279,.006],
    [.018,.084,.017,.009],[.151,.076,.005,.002],[1.43,.177,.24,.02]]){
    sameCorners(new RoundedBoxGeometry(w,h,d,1,r),roundedCasting(w,h,d,r),56)
  }
})
