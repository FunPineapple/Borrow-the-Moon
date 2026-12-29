import {
  BufferGeometry, Color, DataTexture, DoubleSide, Float32BufferAttribute, Group,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, RGFormat, Uint8BufferAttribute, Vector3,
} from 'three'
import { dressPelt } from './skin'

// The little lookout. Patterns are in millimetres about the neck joint.
type XYZ = [x:number, y:number, z:number]
type Section = [height:number, halfWidth:number, depth:number, z:number, x?:number, value?:number]
const {sin,cos,PI,sqrt}=Math
const cream=0xffedd1, wheat=0xf1d7b0, toast=0xc8874d, russet=0x91462c
const coal=0x170f15
const tau=PI*2

/** A tiny linear cutout atlas for flyaways. The bottom eight rows are
 * intentionally solid for the nose, eyes and the pelt beneath the locks. */
export function featherMap(){
  const width=128, height=256
  const texels=new Uint8Array(width*height*2)
  texels.fill(255,0,width*8*2)
  let seed=71061
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  for(let i=0;i<17;i++){
    const edge=Math.abs(i/8-1), x=6+i*7.1+rand()*2
    const end=.62+.38*rand()-.16*edge**2
    const shade=188+rand()*55, drift=rand()*9-4.5
    const wave=rand()*tau, weight=(3.6+rand()*1.3)*(1-.22*edge**4)
    for(let y=8;y<height;y++){
      const s=(y-8)/((height-8)*end)
      if(s>1)break
      const at=x+drift*s+3.9*sin(4*s)+1.2*sin(wave+9*s)
      const radius=weight*(1-s**2.2)*(.9+.11*cos(wave+12*s))
      for(let j=Math.floor(at-radius);j<=at+radius+1;j++){
        const opacity=Math.min(1,Math.max(0,radius+.52-Math.abs(j-at)))
        const k=(y*width+j)*2
        if(j<0||j>=width||!opacity)continue
        texels[k]=Math.floor(shade*(1-.16*((j-at)/weight)**2))
        texels[k+1]=Math.max(texels[k+1],opacity*255)
      }
    }
  }
  // Preserve strand color when filtering sparse coverage at distance.
  for(let i=0;i<texels.length;i+=2)if(!texels[i+1])texels[i]=218
  const map=new DataTexture(texels,width,height,RGFormat)
  map.anisotropy=4
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function createHead(detail=true){
  const root=new Group()
  root.name='Lookout'
  const material=new MeshStandardMaterial({
    vertexColors:true,roughness:.68,metalness:0,alphaMap:featherMap(),
    alphaTest:.30,side:DoubleSide,
  })
  dressPelt(material)
  material.name='Cream and cinnamon'
  function pivot(name:string,x:number,y:number,z:number){
    const p=new Group()
    p.name=name
    p.position.set(x/1000,y/1000,z/1000)
    root.add(p)
    return p
  }
  const leftEar=pivot('Port ear',-71,118,-34)
  const rightEar=pivot('Starboard ear',71,118,-34)
  const eyes=pivot('Eyes',0,78,-125)
  const jaw=pivot('Jaw',0,14,-86)
  const xyz:number[]=[], rgb:number[]=[], idx:number[]=[], uv:number[]=[]
  const furNormals:number[]=[]
  const swatch=new Color()
  let seed=3761
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const jitter=(d:number)=>d*(2*random()-1)
  function add(x:number,y:number,z:number,light:number,s=.5,t=.012){
    xyz.push(x/1000,y/1000,z/1000)
    rgb.push(swatch.r*light,swatch.g*light,swatch.b*light)
    uv.push(Math.round(s*255),Math.round(t*255))
  }
  function finish(p:Group){
    const shape=new BufferGeometry()
    shape.setAttribute('position',new Float32BufferAttribute(xyz,3))
    shape.setAttribute('color',new Float32BufferAttribute(rgb,3))
    // Each address fits in one byte at the native atlas resolution.
    shape.setAttribute('uv',new Uint8BufferAttribute(uv,2,true))
    shape.setIndex(idx)
    shape.translate(-p.position.x,-p.position.y,-p.position.z)
    shape.computeVertexNormals()
    // Blend the fine fibres into the cheek, softening each lock at its root.
    const n=shape.getAttribute('normal')
    for(let i=0;i<furNormals.length;i+=5){
      const start=furNormals[i]
      v.fromArray(furNormals,i+1).normalize()
      for(let j=start;j<start+furNormals[i+4];j++){
        t.fromBufferAttribute(n,j).lerp(v,j<start+2 ? .95 : .84).normalize()
        n.setXYZ(j,t.x,t.y,t.z)
      }
    }
    const mesh=new Mesh(shape,material)
    mesh.name=p.name+' • pelt'
    mesh.castShadow=mesh.receiveShadow=true
    p.add(mesh)
    xyz.length=rgb.length=idx.length=uv.length=furNormals.length=0
  }
  function strip(base:number,n:number){
    for(let i=0;i<n;i++){
      const a=base+i,b=base+(i+1)%n
      idx.push(a,b,a+n,b,b+n,a+n)
    }
  }
  function form(color:number,rows:Section[],n=18,light=1){
    swatch.set(color)
    const start=xyz.length/3
    rows.forEach(([y,w,d,z,x=0,v=1],i)=>{
      for(let j=0;j<n;j++){
        const a=tau*j/n
        add(x+w*sin(a),y,z+d*cos(a),light*v)
      }
      if(i)strip(start+(i-1)*n,n)
    })
    const end=start+n*(rows.length-1)
    for(let i=1;i<n-1;i++)idx.push(start,start+i+1,start+i,end,end+i,end+i+1)
  }
  function oval(color:number,x:number,y:number,z:number,w:number,h:number,d:number,n=12,light=1){
    const rows:Section[]=[]
    for(let i=0;i<=8;i++){
      const a=(i/8-.5)*3.13
      rows.push([y+h*sin(a),w*cos(a),d*cos(a),z,x,.82+.18*sin(a)])
    }
    form(color,rows,n,light)
  }
  // Bent locks taper from shaded roots through a broad ridge to a fine tip.
  // The normal controls how each lock fans across the underlying surface.
  const u=new Vector3(), v=new Vector3(), t=new Vector3()
  function lock(color:number,from:XYZ,to:XYZ,normal:XYZ,width:number,lift:number,value=1){
    const [x,y,z]=from
    t.set(to[0]-x,to[1]-y,to[2]-z).normalize()
    v.set(...normal).normalize()
    u.crossVectors(t,v)
    if(u.lengthSq()<.001)u.set(1,0,0)
    u.normalize()
    v.crossVectors(u,t)
    swatch.set(color)
    // Two overlapping sweeps leave a broken edge at each parting.
    // Start both beneath the undercoat, even on the raised ear leather.
    const phase=1.5317*x+2.18*y-.77*z
    const count=detail&&width>3&&cos(phase*.57)>-.37 ? 2 : 1
    for(let k=0;k<count;k++){
      const base=xyz.length/3
      const steps=k?2:width>8?4:3
      furNormals.push(base,...normal,2*(steps+1))
      const lean=.19*sin(phase+2*k)
      const slant=.08*sin(.7242*phase+k), twist=.24*sin(phase*4.3+1.9*k)
      const reach=k?1.13+.19*cos(phase):1
      const offset=k?.48*cos(.58*phase):0
      for(let i=0;i<=steps;i++){
        const f=i/steps, bow=f*(1-f)*4
        const centre=offset+lean*bow+.11*sin(phase+f*5)*f
        const h=lift*((k?.85:.65)*bow+.42*f)-width*.49*(1-f)**2
        const light=(.82+.235*Math.min(1,f*2.2)+.016*k)*value
        for(const j of [-1,1]){
          const distance=f*(reach+j*slant)
          const edge=(k?.34:count===2?.77:.86)*j*(1-.72*f*f)
          const w=width*(centre+edge), up=h+width*edge*twist*f
          add(x+(to[0]-x)*distance+u.x*w+v.x*up,y+(to[1]-y)*distance+u.y*w+v.y*up,
            z+(to[2]-z)*distance+u.z*w+v.z*up,light,.5+j*.48,.035+f*.96)
        }
        if(i>0){
          const a=base+i*2-2
          idx.push(a,a+1,a+2,a+1,a+3,a+2)
        }
      }
    }
  }
  // Cranium, cheeks and bridge. The brow is sculpted separately.
  form(wheat,[[-23,44,45,-36,0,.48],[-7,74,65,-43,0,.61],[19,91,78,-47,0,.72],
    [53,99,85,-48],[82,93,79,-48],[109,84,71,-45],[132,67,57,-40],
    [146,47,41,-38],[152,17,16,-36]],28,.78)
  form(cream,[[4,37,42,-120,0,.64],[17,53,52,-125],[40,42,50,-122],
    [56,31,44,-115],[79,23,28,-106],[101,20,13,-102]],20)
  oval(coal,0,10,-135,49,15,44)
  // Combed cheek and nape hair, parting on the bridge above the nose.
  for(let row=0;row<15;row++)for(let j=0;j<59;j++){
    const a=tau*(j+random())/59, y=12+row*9.4+jitter(6.8)
    const d=sqrt(Math.max(.03,1-((y-57)/105)**2))
    const sx=sin(a),cz=cos(a)
    if(cz<-.78 && y<123)continue
    const x=99*d*sx, z=-46+85*d*cz
    const length=27+random()*20
    const h=y>125? -.75 : -.99
    const outward=(y>115?23:12)+jitter(4)
    // Carry the slope of the cheek partway down each lock so the
    // next row catches the same light where the two lengths overlap.
    const color=y<40? wheat : (random()<.34 ? 0xfae5c5 : 0xf3dab4)
    lock(color,[x*.99,y,z],[x+sx*outward+jitter(5),y+h*length,z+cz*outward+6+jitter(5)],
      [sx,(y-58+.29*h*length)/95,cz],5.4+random()*5.9,7+jitter(2),.975+jitter(.056))
  }
  // A cowlick rolls over the crown, then falls forward over the stop.
  for(let j=0;j<253;j++){
    const a=tau*random(),r=sqrt(random()),x=58*r*sin(a),z=50*r*cos(a)
    const y=153-14*r*r
    lock(j%3?wheat:cream,[x,y,z-39],[x+29*sin(a)+8,y-5-17*r+jitter(8),
      z+31*cos(a)-44+jitter(5)],[x/90,1,z/75],6+jitter(2),9+jitter(4),1+jitter(.08))
  }
  for(const s of [-1,1]){
    oval(0xd8b58a,s*42,78,-112,20.5,14,15.6,14,.8)
    oval(wheat,s*23,29,-151,26,22,29,14,.82)
    // Comb around each socket. The hair lies flatter at the inner corner
    // and fans backwards across the temple in front of the ear.
    for(let j=0;j<195;j++){
      const a=tau*random(), r=1+1.06*random(), outward=sin(a), up=cos(a)
      const x=42+21*r*outward, y=78+14.6*r*up
      const d=sqrt(Math.max(.04,1-((y-54)/107)**2-(x/100)**2))
      const z=-49-85*d-5/r
      const flow=8+random()*12
      lock(j%3?wheat:cream,[s*x,y,z],[s*(x+flow*outward+jitter(4)),y+12*up-11+jitter(5),
        z+outward*flow*.85-9+jitter(5)],[s*x*.01,(y-56)*.01,-d],
        4.7+jitter(1.5),5,.88+jitter(.09))
    }
    // Shorter velvet on the bridge of the nose.
    for(let j=0;j<102;j++){
      const f=random(),u=random(),x=23*f,y=86-33*u-8*f
      const z=-132-33*u+16*f*f
      lock(j%4?cream:wheat,[s*x,y,z],[s*(x+11*f+jitter(4)),y-16+jitter(6),z-21+jitter(3)],
        [s*f,.73,-.75],4.2+jitter(1.1),4,.96+jitter(.06))
    }
    for(let j=0;j<94;j++){
      const a=random(), h=random(), x=32+a*44
      const y=38+h*28
      const z=-133+a*25
      lock(h>.63? wheat : cream,[s*x,y,z],
        [s*(x+24+jitter(13)),y-29+jitter(9),z-6+jitter(9)],
        [s*.6,0,-1],5+random()*6,8,.92+jitter(.15))
    }
    for(let j=0;j<55;j++){
      const x=15+random()*36, y=22+jitter(12)
      lock(j%3?wheat:cream,[s*x,y+9,-167],[s*(x+34+jitter(6)),y-23+jitter(7),
        -135+jitter(12)],[s,-.13,-.42],7+jitter(3),9,.92+jitter(.15))
    }
    for(let j=0;j<44;j++){
      const a=random(),x=(42+37*a)*s, z=-132+a*46,y=23+jitter(8)
      lock(j%3?wheat:cream,[x,y,z],[x+s*(20+jitter(6)),y-38+jitter(12),z+14+jitter(11)],
        [s*.8,-.45,-1],8+jitter(3),9,.85+jitter(.11))
    }
    for(let j=0;j<45;j++){
      const f=random(), y=89-40*f
      lock(j%3?wheat:cream,[s*random()*12,y,-126-35*f],
        [s*(12+f*22+jitter(6)),y-14+jitter(6),-138-33*f+jitter(4)],
        [s*.56,.35,-1],4+jitter(2),5,1+jitter(.09))
    }
    // Cinnamon brows sweep outward and slightly down.
    for(let j=0;j<38;j++){
      const f=random(), x=15+f*46, y=102-8*f+jitter(6)+s*1.5,z=-120+f*7
      lock(j%4===0?wheat:0xd99760,[s*x,y,z],[s*(x+19+jitter(5)),
        y+9-19*f+jitter(5),z-19+f*9+jitter(4)],[s*.25,.14,-1],5+jitter(1.4),7,.96+jitter(.12))
    }
    for(let j=0;j<49;j++){
      const x=random()*46,y=124+jitter(10)
      lock(j%3===0?cream:wheat,[s*x,y,-95],[s*(x+13+jitter(8)),
        y-19+jitter(8),-121+jitter(6)],[0,1,-1],7+jitter(3),7,1+jitter(.15))
    }
    for(let j=0;j<31;j++){
      const x=1+random()*12
      lock(j%3?wheat:cream,[s*x,125+jitter(5),-105],
        [s*(x+6+jitter(6)),84+jitter(10),-139+jitter(7)],[0,.15,-1],7+jitter(2),9,.96+jitter(.16))
    }
    // Moustache and stray guard hairs.
    for(let j=0;j<94;j++){
      const f=random(),x=5+36*f,y=26+jitter(16),z=-183+f*9
      lock(j%4===0?wheat:cream,[x*s,y,z],[s*(x+23+jitter(9)),y-22-jitter(9),z+7+jitter(8)],
        [.3*s,.1,-1],4+random()*4,7,.98+jitter(.13))
    }
    for(let j=0;j<28;j++){
      const f=random(),x=15+f*18, y=76+jitter(6)
      lock(j%4?wheat:toast,[s*x,y,-127],[s*(x+8+jitter(6)),y-19-jitter(8),-141+jitter(3)],
        [.3*s,.1,-1],4+jitter(1),6,.83+jitter(.09))
    }
    for(let j=0;j<9;j++){
      const y=28-j*2
      lock(j%3?wheat:0x754930,[s*27,y,-181],[s*(73+jitter(14)),y+4+jitter(12),-168+jitter(21)],
        [0,1,-1],.55,6,1.2)
    }
    // Fine downward hairs fill the upper lip where it turns back into
    // the jaw. The forward middle stays clear of the scarlet lanyard.
    for(let j=0;j<66;j++){
      const f=random(), y=44-f*24+jitter(6), z=-164+f*29+jitter(9)
      const x=35+f*14+jitter(6)
      lock(j%4?wheat:cream,[s*x,y,z],[s*(x+9+jitter(3)),y-23+jitter(7),z+4+jitter(5)],
        [s,.2,-.25],4.8+jitter(1.5),4,.94+jitter(.09))
    }
  }
  // The upturned nose has a shallow groove down the middle and a rolled
  // ridge over each nostril. The broad facets take the moving key light.
  const nose:Section[]=[[23,5,10,-184],[26,13,15,-185],[31,22,19,-185],[36,25,21,-185],
    [42,26,22,-185],[47,25,21,-184],[51,20,18,-183],[54,11,12,-181],[55,5,6,-181]]
  const noseStart=xyz.length
  form(0x302931,nose,32)
  for(let i=noseStart;i<xyz.length;i+=3){
    const x=xyz[i]*1000,y=xyz[i+1]*1000
    const depth=Math.max(0,-xyz[i+2]*1000-186)/21
    const notch=Math.exp(-x*x*.065)
    const wing=Math.exp(-.042*(Math.abs(x)-13)**2-.088*(y-40)**2)
    xyz[i+2]+=.0028*depth*(notch+wing)
    xyz[i+1]+=.0012*depth*wing
  }
  for(const s of [-1,1]){
    oval(0x0e090d,s*13,40,-201.7,6.6,4.8,1.3,13,.71)
    oval(0x645367,s*9,49.1,-201.65,3.8,.78,.81,8,.78)
    for(let j=0;j<30;j++){
      const a=(j+.4)*PI/30, x=42+19*cos(a)
      const h=78-12*sin(a)
      const z=-127+(x-42)*.33
      lock(j%4===2?wheat:0xd7b892,[s*x,h,z],
        [s*(x+8*cos(a)),h-9+jitter(2),z-1+jitter(2)],[s*.45,-.32,-1],3.7,4,.85)
    }
    // Follow the curved whisker pad up to the side of the nose.
    for(let j=0;j<70;j++){
      const a=.14+1.8*random(), b=.13+1.32*random()
      const nx=cos(b)*sin(a), ny=sin(b), nz=-cos(b)*cos(a)
      const x=23+27*nx,h=29+23*ny,z=-151+30*nz
      lock(j%4?wheat:cream,[s*x,h,z],[s*(x+12+jitter(4)),h-16+jitter(5),z+4*nz+jitter(4)],
        [s*nx,ny,nz],4.9,4,.9+jitter(.06))
    }
  }
  finish(root)
  for(const s of [-1,1]){
    // A single curved eye surface tucks into both lids. Tilt the corners
    // back around the face so they stay seated in profile.
    const rim=[
      [21,15,113,0x714834],[19,14.3,122,0x553126],[17.6,13.3,125,0x28171a],
      [16.6,12.5,125,0x100c0f],[15.3,12,127,0x221415],[13,11.6,129.5,0x392014],
      [11.6,10.6,131,0x8e5227],[10,9.3,132,0x753815],[9.5,8.4,132.5,0x160f0e],
      [7,6.1,133.2,0x0a080b],[3,2.8,134,0x100b0f],[.1,.1,134.1,0x100b0f],
    ]
    const ring=detail?32:22
    for(const [k,[w,h,d,color]] of rim.entries()){
      const start=xyz.length/3
      swatch.set(color)
      for(let j=0;j<ring;j++){
        const a=j*tau/ring, dx=w*sin(a)*.964,dy=h*cos(a)*.936
        const hue=k===6||k===7 ? .83+.18*sin(19*a)-.59*cos(a) : .85-.13*cos(a)
        add(s*42+dx,78+dy*(1-.20*sin(a)**2)-s*dx*.054,-d+s*dx*.35,hue)
      }
      if(k)strip(start-ring,ring)
    }
    oval(0xfff4df,s*42+4,82.9,-132.9+s*1.4,2.45,1.98,1.03,9,2.6)
    oval(0xc8daf5,s*42-5,74,-132.8-s*1.75,1.15,.85,.62,7,1.42)
  }
  finish(eyes)
  oval(cream,0,1,-129,42,18,47)
  oval(0x541d21,0,7,-145,36,11,37)
  oval(0xe07981,0,9,-160,23,7,26,16)
  oval(0xab485a,0,14.2,-174,.72,.71,9,7)
  for(let i=0;i<54;i++){
    const x=jitter(38)
    lock(i%3?cream:wheat,[x,2,-152],[x+jitter(11),-19+jitter(9),-164+jitter(8)],
      [0,0,-1],4+random()*4,7,.86+jitter(.11))
  }
  finish(jaw)
  for(const s of [-1,1]){
    // A triangular double fold. The return hangs forward of the ear leather.
    const y=s===1?4:-2
    const back:Section[]=[[73,8,12,-33,s*67,.51],[105,31,26,-31,s*82,.62],
      [135,34,24,-31,s*92],[161+y,26,16,-40,s*98],[169+y,14,10,-44,s*96]]
    const front:Section[]=[[76+y,5,5,-65,s*125,.55],[89+y,16,11,-68,s*123,.68],
      [106+y,23,16,-69,s*118,.8],[136,33,19,-63,s*108],
      [157+y,32,16,-54,s*101],[169+y,20,12,-47,s*97],[173+y,9,7,-44,s*94]]
    for(const rows of [back,front]){
      const rear=rows===back
      form(rear?0x93482a:0xb26a3a,rows)
      for(let i=1;i<rows.length;i++){
        const [hy,w,d,z,x=0]=rows[i-1], [ny,nw,nd,nz,nx=0]=rows[i]
        const count=rear?56:44
        for(let j=0;j<count;j++){
          const a=tau*(j+random())/count,f=random(),u=sin(a),v=cos(a)
          const ox=x+(nx-x)*f+u*(w+(nw-w)*f+1.6),h=hy+(ny-hy)*f
          const oz=z+(nz-z)*f+v*(d+(nd-d)*f+1.6)
          const shade=rear ? j%4===0?0xb36b40:russet : j%5===0?0xad6136:toast
          const length=(rear?34:25)+jitter(7)
          const bank=Math.max(-.18,Math.min(.61,(h-120)/70))
          lock(shade,[ox,h,oz],[ox+s*6+u*(7+bank*11)+jitter(3),h-length,
            oz+v*(7+bank*8)-1+jitter(2)],[u,.15+bank,v],5.8+jitter(1.7),5,.88+jitter(.09))
        }
      }
    }
    for(let j=0;j<74;j++){
      const x=92+jitter(17),z=-46+jitter(5)
      lock(j%4===0?russet:toast,[s*x,171+y,z],[s*(x+10),137+y+jitter(11),z-37+jitter(8)],
        [0,.9,-1],6+jitter(2),10,.98+jitter(.13))
    }
    // Turn the short nap over the rim towards the nape.
    for(let j=0;j<66;j++){
      const x=96+jitter(16),z=-46+jitter(7),h=169+y+jitter(3)
      lock(j%5===0?0xc87c46:0xa95933,[s*x,h,z],[s*(x+6+jitter(8)),
        h-29+jitter(7),z+41+jitter(5)],[s*(x-95)/25,.81,1],5+jitter(1.4),10,.86+jitter(.09))
    }
    finish(s<0?leftEar:rightEar)
  }
  function blink(amount:number){
    // As the lids meet they cover the dome, leaving a fine crease. The
    // catchlights retreat beneath the brow instead of hovering in space.
    const closed=Math.max(0,Math.min(amount,1))
    eyes.scale.y=1-.985*closed
    eyes.scale.z=1-.48*closed
    eyes.position.z=-.125+.0031*closed
  }
  return {root,leftEar,rightEar,jaw,blink}
}
