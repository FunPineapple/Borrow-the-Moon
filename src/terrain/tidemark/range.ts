import { Box3, Frustum, Matrix4, Vector3, type Camera, type InstancedMesh, type Mesh } from 'three'
import { appendBox, boxClipper, boxStride } from '../../clip'

// The original batches span the entire crossing. Cull complete runs
// of triangles outside each view without splitting any draw or moving
// the eye. The reflected eye has its own oblique near plane.
function ranges(mesh:Mesh, trim:(camera:Camera)=>void, restore:()=>void) {
  mesh.onBeforeRender=(_r,_scene,camera)=>trim(camera)
  mesh.onAfterRender=restore
  if(mesh.castShadow){
    mesh.onBeforeShadow=(_r,_s,_c,shadow)=>trim(shadow)
    mesh.onAfterShadow=restore
  }
}

export function strandRange(mesh:Mesh) {
  const g=mesh.geometry, point=new Vector3()
  const index=g.index?.array
  const position=g.getAttribute('position')
  const count=index?.length??position.count
  const stride=768
  if(count<=stride*2)return
  const sections:Box3[]=[]
  for(let start=0;start<count;start+=stride){
    const box=new Box3(), end=Math.min(count,start+stride)
    for(let i=start;i<end;i++){
      point.fromBufferAttribute(position,index?index[i]:i)
      box.expandByPoint(point)
    }
    sections.push(box.expandByScalar(.02))
  }
  const view=new Frustum(), matrix=new Matrix4()
  ranges(mesh,camera=>{
    matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    view.setFromProjectionMatrix(matrix.multiply(mesh.matrixWorld))
    let i=0,j=sections.length
    while(i<j&&!view.intersectsBox(sections[i]))++i
    while(j>i&&!view.intersectsBox(sections[j-1]))--j
    g.setDrawRange(i*stride,Math.max(0,Math.min(count,j*stride)-i*stride))
  },()=>g.setDrawRange(0,Infinity))
}

// A high tide hides almost all the flats in the mirror. Keep the tall
// crowns first, then order the lower stones along the lane.
function orderRocks(mesh:InstancedMesh) {
  // Small ledges retain their construction order.
  if(mesh.count<32)return
  const count=mesh.count
  const g=mesh.geometry
  g.computeBoundingBox()
  const transform=new Matrix4()
  const key=new Float32Array(count)
  const order=new Uint16Array(count)
  const hull=new Box3()
  for(let i=0;i<count;i++){
    mesh.getMatrixAt(i,transform)
    hull.copy(g.boundingBox!).applyMatrix4(transform)
    key[i]=hull.max.y>.55? -100-hull.max.y:hull.min.z
    order[i]=i
  }
  order.sort((a,b)=>key[a]-key[b])
  const matrices=mesh.instanceMatrix.array, colours=mesh.instanceColor!.array
  const m=matrices.slice(), c=colours.slice()
  for(let i=0;i<count;i++){
    const id=order[i]
    transform.fromArray(m,id*16)
    mesh.setMatrixAt(i,transform)
    for(let k=0;k<3;k++)colours[i*3+k]=c[id*3+k]
  }
}

const rocks=boxClipper()
export function rockRange(mesh:InstancedMesh) {
  orderRocks(mesh)
  const count=mesh.count, stride=8, group=stride*16
  const position=mesh.geometry.getAttribute('position')
  const point=new Vector3(), transform=new Matrix4(), box=new Box3()
  const section=new Box3(), coarse=new Box3(), tree:number[]=[]
  let first=0, start=0
  for(let i=0;i<count;i++){
    mesh.getMatrixAt(i,transform)
    // A transformed local box can extend far above a sloping shoulder.
    box.makeEmpty()
    for(let j=0;j<position.count;j++)box.expandByPoint(point.fromBufferAttribute(position,j).applyMatrix4(transform))
    appendBox(tree,i+1,box.expandByScalar(.02))
    section.union(box)
    if((i+1)%stride!==0&&i+1<count)continue
    // Walk backwards at draw time. Each parent follows its children and
    // stores the negated offset to skip them all when outside the view.
    appendBox(tree,-first,section)
    coarse.union(section)
    section.makeEmpty()
    if((i+1)%group===0||i+1===count){
      appendBox(tree,-start,coarse)
      start=tree.length
      coarse.makeEmpty()
    }
    first=tree.length
  }
  ranges(mesh,camera=>{
    rocks.set(camera,mesh.matrixWorld)
    for(let j=tree.length;j>0;){
      j-=boxStride
      const n=tree[j]
      if(rocks.hit(tree,j)){
        // Only the trailing stones can be omitted from an instanced draw.
        if(n>0){mesh.count=n;return}
      }else if(n<=0)j=-n
    }
    mesh.count=0
  },()=>{mesh.count=count})
}
