import { BoxGeometry, BufferAttribute, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

/** The castings have a procedural finish in local metres. A turned pin
 * needs separate rim normals, but only one centre for each flat end.
 * Keep the original winding and triangle order, including the seam. */
export function turnedCasting(top:number,bottom:number,height:number,sides:number) {
  const ring=sides+1, upper=2*ring, lower=upper+ring+1
  const p=new Float32BufferAttribute((lower+ring+1)*3,3)
  const n=new Float32BufferAttribute(p.array.length,3)
  const ix=new Uint16Array(sides*12)
  const slope=(bottom-top)/height, normal=new Vector3(), h=height*.5
  p.setXYZ(upper,0,h,0)
  p.setXYZ(lower,0,-h,0)
  n.setXYZ(upper,0,1,0)
  n.setXYZ(lower,0,-1,0)
  for(let j=0;j<=sides;j++){
    const angle=j/sides*(2*Math.PI), x=Math.sin(angle), z=Math.cos(angle)
    normal.set(x,slope,z).normalize()
    const a=upper+1+j,b=lower+1+j
    p.setXYZ(j,x*top,h,z*top)
    p.setXYZ(j+ring,x*bottom,-h,z*bottom)
    n.setXYZ(j,normal.x,normal.y,normal.z)
    n.setXYZ(j+ring,normal.x,normal.y,normal.z)
    p.setXYZ(a,x*top,h,z*top)
    p.setXYZ(b,x*bottom,-h,z*bottom)
    n.setXYZ(a,0,1,0)
    n.setXYZ(b,0,-1,0)
    if(j===sides)break
    ix.set([j,j+ring,j+1, j+ring,j+ring+1,j+1],6*j)
    ix.set([a,a+1,upper],6*sides+3*j)
    ix.set([b+1,b,lower],9*sides+3*j)
  }
  return new BufferGeometry().setAttribute('position',p).setAttribute('normal',n)
    .setIndex(new BufferAttribute(ix,1))
}

// All single-bevel boxes use the same 56 points on a four-by-four lattice.
// Round only after offsetting the face by its actual radius. Tiny fittings
// may have a bevel as wide as half the stock.
function bevelPattern(){
  const box=new BoxGeometry(1,1,1,3,3,3)
  const lattice=mergeVertices(box.deleteAttribute('normal').deleteAttribute('uv'))
  const p=lattice.getAttribute('position'), directions:Vector3[]=[]
  for(let i=0;i<p.count;i++){
    const v=new Vector3().fromBufferAttribute(p,i)
    v.x-=Math.sign(v.x)/6
    v.y-=Math.sign(v.y)/6
    v.z-=Math.sign(v.z)/6
    directions.push(v.normalize())
  }
  return {directions,indices:lattice.index!}
}
let pattern:ReturnType<typeof bevelPattern>|undefined
export function roundedCasting(w:number,h:number,d:number,radius:number) {
  const {directions,indices}=pattern??=bevelPattern()
  const r=Math.min(w/2,h/2,d/2,radius)
  const p=new Float32BufferAttribute(directions.length*3,3)
  const n=new Float32BufferAttribute(p.array.length,3)
  for(let i=0;i<directions.length;i++){
    const {x,y,z}=directions[i]
    p.setXYZ(i,Math.sign(x)*(w/2-r)+x*r,Math.sign(y)*(h/2-r)+y*r,Math.sign(z)*(d/2-r)+z*r)
    n.setXYZ(i,x,y,z)
  }
  return new BufferGeometry().setAttribute('position',p).setAttribute('normal',n).setIndex(indices)
}
