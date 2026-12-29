import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, MeshStandardMaterial, Sphere, type Frustum,
} from 'three'
import { rigidFinish } from '../../rigidFinish'

/** Foot midpoint and heading from +Z toward +X. Angles are radians.
 * Positive pitch lifts the bill, positive bank lowers the +X wing.
 * Arm and hand are separate elevations above the local horizontal. */
export interface GullPose {
  x:number; y:number; z:number
  heading:number; pitch:number; bank:number; look:number
  crouch:number; open:number; arm:number; hand:number; tuck:number
}

const {sin,cos}=Math
const body=0,head=1,tail=2,legs=3,wing=4,web=5

// Sections from shoulder through elbow and wrist to the swept primaries.
// Millimetres. First the tucked profile, then the extended semi-span,
// leading and trailing edges. A shallow airfoil has a rounded nose.
const sections=[
  [ 22,171, 53, -87,  0, 51, -85],
  [ 48,158, 51,-119, 92, 27,-110],
  [ 62,136, 57,-142,206, 70, -54],
  [ 62,116, -7,-159,280, 49, -60],
  [ 54,106,-103,-184,374,  1, -70],
  [ 38,101,-183,-202,437,-53, -78],
]
const chord=[0,.24,.74,1,.38]
const camber=[0,1,.51,-.29,-.39]
const mix=(a:number,b:number,u:number)=>a+(b-a)*u

