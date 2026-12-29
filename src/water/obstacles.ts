import { Box3, Data3DTexture, InstancedMesh, LinearFilter, Matrix4, Mesh, type Object3D } from 'three'
import { addTimber } from './timber'

// One metre of influence. Pack the two sides of Tern Head above/below
// one another, leaving the free corner for the higher resolution jetty.
const north={x:-8,z:-65.5,ppm:8,left:0,right:400}
const jetty={x:.1,z:1.6,ppm:10,left:400,right:464}
const patches=[north,jetty]
const rows=64, width=232, split=168, stride=width*2, layer=stride*rows, cuts=13

// Count signed crossings of an upward ray. A roof adds its footprint
// below it, an underside cancels it. Overlapping solids stay positive.
// Store differences in height so we only scan each triangle once.
function raster(mask:Int16Array, patch:typeof north, mesh:Mesh, p:ArrayLike<number>) {
  const {left,right,ppm,x,z}=patch
  const g=mesh.geometry, idx=g.index!.array
  const foliage=g.attributes.weather?.array, blades=g.attributes.harborLamps?.array
  for(let k=0;k<idx.length;k+=3){
    const a=idx[k]*3,b=idx[k+1]*3,c=idx[k+2]*3
    if((foliage && foliage[a+2]>127)||(blades && blades[a+1]))continue
    const ay=p[a+1],by=p[b+1],cy=p[c+1]
    if(Math.max(ay,by,cy)<-.94)continue
    const az=(p[a+2]-z)*ppm-.5,bz=(p[b+2]-z)*ppm-.5,cz=(p[c+2]-z)*ppm-.5
    const lo=Math.max(0,Math.ceil(Math.min(az,bz,cz))),hi=Math.min(rows,Math.ceil(Math.max(az,bz,cz)))
    if(lo>=hi)continue
    const ax=(p[a]-x)*ppm+left-.5,bx=(p[b]-x)*ppm+left-.5,cx=(p[c]-x)*ppm+left-.5
    if(Math.min(ax,bx,cx)>=right || Math.max(ax,bx,cx)<=left)continue
    const sign=Math.sign((bz-az)*(cx-ax)-(bx-ax)*(cz-az))
    if(!sign)continue
    for(let j=lo;j<hi;j++){
      // Half-open spans count a shared edge once. Each row crosses
      // exactly two of AB, BC and AC, one incident to A and one to C.
      const ab=(az<=j)!==(bz<=j), bc=(bz<=j)!==(cz<=j)
      const t=(j-az)/((ab?bz:cz)-az), u=(j-cz)/((bc?bz:az)-cz)
      const x0=ax+t*((ab?bx:cx)-ax), x1=cx+u*((bc?bx:ax)-cx)
      const l=Math.max(left,Math.ceil(Math.min(x0,x1))),r=Math.min(right,Math.ceil(Math.max(x0,x1)))
      if(l>=r)continue
      const y0=ay+t*((ab?by:cy)-ay), y1=cy+u*((bc?by:ay)-cy)
      const slope=(y1-y0)/(x1-x0)
      for(let i=l;i<r;i++){
        // Give the retreating ledges finer cuts until the highest talus disappears.
        // Match the piecewise-linear tide coordinate used by rockAt.
        const level=y0+(i-x0)*slope
        const stop=1+Math.floor((level+.94)/.18-Math.max(0,level-.5)/.72)
        if(stop<=0)continue
        const q=j*stride+i
        mask[q]+=sign
        if(stop<cuts)mask[q+stop*layer]-=sign
      }
    }
  }
}

