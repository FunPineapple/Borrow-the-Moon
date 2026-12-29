import { border, horizon } from '../../../src/village/cliffs/practicalMap'

type Vec=[number,number,number]

/** Rasterize a cube of perspective views, using the reciprocal axial depth.
 * Both faces of the lampshades and of thin sheets such as pennants occlude.
 * Transparent glass, ghosts and emissive surfaces are absent from sceneSoup. */
export function lightView(vertices:Float32Array,indices:Uint32Array,
  light:readonly [number,number,number,number],side:number) {
  const width=side*6, near=.022, edge=side/2-.5, f=side/2-border
  const inverse=new Float64Array(side*width).fill(1/horizon)
  const xyz=new Float64Array(vertices.length)
  for(let i=0;i<xyz.length;i+=3) {
    xyz[i]=vertices[i]-light[0]
    xyz[i+1]=vertices[i+1]-light[1]
    xyz[i+2]=vertices[i+2]-light[2]
  }
  // Clip only at the eye. Clamping the bounding box to the tile handles
  // all other planes, even for a quay slab that spans three different faces.
  function tri(face:number,a:Vec,b:Vec,c:Vec) {
    const da=1/a[2], db=1/b[2], dc=1/c[2]
    const ax=edge+f*a[0]*da, ay=edge+f*a[1]*da
    const bx=edge+f*b[0]*db, by=edge+f*b[1]*db
    const cx=edge+f*c[0]*dc, cy=edge+f*c[1]*dc
    const minX=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-1e-7))
    const maxX=Math.min(side-1,Math.floor(Math.max(ax,bx,cx)+1e-7))
    const minY=Math.max(0,Math.ceil(Math.min(ay,by,cy)-1e-7))
    const maxY=Math.min(side-1,Math.floor(Math.max(ay,by,cy)+1e-7))
    if(minX>maxX||minY>maxY)return
    const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax)
    if(Math.abs(area)<1e-10) return
    const ux=(cy-ay)/area,uy=(ax-cx)/area,vx=(ay-by)/area,vy=(bx-ax)/area
    for(let y=minY;y<=maxY;y++){
      let u=(minX-ax)*ux+(y-ay)*uy,v=(minX-ax)*vx+(y-ay)*vy
      const y2=(y-edge)*(y-edge)
      let p=y*width+face*side+minX
      for(let x=minX;x<=maxX;x++,p++,u+=ux,v+=vx) {
        if(u< -1e-8||v< -1e-8||u+v>1.00000001)continue
        const d=da+(db-da)*u+(dc-da)*v
        // The luminaire's own body has a smooth angular falloff. Skip
        // samples inside it, retaining the pole, base and all remote casters.
        if(d>inverse[p]&&d*d*light[3]*light[3]<1+((x-edge)*(x-edge)+y2)/(f*f))
          inverse[p]=d
      }
    }
  }
  const clip=[] as Vec[]
  const half=side/2/f
  for(let j=0;j<indices.length;j+=3){
    const a=indices[j]*3,b=indices[j+1]*3,c=indices[j+2]*3
    if(Math.min(xyz[a],xyz[b],xyz[c])>horizon||Math.max(xyz[a],xyz[b],xyz[c])< -horizon||
       Math.min(xyz[a+1],xyz[b+1],xyz[c+1])>horizon||Math.max(xyz[a+1],xyz[b+1],xyz[c+1])< -horizon||
       Math.min(xyz[a+2],xyz[b+2],xyz[c+2])>horizon||Math.max(xyz[a+2],xyz[b+2],xyz[c+2])< -horizon)continue
    for(let dir=0;dir<6;dir++){
      const w=dir>>1,u=(w+1)%3,v=(w+2)%3,sign=(dir&1)?-1:1
      const d0=xyz[a+w]*sign,d1=xyz[b+w]*sign,d2=xyz[c+w]*sign
      if(Math.max(d0,d1,d2)<near)continue
      const x0=xyz[a+u],x1=xyz[b+u],x2=xyz[c+u]
      const y0=xyz[a+v],y1=xyz[b+v],y2=xyz[c+v]
      if(Math.min(x0-d0*half,x1-d1*half,x2-d2*half)>0||
         Math.max(x0+d0*half,x1+d1*half,x2+d2*half)<0||
         Math.min(y0-d0*half,y1-d1*half,y2-d2*half)>0||
         Math.max(y0+d0*half,y1+d1*half,y2+d2*half)<0)continue
      const A:Vec=[x0,y0,d0],B:Vec=[x1,y1,d1],C:Vec=[x2,y2,d2]
      if(Math.min(d0,d1,d2)>=near) {tri(dir,A,B,C);continue}
      clip.length=0
      let tail=C
      for(const head of [A,B,C]){
        if((head[2]>=near)!==(tail[2]>=near)){
          const t=(near-tail[2])/(head[2]-tail[2])
          clip.push([tail[0]+t*(head[0]-tail[0]),tail[1]+t*(head[1]-tail[1]),near])
        }
        if(head[2]>=near)clip.push(head)
        tail=head
      }
      for(let i=2;i<clip.length;i++)tri(dir,clip[0],clip[i-1],clip[i])
    }
  }
  return inverse
}