export function gulls(){
  const vertices:{part:number,x:number,y:number,z:number}[]=[],rgb:number[]=[],indices:number[]=[]
  const tint=new Color()
  function point(part:number,x:number,y:number,z:number,hex:number){
    tint.setHex(hex)
    rgb.push(tint.r,tint.g,tint.b)
    vertices.push({part,x,y,z})
  }
  // Sweep an oriented ring, closing both ends. All surfaces have an
  // outside, including the underside of a wing seen high over the roof.
  function join(first:number,n:number,reverse=false){
    const end=vertices.length-n
    function triangle(i:number,j:number,k:number){
      if(reverse)indices.push(i,k,j)
      else indices.push(i,j,k)
    }
    for(let i=first;i<end;i+=n)for(let j=0;j<n;j++){
      const a=i+j,b=i+(j+1)%n
      triangle(a,b,a+n)
      triangle(a+n,b,b+n)
    }
    for(let j=1;j<n-1;j++){
      triangle(first,first+j+1,first+j)
      triangle(end,end+j,end+j+1)
    }
  }
  function bird(second:boolean){
    const chalk=second?0xc8c6bc:0xd5d5cc,throat=second?0xb4b5b3:0xc1c1bb
    const mantle=second?0x737f91:0x8493a6,slate=second?0x535e70:0x606c81
    const tip=0x212435,quill=second?0x404558:0x484f63,edge=second?0xbcbfc1:0xcad0cf
    // Longitudinal sections. The breast is full low down. The crown
    // and culmen turn together above a collar embedded in the breast.
    function loft(part:number,n:number,rows:number[][]){
      const start=vertices.length
      for(const [z,y,w,h,top,below] of rows)for(let j=0;j<n;j++){
        const a=j*Math.PI*2/n
        point(part,w*cos(a),y+h*sin(a),z,j>n/2?below:top)
      }
      join(start,n)
    }
    loft(body,8,[
      [-145,134,21,20,slate,throat],[-89,129,49,42,mantle,throat],
      [-19,122,63,57,mantle,throat],[37,123,60,63,chalk,throat],
      [81,138,44,51,chalk,throat],[102,146,19,26,chalk,throat],
    ])
    loft(tail,6,[[-187,135,39,4,edge,throat],[-127,132,36,12,chalk,throat],[-84,133,31,11,mantle,throat]])
    loft(head,8,[
      [29,176,16,19,throat,mantle],[58,180,35,40,chalk,throat],
      [92,192,41,43,chalk,chalk],[117,195,31,33,chalk,throat],
      [132,193,16,16,chalk,throat],
    ])
    loft(head,4,[[116,194,15,12,0xc6984b,0x85633f],[158,191,9,8,0xd29b45,0x95633e],
      [174,187,3,4,0xbe803d,0x855233]])
    for(const sign of [-1,1]){
      let start=vertices.length
      for(const [x,y,z] of [[38,205,97],[35,200,104],[39,195,97],[41,200,92],[42,200,98]])
        point(head,x*sign,y,z,0x201f26)
      for(let i=0;i<4;i++){
        const a=start+i,b=start+(i+1)%4
        indices.push(start+4,sign>0?a:b,sign>0?b:a)
      }
      // Flattened web and bent hock. The dark sole sits on the capstone.
      start=vertices.length
      for(const [part,y,z,w,h,c] of [[web,0,9,20,29,0x412c27],[web,5,10,14,24,0x875038],
        [web,11,-4,5,6,0xaf7644],[legs,6,-4,4,4,0xa97542],
        [legs,34,-11,4,4,0xb88146],[legs,92,8,6,6,0x856249]]){
        if(y===6){join(start,5);start=vertices.length}
        for(let i=0;i<5;i++){
          const a=i*Math.PI*.4
          point(part,23*sign+w*cos(a),y,z-h*sin(a),c)
        }
      }
      join(start,5)
      start=vertices.length
      for(let j=0;j<sections.length;j++)for(let i=0;i<chord.length;i++){
        const feather=j===5 ? (i===0?slate:tip) : j===4 ? (i===3?edge:quill)
          : i===3 ? edge : i===4 ? throat : i===0 ? edge : mantle
        point(wing,sign,j,i,feather)
      }
      join(start,chord.length,sign>0)
    }
  }
  bird(false)
  const half=vertices.length
  bird(true)
  const shape=new BufferGeometry()
  const position=new BufferAttribute(new Float32Array(rgb.length),3).setUsage(DynamicDrawUsage)
  const normal=new BufferAttribute(new Float32Array(rgb.length),3).setUsage(DynamicDrawUsage)
  shape.setAttribute('position',position)
  shape.setAttribute('normal',normal)
  shape.setAttribute('color',new BufferAttribute(new Float32Array(rgb),3))
  shape.setIndex(indices)
  const bounds=shape.boundingSphere=new Sphere()
  const span=new Sphere()
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.88})
  rigidFinish(material,'plain')
  const object=new Mesh(shape,material)
  object.name='Quay gulls'
  object.layers.set(2)
  object.receiveShadow=true

  const spans=sections.map(()=>({x:0,y:0,nx:0,ny:0,front:0,back:0,fall:0}))
  function place(p:GullPose,start:number,scale:number){
    const ch=cos(p.heading),sh=sin(p.heading),cp=cos(p.pitch),sp=sin(p.pitch)
    const cb=cos(p.bank),sb=sin(p.bank),cl=cos(p.look),sl=sin(p.look)
    const u=p.open,drop=30*p.crouch
    const ca=cos(p.arm),sa=sin(p.arm),cw=cos(p.hand),sw=sin(p.hand)
    // As the arm pulls down the hand trails, turning the primaries
    // into the air. They unload on recovery and settle near 5° in glide.
    const twist=u*Math.max(-.08,Math.min(.32,.1+.12*p.arm+.32*(p.hand-p.arm)))
    const heel=1.37*p.tuck,ct=cos(heel),st=sin(heel)
    const cf=cos(2.95*p.tuck),sf=sin(2.95*p.tuck)
    // Independent arm and hand rotations about the wrist preserve the
    // length of each spread wing. The elbow stays behind the wrist.
    for(let j=0;j<spans.length;j++){
      const [x,y,f,b,r,front,back]=sections[j],s=spans[j]
      const a=Math.min(r,206),h=r-a
      s.x=mix(x,33+a*ca+h*cw,u)
      s.y=mix(y,163+a*sa+h*sw,u)
      const angle=mix(j===0?-.38:j===1?-.89:-1.42,j<2?p.arm:j>2?p.hand:.5*(p.arm+p.hand),u)
      const thick=j===5?2:j===4?4:9
      s.nx=-sin(angle)*thick
      s.ny=cos(angle)*thick
      s.front=mix(f,front,u)
      // Rotate the chord about its leading edge. The shoulder stays
      // attached and only half the twist reaches the elbow.
      const slope=j===0?0:j===1?.5*twist:twist
      const depth=s.front-mix(b,back,u)
      s.back=s.front-depth*Math.sqrt(1-slope*slope)
      s.fall=depth*slope/thick
    }
    for(let i=start;i<start+half;i++){
      const v=vertices[i]
      let {x,y,z}=v
      if(v.part===wing){
        const s=spans[v.y],c=camber[v.z]-chord[v.z]*s.fall
        x=v.x*(s.x+c*s.nx)
        y=s.y+c*s.ny
        z=mix(s.front,s.back,chord[v.z])
      }else if(v.part===head){
        x=cl*v.x+sl*(v.z-72)
        z=72+cl*(v.z-72)-sl*v.x+16*u+6*p.crouch
        y-=24*u+5*p.crouch
      }else if(v.part===tail){
        x*=1+u*(.43-.21*p.tuck)
        y+=u*(v.z+84)*.085
      }else if(v.part===legs||v.part===web){
        // Swing the lower leg behind the hip. The web folds separately
        // at the ankle, so neither the toes nor the shank flatten out.
        if(v.part===web){
          y=92-84*ct+12*st+(v.y-8)*cf-(v.z+4)*sf
          z=8-84*st-12*ct+(v.y-8)*sf+(v.z+4)*cf
        }else{
          y=92+(v.y-92)*ct-(v.z-8)*st
          z=8+(v.y-92)*st+(v.z-8)*ct
        }
      }
      // Bank about the breast, then pitch. Only the hock and upper leg
      // follow the body into the crouch until the toes leave the stone.
      const up=(y-125)*cb-x*sb
      let side=x*cb+(y-125)*sb, height=125-drop+up*cp+z*sp, along=z*cp-up*sp
      if(v.part===legs||v.part===web){
        const follow=Math.max(p.tuck,Math.max(0,(v.y-10)/82))
        side=mix(v.x,side,follow)
        height=mix(v.y,height,follow)
        along=mix(v.z,along,follow)
      }
      position.setXYZ(i,p.x+scale*(side*ch+along*sh),p.y+scale*height,p.z+scale*(along*ch-side*sh))
    }
  }
  function pose(a:GullPose,b:GullPose,view?:Frustum){
    // Test the flight before posing the articulated surfaces. Keep the
    // uploaded pose and its bounds together, including on a chapter reset.
    span.center.set((a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5)
    span.radius=.65+.5*Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
    if(view&&!view.intersectsSphere(span))return false
    bounds.copy(span)
    place(a,0,.001)
    place(b,half,.000964)
    position.needsUpdate=true
    shape.computeVertexNormals()
    // Warm reflected light from the capstone below the pier lamp.
    // A small additive term on the shared material fades outside that pool.
    const c=bounds.center
    const spill=Math.max(0,1-.094*((c.x-20.44)**2+(c.z+64.23)**2)-.36*(c.y-4.05)**2)
    material.emissive.setRGB(.016,.0052,.0009).multiplyScalar(spill*spill)
    return true
  }
  return {object,pose,dispose(){shape.dispose();material.dispose()}}
}
