import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry,
  Float32BufferAttribute, Group, LatheGeometry, Mesh, MeshStandardMaterial,
  PlaneGeometry, Shape, TorusGeometry, Vector2, Vector3, type DataTexture,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { coatSurface } from '../coating'
import { lamplight } from './surfaces'

const V = (x = 0, y = 0, z = 0) => new Vector3(x,y,z)
const pi = Math.PI

/** Bake the individual carpentry, ironwork and roofs into one buffer
 * per surface treatment. All construction coordinates use the door's axes. */
export class Course {
  // The painter works on the completed planks and iron in double precision.
  // Only the normals can be packed immediately, before those final washes.
  private positions=new Float64Array(0)
  private pigment=new Float64Array(0)
  private painted?:Float64Array
  private placed?:Float64Array
  private normals=new Int16Array(0)
  private indices:Uint16Array|Uint32Array=new Uint16Array(0)
  private nv=0
  private ni=0
  private color=new Color()
  private initial:number
  constructor(initial=4096) {this.initial=initial}
  get colors() {return this.painted??=this.pigment.subarray(0,3*this.nv)}
  get xyz() {return this.placed??=this.positions.subarray(0,3*this.nv)}

  private reserve(vertices:number,indices:number) {
    const base=this.nv
    this.nv+=vertices
    this.painted=this.placed=undefined
    if(this.nv*3>this.positions.length||this.ni+indices>this.indices.length){
      const size=Math.max(this.initial,2*this.positions.length/3,this.nv,Math.ceil((this.ni+indices)/6))
      const xyz=new Float64Array(size*3), pigment=new Float64Array(size*3), normals=new Int16Array(size*3)
      const ix=size>65535?new Uint32Array(6*size):new Uint16Array(6*size)
      xyz.set(this.positions)
      pigment.set(this.pigment)
      normals.set(this.normals)
      ix.set(this.indices)
      this.positions=xyz
      this.pigment=pigment
      this.normals=normals
      this.indices=ix
    }
    return base
  }
  private point(id:number,x:number,y:number,z:number,nx:number,ny:number,nz:number){
    const i=3*id
    this.positions[i]=x
    this.positions[i+1]=y
    this.positions[i+2]=z
    this.normals[i]=Math.round(32767*nx)
    this.normals[i+1]=Math.round(32767*ny)
    this.normals[i+2]=Math.round(32767*nz)
    this.pigment[i]=this.color.r
    this.pigment[i+1]=this.color.g
    this.pigment[i+2]=this.color.b
  }
  add(geo:BufferGeometry, tint:number, x=0, y=0, z=0, roll=0, reuse=false) {
    this.color.setHex(tint)
    const p=geo.getAttribute('position'), n=geo.getAttribute('normal')
    if (roll) geo.rotateZ(roll)
    // Keep the original indexing through batching. A turned pull can
    // share its vertices while a sharp plank still has individual normals.
    const count=geo.index?.count??p.count, base=this.reserve(p.count,count)
    for(let i=0;i<count;i++) this.indices[this.ni++]=base+(geo.index?geo.index.getX(i):i)
    for(let j=0;j<p.count;j++)
      this.point(base+j,p.getX(j)+x,p.getY(j)+y,p.getZ(j)+z,n.getX(j),n.getY(j),n.getZ(j))
    if(!reuse)geo.dispose()
  }
  block(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,edge=.018,roll=0) {
    this.add(new RoundedBoxGeometry(w,h,d,1,edge),tint,x,y,z,roll)
  }
  cut(xy:number[][],front:number,depth:number,tint:number,edge=.012) {
    const outline=new Shape()
    xy.forEach(([x,y],i)=>i ? outline.lineTo(x,y) : outline.moveTo(x,y))
    outline.closePath()
    this.add(new ExtrudeGeometry(outline,{
      depth:depth-edge*2, bevelEnabled:true, bevelSegments:1, bevelThickness:edge, bevelSize:edge,
    }),tint,0,0,front-depth+edge)
  }
  rod(a:Vector3,b:Vector3,r:number,tint:number,sides=6) {
    const axis=b.clone().sub(a).normalize()
    const u=axis.clone().cross(Math.abs(axis.y)>.85?V(1,0,0):V(0,1,0)).normalize()
    const v=axis.clone().cross(u)
    const base=this.reserve(2*sides,6*sides), n=V()
    this.color.setHex(tint)
    for(let i=0;i<sides;i++) {
      const a0=2*pi*i/sides
      n.copy(u).multiplyScalar(Math.cos(a0)).addScaledVector(v,Math.sin(a0))
      const start=base+2*i,end=base+2*((i+1)%sides)
      this.point(start,a.x+n.x*r,a.y+n.y*r,a.z+n.z*r,n.x,n.y,n.z)
      this.point(start+1,b.x+n.x*r,b.y+n.y*r,b.z+n.z*r,n.x,n.y,n.z)
      this.indices[this.ni++]=start
      this.indices[this.ni++]=end
      this.indices[this.ni++]=start+1
      this.indices[this.ni++]=start+1
      this.indices[this.ni++]=end
      this.indices[this.ni++]=end+1
    }
  }
  // The long falls need only their end sections. Carry the same
  // transverse frame through all the turns at the wheel and the hook.
  sweep(path:Vector3[],radius:number|number[],tint:number,sides=6) {
    const axis=V(),u=V(0,0,1),v=V(),n=V()
    const closed=path[0].equals(path[path.length-1])
    const base=this.reserve(path.length*sides,6*sides*(path.length-1)+(closed?0:6*(sides-2)))
    this.color.setHex(tint)
    for(let i=0;i<path.length;i++){
      const p=path[i],r=typeof radius==='number'?radius:radius[i]
      const before=i>0?i-1:closed?path.length-2:0
      const after=i+1<path.length?i+1:closed?1:i
      axis.subVectors(path[after],path[before]).normalize()
      if(Math.abs(axis.dot(u))>.995)u.set(1,0,0)
      u.addScaledVector(axis,-axis.dot(u)).normalize()
      v.crossVectors(axis,u)
      const row=base+i*sides
      for(let j=0;j<sides;j++){
        const a=j*2*pi/sides
        n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a))
        this.point(row+j,p.x+r*n.x,p.y+r*n.y,p.z+r*n.z,n.x,n.y,n.z)
        if(!i)continue
        const k=row+(j+1)%sides
        this.indices[this.ni++]=row+j-sides
        this.indices[this.ni++]=k-sides
        this.indices[this.ni++]=row+j
        this.indices[this.ni++]=row+j
        this.indices[this.ni++]=k-sides
        this.indices[this.ni++]=k
      }
    }
    if(!closed){
      const end=base+(path.length-1)*sides
      for(let j=1;j<sides-1;j++){
        this.indices[this.ni++]=base
        this.indices[this.ni++]=base+j+1
        this.indices[this.ni++]=base+j
        this.indices[this.ni++]=end
        this.indices[this.ni++]=end+j
        this.indices[this.ni++]=end+j+1
      }
    }
  }
  bake(parent:Group, name:string, m:MeshStandardMaterial, shadow=true) {
    const geo=new BufferGeometry(), end=3*this.nv
    geo.setAttribute('position',new Float32BufferAttribute(this.xyz,3))
    const colors=new Uint16Array(end)
    for(let i=0;i<end;i++) colors[i]=Math.round(65535*Math.min(1,this.pigment[i]))
    geo.setAttribute('normal',new BufferAttribute(this.normals.slice(0,end),3,true))
    geo.setAttribute('color',new BufferAttribute(colors,3,true))
    geo.setIndex(new BufferAttribute(this.indices.slice(0,this.ni),1))
    const mesh=new Mesh(geo,m)
    mesh.castShadow=shadow
    mesh.receiveShadow=true
    mesh.name=name
    parent.add(mesh)
    return geo
  }
}

