import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Mesh, PerspectiveCamera, Scene, ShaderMaterial, type Group, type WebGLRenderer,
} from 'three'
import { tideMesh, trimTide } from './bathymetry'

for(const low of [false,true])test('the '+(low?'low':'high')+' tide omits only complete rows behind this eye',()=>{
  const scene=new Scene(), eye=new PerspectiveCamera(55,16/9,.075,650)
  const g=tideMesh(low), index=g.index!, p=g.attributes.position
  const material=new ShaderMaterial(), mesh=new Mesh(g,material)
  const r={} as WebGLRenderer, group=null as unknown as Group
  let copies=0,finished=0
  mesh.onBeforeRender=()=>{copies++}
  mesh.onAfterRender=()=>{finished++}
  trimTide(mesh,eye)
  const submit=(camera=eye,m=material)=>mesh.onBeforeRender(r,scene,camera,g,m,group)
  const restore=()=>mesh.onAfterRender(r,scene,eye,g,material,group)
  function view(z:number,yaw=0,aspect=16/9){
    eye.position.set(19.1,4.48,z)
    eye.rotation.set(.05,yaw,0,'YXZ')
    eye.aspect=aspect
    eye.updateProjectionMatrix()
    eye.updateMatrixWorld()
  }
  for(const z of [-15.7,-28,-42.1,-62.5]){
    view(z,.2)
    submit()
    const {start,count}=g.drawRange
    assert.ok(!start && count>0 && count<index.count && count%6===0)
    // Includes the seams between the open sea and the separately indexed court.
    for(let j=count;j<index.count;j++)
      if(p.getZ(index.getX(j))<z+.5)throw Error('omitted vertex in front of the cut')
    restore()
    assert.equal(g.drawRange.count,Infinity)
  }
  assert.equal(copies,4)
  assert.equal(finished,4)
  submit() // A previous draw can be interrupted before its completion hook.
  view(10)
  submit()
  assert.equal(g.drawRange.count,Infinity)
  for(const [yaw,aspect] of [[Math.PI,1],[.72,8]]){
    view(-62.5,yaw,aspect)
    submit()
    assert.equal(g.drawRange.count,Infinity)
  }
  view(-62.5)
  submit(eye.clone())
  assert.equal(g.drawRange.count,Infinity)
  submit(eye,new ShaderMaterial())
  assert.equal(g.drawRange.count,Infinity)
  g.setDrawRange(3,9)
  submit()
  restore()
  assert.ok(g.drawRange.start===3 && g.drawRange.count===9)
  g.setDrawRange(0,Infinity)
  submit()
  g.dispose()
  assert.equal(g.drawRange.count,Infinity)
})
