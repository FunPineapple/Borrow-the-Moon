import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, OrthographicCamera, Scene, type WebGLRenderer,
} from 'three'
import { rockRange, strandRange } from './range'

const renderer={} as WebGLRenderer
const scene=new Scene()

function ledges(count:number,geometry:BufferGeometry=new BoxGeometry(.2,.2,.2)) {
  const mesh=new InstancedMesh(geometry,new MeshBasicMaterial(),count)
  mesh.castShadow=true
  for(let i=0;i<count;i++)mesh.setColorAt(i,new Color(i,0,0))
  return mesh
}

test('A trailing batch of stones may straddle the eye even when all its stones are outside',()=>{
  const mesh=ledges(65), g=mesh.geometry, m=mesh.material
  const eye=new OrthographicCamera(-2,2,2,-2,.1,100), shadow=eye.clone()
  for(let i=0;i<65;i++){
    mesh.setMatrixAt(i,new Matrix4().makeTranslation(i===14?0:i%2?-20:20,0,-5))
  }
  const matrices=mesh.instanceMatrix.array.slice(), colors=mesh.instanceColor!.array.slice()
  rockRange(mesh)
  mesh.onBeforeRender(renderer,scene,eye,g,m,null!)
  assert.equal(mesh.count,15)
  mesh.onAfterRender(renderer,scene,eye,g,m,null!)
  assert.equal(mesh.count,65)
  shadow.position.x=-20
  shadow.updateMatrixWorld()
  mesh.onBeforeShadow(renderer,scene,eye,shadow,g,m,null!)
  assert.equal(mesh.count,64)
  mesh.onAfterShadow(renderer,scene,eye,shadow,g,m,null!)
  assert.equal(mesh.count,65)
  mesh.matrixWorld.makeTranslation(60,0,0)
  mesh.onBeforeRender(renderer,scene,eye,g,m,null!)
  assert.equal(mesh.count,0)
  mesh.onAfterRender(renderer,scene,eye,g,m,null!)
  assert.equal(mesh.count,65)
  assert.ok(matrices.every((v,i)=>v===mesh.instanceMatrix.array[i]))
  assert.ok(colors.every((v,i)=>v===mesh.instanceColor!.array[i]))
  assert.equal(mesh.instanceMatrix.version,0)
  assert.equal(mesh.instanceColor!.version,0)
})

test('Crown and lane sorting preserve equal keys and keep colours paired with their stones',()=>{
  const mesh=ledges(32)
  for(let i=0;i<32;i++)mesh.setMatrixAt(i,new Matrix4().makeTranslation(i,i%4===2?1:0,-i))
  rockRange(mesh)
  const ids=Array.from({length:32},(_,i)=>i)
  const order=[...ids.filter(i=>i%4===2),...ids.filter(i=>i%4!==2).reverse()]
  for(let i=0;i<order.length;i++){
    assert.equal(mesh.instanceMatrix.array[16*i+12],order[i])
    assert.equal(mesh.instanceColor!.array[3*i],order[i])
  }
})

test('Small ledges retain construction order, clip allowance and tight rotated bounds',()=>{
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([-1,0,0, 1,0,0, 0,1,0],3))
  const mesh=ledges(3,g), m=mesh.material
  mesh.setMatrixAt(0,new Matrix4().makeTranslation(0,0,-5))
  mesh.setMatrixAt(1,new Matrix4().makeTranslation(3.019,0,-6))
  mesh.setMatrixAt(2,new Matrix4().makeRotationZ(Math.PI/4).setPosition(3,0,-7))
  rockRange(mesh)
  const eye=new OrthographicCamera(-2,2,2,-2,.1,100)
  function check(expected:number){
    mesh.onBeforeRender(renderer,scene,eye,g,m,null!)
    assert.equal(mesh.count,expected)
    mesh.onAfterRender(renderer,scene,eye,g,m,null!)
    assert.equal(mesh.count,3)
  }
  check(2)
  mesh.matrixWorld.makeTranslation(.003,0,0)
  check(1)
  eye.projectionMatrix.elements[2]=-10
  eye.projectionMatrix.elements[14]=-20
  check(0)
  assert.equal(mesh.instanceMatrix.array[14],-5)
})

test('Wrack still uses one contiguous triangle interval and restores the complete range',()=>{
  const g=new BufferGeometry(),p=new Float32Array(768*3*3)
  for(let i=0;i<p.length/3;i++){
    p[i*3]=Math.floor(i/768)*10-10
    p[i*3+2]=-5
  }
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  const m=new MeshBasicMaterial(),mesh=new Mesh(g,m)
  const eye=new OrthographicCamera(-2,2,2,-2,.1,100)
  strandRange(mesh)
  mesh.onBeforeRender(renderer,scene,eye,g,m,null!)
  assert.equal(g.drawRange.start,768)
  assert.equal(g.drawRange.count,768)
  mesh.onAfterRender(renderer,scene,eye,g,m,null!)
  assert.equal(g.drawRange.start,0)
  assert.equal(g.drawRange.count,Infinity)
})

test('Skipping stone groups still finds individual ledges in a partial or earlier section',()=>{
  const count=521, mesh=ledges(count), g=mesh.geometry, m=mesh.material
  const positions=Array.from({length:count},(_,i)=>64*Math.floor(i/128)+3*(i%8))
  positions.forEach((x,i)=>mesh.setMatrixAt(i,new Matrix4().makeTranslation(x,0,-5)))
  rockRange(mesh)
  const eye=new OrthographicCamera(-.5,.5,.5,-.5,.1,100)
  for(const x of [256,21,0,192,88,137,3,277,259,400]){
    eye.position.x=x
    eye.updateMatrixWorld()
    mesh.onBeforeRender(renderer,scene,eye,g,m,null!)
    assert.equal(mesh.count,positions.lastIndexOf(x)+1)
    mesh.onAfterRender(renderer,scene,eye,g,m,null!)
    assert.equal(mesh.count,count)
  }
})
