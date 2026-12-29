import {
  BufferGeometry, Color, Float32BufferAttribute, LatheGeometry,
  Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3, type Vector4,
} from 'three'
import { rigidFinish } from '../rigidFinish'
import { roundedCasting, turnedCasting } from '../propTopology'

const up=new Vector3(0,1,0)
export const gold=0xd79341, highlight=0xf0c778, bronze=0x976637, iron=0x453f3a
export const pitch=0x241d20, paint=0x2a4d52, oak=0x744831, lead=0x75685e, hemp=0xb88c52

/** Different alloys and enamels in a single draw per moving part. A
 * material coordinate travels with each casting, even inside the pivot. */
export function finish(pilots?:Vector4[]) {
  const mat=new MeshStandardMaterial({vertexColors:true})
  mat.name='Cast gunmetal • oil, salt and worn edges'
  return rigidFinish(mat,'casting',pilots)
}

/** Pack geometry as we go. Avoid a group, material, and draw for every
 * washer and knuckle on the optical instruments. */
export class Casting {
  private p:number[]=[]
  private n:number[]=[]
  private rgb:number[]=[]
  private alloy:number[]=[]
  private ix:number[]=[]
  private tint=new Color()
  constructor(private low:boolean){}
  part(shape:BufferGeometry, color:number, x:number, y:number, z:number, alloy=.3, shade=1) {
    const start=this.p.length/3, pos=shape.attributes.position, nor=shape.attributes.normal
    const c=this.tint.setHex(color)
    for(let i=0;i<pos.count;i++){
      const a=nor.getX(i),b=nor.getY(i),d=nor.getZ(i)
      const light=shade*(.87+.13*b)
      this.p.push(x+pos.getX(i),y+pos.getY(i),z+pos.getZ(i))
      this.n.push(a,b,d)
      this.rgb.push(c.r*light,c.g*light,c.b*light)
      this.alloy.push(alloy)
    }
    if(shape.index){
      for(let i=0;i<shape.index.count;i++)this.ix.push(shape.index.getX(i)+start)
    }else for(let i=0;i<pos.count;i++)this.ix.push(i+start)
    shape.dispose()
  }
  pivot(x:number,y:number,z:number, pairs:number[],color=bronze, metal=.78, rotate=0) {
    const points:Vector2[]=[]
    for(let i=0;i<pairs.length;i+=2)points.push(new Vector2(pairs[i],pairs[i+1]))
    const shape=new LatheGeometry(points,this.low?18:36)
    if(rotate)shape.rotateX(rotate)
    this.part(shape,color,x,y,z,metal)
  }
  band(y:number,r:number,h:number,c=gold,n=24,metal=.76) {
    this.part(turnedCasting(r,r,h,this.low?Math.min(14,n):n),c,0,y,0,metal)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,c:number,m=.4,r=.009) {
    this.part(roundedCasting(w,h,d,r),c,x,y,z,m)
  }
  pin(x:number,y:number,z:number,r:number,c=gold) {
    this.part(new SphereGeometry(r,this.low?6:10,this.low?4:6),c,x,y,z,.93)
  }
  brace(x:number,y:number,z:number,u:number,v:number,w:number,r:number,c:number,m=.48,n=8) {
    const axis=new Vector3(u-x,v-y,w-z)
    const shape=turnedCasting(r,r,axis.length(),n)
    shape.applyQuaternion(new Quaternion().setFromUnitVectors(up,axis.normalize()))
    this.part(shape,c,(x+u)/2,(y+v)/2,(z+w)/2,m)
  }
  hoop(x:number,y:number,z:number,r:number,t:number,c:number,rx=0,ry=0) {
    this.part(new TorusGeometry(r,t,6,this.low?16:28).rotateX(rx).rotateY(ry),c,x,y,z,.86)
  }
  mesh(mat:MeshStandardMaterial,name:string) {
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.p,3))
    g.setAttribute('normal',new Float32BufferAttribute(this.n,3))
    g.setAttribute('color',new Float32BufferAttribute(this.rgb,3))
    g.setAttribute('alloy',new Float32BufferAttribute(this.alloy,1))
    g.setIndex(this.ix)
    const obj=new Mesh(g,mat)
    obj.name=name
    obj.castShadow=obj.receiveShadow=true
    return obj
  }
}
