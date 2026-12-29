import { Color, type Vector3 } from 'three'
import type { Landing as Batch } from './stock'

const tau=Math.PI*2

/** Unroll the eight faces of the hewn post at their measured widths.
 * The narrow section uses a finer cut of the same pine as the deck.
 * Its cap, toe, rake and 15 mm chamfers are left exactly as sawn. */
export function postGrain(batch:Batch,first:number,toe:Vector3,head:Vector3) {
  const {positions,colors,uv,alloy,indices,seams}=batch
  if(first===alloy.length)return
  function width(i:number) {
    const j=3*(first+i)
    return Math.hypot(positions[j+3]-positions[j],positions[j+4]-positions[j+1],positions[j+5]-positions[j+2])
  }
  const side=width(0),bevel=width(1),face=width(2)
  const span=side+2*bevel+face
  const length=toe.distanceTo(head)
  // Start on one of the two large branch collars of the pine tile.
  // Leave it just below the whipping, off centre on the seaward face.
  const key=uv[first*2],age=uv[first*2+1]
  const u=(key>.36?117:37)/256-(side+bevel+face*(.38+.26*age))/span
  const v=(key>.36?151:62)/256+(.232+.121*key)/(.47+2*span)
  const pitch=.47+2*span
  const edges=[side,bevel,face,bevel,side,bevel,face,bevel]
  for(let row=0;row<2;row++) {
    let arc=0
    for(let i=0;i<8;i++){
      const index=first+8*row+i
      uv[2*index]=u+arc/span
      uv[2*index+1]=row?v:v-length/pitch
      arc+=edges[i]
      // Darker at the foot. Pale, desaturated fibres along the
      // windward corners, where the original dark stain has worn off.
      const k=3*index
      const gain=(row?1.32:.78)+.096*Math.cos(2.7*i+key*7)
      const salt=gain*(.041+.009*age)
      colors[k]=colors[k]*gain+salt
      colors[k+1]=colors[k+1]*gain+.81*salt
      colors[k+2]=colors[k+2]*gain+.61*salt
    }
  }
  // Split the final bevel at the texture seam. Keep its normals welded.
  const faces=Array.isArray(indices)?indices:indices.values()
  for(const src of [first,first+8]){
    const duplicate=alloy.length, k=3*src
    positions.push(positions[k],positions[k+1],positions[k+2])
    colors.push(colors[k],colors[k+1],colors[k+2])
    uv.push(uv[src*2]+2,uv[src*2+1])
    alloy.push(alloy[src])
    seams?.push(src,duplicate)
    for(let j=faces.length-6;j<faces.length;j++)if(faces[j]===src)faces[j]=duplicate
  }
}

/** Form the rain cap from the stock collars. Keep their original cuts
 * (and the builder's random stream), reusing the vertex rows and UV
 * phase, but join the rows into a single shell without interior discs. */
export function rainCap(batch:Batch,head:Vector3,low:boolean,tower:boolean,cut:()=>void) {
  const {positions,colors,uv,alloy,indices,seams}=batch
  const first=alloy.length,draw=indices.length
  cut()
  if(first===alloy.length)return
  const blank=alloy.length, u=uv[first*2],v=uv[first*2+1]
  indices.length=draw
  const count=tower&&!low?12:8,step=tau/count
  const bottom=head.y-(tower?.034:.002), height=tower?.044:.046
  const rim=tower?.059:.0585, body=tower?.0567:.055
  const weight=tower?.68:.82
  const dye=new Color()
  let cursor=first
  function point(x:number,y:number,z:number,s:number,t:number,shade:number,metal:number=weight){
    const k=cursor++
    positions[k*3]=head.x+x
    positions[k*3+1]=bottom+y
    positions[k*3+2]=head.z+z
    colors[k*3]=dye.r*shade
    colors[k*3+1]=dye.g*shade
    colors[k*3+2]=dye.b*shade
    uv[k*2]=u+s
    uv[k*2+1]=v+t
    alloy[k]=metal
    return k
  }
  function row(radius:number,h:number,hex:number,metal:number=weight) {
    const start=cursor
    if(start>=blank)seams?.push(start,start+count)
    dye.setHex(hex)
    for(let j=0;j<=count;j++){
      const a=Math.PI+step*(j%count-.5)
      const salt=Math.sin(3*a+6*u+41*h)+.45*Math.cos(5*a-7*v)
      const x=radius*Math.sin(a),z=radius*Math.cos(a)
      // The pitting sample stretches V by 3.7 and shrinks U to .55.
      // Balance those pitches on the sleeve so the pits stay round.
      point(x,h,z,2*j/count+h*1.16,h*.94+.013*Math.cos(a),1+.21*salt,metal)
      if(j<count&&start>=first+2*(count+1)){
        const b=start+j,t=b-count-1
        indices.push(t,t+1,b+1,t,b+1,b)
      }
    }
    return start
  }
  // A folded drip edge, the sheltered oxide inside it and a soft
  // shoulder over the crown. The underside has its own flat normal.
  const underside=row(rim-.001,0,0x3b3430)
  row(rim-.001,0,0x5d4938)
  if(!low)row(rim,.004,0xc59158)
  row(body,.008,0x4e5047)
  // Pooled rain tarnishes the crown first. Keep the vertical copper
  // burnished, and the oxide clear of the enamel range below .27.
  row(body,.034,tower?0xa77745:0x966643,low?.46:weight)
  if(!low)row(body-.006,height-.004,0x987452,.31)
  const upper=cursor-count-1
  dye.setHex(0x45392e)
  const foot=point(0,0,0,0,0,1)
  dye.setHex(0x756349)
  const crown=point(0,height,0,1,.18,1,.29)
  for(let j=0;j<count;j++) {
    indices.push(foot,underside+j+1,underside+j,crown,upper+j,upper+j+1)
  }
  // A hammered pin on each broad face. Sink the rim slightly so
  // even the irregular underside meets the plane of the sleeve.
  const pins=tower||low?2:4
  for(let i=0;i<pins;i++) {
    const a=tau*i/pins,s=Math.sin(a),c=Math.cos(a)
    const plane=body*Math.cos(step*.5)
    const h=.020+.0015*Math.sin(a+8*u)
    const front=!low&&i===0,sides=front||low?6:5
    const base=cursor
    for(let j=0;j<sides;j++) {
      const angle=tau*j/sides+v
      const dx=.0082*Math.cos(angle),dy=.0076*Math.sin(angle)
      dye.setHex(dy>.003?0x976440:0x3c3027)
      point((plane-.0005)*s+dx*c,h+dy,(plane-.0005)*c-dx*s,.5+dx*4,.5+dy,1)
    }
    if(front){
      // The near pin has a small flattened crown over a steep bevel.
      const top=cursor
      for(let j=0;j<sides;j++){
        const angle=tau*j/sides+v
        const dx=.0055*Math.cos(angle),dy=.0051*Math.sin(angle)
        dye.setHex(dy>0?0xdca266:0xa76e3f)
        point(dx,h+dy,plane+.0035,.5+dx*4,.5+dy,1)
        const k=(j+1)%sides
        indices.push(base+j,base+k,top+k,base+j,top+k,top+j)
        if(j>0&&j<sides-1)indices.push(top,top+j,top+j+1)
      }
    }else{
      dye.setHex(0xe3a85d)
      const centre=point((plane+.0043)*s,h,(plane+.0043)*c,.5,.5,1)
      for(let j=0;j<sides;j++)indices.push(centre,base+j,base+(j+1)%sides)
    }
  }
}
