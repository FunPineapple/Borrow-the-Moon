import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, MeshStandardMaterial, Quaternion, Triangle, Vector3 } from 'three'
import { fitHands } from './hands'

function hands(){
  const left=new Group(), right=new Group(), material=new MeshStandardMaterial()
  const pose=fitHands([{end:left},{end:right}],material)
  const lamp=new Quaternion()
  function release(){
    for(const arm of [left,right])arm.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose()})
    material.dispose()
  }
  return {left,right,pose,lamp,release}
}

test('the outer fingers fold at both joints only after releasing the line to whistle',()=>{
  const {left,pose,lamp,release}=hands()
  try{
    const fingers=['Forefinger','Middle finger','Ring finger','Little finger'].map(n=>left.getObjectByName(n)!)
    const ends=fingers.map(o=>o.getObjectByName('Curl')!)
    pose(lamp,0,0,0,1,1)
    const grip=ends.map(o=>o.rotation.z)
    pose(lamp,0,.1,0,1,1)
    assert.ok(ends.every((o,i)=>o.rotation.z===grip[i]))
    pose(lamp,0,1)
    for(let i=0;i<2;i++){
      assert.ok(fingers[i].rotation.z<.1 && ends[i].rotation.z===0)
      assert.ok(fingers[i+2].rotation.z>.6 && fingers[i+2].rotation.z<1.1)
      assert.ok(ends[i+2].rotation.z>.7 && ends[i+2].rotation.z<1.2)
    }
    pose(lamp,0)
    assert.ok([...fingers,...ends].every(o=>o.rotation.z===0))
    assert.equal(left.getObjectByName('Thumb')!.rotation.x,0)
    pose(lamp,0,0,0,1,1)
    assert.ok(ends.every((o,i)=>o.rotation.z===grip[i]))
  }finally{release()}
})

test('the two middle pads support the wooden lantern handle as it swings',()=>{
  const {right,release}=hands()
  try{
    // This fist binds rigidly in its own space. Check actual faces
    // against the 8 mm radius wood at two stations near the centre.
    const hand=right.getObjectByName('Bail grip')!.children.find(o=>o instanceof Mesh)
    assert.ok(hand instanceof Mesh)
    const p=hand.geometry.attributes.position, faces=hand.geometry.index!
    const tri=new Triangle(), near=new Vector3(), axis=new Vector3(1,0,0)
    for(const x of [-.011,.011])for(const angle of [0,-1,-2]){
      const centre=new Vector3(x,-.0005,0).applyAxisAngle(axis,angle)
      let gap=Infinity,under=Infinity
      for(let i=0;i<faces.count;i+=3){
        tri.a.fromBufferAttribute(p,faces.getX(i))
        tri.b.fromBufferAttribute(p,faces.getX(i+1))
        tri.c.fromBufferAttribute(p,faces.getX(i+2))
        tri.closestPointToPoint(centre,near)
        const d=near.distanceTo(centre)
        gap=Math.min(gap,d)
        if(near.y<-.006)under=Math.min(under,d)
      }
      assert.ok(gap>.0074 && under<.010,`bail at ${x} m, radius ${gap}, underside ${under}`)
    }
  }finally{release()}
})