function collect(scene:Object3D) {
  const mask=new Int16Array(layer*cuts)
  const box=new Box3(), m=new Matrix4(), identity=new Matrix4()
  let world=new Float32Array(0)
  function draw(mesh:Mesh,patch:typeof north,matrix:Matrix4){
    const p=mesh.geometry.attributes.position.array
    if(matrix.equals(identity))return raster(mask,patch,mesh,p)
    if(world.length<p.length)world=new Float32Array(p.length)
    const e=matrix.elements
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2]
      world[i]=x*e[0]+y*e[4]+z*e[8]+e[12]
      world[i+1]=x*e[1]+y*e[5]+z*e[9]+e[13]
      world[i+2]=x*e[2]+y*e[6]+z*e[10]+e[14]
    }
    raster(mask,patch,mesh,world)
  }
  scene.traverseVisible(mesh=>{
    if(!(mesh instanceof Mesh))return
    const granite=mesh.name==='Tern Head · granite and gorse'
    const bank=mesh.name==='Headland · schist' && mesh.parent?.name==='Net loft | mainland'
    if(granite||bank){
      mesh.updateWorldMatrix(true,false)
      draw(mesh,granite?north:jetty,mesh.matrixWorld)
    }else if(mesh.name==='Salt shelves' && mesh instanceof InstancedMesh){
      mesh.updateWorldMatrix(true,false)
      const g=mesh.geometry
      if(!g.boundingBox)g.computeBoundingBox()
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,m)
        box.copy(g.boundingBox!).applyMatrix4(m.premultiply(mesh.matrixWorld))
        if(box.max.y<-.94)continue
        for(const patch of patches){
          const {x,z,ppm,left,right}=patch
          if(box.max.z<z || box.min.z>z+rows/ppm || box.max.x<x || box.min.x>x+(right-left)/ppm)continue
          draw(mesh,patch,m)
        }
      }
    }
  })
  for(let i=layer;i<mask.length;i++)mask[i]+=mask[i-layer]
  const levels=Array.from({length:cuts},(_,i)=>Math.min(i,8)*.18-.94+Math.max(i-8,0)*.24)
  addTimber(scene,mask,north,stride,layer,levels)
  return mask
}

/** xz offset from the exposed surface and unoriented normal, both weighted
 * by proximity. A slot's opposing banks share an axis, even at its centre. */
export function rockResponse(scene:Object3D):Data3DTexture {
  const mask=collect(scene), data=new Uint8Array(4*layer*cuts).fill(128)
  const d=new Float32Array(layer)
  for(let h=0;h<cuts;h++)for(const patch of patches){
    const {left,right,ppm}=patch, base=h*layer
    // Only edges of the union seed distances. Do not close a contour at
    // an atlas boundary or treat the seam between patches as an obstacle.
    d.fill(ppm*ppm)
    function edge(x:number,z:number){
      const l=Math.max(left,Math.ceil(x-ppm)), r=Math.min(right,Math.ceil(x+ppm))
      const end=Math.min(rows,Math.ceil(z+ppm))
      for(let j=Math.max(0,Math.ceil(z-ppm));j<end;j++){
        const dz=(j-z)*(j-z)
        for(let i=l;i<r;i++){
          const q=j*stride+i
          d[q]=Math.min(d[q],dz+(i-x)*(i-x))
        }
      }
    }
    for(let j=0;j<rows;j++)for(let i=left;i<right;i++){
      const q=base+j*stride+i, solid=mask[q]>0
      if(i+1<right && (mask[q+1]>0)!==solid)edge(i+.5,j)
      if(j+1<rows && (mask[q+stride]>0)!==solid)edge(i,j+.5)
    }
    for(let j=0;j<rows;j++)for(let i=left;i<right;i++){
      const q=j*stride+i
      d[q]=Math.sqrt(d[q])*(mask[base+q]>0?-1:1)/ppm
    }
    for(let j=1;j<rows-1;j++)for(let i=left+1;i<right-1;i++){
      const q=j*stride+i, s=d[q], t=Math.abs(s)
      if(t>=1)continue
      let x=d[q+1]-d[q-1], z=d[q+stride]-d[q-stride]
      if(x===0 && z===0){x=s-d[q-1];z=s-d[q-stride]}
      const len=Math.sqrt(x*x+z*z)
      if(!len)continue
      x/=len;z/=len
      const seam=patch===north?Math.abs(i-split+.5)-.5:2
      const fade=.5*Math.min(2,i-left,right-1-i,j,rows-1-j,seam)
      const gain=(1-t*t*(3-2*t))*fade*127
      const col=patch===jetty?split+i-left:i<split?i:i-split
      const row=patch===north && i>=split?j+rows:j
      const k=(base+row*width+col)*4
      data[k]=128+Math.round(gain*s*x)
      data[k+1]=128+Math.round(gain*s*z)
      data[k+2]=128+Math.round(gain*(x*x-z*z))
      data[k+3]=128+Math.round(gain*2*x*z)
    }
  }
  const texture=new Data3DTexture(data,width,rows*2,cuts)
  texture.minFilter=texture.magFilter=LinearFilter
  texture.needsUpdate=true
  return texture
}