function woodAndSlate(grit:DataTexture) {
  const m=new MeshStandardMaterial({vertexColors:true,roughness:.69,side:DoubleSide})
  coatSurface(m,{kind:'slate',grit})
  return m
}

/** Behind each set of six lights, spend the 36 quads of the old panes
 * on the room itself. The back clears the granite. The linen is 9 mm
 * behind the putty and the lamp stands between the two planes. */
function workshop(glass:Course,z:number,y:number){
  const p=new PlaneGeometry().rotateY(pi*.5),a=p.getAttribute('position')
  const bench=z>-2.43
  // Positive u runs from the door towards the outer corner.
  const sheet=(x:number,c:number,l:number,r:number,b:number,t:number,u=l,v=r,d=x,turn=0)=>{
    a.setXYZ(0,d,y+t,z-u);a.setXYZ(1,d+turn,y+t,z-v)
    a.setXYZ(2,x,y+b,z-l);a.setXYZ(3,x+turn,y+b,z-r)
    glass.add(p,c,0,0,0,0,true)
  }
  // The plane's four corners share the cast light at seams. A turned
  // surface rolls away from the lamp on its far side.
  const light=(tl:number,tr:number,bl:number,br:number)=>{
    const color=glass.colors, start=color.length-12
    const gain=[tl,tr,bl,br]
    for(let i=0;i<12;i++)color[start+i]*=gain[Math.floor(i/3)]
  }
  sheet(.941,bench?0xffc883:0xd98b5c,-.424,.424,-.623,.623)
  sheet(.951,0x90543a,-.422,.424,.498,.618)
  light(.18,.31,.78,1.4)
  sheet(.958,0xc68d61,-.422,.424,.476,.501)
  light(.24,.46,.93,1.16)
  // The worktop has a deep apron and a short strip of light along
  // the front. Both rooms share the same height above the floor.
  const top=-.315
  sheet(1.016,0x775045,-.42,.42,-.623,top)
  light(.67,1.05,.28,.37)
  sheet(1.022,0xbd804d,-.42,.42,top-.039,top)
  light(.9,1.31,.27,.53)
  sheet(1.024,0x523128,-.42,.42,top-.055,top-.04)
  sheet(1.022,0xdc9d61,-.42,.42,top,top+.004,-.42,.42,.948)
  light(.32,.52,.77,1.35)
  if(bench){
    // A spun brass shade on the hanging lamp. Bend the lower edge
    // round the wick, with its brighter face nearest the glass.
    sheet(.97,0x553224,.218,.232,.424,.62)
    sheet(.974,0x825435,.191,.259,.399,.453,.206,.244)
    light(.65,.93,.38,1.3)
    sheet(.976,0xbf7134,.09,.225,.323,.404,.174,.225,.97,.024)
    light(.19,.36,.51,1.93)
    sheet(1,0xbf7134,.225,.36,.323,.404,.225,.276,.994,-.024)
    light(.36,.13,1.93,.18)
    sheet(1.002,0xffd78c,.09,.36,.313,.326)
    light(.39,.25,1.12,.83)
    sheet(.98,0xfff7ee,.194,.256,.259,.318,.177,.273)
    light(.85,.9,1.15,.75)
    sheet(.981,0xf2ad57,.213,.238,.241,.259,.194,.256)
    // A small timber shelf holds the net twine. The shoulders
    // of the two reels catch the warmer side of the lamp.
    sheet(.959,0x79442f,-.422,.028,-.081,-.055)
    sheet(.963,0xb37956,-.422,.028,-.055,-.045)
    for(const u of [-.19,-.047]){
      const tall=u<-.1, t=tall?.129:.067, r=tall?.053:.046, w=r*.73
      const twine=tall?0xc48c57:0xd3a76e
      sheet(.98,0x79412b,u-r,u+r,-.045,-.027,u-r-.008,u+r+.008)
      light(.96,1.36,.35,.42)
      sheet(.957,twine,u-r,u,-.027,t,u-w,u,.957,.023)
      light(.15,.83,.1,.54)
      sheet(.98,twine,u,u+r,-.027,t,u,u+w,.98,-.023)
      light(.83,1.32,.54,.26)
      sheet(.98,0x955230,u-w-.012,u+w+.012,t,t+.016,u-w-.006,u+w+.006)
      light(.73,1.54,.21,.41)
    }
    // A stoneware jug on the worktop. Its base and the front lip
    // stay together as the sight line moves along the gable.
    sheet(.97,0xac6339,.14,.194,top,-.188,.108,.194,.97,.036)
    light(.2,1.32,.096,.37)
    sheet(1.006,0xac6339,.194,.249,top,-.188,.194,.281,1.006,-.036)
    light(1.32,.14,.37,.1)
    sheet(1.006,0xb96634,.108,.281,-.188,-.148,.15,.236)
    light(.38,.91,.29,.72)
    sheet(1.006,0x985031,.15,.236,-.148,-.103,.155,.231)
    light(.66,.31,.28,.86)
    sheet(1.008,0xce844c,.15,.236,-.114,-.098,.142,.244)
    light(.77,1.03,.23,.46)
  }else{
    // Half-drawn linen in the outer bay. The slats disappear into
    // a roller, with the end of its pull just above the crossbar.
    for(let j=0;j<5;j++){
      sheet(1.002,0x916548,-.424,.424,.327+.06*j,.387+.06*j,-.424,.424,.993)
      light(.37,.28,1.09,.73)
    }
    sheet(1.002,0xd59c70,-.424,.424,.257,.327)
    sheet(1.006,0x71402c,-.424,.424,.232,.257)
    sheet(1.009,0x6a3821,.24,.249,.067,.243)
    sheet(1.012,0x8b5436,.236,.254,.023,.068,.231,.259)
    // The second lamp sits on the bench instead of hanging overhead.
    sheet(.985,0x915230,-.19,-.029,top,-.275,-.129,-.089)
    sheet(.988,0x7a4124,-.121,-.096,-.275,-.02)
    sheet(1.002,0xffdf98,-.256,.036,-.049,.115,-.192,-.026,.987)
    light(.49,.35,1.19,.74)
    sheet(1.005,0xc6783a,-.256,.036,-.053,-.039)
    sheet(.999,0xfff5dd,-.15,-.068,-.08,-.052)
    // Folded canvas waiting to be hemmed.
    for(let j=0;j<4;j++){
      const r=.39-.02*j,l=.077+.025*Math.sin(4*j),t=top+j*.052
      sheet(.984,j===2?0x684335:0x996243,l,r,t,t+.043,l+.006,r-.008)
      light(1.16,.56,.42,.15)
      sheet(.986,0xc28458,l+.006,r-.008,t+.043,t+.052,l+.014,r-.017)
      light(1.23,.49,.81,.28)
    }
  }
  // Gather each half of the curtain to the outer jamb. A ridge
  // stands forward of the valley, in front of all the other fittings.
  const side=bench?-1:1
  for(let i=0;i<3;i++){
    const c=[0x71402e,0xba7348,0x945030][i]
    const l=side*(.422-i*.051),r=l-side*.051
    const low=Math.min(l,r),high=Math.max(l,r)
    const tie=(x:number)=>x*.59+side*.172
    const depth=1.032+.009*(i%2)
    sheet(depth,c,low,high,-.62,-.131,tie(low),tie(high),1.034)
    light(.31,.73,.12,.21)
    sheet(1.034,c,tie(low),tie(high),-.131,.62,low,high,depth)
    light(.39,.65,.31,.73)
  }
  sheet(1.043,0xcca467,bench?-.421:.322,bench?-.322:.421,-.15,-.123)
  p.dispose()
}

