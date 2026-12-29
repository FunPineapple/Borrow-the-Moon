import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Euler, Mesh, Quaternion, SkinnedMesh, Vector3 } from 'three'
import { createFigure } from './figure'
import { bindOilskin } from './skin'

test('the carried hand follows the wire through a lift and a greeting',()=>{
  const {root,coat,grip}=createFigure()
  const skin=bindOilskin(root,coat)
  const fingers=root.getObjectByName('Bail grip')!
  const wrist=root.getObjectByName('Open hand')!
  const local=new Quaternion()
  for(let i=0;i<=120;i++){
    const t=i/120
    local.setFromEuler(new Euler(1.65*t,-.38-.2*t,.34+.23*t))
    grip(local,Math.sin(Math.PI*t))
    const handle=new Vector3(1,0,0).applyQuaternion(local)
    const palm=new Vector3(1,0,0).applyQuaternion(fingers.quaternion)
    assert.ok(handle.distanceTo(palm)<1e-6)
    assert.ok(Math.abs(wrist.quaternion.length()-1)<1e-6)
  }
  skin.dispose()
})

test('coat and boots bind into one mesh with normalized weights and a moving hem',()=>{
  const fig=createFigure()
  const {root,coat}=fig
  const before=new Box3().setFromObject(root,true)
  const skin=bindOilskin(root,coat)
  const meshes: Mesh[]=[]
  root.traverse(n=>{if (n instanceof Mesh) meshes.push(n)})
  assert.equal(meshes.length,1)
  const mesh=meshes[0]
  assert.ok(mesh instanceof SkinnedMesh)
  root.updateMatrixWorld(true)
  const after=new Box3().setFromObject(root,true)
  assert.ok(before.max.distanceTo(after.max)<.001 && before.min.distanceTo(after.min)<.001)
  const height=after.max.y-after.min.y
  assert.ok(height>1.65 && height<1.88)
  const g=mesh.geometry
  const weights=g.getAttribute('skinWeight')
  const indices=g.getAttribute('skinIndex')
  let hem=0, movement=0
  const v=new Vector3(),w=new Vector3()
  skin.flex(.6,-.2)
  root.updateMatrixWorld(true)
  for(let j=0;j<weights.count;++j) {
    const sum=weights.getX(j)+weights.getY(j)+weights.getZ(j)+weights.getW(j)
    assert.ok(Math.abs(sum-1)<1e-6)
    assert.equal(weights.getW(j),0,'unexpected fourth joint on the oilskin')
    if(weights.getX(j)<.99 && mesh.skeleton.bones[indices.getX(j)].parent===coat){
      ++hem
      mesh.getVertexPosition(j,v)
      w.fromBufferAttribute(g.getAttribute('position'),j)
      movement=Math.max(movement,v.distanceTo(w))
    }
  }
  assert.ok(hem>20)
  assert.ok(movement>.03 && movement<.24)
  skin.dispose()
})

test('sleeves share the pulls at both joints while the cuffs stay locked to the forearms',()=>{
  const {root,coat,arms}=createFigure()
  const skin=bindOilskin(root,coat)
  const mesh=root.getObjectByName('Oilskin, satchel and boots') as SkinnedMesh
  const {bones,boneInverses}=mesh.skeleton
  const pos=mesh.geometry.getAttribute('position')
  const index=mesh.geometry.getAttribute('skinIndex')
  const weight=mesh.geometry.getAttribute('skinWeight')
  const actual=new Vector3(), rigid=new Vector3()
  for(const {upper,lower} of arms) {
    upper.rotation.set(.65,.07,.3*Math.sign(upper.position.x))
    lower.rotation.x=1.24
  }
  skin.flex(.1,.2)
  root.updateMatrixWorld(true)
  for(const {upper,lower} of arms) {
    const arm=bones.findIndex(b=>b.parent===upper && b.name==='Shoulder')
    const wrist=bones.findIndex(b=>b.parent===lower && b.name==='Forearm')
    let shoulder=0, elbow=0, cuff=0
    for(let j=0;j<pos.count;j++){
      if(index.getX(j)!==arm)continue
      mesh.getVertexPosition(j,actual)
      if(weight.getZ(j)===1 && index.getZ(j)===wrist){
        rigid.fromBufferAttribute(pos,j).applyMatrix4(boneInverses[wrist]).applyMatrix4(lower.matrixWorld)
        assert.ok(actual.distanceTo(rigid)<1e-6)
        ++cuff
      }else if(weight.getY(j)>.1){
        rigid.fromBufferAttribute(pos,j).applyMatrix4(boneInverses[arm]).applyMatrix4(upper.matrixWorld)
        if(actual.distanceTo(rigid)<.003)continue
        const joint=bones[index.getY(j)].name
        if(joint==='Shoulder fold')++shoulder
        if(joint==='Elbow fold')++elbow
      }
    }
    assert.ok(shoulder>30 && elbow>30 && cuff>30)
  }
  skin.dispose()
})

test('soles stay rigid to the foot and flexible shafts stay on the shin',()=>{
  const {root,coat,legs}=createFigure()
  const skin=bindOilskin(root,coat)
  const mesh=root.getObjectByName('Oilskin, satchel and boots') as SkinnedMesh
  const {bones,boneInverses}=mesh.skeleton
  const pos=mesh.geometry.getAttribute('position')
  const index=mesh.geometry.getAttribute('skinIndex')
  const weight=mesh.geometry.getAttribute('skinWeight')
  const actual=new Vector3(),rigid=new Vector3()
  for(const {upper,lower,end} of legs){
    upper.rotation.set(.58,.14,.036)
    lower.rotation.set(-1.07,0,0)
    end.rotation.set(.46,.07,0)
  }
  skin.flex(.36,-.27)
  root.updateMatrixWorld(true)
  for(const {lower,end} of legs){
    const ankle=bones.findIndex(b=>b.parent===end)
    const shin=bones.findIndex(b=>b.parent===lower)
    let sole=0,shaft=0,fold=0
    for(let j=0;j<pos.count;j++){
      if(index.getX(j)!==ankle)continue
      mesh.getVertexPosition(j,actual)
      rigid.fromBufferAttribute(pos,j).applyMatrix4(boneInverses[ankle])
      if(rigid.y<-.03){
        assert.ok(actual.distanceTo(rigid.applyMatrix4(end.matrixWorld))<1e-6)
        sole++
      }else if(rigid.y>.13){
        rigid.fromBufferAttribute(pos,j).applyMatrix4(boneInverses[shin]).applyMatrix4(lower.matrixWorld)
        assert.ok(actual.distanceTo(rigid)<1e-6)
        shaft++
      }else if(weight.getY(j)>.1&&weight.getY(j)<.9){
        assert.equal(index.getY(j),shin)
        fold++
      }
    }
    assert.ok(sole>=100&&shaft>=100&&fold>=50,JSON.stringify({sole,shaft,fold}))
  }
  skin.dispose()
})
