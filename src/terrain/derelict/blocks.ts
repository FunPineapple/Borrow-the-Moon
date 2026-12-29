import { BufferAttribute, BufferGeometry, Color, DataUtils, Float16BufferAttribute, Float32BufferAttribute, Vector3 } from 'three'
import { seabed } from '../../layout'

export type Point = [number,number]
export type Quad = [Point,Point,Point,Point]
export const rock=0, board=1, iron=2, wrack=3, shell=4, reef=5, beam=6, plate=7
const tau=2*Math.PI
const kinds=[rock,board,iron,wrack,shell,reef,beam,plate].map(DataUtils.toHalfFloat)
const stones=[0x535365,0x706357,0x524e52,0x68616b,0x70676a,0x776a5b,0x7c7973]
const trims=[0xaa917a,0x9a826e,0x928572,0xa48b74,0x9d8777]

/** Local coordinates follow each surviving wall. Both faces are finished,
 * since the camera can see the back when it passes the skiff landing. */
export class Works {
  private xyz:Float32Array
  private colors:Uint16Array
  private indices:Uint16Array|Uint32Array
  private cursor=0
  private spans=[{z:0,start:0,end:0}]
  private surface:Uint16Array
  private count=0
  private color=new Color()
  private tint=-1
  private seed=128154
  private x=0
  private y=0
  private z=0
  private c=1
  private s=0
  private scale=1
  private lean=0
  // Four corners with up to two bevel points and three cuts per side.
  // The boulders use the same scratch space for their radial samples.
  private corners=new Float64Array(8)
  private profile=new Float64Array(4*5*3)
  private sounding=new Vector3()
  private pinAxis=new Vector3()
  private pinU=new Vector3()
  private pinV=new Vector3()
  private radial=new Vector3()
  fine=false
  readonly low:boolean
  constructor(low:boolean) {
    this.low=low
    // Reserve once. Only the used ranges survive in the final mesh.
    const size=low?32768:65536
    this.indices=new Uint16Array(3*(low?55_000:110_000))
    this.xyz=new Float32Array(size*3)
    this.colors=new Uint16Array(size*3)
    this.surface=new Uint16Array(size*4)
  }
  private grow() {
    const size=this.count*2
    const xyz=new Float32Array(size*3),colors=new Uint16Array(size*3),surface=new Uint16Array(size*4)
    xyz.set(this.xyz);colors.set(this.colors);surface.set(this.surface)
    this.xyz=xyz;this.colors=colors;this.surface=surface
  }
  random=()=>((this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0)/4294967296)
  pick=(palette:number[])=>palette[Math.floor(this.random()*palette.length)]
  stone=()=>this.pick(stones)
  trim=()=>this.pick(trims)
  site(x:number,y:number,z:number,angle:number,scale=1,lean=0) {
    this.spans[this.spans.length-1].end=this.cursor
    this.spans.push({z,start:this.cursor,end:this.cursor})
    this.x=x;this.y=y;this.z=z
    this.c=Math.cos(angle);this.s=Math.sin(angle)
    this.scale=scale;this.lean=lean
  }
  point(x:number,y:number,z:number,out=new Vector3()) {
    x+=this.lean*y
    return out.set(this.x+this.scale*(x*this.c+z*this.s),this.y+y*this.scale,
      this.z+this.scale*(z*this.c-x*this.s))
  }
  bottom(x:number,z:number) {
    const p=this.point(x,0,z,this.sounding)
    return (seabed(p.x,p.z)-this.y-.31)/this.scale
  }
  vertex(x:number,y:number,z:number,tint:number,shade:number,kind=rock,rim=0) {
    const u=x+this.lean*y,i=this.count,k=3*i
    if(k>=this.xyz.length)this.grow()
    this.count++
    this.xyz[k]=this.x+this.scale*(u*this.c+z*this.s)
    this.xyz[k+1]=this.y+y*this.scale
    this.xyz[k+2]=this.z+this.scale*(z*this.c-u*this.s)
    if(this.tint!==tint) {
      this.color.setHex(tint)
      this.tint=tint
    }
    const gain=shade*65535
    this.colors[k]=Math.round(Math.min(65535,this.color.r*gain))
    this.colors[k+1]=Math.round(Math.min(65535,this.color.g*gain))
    this.colors[k+2]=Math.round(Math.min(65535,this.color.b*gain))
    this.surface[4*i]=kinds[kind]??DataUtils.toHalfFloat(kind)
    this.surface[4*i+1]=DataUtils.toHalfFloat(rim)
    this.surface[4*i+2]=DataUtils.toHalfFloat(x)
    this.surface[4*i+3]=DataUtils.toHalfFloat(y)
    return i
  }
  tri(a:number,b:number,c:number) {
    const i=this.cursor
    // Courses can reference the following ring before it has been emitted.
    const wide=(a|b|c)>65535
    if(i>=this.indices.length||(wide&&this.indices.BYTES_PER_ELEMENT===2)){
      const Index=wide||this.indices.BYTES_PER_ELEMENT===4?Uint32Array:Uint16Array
      const next=new Index(i>=this.indices.length?i*2:this.indices.length)
      next.set(this.indices)
      this.indices=next
    }
    this.indices[i]=a;this.indices[i+1]=b;this.indices[i+2]=c
    this.cursor=i+3
  }
  quad(a:number,b:number,c:number,d:number){this.tri(a,b,c);this.tri(a,c,d)}
  /** A blade of weed has two visible faces. Duplicate just its strip with
   * the winding reversed so all solid masonry can use backface culling. */
  blade(strip:()=>void) {
    const start=this.count,first=this.cursor
    strip()
    const n=this.count-start,last=this.cursor
    while((this.count+n)*3>this.xyz.length)this.grow()
    this.xyz.copyWithin(this.count*3,start*3,this.count*3)
    this.colors.copyWithin(this.count*3,start*3,this.count*3)
    this.surface.copyWithin(this.count*4,start*4,this.count*4)
    this.count+=n
    for(let j=first;j<last;j+=3)this.tri(this.indices[j]+n,this.indices[j+2]+n,this.indices[j+1]+n)
  }
  /** A squared stone is a series of broken courses in depth. Draw in a
   * unit quadrilateral so a voussoir can taper without shearing its edge.
   * The central ridge catches light across the shoulder when seen from above. */
  private cutStone(q:Quad,z:number,d:number,col:number,bevel:number) {
    const deep=this.fine&&!this.low, sparse=!this.fine&&this.low
    // Preserve the placement sequence for every following block.
    // Grain and chisel cuts have an independent stream within this one.
    const corners=this.corners
    for(let j=0;j<4;j++) {
      const pitch=bevel*(.37+1.38*this.random())
      corners[2*j]=deep?pitch*(.55+.91*this.random()):pitch
      corners[2*j+1]=deep?pitch*(.55+.91*this.random()):pitch
    }
    let grain=this.random()*4294967296
    const noise=()=>((grain=(Math.imul(grain,22695477)+1)>>>0)/4294967296)
    const [a,b,c,e]=q
    const ux=b[0]-a[0], uy=b[1]-a[1], vx=e[0]-a[0], vy=e[1]-a[1]
    const kx=c[0]-e[0]-ux, ky=c[1]-e[1]-uy
    const w=Math.max(.04,Math.hypot(ux+kx*.5,uy+ky*.5))
    const h=Math.max(.04,Math.hypot(vx+kx*.5,vy+ky*.5))
    const r=Math.min(bevel,.205*Math.min(w,h))
    const points=this.profile
    let size=0
    function sample(u:number,v:number,pitch:number) {
      points[size++]=u;points[size++]=v;points[size++]=pitch
    }
    for(let j=0;j<4;j++) {
      const u=j===0||j===3?0:1, v=j>1?1:0
      const s=1-u*2, t=1-v*2
      const cut=this.fine||(!sparse&&j>=2)
      const pitch=.69+.56*noise()
      if(cut) {
        const dx=u+s*Math.min(.215,corners[2*j]/w)
        const dy=v+t*Math.min(.215,corners[2*j+1]/h)
        if(j%2){sample(dx,v,pitch);sample(u,dy,pitch)}
        else {sample(u,dy,pitch);sample(dx,v,pitch)}
      }else sample(u,v,pitch)
      // A run of long bedding stone may have lost a whole flake from one
      // edge. Short courses keep just the break at the top and bottom.
      const length=j%2?h:w
      const n=deep?(length>.47?3:j===2?2:1):j%2?0:1
      for(let m=0;m<n;m++){
        const f=n===1?.35+.30*noise():.286+m*.368/(n-1)+.075*noise()
        sample(j%2?u:u+s*f,j%2?v+t*f:v,.35+1.12*noise())
      }
    }
    const start=this.count, n=size/3
    // Leave the bearing angle of the tapered blocks intact. The small
    // extra seat keeps adjoining voussoirs engaged on both tiers.
    const keyed=Math.abs(uy)>.32*w||Math.abs(vx)>.32*h
    const cutTop=deep&&d>r*7.5&&w>.385
    const layers=cutTop?7:deep?5:sparse?3:4
    const mid=.36+.29*noise()
    // A short missing flake on an exposed shoulder leaves a hollow,
    // two pale lips and a tighter bed against the neighbouring block.
    const nick=Math.floor(noise()*n)
    const corner=.54+.35*noise()
    const side=noise()<.5, end=noise()<.5
    const broken=.52+1.23*noise()
    const seam=.25+.53*noise()
    const high=.91+.18*noise()
    for(let layer=0;layer<layers;layer++) {
      const back=layer===0, front=layer===layers-1, face=back||front
      const body=deep&&layer>1&&layer<layers-2
      const sign=layer<(layers-1)*.5?-1:1
      const rolled=front&&!this.fine&&!this.low ? .44*r : 0
      for(let i=0;i<n;i++) {
        const u=points[3*i],v=points[3*i+1],pitch=points[3*i+2]
        const tab=(n+i-nick)%n
        const spall=tab===0?corner:tab===1?.24:0
        const mineral=tab===n-1||tab===1
        const chamfer=face&&(!back||!sparse)
        const inset=r*(chamfer?.80*pitch+.23*spall:
          body?.63*noise()-.485+.65*spall:.27*noise()-.221+.33*spall)-(keyed?.004:0)
        const x=u+(1-2*u)*inset/w
        const zLift=body
          ? (cutTop ? d*((layer-3)*.186+.028*(noise()-.5)) : d*(mid-.5)+r*(noise()-.5)*.81)
          : sign*(d*.5-(face?r*.28*spall:r*(.24+.83*pitch+.47*spall))+r*(noise()-.5)*.24)
        // Salt cleaves the edge at an old bedding seam. Let one corner
        // fall away in a broad pitch, then break a narrower notch along it.
        const along=side?1-x:x, depth=.5+(end?zLift:-zLift)/d
        const lip=Math.max(0,1-2.06*along-1.85*depth)
        const breakAt=Math.max(0,1-4.1*Math.abs(seam-along-.19*depth))
        const bite=Math.min(.328,r/h*(.66*breakAt+broken*lip))*(keyed?.19:1)
        const raw=v+(1-2*v)*inset/h
        const y=raw-Math.max(0,raw-.3)*bite
        const wear=(face?.01+.38*noise():body?.18+.47*noise():.56+.42*noise())*(mineral?.56:1)
        const shine=(.76+.31*noise())*high*(face?1:body?.85:.62+.29*v)*(mineral?1.29:1-.47*spall)*(1+v*breakAt*.55)
        const px=a[0]+ux*x+vx*y+kx*x*y, py=a[1]+uy*x+vy*y+ky*x*y
        this.vertex(px,py,z+zLift+rolled,col,shine,rock,wear)
        if(layer>0) {
          const at=start+(layer-1)*n, p=at+i, l=at+(i+1)%n
          if(noise()<.5)this.quad(p,l,l+n,p+n)
          else this.quad(l,l+n,p+n,p)
        }
      }
    }
    // A fan from the pitched face centre avoids thin inverted triangles
    // across the corner cuts of a weathered or tapered block.
    for(const side of [-1,1]) {
      const at=start+(side>0?layers-1:0)*n
      const index=this.vertex(a[0]+ux*.5+vx*.5+kx*.25,a[1]+uy*.5+vy*.5+ky*.25,
        z+side*(d*.5+r*(.015+.121*noise())),col,high,rock,.04)
      for(let i=0;i<n;i++) {
        const p=at+i,l=at+(i+1)%n
        if(side>0)this.tri(index,p,l)
        else this.tri(index,l,p)
      }
    }
  }
  /** Keep the old saw cuts on the door and ironwork. The four corner
   * samples belong to the same construction sequence as the stonework. */
  piece(q:Quad,z:number,d:number,col:number,amount=.043,kind=rock,polished=false){
    const bevel=Math.min(amount,.26*d)
    if(kind===rock&&!polished)return this.cutStone(q,z,d,col,bevel)
    const cx=q.reduce((a,p)=>a+p[0]*.25,0),cy=q.reduce((a,p)=>a+p[1]*.25,0)
    for(let i=0;i<4;i++)this.random()
    const n=4,first=this.count,edges=polished?1:2
    const phase=this.random()*tau
    for(let k=0;k<=edges;k++){
      const front=k===edges
      const depth=k===0?z-d*.5:z+d*.5-(front?0:bevel)
      for(let i=0;i<n;i++){
        const [x,y]=q[i],a=cx-x,b=cy-y
        const angle=phase+4.94*i
        const erosion=1+.34*Math.cos(angle)
        const t=front&&!polished?Math.min(.3,bevel*erosion/Math.max(.012,Math.hypot(a,b))):0
        const light=polished?1:k===0?.77:front?1:.62
        const jitter=polished?0:bevel*.38
        const px=x+t*a+jitter*Math.sin(angle+k*.91)
        const py=y+t*b+jitter*.69*Math.cos(angle-k*.93)
        this.vertex(px,py,depth+bevel*(erosion-1),col,light*erosion**.5,kind,front||polished?0:1)
        if(k>0){
          const l=first+(k-1)*n
          const u=l+i,v=l+(i+1)%n
          this.quad(u,v,v+n,u+n)
        }
      }
    }
    const last=first+edges*n
    for(let i=1;i<n-1;i++){
      this.tri(last,last+i,last+i+1)
      this.tri(first,first+i+1,first+i)
    }
  }
  block(x:number,y:number,z:number,w:number,h:number,d:number,col:number,bevel=.042,slope=0,kind=rock,plain=false){
    const a=x-w*.5,b=x+w*.5,c=y-h*.5,t=y+h*.5,skew=slope*w*.5
    this.piece([[a,c-skew],[b,c+skew],[b,t+skew],[a,t-skew]],z,d,col,bevel,kind,plain)
  }
  /** Forged iron. A shared circular section runs along each bent pin or
   * loop including the closing segment of a ring. */
  pin(a:Vector3,b:Vector3,r:number,col:number,n=6){
    const axis=this.pinAxis.subVectors(b,a).normalize()
    const u=this.pinU,v=this.pinV,d=this.radial,first=this.count
    if(Math.abs(axis.y)>.86)d.set(1,0,0)
    else d.set(0,1,0)
    u.crossVectors(axis,d).normalize()
    v.crossVectors(axis,u)
    for(let i=0;i<n;i++){
      const t=tau*i/n
      d.copy(u).multiplyScalar(r*Math.cos(t)).addScaledVector(v,r*Math.sin(t))
      this.vertex(a.x+d.x,a.y+d.y,a.z+d.z,col,.63,iron)
      this.vertex(b.x+d.x,b.y+d.y,b.z+d.z,col,.97,iron)
      const j=first+2*i,k=first+2*((i+1)%n)
      this.quad(j,k,k+1,j+1)
      if(i>0&&i<n-1){this.tri(first,k,j);this.tri(first+1,j+1,k+1)}
    }
  }
  /** Detached undercut boulders sit on the same soundings as the road.
   * Every lowest ring meets the bed, even when a block is well offshore. */
  outcrop(x:number,y:number,z:number,w:number,d:number,col:number,n=9){
    const first=this.count,phase=this.random()*tau
    const taper=.47+.24*this.random()
    const detailed=!this.low&&w>.41
    const rings=this.low&&w<.45?3:4
    const rays=3*n<=this.profile.length?this.profile:new Float64Array(3*n)
    for(let j=0;j<n;j++){
      const t=phase+tau*(j+.34*this.random())/n
      const a=w*Math.cos(t)*(.74+.39*this.random()),b=d*Math.sin(t)*(.82+.35*this.random())
      const h=y-.10*(Math.abs(a)+Math.abs(b))+.087*(this.random()-.5)
      rays[3*j]=a;rays[3*j+1]=b;rays[3*j+2]=h
    }
    const size=detailed?2*n:n
    const shift=Math.min(.06,w*.19)
    // Keep the old footing and fracture the crown on the taller rocks.
    // The lower lip catches light below a darker ledge of schist.
    this.vertex(x-shift,y+.036,z,col,.92,reef)
    let seed=this.seed
    const grit=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
    for(let j=0;j<size;j++){
      const index=detailed?j>>1:j
      let a=rays[3*index],b=rays[3*index+1],h=rays[3*index+2]
      if(detailed&&j%2) {
        const k=3*((index+1)%n),u=rays[k],v=rays[k+1],t=rays[k+2]
        const f=.34+.31*grit(),l=.83+.32*grit()
        a=(a+(u-a)*f)*l;b=(b+(v-b)*f)*l
        h+=(t-h)*f-.065*grit()
      }
      const base=Math.min(h-.33,this.bottom(x+a,z+b))
      const l=.82+.15*grit(),r=.83+.29*grit()
      this.vertex(x+a,base,z+b,col,.22,reef)
      this.vertex(x+a*l,h-.16-.085*grit(),z+b*l,col,.43+.29*grit(),reef,.91)
      if(rings===4){
        const lip=.64+.18*grit()
        this.vertex(x+a*lip-shift*.56,h-.047-.075*grit(),z+b*lip,col,.75+.39*grit(),reef,.54)
      }
      this.vertex(x+a*taper*r-shift,h,z+b*taper*r,col,.68+.38*grit(),reef,.17)
      const p=first+1+j*rings,q=first+1+((j+1)%size)*rings
      for(let k=1;k<rings;k++)this.quad(p+k-1,p+k,q+k,q+k-1)
      this.tri(p+rings-1,first,q+rings-1)
    }
  }
  geometry(){
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(this.xyz.subarray(0,this.count*3),3))
    g.setAttribute('color',new BufferAttribute(this.colors.slice(0,this.count*3),3,true))
    g.setAttribute('ruin',new Float16BufferAttribute(this.surface.subarray(0,this.count*4),4))
    // Keep returns and their fittings adjacent in the index stream.
    // The shared frustum trimmer can then drop a whole street from a
    // camera pass while preserving a single draw.
    const ix=this.count>65535?new Uint32Array(this.cursor):new Uint16Array(this.cursor)
    this.spans[this.spans.length-1].end=this.cursor
    let offset=0
    for(const span of this.spans.sort((a,b)=>b.z-a.z)){
      ix.set(this.indices.subarray(span.start,span.end),offset)
      offset+=span.end-span.start
    }
    g.setIndex(new BufferAttribute(ix,1))
    // Accumulate face areas before publishing normalized shading vectors.
    // Position stays in survey metres. Half floats store the local grain.
    const p=g.getAttribute('position').array
    // The position attribute now owns its copy. Reuse the survey buffer for
    // face sums, then restore it so repeated geometry requests stay exact.
    const sum=this.xyz
    sum.fill(0,0,p.length)
    for(let i=0;i<ix.length;i+=3){
      const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3
      const u=p[c]-p[b],v=p[c+1]-p[b+1],w=p[c+2]-p[b+2]
      const r=p[a]-p[b],s=p[a+1]-p[b+1],t=p[a+2]-p[b+2]
      const x=v*t-w*s,y=w*r-u*t,z=u*s-v*r
      sum[a]+=x;sum[a+1]+=y;sum[a+2]+=z
      sum[b]+=x;sum[b+1]+=y;sum[b+2]+=z
      sum[c]+=x;sum[c+1]+=y;sum[c+2]+=z
    }
    const normal=new Int16Array(p.length)
    for(let i=0;i<p.length;i+=3){
      const x=sum[i],y=sum[i+1],z=sum[i+2]
      const magnitude=32767/(Math.sqrt(x*x+y*y+z*z)||1)
      normal[i]=Math.round(x*magnitude)
      normal[i+1]=Math.round(y*magnitude)
      normal[i+2]=Math.round(z*magnitude)
    }
    g.setAttribute('normal',new BufferAttribute(normal,3,true))
    this.xyz.set(p)
    return g
  }
}