/** The loft behind the arch. The harbour orbit reveals its slate gable,
 * hand winch and lit workshop. Roof and wall lengths run into the land. */
export function loft(parent: Group, grit: DataTexture, random:()=>number) {
  const fabric=woodAndSlate(grit)
  const shell=new Course(16384), glass=new Course(288)
  const lintel=0x463432, beam=0x61493a, iron=0x282026
  const pick=(palette:number[])=>palette[Math.floor(random()*palette.length)]
  const slate=[0x343b4b,0x414458,0x464b54,0x41485b,0x565561,0x333548]
  const rock=[0x897a70,0x615d5e,0x6b6868,0x9c9081,0x8b8076,0x776c6a]
  // Cut every slate, beam and pane from one unit box. Restore its original
  // face normals before pitching so no rotation survives into the next part.
  const stock=new BoxGeometry()
  const p=stock.getAttribute('position').array, n=stock.getAttribute('normal').array
  const corners=p.slice(), faces=n.slice()
  const board=(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,pitch=0,to=shell,tail=0)=>{
    for(let i=0;i<p.length;i+=3){
      p[i]=corners[i]*w
      p[i+1]=corners[i+1]*h
      p[i+2]=corners[i+2]*d
      if(tail&&corners[i+2]*pitch>0){
        p[i+2]+=tail*corners[i]
        p[i]*=.987
      }
    }
    n.set(faces)
    if(pitch)stock.rotateX(pitch)
    to.add(stock,tint,x,y,z,0,true)
  }
  // A dark masonry core shows through the small irregular joints.
  board(-1.31,2.545,-2.541,4.23,6.48,4.51,0x282331)
  board(-2.51,2.68,-.21,1.86,6.26,.4,0x453c3d)
  for(let i=0;i<17;i++) {
    const y=-.526+i*.371
    for(let j=0;j<6;j++) board(-3.05+.707*j,y,-4.804,.691,.36,.18,pick(rock))
  }
  const gable=new Shape()
  gable.moveTo(.055,5.51);gable.lineTo(.055,6.313);gable.lineTo(2.435,8.09)
  gable.lineTo(4.881,6.274);gable.lineTo(4.881,5.51);gable.closePath()
  for(const x of [.626,-3.43]) {
    shell.add(new ExtrudeGeometry(gable,{depth:.314,bevelEnabled:false}).rotateY(pi/2),0x786e68,x)
  }
  const ridge=-2.435, height=8.07, pitch=.633
  board(-1.25,5.984,-.184,4.397,.519,.456,lintel)
  board(-1.25,5.971,-4.723,4.415,.535,.335,lintel)
  for(const d of [-1,1]) {
    // Exposed roof boards, rafter tails, staggered slates and edge flashing.
    const angle=d*pitch, point=(s:number)=>[height-Math.sin(pitch)*s, ridge+d*Math.cos(pitch)*s]
    const [y,v]=point(1.62)
    board(-1.245,y,v,4.824,.138,3.31,lintel,angle)
    for(let j=0;j<=8;j++) board(1.12-j*.589,y-.085,v,.109,.162,3.318,beam,angle)
    const course=4.84/13
    for(let row=0;row<10;row++) {
      const [ty,tv]=point(.18+row*.328)
      const n=row%2 ? 13:14, start=shell.colors.length
      let left=0
      for(let j=0;j<n;j++) {
        // Half pieces at the verges keep the rain off the joint below.
        // Lap the split tails downhill, alternating a little with the bed.
        const lift=random(), cleft=random()
        const right=j===n-1?4.84:course*(j+1-(n-13)*.5)+.044*(cleft-.5)
        board(-3.664+(left+right)*.5,ty+.107+lift*.012,tv,right-left-.009,.047,
          .356+cleft*.011,pick(slate),angle-(.059+.016*lift)*d,shell,.024*(cleft-.5))
        left=right
      }
      // The head is sheltered by the next course. A little chalk on
      // the open edge picks up the thin spill of light along the eave.
      const pigment=shell.colors, pos=shell.xyz
      for(let k=start;k<pigment.length;k+=3){
        const run=d*(pos[k+2]-tv)
        const age=.926-.012*row+1.36*run
        pigment[k]*=age+.054*run
        pigment[k+1]*=age
        pigment[k+2]*=age-.037*run
      }
    }
    board(1.192,y+.056,v,.107,.225,3.37,0x494746,angle)
    const [ey,ev]=point(3.26)
    if(d<0)board(-1.23,ey-.047,ev,4.982,.225,.092,0x483932)
    else {
      // A folded copper drip edge, end cap and paired rivets. Offset
      // the lower oak rim very slightly where storm water has lifted it.
      shell.block(-1.23,ey-.047,ev,4.982,.225,.092,0x524035,.011)
      shell.block(-1.242,ey-.138,.121,4.962,.096,.153,0x382825,.009)
      const lip=ev+.052
      shell.block(-1.23,ey+.031,lip,4.982,.067,.026,0x3a4948,.005)
      shell.rod(V(-3.719,ey-.004,lip+.011),V(1.261,ey-.004,lip+.011),.009,0x786455,9)
      shell.rod(V(-3.716,ey-.146,lip-.006),V(1.257,ey-.145,lip-.006),.009,beam,8)
      shell.block(1.222,ey-.042,lip+.008,.068,.237,.032,0x475553,.006)
      for(let j=0;j<9;j++){
        const x=1.12-j*.589
        for(const y of [ey+.027,ey-.106]){
          const depth=lip+(y>ey?.018:-.002)
          shell.add(new CylinderGeometry(.009,.014,.015,8).rotateX(pi*.5),0x907258,x,y,depth)
        }
      }
    }
  }
  board(-1.245,height+.158,ridge,4.995,.134,.207,0x5e6163)
  board(-2.38,8.205,-3.352,.574,1.775,.52,0x665a50)
  board(-2.38,9.046,-3.352,.699,.144,.631,0x403c41)
  for(let j=0;j<2;j++) shell.add(new CylinderGeometry(.108,.126,.333,8),0x6e4533,-2.53+j*.3,9.24,-3.35)
  board(.942,6.736,ridge,.084,.752,.564,0x282026)
  for(let i=0;i<6;i++) board(1.003,6.45+i*.113,ridge,.146,.057,.563,0x625348)
  board(.985,6.31,ridge,.16,.126,.737,0x86756a)
  // A tide of verdigris on the rainwater pipe, held off the wall by stays.
  const copper=0x415049, spout=-4.594
  shell.rod(V(1.067,2.17,spout),V(1.067,5.62,spout),.063,copper,9)
  shell.rod(V(1.067,5.61,spout),V(1.067,6.11,-5.039),.065,copper,9)
  shell.rod(V(1.067,2.201,spout),V(1.234,2.081,spout),.067,copper,9)
  for(const y of [2.45,3.988,5.273]){
    board(.972,y,spout,.185,.058,.11,iron)
    shell.add(new CylinderGeometry(.077,.076,.062,8),0x49413c,1.067,y,spout)
  }

  // Recessed mullions, thick cold stone lintels and warm return surfaces.
  const window=(zc:number, yc:number)=>{
    board(.897,yc,zc,.072,1.424,1.056,0x30201a)
    workshop(glass,zc,yc)
    // Return the putty down to the glass. The narrow front of each
    // painted bar stands proud of the beds on both edges.
    const bar=(y:number,z:number,vertical:boolean,stop=false)=>{
      for(let i=0;i<p.length;i+=3){
        const face=corners[i]>0
        const w=stop?(face?.049:.073):(face?.028:.058)
        p[i]=face?(stop?.042:vertical?.039:.031):-.012
        p[i+1]=corners[i+1]*(vertical?1.238:w)
        p[i+2]=corners[i+2]*(vertical?w:.799)
      }
      stock.computeVertexNormals()
      shell.add(stock,stop?0x513829:0x70513b,1.064,y,z,0,true)
    }
    bar(yc,zc,true)
    for(const off of [-.201,.201])bar(yc+off,zc,false)
    for(const sign of [-1,1])bar(yc,zc+sign*.393,true,true)
    for(const sign of [-1,1]) {
      board(1.009,yc,zc+sign*.484,.242,1.416,.128,0x705340)
      if(sign>0)board(1.028,yc+.686,zc,.304,.149,1.216,0x76624e)
      else board(1.061,yc-.686,zc,.372,.149,1.216,0x887360)
      // The drip moulding shelters a dark joint above the sash.
      board(sign>0?1.128:1.19,yc+sign*.639,zc,.148,.042,1.249,sign>0?0x4b3930:0x746452)
      for(let j=0;j<3;j++){
        const u=zc+sign*(.613+j*.132)
        board(.985,yc,u,.085+.003*j,1.252-.005*j,.126,[0x354e49,0x405d58,0x394f4a][j])
        // The jamb shelters the hinge. Rain has washed the exposed
        // edge of the upper paint and darkened the bottom of the board.
        const color=shell.colors, xyz=shell.xyz
        for(let i=color.length-p.length;i<color.length;i+=3){
          const edge=sign*(xyz[i+2]-u)
          const top=xyz[i+1]>yc
          const wear=.075*Math.cos(u*11+edge*21+(top?2:0))
          const gain=(top?.83:.47)+.088*j+1.73*edge+wear
          color[i]*=gain*(top?1.24:.96)
          color[i+1]*=gain
          color[i+2]*=gain*(top?.91:1.03)
        }
      }
      for(let j=0;j<2;j++) {
        const y=yc+(.5-j)*.782
        board(1.047,y,zc+sign*.739,.051,.072,.394,iron)
        shell.add(new CylinderGeometry(.018,.024,.126,7),0x72513b,1.069,y,zc+sign*.545)
        for(let k=0;k<3;k++)shell.add(new CylinderGeometry(0,.017,.014,8,1,true).rotateZ(-pi/2),
          0x966846,1.078,y,zc+sign*(.619+.121*k))
      }
    }
  }
  window(-1.354,4.15)
  window(-3.548,4.15)
  // A pot on the inboard sill and a stack of two shallow pans.
  for(let i=0;i<3;i++)shell.add(new LatheGeometry([
    new Vector2(.069,0),new Vector2(.094,.045),new Vector2(.084,.045),new Vector2(.061,.009),
  ],9),0x685242,1.157,3.538+.028*i,-3.683)
  const pot=[[.075,0],[.087,.023],[.074,.119],[.047,.143],[.049,.169],[.037,.169],[.033,.12],[.001,.101]]
  shell.add(new LatheGeometry(pot.map(([x,y])=>new Vector2(x,y)),11),0x794735,1.157,3.538,-1.479)
  shell.add(new TorusGeometry(.045,.011,5,10).rotateY(pi/2),0x52392e,1.157,3.624,-1.561)
  // Oak projecting davit, iron sheave, tackle and a coil at the cleat.
  board(1.337,5.837,ridge,2.261,.145,.144,beam)
  shell.rod(V(.93,5.124,ridge),V(1.83,5.831,ridge),.085,lintel,6)
  // Bed the lower end of the strut on a bolted shoe. An iron collar
  // takes the thrust at the mortise under the projecting beam.
  board(.918,5.143,ridge,.119,.321,.235,0x4c3e37)
  board(.995,5.045,ridge,.215,.046,.224,0x5c4a3c)
  for(const y of [5.007,5.262])
    shell.add(new CylinderGeometry(.017,.023,.024,6).rotateZ(-pi/2),0x966442,.986,y,ridge)
  board(1.798,5.814,ridge,.085,.211,.178,0x443630)
  shell.add(new CylinderGeometry(.021,.021,.196,8).rotateX(pi/2),0x8d6952,1.798,5.827,ridge)
  const hub=2.281, axle=5.58, wheel=.128, drop=hub+wheel
  const cleat=1.086, heightOfPin=3.04, rope=0xb89968
  // Roll the rope in a groove. The axle passes through the two cheek
  // straps, which are pinned through the oak at the head of the davit.
  const rim=[[.024,-.032],[.134,-.032],[.134,-.019],[.115,-.014],
    [.115,.014],[.134,.019],[.134,.032],[.024,.032]]
  shell.add(new LatheGeometry(rim.map(([x,y])=>new Vector2(x,y)),16).rotateX(pi/2),
    0x514137,hub,axle,ridge)
  for(const sign of [-1,1]){
    const outline=[[-.026,-.057],[.026,-.057],[.051,-.027],[.039,.285],[-.039,.285],[-.051,-.027]]
    shell.cut(outline.map(([u,v])=>[hub+u,axle+v]),ridge+.009+sign*.075,.018,0x473d37,.003)
    board(.996,heightOfPin,ridge+sign*.119,.218,.063,.044,iron)
  }
  for(const y of [axle,5.837]){
    const r=y===axle?.029:.017
    shell.add(new CylinderGeometry(r,r,.186,8).rotateX(pi/2),0x97673e,hub,y,ridge)
  }
  board(.92,heightOfPin,ridge,.122,.183,.333,lintel)
  shell.add(new CylinderGeometry(.03,.03,.403,9).rotateX(pi/2),0x514534,cleat,heightOfPin,ridge)
  // The open hook ends in a forged eye. Reeve the rope through that
  // eye and seize the short end back against the vertical fall.
  const hook=(x:number,y:number)=>V(drop+x,y,ridge)
  shell.sweep([[0,2.823],[-.013,2.794],[-.064,2.763],[-.102,2.717],
    [-.105,2.664],[-.074,2.619],[-.023,2.601],[.032,2.609],[.073,2.645],
    [.088,2.688],[.077,2.731]].map(([x,y])=>hook(x,y)),
    [.018,.022,.024,.026,.026,.027,.026,.024,.018,.011,.001],0x433d39,8)
  shell.add(new TorusGeometry(.035,.012,6,12).rotateY(pi/2),0x53463a,drop,2.852,ridge)
  const fall=[hook(-.022,3.011),hook(-.022,2.956),hook(-.033,2.89),
    hook(-.025,2.856),hook(0,2.845),hook(.025,2.856),hook(.033,2.89),
    hook(.009,2.956),hook(.009,3.011),hook(0,3.065)]
  shell.add(new CylinderGeometry(.034,.035,.069,8),0x794f33,drop-.006,2.985,ridge)
  // Internal common tangent between the top of the sheave and the
  // opposite side of the cleat. The binding advances by one diameter.
  const dx=hub-cleat, dy=axle-heightOfPin, grip=.046
  const angle=pi+Math.atan2(dy,dx)-Math.acos((wheel+grip)/Math.hypot(dx,dy))
  for(let i=0;i<=9;i++){
    const a=i*angle/9
    fall.push(V(hub+wheel*Math.cos(a),axle+wheel*Math.sin(a),ridge))
  }
  for(let i=0;i<=12;i++){
    const a=angle-pi-i*pi/6
    fall.push(V(cleat+grip*Math.cos(a),heightOfPin+grip*Math.sin(a),ridge+.003*i))
  }
  fall.push(V(1.118,2.959,ridge+.048))
  for(let i=0;i<=36;i++){
    const a=.42+2*pi*i/12
    fall.push(V(1.116-.003*i,2.712+.202*Math.cos(a),ridge+.163*Math.sin(a)))
  }
  shell.sweep(fall,.016,rope)
  // A separate stop holds the hanging bight to the wall pin.
  shell.sweep([[1.036,2.955],[.985,2.92],[.991,2.881],[1.06,2.873],
    [1.135,2.883],[1.15,2.923],[1.13,3.045],[1.103,3.08],[1.065,3.079],
    [1.041,3.047],[1.036,2.955]].map(([x,y])=>V(x,y,ridge-.054)),.011,0x89613e,5)
  shell.add(new CylinderGeometry(.129,.165,.598,8),beam,1.363,2.273,-1.02)
  shell.add(new CylinderGeometry(.184,.184,.069,8),iron,1.363,2.57,-1.02)
  for(let i=0;i<3;i++) shell.add(new TorusGeometry(.157,.018,5,12).rotateX(pi/2),0xb89663,1.363,2.35+i*.031,-1.02)
  stock.dispose()
  shell.bake(parent,'The net loft | slate roof, pulley and gable',fabric)
  glass.bake(parent,'The net loft | lit workshop',lamplight(grit),false)
}
