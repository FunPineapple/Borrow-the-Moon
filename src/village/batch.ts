/** Geometry for the headland is built once, in world space. The tiny details of
 * a roof, a window reveal or a capstan add triangles but never draw calls. */
import { sashVertex, sashFragment, wickVertex } from './roomLights'
import { sashActor } from './sashActor'
import { entryLights, insideColor, insideFragment, insideVertex } from './hallLight'
import { skipMoonShadow } from '../display'
import {
  BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, Euler,
  Group, LinearFilter, LinearMipmapLinearFilter, Matrix3, Matrix4, Mesh, MeshBasicMaterial, RedFormat,
  MeshLambertMaterial, RepeatWrapping, Vector3, Vector4, AdditiveBlending, MeshStandardMaterial, TextureLoader,
  Uint16BufferAttribute, Uint32BufferAttribute,
  type ColorRepresentation
} from 'three'
import { FIRST_LIGHT, LATCH_END, LEFT_SASH_DELAY, kitchen, kitchenLight, projectDoor } from './kitchen'
import { vertexNormals } from './normals'
import { glazing } from './pane'
import { laidHemp } from '../cordage'
import { aperture, revealDepth, sashFlux, type Sash } from './windowSpill'
import { aroundDoor } from './facade'
import { cutShop } from './stall'
import { bellSpill } from './bellSpill'

export type Point = [number, number, number]
export type Mat = 'stone' | 'roof' | 'lit' | 'home' | 'schist' | 'lime' | 'pane' | 'joinery'
type Tint = ColorRepresentation
type Channel = Mat | 'halo' | 'reply'
type Surface = Exclude<Mat,'lit'|'home'|'pane'>

// Start with a small buffer for tiny builds. Each material's vertex estimate
// sets its first growth step, then the stream doubles as needed.
class Stream<T extends Float64Array|Uint8Array|Int16Array|Uint32Array> {
  array:T
  length=0
  constructor(private readonly reserve:number,private readonly Storage:new(length:number)=>T) {
    this.array=new Storage(1024)
  }
  protected grow(){
    const next=new this.Storage(Math.max(this.reserve,this.array.length*2))
    next.set(this.array)
    this.array=next
  }
}

// Keep positions at full precision through the wall-light bake.
class Samples extends Stream<Float64Array> {
  constructor(reserve:number){super(reserve,Float64Array)}
  push(x:number,y?:number,z?:number){
    const k=this.length
    if(k+3>this.array.length)this.grow()
    this.array[k]=x
    if(y!==undefined)this.array[k+1]=y
    if(z!==undefined)this.array[k+2]=z
    this.length=k+(z!==undefined?3:y!==undefined?2:1)
  }
  values(){return this.array.subarray(0,this.length)}
}

// All five wall layers receive final colours and coordinates as they are
// built. Encode on arrival and leave unused capacity out of the mesh.
const wallByte=(x:number)=>Math.round(Math.sqrt(Math.max(0,Math.min(1,x)))*255)
const coordinate=(x:number)=>Math.round(x*32767/textureSpan)
class WallColors extends Stream<Uint8Array> {
  constructor(reserve:number){super(reserve,Uint8Array)}
  push(r:number,g:number,b:number){
    const k=this.length
    if(k+3>this.array.length)this.grow()
    this.array[k]=wallByte(r)
    this.array[k+1]=wallByte(g)
    this.array[k+2]=wallByte(b)
    this.length=k+3
  }
  values(){return this.array.slice(0,this.length)}
}
class WallUV extends Stream<Int16Array> {
  constructor(reserve:number){super(reserve,Int16Array)}
  push(u:number,v=0){
    const k=this.length
    if(k+2>this.array.length)this.grow()
    this.array[k]=coordinate(u)
    this.array[k+1]=coordinate(v)
    this.length=k+2
  }
  values(){return this.array.slice(0,this.length)}
}
// The five wall layers emit over a million indices in append order.
// Keep the small editable layers as arrays for the door and lamp ranges.
class WallIndices extends Stream<Uint32Array> {
  constructor(reserve:number){super(reserve,Uint32Array)}
  push(a:number,b:number,c:number) {
    const k=this.length
    if(k+3>this.array.length)this.grow()
    this.array[k]=a
    this.array[k+1]=b
    this.array[k+2]=c
    this.length=k+3
  }
  attribute() {
    const data=this.array.subarray(0,this.length)
    // Match Three's fixed primitive restart rule even at exactly 65535.
    for(let k=data.length-1;k>=0;k--) {
      if(data[k]>=65535)return new Uint32BufferAttribute(data,1)
    }
    return new Uint16BufferAttribute(data,1)
  }
}
const walls = (vertices:number) => ({
  p:new Samples(vertices*3), c:new WallColors(vertices*3),
  uv:new WallUV(vertices*2), i:new WallIndices(vertices*2)
})
const parts = (vertices:number,uvSize=2) => ({
  p:new Samples(vertices*3), c:new Samples(vertices*3),
  uv:new Samples(vertices*uvSize), i:[] as number[]
})
const v = new Vector3(), a = new Vector3(), b = new Vector3(), n = new Vector3()
const c = new Color(), rot = new Matrix4(), euler = new Euler(0,0,0,'YXZ')
const white = new Color(1, 1, 1)
const textureSpan = 32

// Left sash, right sash, attic, then door. Keep every corner of a halo
// and its spill on the same clock, including where it crosses the eave.
const homeRoom=(x:number,y:number)=>y>7.69?2:y<6?3:x>14.35?1:0
const roomClock=`
  float roomTime(float room) {
    return room<.5?0.:room<1.5?.55:room<2.5?1.36:2.12;
  }
`

function haloMap() {
  const size=64, data=new Uint8Array(size*size)
  for(let i=0;i<size*size;i++) {
    const u=(i%size+.5)*2/size-1, v=(Math.floor(i/size)+.5)*2/size-1
    data[i]=255*(1-Math.min(1,Math.hypot(u,v)))**1.83
  }
  const tex=new DataTexture(data,size,size,RedFormat)
  tex.magFilter=LinearFilter
  tex.minFilter=LinearMipmapLinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}

/** Share one linear-data atlas between the distant village and the near
 * mainland. A neutral texel preserves the base colours until the texture arrives. */
let tile = typeof document === 'undefined' ? undefined : saltwork()
function saltwork() {
  const fallback=new DataTexture(new Uint8Array([174,124,137,255]),1,1)
  fallback.repeat.set(textureSpan,textureSpan)
  fallback.needsUpdate=true
  const surfaces=new Set<MeshStandardMaterial|MeshLambertMaterial>()
  const tex=typeof document==='undefined' ? null :
    new TextureLoader().load(import.meta.env.BASE_URL+'village/saltwork.webp',loaded=>{
      for (const surface of surfaces) surface.map=loaded
    })
  if(tex) {
    tex.repeat.copy(fallback.repeat)
    tex.magFilter=LinearFilter
    tex.minFilter=LinearMipmapLinearFilter
    tex.wrapS=tex.wrapT=RepeatWrapping
    tex.anisotropy=4
  }
  return {get map(){return tex?.image?tex:fallback},surfaces,dispose:()=>{
    tex?.dispose()
    fallback.dispose()
  }}
}

const surfaceID:Record<Surface,number>={stone:0,lime:1,roof:2,joinery:3,schist:4}

// Distinct treatments share the same grain so the chips and tool marks
// remain in scale. Surface depth is in metres, not a screen-space contrast.
const weather = `
  vec2 p=vMapUv;
  vec3 joint=texture2D(map,p).rgb;
  // Offset the direction of the small crystalline facets from the
  // dressed courses so their edges do not all follow the joints.
  vec2 cut=surfaceID<.5?mat2(.8,.6,-.6,.8)*p:p;
  float grit=texture2D(map,cut*2.94+vec2(.27,.52)).b;
  float deep=texture2D(map,p*.56+vec2(.64,.23)).b;
  float streak=texture2D(map,p*vec2(2.48,.196)).b;
  float dust=joint.b-.531, fine=grit-.529, broad=deep-.53;
  float salt=smoothstep(.64,.86,grit+.14*dust+.15*broad);
  float age=smoothstep(.25,.43,deep-.21*dust);
  float crust=smoothstep(.55,.78,deep+.46*dust+.28*fine);
  float pock=1.-smoothstep(.18,.34,grit+.18*dust);
  float wearHeight=.012*dust+.005*fine;
  vec3 stain=vec3(1.);
  if (surfaceID<.5) {
    float edge=1.-smoothstep(.255,.52,joint.r);
    float face=joint.g-.47;
    // Some courses have lime repointing, other joints are open and damp.
    vec3 dressed=vec3(.87,.86,.89)+face*vec3(.78,.53,.33);
    vec3 pointing=mix(vec3(.18,.16,.15),vec3(.68,.65,.59),smoothstep(.36,.77,deep));
    stain=mix(dressed,pointing,edge*upright);
    stain+=vec3(.16,.16,.17)*(joint.r-.48);
    stain+=vec3(1.05*dust+.69*fine+.55*broad+.24*(streak-.54)-pock*.32);
    wearHeight=jointRelief*joint.r+.004*face;
  } else if(surfaceID<1.5) {
    // Coarse render erodes around pits and longer rusty runnels.
    float seep=smoothstep(.54,.77,streak+.19*fine+.16*broad);
    float missing=(1.-age)*smoothstep(.26,.47,.9-grit);
    stain=vec3(.89+1.36*dust+1.05*fine+.61*broad-.43*pock);
    stain-=seep*vec3(.196,.278,.329)*upright;
    stain=mix(stain,vec3(.33,.28,.25)*(.51+joint.r),.52*missing);
    wearHeight+=.009*dust+.004*fine-.012*missing-.012*pock;
  #ifdef HEADLAND_ROOF
  } else if(surfaceID<2.5) {
    vec2 tap=p*vec2(14.,18.);
    vec2 footprint=fwidth(tap);
    tap.x+=.5*mod(floor(tap.y),2.);
    vec2 tile=fract(tap);
    // The pitched surfaces have a physical lap and, on high, separate
    // slates. Keep the shader joints on the distant simple planes only.
    // A step in the relief would catch a false white light one pixel wide.
    float lap=p.x>20.?0.:1.-smoothstep(.025,.096,tile.y+.054*fine);
    float cleft=(p.x>20.&&p.x<25.)?0.:
      (1.-smoothstep(.006,.051,tile.x+.025*fine))*(1.-smoothstep(.15,.7,footprint.x));
    float lichen=smoothstep(.659,.812,deep+.31*dust+.29*fine)*salt;
    stain=vec3(.864+.9*dust+.47*fine+.77*broad-.31*lap-.18*cleft);
    stain=mix(stain,vec3(1.52,1.17,.55),lichen);
    if(p.x>25.) {
      // Recover subtle iron staining per tile where several share a face.
      // Fade toward the average before a distant slate spans one pixel.
      vec2 key=fract(floor(tap)*vec2(.7123,.6351));
      float iron=fract((key.x+6.461)*(key.y+4.214))-.5;
      float resolveTile=1.-smoothstep(.068,.445,max(footprint.x,footprint.y));
      stain+=vec3(.49,.381,.32)*iron*resolveTile;
    }
    wearHeight=.0027*dust+.0006*fine+.001*broad;
  #endif
  } else if(surfaceID<3.5) {
    float timber=texture2D(map,vec2(p.x*3.31+.019*broad,p.y*.451)).b;
    float ring=sin(298.*p.x+17.*timber+7.*streak+5.*dust);
    stain=vec3(.873+1.02*(timber-.53)+.51*dust+.4*fine+.092*ring);
    stain+=salt*.14;
    wearHeight=.007*(timber-.53)+.001*ring+.0034*dust;
    if(p.x>31.1){
      // The mesh already turns with the three bundles. Add that angle
      // back when following the counter-twist of the finer yarns.
      float turns=p.y/.18, around=(p.x-31.125)/.75;
      vec3 fibre=hemp(vec2(turns,around+turns-.166667),deep);
      float abrasion=smoothstep(.025,.241,.64*dust+.52*fine+.75*broad);
      stain=fibre.x*vec3(1.+.93*dust+.54*fine-.36*pock);
      stain=mix(stain,vec3(1.3,1.42,1.51),.41*abrasion);
      wearHeight=.00193*fibre.y+.00065*fine;
    }else if(p.x>30.5)wearHeight*=.052;
  } else {
    float vein=smoothstep(.72,.844,joint.b+.28*broad+.09*fine);
    stain=vec3(.856+1.24*dust+.91*fine+.61*broad+.24*vein-.35*pock);
    wearHeight+=.008*fine+.026*dust;
  }
  wearHeight*=mix(.42,.71,upright);
  float contrast=surfaceID<1.5?mix(.51,.681,upright):surfaceID>3.5?.72:.79;
  stain=mix(vec3(.907),stain,contrast);
  if(surfaceID<1.5 || surfaceID>3.5) {
    float lichen=crust*smoothstep(.62,.755,grit+.25*broad);
    stain+=salt*vec3(.125,.129,.122);
    stain=mix(stain,vec3(.655,.623,.293),.62*lichen);
    float leaching=runoff*clamp(1.+3.9*(streak-.51)+fine,0.,1.6);
    stain*=1.-vec3(.31,.40,.49)*leaching;
  }
  diffuseColor.rgb*=clamp(stain,vec3(.071),vec3(1.58));
`
const grainNormal=`
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 sx=cross(dy,normal),sy=cross(normal,dx);
  float determinant=dot(dx,sx);
  vec2 dh=vec2(dFdx(wearHeight),dFdy(wearHeight));
  if(surfaceID<.5) {
    // The crown, mortar and pitting resolve at different distances.
    // Differentiate the raw heights first, then filter each slope as
    // the footprint reaches one source texel.
    vec2 dxStone=dFdx(p)*512., dyStone=dFdy(p)*512.;
    float footprint=max(dot(dxStone,dxStone),dot(dyStone,dyStone));
    vec2 dustSlope=vec2(dFdx(dust),dFdy(dust));
    vec2 fineSlope=vec2(dFdx(fine),dFdy(fine));
    dh+=mix(.42,.71,upright)*(
        .0086*dustSlope*(1.-smoothstep(.20,1.32,footprint))+
        .0031*fineSlope*(1.-smoothstep(.20,1.32,8.64*footprint)));
  }
  vec3 perturb=dh.x*sx+dh.y*sy;
  normal=normalize(max(.0000001,abs(determinant))*normal-sign(determinant)*perturb);
`
function glassColors(values:Float64Array) {
  const words=new Uint16Array(values.length)
  for(let j=0;j<values.length;j++) words[j]=Math.round(Math.max(0,Math.min(1,values[j]))*65535)
  return words
}
function coordinates(values:Float64Array) {
  const coords=new Int16Array(values.length)
  for(let j=0;j<values.length;j++) coords[j]=coordinate(values[j])
  return coords
}
function packNormals(normals:Float32Array) {
  const packed=new Int8Array(normals.length)
  for(let j=0;j<normals.length;j++) packed[j]=Math.round(normals[j]*127)
  return packed
}

export class Batch {
  // The offline sky bake sees the concealed sides of otherwise open solids.
  skyBlockers = false
  rooms?: import('./roomMapping').RoomMapping
  private chunks: Record<Surface,ReturnType<typeof walls>> & Record<Exclude<Channel,Surface>,ReturnType<typeof parts>>
  private lamps: {x:number,y:number,z:number,r2:number,power:number,home:boolean,room:number,
    opening?:ReturnType<typeof aperture>}[] = []
  private runoff = { stone: new Map<number,number>(), lime: new Map<number,number>() }
  private metal: [number,number,Vector3|undefined][] = []
  private turned: [number,number,boolean][] = []
  private cordEdges:number[]=[]
  private burners = new Map<number,[number,number,number,number]>()
  private windows:Partial<Record<'shop'|'loft',{range:number[],halo:number,lamp:number}>>={}
  // The counter, bottles and curtain sit in front of the projected wall.
  // Their stock is contiguous in the same opaque draw, right up to the glass.
  shopWindow(name:'shop'|'loft',first:number) {
    this.windows[name]={range:[first,this.cursor('lit')],halo:this.cursor('halo'),lamp:this.lamps.length}
  }
  private hall?:number[]
  private frame = new Matrix4()
  private plane = new Matrix3()
  private stack: Matrix4[] = []
  answeringSash?: Matrix4
  markSash() { this.answeringSash=this.frame.clone() }
  cursor(key:Channel) { return this.chunks[key].p.length/3 }
  localFrame() { return this.frame.clone() }

  // All six openings share the same draw as the hall. Tag vertices
  // by opening, even where the rear wall spans another storey.
  room(id:number,build:()=>void) {
    const bands=this.chunks.home.uv,first=bands.length
    build()
    bands.array.fill(id,first,bands.length)
  }

  // Append the room's indices last. The closed view can stop before
  // the interior without reordering any vertices or moving the hinge.
  behindDoor(build:()=>void) {
    const indices=this.chunks.home.i, first=indices.length
    build()
    this.hall=indices.splice(first)
  }

  constructor(readonly low = false, stoneVertices=low?52_000:98_000) {
    // Size the first growth for the village. The smaller mainland batch
    // shares the same stone writer but supplies its own estimate.
    this.chunks = {
      stone:walls(stoneVertices), roof:walls(low?12000:52000), lit:parts(low?8000:23000),
      // Six furnished rooms and the hall store just one light band per vertex.
      home:parts(low?5000:8000,1), halo:parts(512), reply:parts(1024),
      schist:walls(low?16500:27000), pane:parts(1280),
      lime:walls(low?64000:160000), joinery:walls(low?152000:360000)
    }
  }

  get count() {
    return Object.values(this.chunks).reduce((n,part)=>n+part.i.length/3,0)
  }

  /** The third lamp channel marks metal. For lanterns, keep the burner in
   * the same frame as the iron, including on the cart and market tables. */
  markMetal(build:()=>void,burner?:Point) {
    const p = this.chunks.joinery.p
    const from = p.length / 3
    build()
    if(p.length / 3 > from)this.metal.push([from,p.length / 3,
      burner&&new Vector3(...burner).applyMatrix4(this.frame)])
  }

  /** Smooth only around the last ring of consecutive joinery panels. Keep
   * the sharp breaks between flanges, folded seams and separate rings. */
  smoothMetalRing(sides:number,continuous=false) {
    this.turned.push([this.chunks.joinery.p.length-12*sides,sides,continuous])
  }

  spill(x:number,y:number,z:number,radius:number,strength:number,home=false,sash?:Sash) {
    v.set(x,y,z).applyMatrix4(this.frame)
    const axis=this.frame.elements
    this.lamps.push({x:v.x,y:v.y,z:v.z,r2:radius*radius,power:strength,home,room:home?homeRoom(axis[12],axis[13]):0,
      opening:sash?aperture(this.frame,x,y,sash):undefined})
  }

  /** A four-corner gradient bakes varying irradiance into real room geometry. */
  panel(p:Point,q:Point,r:Point,s:Point,color:Tint,tint:number[],mat:Mat='lit') {
    this.face([p,q,r,s],color,mat,undefined,tint)
  }

  /** Share the corners of the continuous light behind a sash. Keep the
   * panel diagonals and draw order, including the final shutter range. */
  roomGrid(nx:number,ny:number,x:number,y:number,z:number,w:number,h:number,
           color:Tint,mat:'lit'|'home',gain:(u:number,v:number)=>number) {
    this.roomPanels(nx,ny,color,mat,(i,j,p)=>{
      const u=i/nx-.5,t=j/ny-.5
      p.set(x+u*w,y+t*h,z)
      return gain(u,t)
    })
  }

  /** A continuous sheet shares position and irradiance at each corner.
   * Keep separate sheets at colour breaks and along hard light seams. */
  roomPanels(nx:number,ny:number,color:Tint,mat:'lit'|'home',
             sample:(i:number,j:number,point:Vector3)=>number) {
    const {p,c:colors,uv,i:indices}=this.chunks[mat]
    const base=p.length/3,stride=ny+1
    const room=homeRoom(this.frame.elements[12],this.frame.elements[13])
    c.set(color)
    for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
      const light=sample(i,j,v)
      v.applyMatrix4(this.frame)
      p.push(v.x,v.y,v.z)
      colors.push(c.r*light,c.g*light,c.b*light)
      if(mat==='home')uv.push(room)
      if(i<nx && j<ny){
        const a=base+i*stride+j
        indices.push(a,a+stride,a+stride+1,a,a+stride+1,a+1)
      }
    }
  }

  /** Coordinates follow a sloped course, even on the gables. Across the
   * outer repeats of the atlas the roof already has real stepped edges.
   * On low, several adjacent tiles share one plane with separate joints. */
  course(p:Point,q:Point,r:Point,s:Point,color:Tint,left:number,right:number,
         top:number,foot:number,gains?:number[]) {
    const {p:positions,c:colors,uv,i}=this.chunks.roof, first=positions.length/3
    const offset=this.low?26:22
    const x=offset+left/14, u=offset+right/14, y=top/18, t=foot/18
    c.set(color)
    for(let k=0;k<4;k++){
      v.fromArray(k===0?p:k===1?q:k===2?r:s).applyMatrix4(this.frame)
      positions.push(v.x,v.y,v.z)
      // Apply the same height shade as face() before the panel gain.
      const shadow=Math.min(1,Math.max(.32,.52+v.y*.17)), gain=gains?gains[k]:1
      colors.push(c.r*shadow*gain,c.g*shadow*gain,c.b*shadow*gain)
      uv.push(k<2?x:u,k===1||k===2?t:y)
    }
    i.push(first,first+1,first+2)
    i.push(first,first+2,first+3)
  }

  push(x:number,y:number,z:number,yaw:number){
    this.stack.push(this.frame)
    this.frame = this.frame.clone().multiply(new Matrix4().makeRotationY(yaw).setPosition(x,y,z))
    this.plane.getNormalMatrix(this.frame)
  }
  scale(x:number,y:number,z:number) {
    this.frame.multiply(new Matrix4().makeScale(x,y,z))
    this.plane.getNormalMatrix(this.frame)
  }
  pop() {
    const prev = this.stack.pop()
    if (!prev) throw new Error('Unbalanced village transform')
    this.frame = prev
    this.plane.getNormalMatrix(this.frame)
  }

  private face(points: Point[], color: Tint, key: Channel, model?:Matrix4, tint?:number[]) {
    const chunk = this.chunks[key], idx = chunk.p.length/3
    const halo = key === 'halo' || key === 'reply'
    n.crossVectors(a.fromArray(points[1]).sub(v.fromArray(points[0])),
      b.fromArray(points[2]).sub(v)).normalize()
    if (model) n.transformDirection(model)
    n.applyNormalMatrix(this.plane)
    // For closed parts, discard only planes facing away from both the
    // starting orbit and the end of the dolly. The convex hull of these
    // two spheres includes the crossing rails and their mirrored poses.
    if(model) {
      v.fromArray(points[0]).applyMatrix4(model).applyMatrix4(this.frame)
      const distance=n.dot(v)
      if(distance-n.z*10>28 && distance-18*n.x+56*n.z>22) return
      // The outer orbit and the return dolly leave two corners of those
      // spheres unseen. On vertical faces test the plan of the camera
      // rails as well. The tide mirrors keep exactly the same X and Z.
      if(n.z<0 && v.z< -65 && v.y>2.2 && Math.abs(n.y)<.00001){
        const d=distance-.01
        if(d+65*n.z>(n.x<0?12:35)*n.x && d+52*n.z>(n.x<0?1:42)*n.x && d+34*n.z>-14*n.x){
          let dry=true
          for(const q of points)if(v.fromArray(q).applyMatrix4(model).applyMatrix4(this.frame).y<2.2)dry=false
          if(dry)return
        }
      }
    }
    const top = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z))
    const side = Math.abs(n.x) > Math.abs(n.z)
    const shade = key === 'stone' || key === 'roof' || key==='schist'||key==='lime'||key==='joinery'
    const uvScale = key === 'roof' ? .27 : key==='schist'?.16:key==='stone'?.268:.24
    c.set(color)
    for (let i=0; i<points.length; ++i) {
      v.fromArray(points[i])
      if (model) v.applyMatrix4(model)
      v.applyMatrix4(this.frame)
      chunk.p.push(v.x,v.y,v.z)
      if(key==='home')chunk.uv.push(homeRoom(this.frame.elements[12],this.frame.elements[13]))
      else if(halo||key==='pane') chunk.uv.push(+(i===1||i===2),+(i>=2))
      // The untextured interior pass has neither an atlas nor a room code.
      else if(shade)chunk.uv.push((side&&!top?v.z:v.x)*uvScale,(top?v.z:v.y)*uvScale)
      // Panel gain is the final operation in linear light, before encoding.
      const gain = tint ? tint[i] : 1
      if(shade) {
        const shadow = Math.min(1, Math.max(.32, .52 + v.y*.17))
        if(key==='stone'||key==='lime') {
          const grey = (c.r+c.g+c.b)/3
          chunk.c.push((c.r*.68+grey*.32)*shadow*.72*gain,
            (c.g*.68+grey*.32)*shadow*.79*gain,(c.b*.68+grey*.32)*shadow*.92*gain)
        } else chunk.c.push(c.r*shadow*gain,c.g*shadow*gain,c.b*shadow*gain)
      } else chunk.c.push(c.r*gain,c.g*gain,c.b*gain)
    }
    chunk.i.push(idx,idx+1,idx+2)
    for(let k=3;k<points.length;k++) chunk.i.push(idx,idx+k-1,idx+k)
  }
  /** Build a fitted slab from three contours and a centre point. Sharing
   * the contour vertices softens highlights through the rolled shoulder.
   * The minerals turn with each slab without affecting world-space lamps. */
  flag(profile:Point[],gain:number[],color:Color,angle=0) {
    const {p,c,uv,i}=this.chunks.lime
    const joint=profile.length===4,start=p.length/3,n=joint?0:(profile.length-1)/3,centre=start+3*n
    const grey=(color.r+color.g+color.b)/3
    const r=(color.r*.68+grey*.32)*.72,g=(color.g*.68+grey*.32)*.79,b=(color.b*.68+grey*.32)*.92
    const s=.24*Math.sin(angle),t=.24*Math.cos(angle)
    const [x,,z]=profile[3*n]
    // Whole repeats identify the pointing and the granite in the
    // existing UV channel. Neither shares its grit with the next slab.
    const u=.24*x+Math.cos(angle*1.29),w=.24*z+(joint?24:32)+Math.sin(angle*.73)
    for(let k=0;k<profile.length;k++){
      v.fromArray(profile[k]).applyMatrix4(this.frame)
      p.push(v.x,v.y,v.z)
      const light=gain[k]*Math.min(1,Math.max(.32,.52+v.y*.17))
      c.push(r*light,g*light,b*light)
      uv.push(u+t*(v.x-x)-s*(v.z-z),w+t*(v.z-z)+s*(v.x-x))
    }
    if(joint){
      i.push(start,start+1,start+2)
      i.push(start,start+2,start+3)
    }
    for(let k=0;k<n;k++){
      const j=start+k,m=start+(k+1)%n
      i.push(j,m,m+n)
      i.push(j,m+n,j+n)
      i.push(j+n,m+n,m+2*n)
      i.push(j+n,m+2*n,j+2*n)
      i.push(j+2*n,m+2*n,centre)
    }
  }

  /** Join matching sections of a turned fitting or a length of rope.
   * Set previous to -1 at the start, then carry the index along the curve.
   * Shared vertices keep the normals continuous along and around the piece. */
  ring(section:Point[],previous:number,color:Tint,gain:number[],length=0,radius=0,turns?:number) {
    const {p,c:colors,uv,i}=this.chunks.joinery
    const first=p.length/3, size=section.length
    c.set(color)
    // Duplicate the UV cut on the three full-size cables. Their normals
    // still meet, and no triangle interpolates across the entire wrap.
    const cut=turns!==undefined
    if(cut)this.cordEdges.push(first*3,(first+size)*3)
    for(let j=0;j<size+(cut?1:0);j++){
      const source=j===size?0:j
      v.fromArray(section[source]).applyMatrix4(this.frame)
      p.push(v.x,v.y,v.z)
      const shade=gain[source]*Math.min(1,Math.max(.32,.52+v.y*.17))
      colors.push(c.r*shade,c.g*shade,c.b*shade)
      // Grain on rope follows the turn. Fittings use an oblique projection.
      if(cut)uv.push(31.125+.75*j/size,.18*turns)
      else if(radius>0)uv.push(31+.879*radius*Math.cos(2*Math.PI*j/size),.682*length)
      else uv.push(.24*(v.x+.41*v.z),.24*(v.y-.6*v.z))
      if(previous>=0&&j<size){
        const h=cut?j+1:(j+1)%size
        i.push(previous+j,previous+h,first+h)
        i.push(previous+j,first+h,first+j)
      }
    }
    return first
  }

  tri(p:Point,q:Point,r:Point,color:Tint,mat:Mat='stone') {
    this.face([p,q,r],color,mat)
  }
  quad(p:Point,q:Point,r:Point,s:Point,color:Tint,mat:Mat='stone') {
    this.face([p,q,r,s],color,mat)
  }
  /** Subdivide only the faces nearest the harbor. Bake the occlusion from the
   * eave, window recesses and lower course into those vertices in linear light. */
  facade(w:number,h:number,d:number,color:Tint,mat:'stone'|'lime'='stone',seed=0,gable=false,open=false) {
    const edge = d*.5+.014
    const spacing = this.low?.425:seed?.22:.30
    const rows=Math.ceil(h/spacing), cols=Math.ceil(w/spacing)
    const shade=(x:number,y:number) => (1-.56*Math.exp(-Math.max(0,w*.5-Math.abs(x))*4.1))
      *(1-.77*Math.exp(-Math.max(0,h-y)*4.3)-.58*Math.exp(-y*3.25))
    // Trace small rust runs below the edges of the dripstones and the
    // drainpipe. Fine variation comes from the shared material atlas.
    const drain=(seed%2===0?-1:1)*(w*.5-.117)
    const stain=(x:number,y:number)=>{
      const band=(u:number,sill:number) => {
        const dy=sill-y
        if(dy<-.08||dy>1.4)return 0
        const du=Math.abs(Math.abs(x-u)-.335)
        return Math.exp(-Math.abs(dy)*1.67-du*7.6)*(.8+.2*Math.sin(seed+u*8+5*x))
      }
      const pipe=gable?0:Math.exp(-Math.abs(x-drain)*7.3)*.74
      let damp=pipe+.52*Math.exp(-Math.max(0,y-.43)*4.6)
      if(gable){
        damp+=band(0,.704)+band(0,h-.2)
        if(h>3.6)damp+=band(0,h-1.55)
      } else {
        const u=w*(w<3.3?.34:.305)
        damp+=band(-u,.67)+band(u,.67)
        if(h>3.38)damp+=band(-u,h-1.45)+band(u,h-1.45)
      }
      return Math.min(1,damp)
    }
    const panel=(x0:number,x1:number,y0:number,y1:number)=>{
      const vertex=this.chunks[mat].p.length/3
      this.panel([x0,y0,edge],[x1,y0,edge],[x1,y1,edge],[x0,y1,edge],color,
        [shade(x0,y0),shade(x1,y0),shade(x1,y1),shade(x0,y1)],mat)
      if(seed) {
        const marks=this.runoff[mat]
        marks.set(vertex,stain(x0,y0)); marks.set(vertex+1,stain(x1,y0))
        marks.set(vertex+2,stain(x1,y1)); marks.set(vertex+3,stain(x0,y1))
      }
    }
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++) {
      const x0=w*(i/cols-.5), x1=w*((i+1)/cols-.5), y0=h*j/rows, y1=h*(j+1)/rows
      if(y1<.32)continue
      // The opening clips even those panels which straddle a jamb.
      // Fixed doors keep the existing coarse exclusion behind the frame.
      if(open)aroundDoor(x0,x1,y0,y1,panel)
      else if(gable||x0<=-.425||x1>=.425||y0<=.17||y1>=1.968){
        if(!gable&&(seed===3||seed===13))cutShop(seed,x0,x1,y0,y1,panel)
        else panel(x0,x1,y0,y1)
      }
    }
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,color:Tint,rx=0,ry=0,rz=0,mat:Mat='stone',caps:0|1|2=2,front=true,omit=0) {
    const m = rot.makeRotationFromEuler(euler.set(rx,ry,rz)).setPosition(x,y,z)
    w*=.5; h*=.5; d*=.5
    const p: Point[] = [[-w,-h,d],[w,-h,d],[w,h,d],[-w,h,d],[-w,-h,-d],[w,-h,-d],[w,h,-d],[-w,h,-d]]
    // Omit bits follow local +Z, -Z, +X, -X, +Y, -Y. Caps come last.
    const faces=[[0,1,2,3],[5,4,7,6],[1,5,6,2],[4,0,3,7],[3,2,6,7],[4,5,1,0]]
    for(let side=front?0:1;side<4+caps;side++){
      if((omit & (1<<side)) && !this.skyBlockers)continue
      const [i,j,k,l]=faces[side]
      this.face([p[i],p[j],p[k],p[l]],color,mat,m)
    }
  }
  cyl(x:number,y:number,z:number,rt:number,rb:number,h:number,color:Tint,segments=8,rx=0,ry=0,rz=0,mat:Mat='stone') {
    const m = rot.makeRotationFromEuler(euler.set(rx,ry,rz)).setPosition(x,y,z)
    if(this.low && Math.max(rt,rb)<.2) segments=Math.min(segments,5)
    // Share each small joinery cap's rim, independently of the sides.
    // Keep the 12-sided burner centres where the cap meets the flame.
    const rim=mat==='joinery' && Math.max(rt,rb)<.07 && segments<=10 &&
      v.set(x,y,z).applyMatrix4(this.frame).z< -32
    const top:Point[]=[],bottom:Point[]=[]
    h*=.5
    const at = (i:number,r:number,y:number):Point => [Math.sin(i*Math.PI*2/segments)*r,y,Math.cos(i*Math.PI*2/segments)*r]
    for(let i=0;i<segments;i++) {
      const l=at(i,rb,-h),r=at(i+1,rb,-h),u=at(i+1,rt,h),t=at(i,rt,h)
      this.face(rt === 0 ? [l,r,t] : rb===0 ? [l,u,t] : [l,r,u,t],color,mat,m)
      if(rim){
        top.push(t)
        bottom.push(l)
        continue
      }
      if(rt!==0) this.face([t,u,[0,h,0]],color,mat,m)
      if(rb!==0) this.face([r,l,[0,-h,0]],color,mat,m)
    }
    if(rim && rt!==0)this.face(top,color,mat,m)
    if(rim && rb!==0)this.face(bottom.reverse(),color,mat,m)
  }
  glow(x:number,y:number,z:number,size:number,color:Tint,home=false,aperture=0) {
    const r = size*.5
    if(aperture>0 && !home) {
      const center = v.set(x,y,z-aperture).applyMatrix4(this.frame)
      const lens = a.set(x,y,z).applyMatrix4(this.frame)
      this.burners.set(this.chunks.halo.p.length/3,[center.x,center.y,center.z,lens.distanceTo(center)])
    }
    this.face([[x-r,y-r,z],[x+r,y-r,z],[x+r,y+r,z],[x-r,y+r,z]],color,home?'reply':'halo')
    if(home) {
      const t=this.frame.elements
      const {uv}=this.chunks.reply, offset=2*homeRoom(t[12],t[13])
      for(let i=uv.length-8;i<uv.length;i+=2)uv.array[i]+=offset
    }
  }

  /** The oil lamps sit in fixed recesses. Store their warm irradiance and
   * that of the keeper's home in separate channels, so its light can turn
   * on without touching the geometry or changing the moving lunar key. */
  private bakeLamps(shopSpill:((amount:number)=>void)[],loftSpill:((amount:number)=>void)[]) {
    const {shop,loft}=this.windows
    const lower=shop && this.lamps[shop.lamp],upper=loft && this.lamps[loft.lamp]
    // One-metre cells separate adjacent floors as well as neighbours.
    // Wrap distant cells into a common bucket and check the true radius
    // per vertex. Prepending in reverse preserves source order at ties.
    type Lamp=(typeof this.lamps)[number]
    type Entry={lamp:Lamp,next?:Entry}
    const bins:(Entry|undefined)[]=new Array(65536)
    const key=(x:number,y:number,z:number)=>(x&63)|((z&63)<<6)|((y&15)<<12)
    for(let i=this.lamps.length-1;i>=0;i--) {
      const lamp=this.lamps[i],a=lamp.opening
      const r=Math.sqrt(lamp.r2)
      const from=Math.floor(lamp.y-r), to=Math.floor(lamp.y+r)
      for(let x=Math.floor(lamp.x-r);x<=Math.floor(lamp.x+r);x++)
        for(let z=Math.floor(lamp.z-r);z<=Math.floor(lamp.z+r);z++) {
          // Ignore a whole cell if its nearest point is out of range
          // or its seaward corner is behind the back of the recess.
          const dx=x+.5-lamp.x,dz=z+.5-lamp.z
          if(a && dx*a.nx+dz*a.nz+.5*(Math.abs(a.nx)+Math.abs(a.nz))< -revealDepth-1e-8)continue
          const rx=Math.max(0,Math.abs(dx)-.5),rz=Math.max(0,Math.abs(dz)-.5)
          const base=rx*rx+rz*rz
          if(base>lamp.r2+1e-10)continue
          for(let y=from;y<=to;y++){
            const ry=Math.max(0,Math.abs(y+.5-lamp.y)-.5)
            if(base+ry*ry>lamp.r2+1e-10)continue
            const id=key(x,y,z),next=bins[id]
            if(next?.lamp!==lamp)bins[id]={lamp,next}
          }
        }
    }
    return (p:Float64Array,normals:ArrayLike<number>) => {
      const packed = new Uint8Array(p.length)
      if(!this.lamps.length)return new BufferAttribute(packed,3,true)
      const shopBytes:number[]=[],loftBytes:number[]=[]
      for(let j=0;j<p.length;j+=3) {
        const x=p[j], y=p[j+1], z=p[j+2]
        const lights=bins[key(Math.floor(x),Math.floor(y),Math.floor(z))]
        if(!lights) continue
        let constant=0, reply=0, dominant=0, origin=0, local=0, upstairs=false
        for(let entry:Entry|undefined=lights;entry;entry=entry.next) {
          const l=entry.lamp
          const u=l.x-x,v=l.y-y,w=l.z-z
          const d2=u*u+v*v+w*w
          if(d2>=l.r2) continue
          const falloff=1-d2/l.r2
          let spread
          if(l.opening) {
            spread=sashFlux(l.opening,u,v,w,normals[j],normals[j+1],normals[j+2],d2)
          } else {
            const incidence=Math.abs(u*normals[j]+v*normals[j+1]+w*normals[j+2])/Math.sqrt(d2+.045)
            spread=(.46+.54*incidence)/(1+1.27*d2)
          }
          const light=l.power*spread*falloff*falloff
          if(l.home){
            reply+=light
            if(light>dominant){dominant=light;origin=l.room}
          } else {
            constant+=light
            if(l===lower || l===upper){local=light;upstairs=l===upper}
          }
        }
        // Uint8 conversion truncates the nonnegative energy after rounding.
        const power=constant*350
        if(power>=.5)packed[j]=Math.min(255,power+.5)
        // The two sashes are on opposite sides of the street. Remove
        // just the local wick, before rounding, retaining all its neighbours.
        if(local){
          const dusk=Math.min(255,Math.round((constant-local)*350))
          if(dusk!==packed[j])(upstairs?loftBytes:shopBytes).push(j,dusk,packed[j])
        }
        // Two bits identify the strongest of the four home light groups.
        // Six square-root bits keep the penumbra smooth in the same byte.
        if(!reply)continue
        const energy=Math.round(63*Math.sqrt(Math.min(1,reply*350/255)))
        if(energy)packed[j+1]=origin*64+energy
      }
      const attribute=new BufferAttribute(packed,3,true)
      // The first upload (including after restoration) sends the entire
      // attribute. Consume any pending dusk ranges it just covered.
      if(shopBytes.length || loftBytes.length)attribute.onUpload(attribute.clearUpdateRanges)
      if(shopBytes.length)shopSpill.push(bellSpill(attribute,shopBytes))
      if(loftBytes.length)loftSpill.push(bellSpill(attribute,loftBytes))
      return attribute
    }
  }

  finish() {
    if (this.stack.length) throw new Error('Unbalanced village transform')
    const group = new Group()
    group.name = 'Tern Head'
    const haze = this.chunks.halo.i.length || this.chunks.reply.i.length || this.answeringSash ? haloMap() : null
    const atlas=tile??=saltwork()
    const glow = (home=false) => new MeshBasicMaterial({
      transparent:true, vertexColors:true, depthWrite:false, opacity:home?0:.57,
      side:DoubleSide, blending:AdditiveBlending, map:haze, fog:false, forceSinglePass:true
    })
    const glass = (strength:number) => new MeshBasicMaterial({
      vertexColors:true, side:DoubleSide, color:white.clone().multiplyScalar(strength), fog:false
    })
    const reply={value:0}, wake={value:0}, welcome={value:-1}, landing={value:-1}, lantern={value:0}
    const shopLight={value:1},loftLight={value:1}
    const shopRange={value:[...this.windows.shop?.range??[0,0],...this.windows.loft?.range??[0,0]]}
    const doorOpen={value:new Vector3(0,.377,0)}
    const footlight={value:new Vector4(0,0,8,8)}
    const intoKitchen={value:this.answeringSash?.clone().invert()??new Matrix4()}
    const shopSpill:((amount:number)=>void)[]=[],loftSpill:((amount:number)=>void)[]=[]
    const bake=this.bakeLamps(shopSpill,loftSpill)
    let lastShop=1,lastLoft=1
    // Material callbacks live as long as the level. Capture the tier
    // alone so the large scratch arrays can be collected after packing.
    const low=this.low
    const wall = (kind:Surface) => {
      const id=surfaceID[kind]
      const base={vertexColors:true,side:DoubleSide,map:atlas.map}
      const slate=kind==='roof'
      const surface=slate&&!low ?
        new MeshStandardMaterial({...base,roughness:.76,metalness:0}) :
        new MeshLambertMaterial(base)
      atlas.surfaces.add(surface)
      // On both tiers the roof already draws separately from the quay.
      // Keep the window glow there and the slate joints out of the walls.
      if(slate) {
        skipMoonShadow(surface)
        surface.customProgramCacheKey=()=>`headland-roof-${id}`
      }
      surface.onBeforeCompile=shader=>{
        shader.uniforms.homeLight=reply
        shader.uniforms.answerTime=wake
        if(!slate) {
          shader.uniforms.surfaceID={value:id}
          shader.uniforms.intoKitchen=intoKitchen
          shader.uniforms.welcomeTime=welcome
          shader.uniforms.kitchenLantern=lantern
          shader.uniforms.doorOpen=doorOpen
          shader.uniforms.footlight=footlight
        }
        const selector=slate ? `#define HEADLAND_ROOF\nconst float surfaceID=${id}.0;\n` : 'uniform float surfaceID;\n'
        const lights=slate ? 'uniform float homeLight;\n' :
          'uniform float homeLight,surfaceID,welcomeTime,kitchenLantern;uniform mat4 intoKitchen; uniform vec3 doorOpen; uniform vec4 footlight;\n'
        shader.vertexShader=roomClock+'uniform float answerTime; attribute vec3 harborLamps; varying vec2 lampEnergy; varying float upright,runoff;\n'+
          shader.vertexShader.replace('#include <color_vertex>',`
            #include <color_vertex>
            vColor.rgb*=vColor.rgb;
          `).replace('#include <begin_vertex>',`
            #include <begin_vertex>
            // Carry lost subpixel highlights into the stone at long range.
            float bay=smoothstep(21.,67.,cameraPosition.z-position.z);
            float upper=smoothstep(72.,77.,-position.z)*smoothstep(3.25,4.1,position.y);
            float answer=0.;
            if(harborLamps.y>0.){
              float packedRoom=floor(harborLamps.y*255.+.5);
              float room=floor(packedRoom*(1./64.));
              float power=(packedRoom-64.*room)*(1./63.);
              float wait=roomTime(room);
              answer=power*power*smoothstep(wait,wait+.48,answerTime);
            }
            lampEnergy=vec2(harborLamps.x,answer)*(1.+1.47*bay*upper);
            upright=1.-smoothstep(.41,.85,abs(normal.y)); runoff=harborLamps.z;
            jointRelief=.026*upright;
            if(surfaceID<.5 && normal.x>.98){
              // Right end planes of the net shop and keeper's house, from
              // their plot yaw and scale. The same plane carries each wall
              // through its gable. Set the mortar closer to flush in shade.
              float net=abs(position.x-11.552-.0923*(position.z+79.86));
              float keeper=abs(position.x-16.863+.113*(position.z+80.68));
              if(min(net,keeper)<.01)jointRelief=.006;
            }
          `)
        shader.fragmentShader='varying vec2 lampEnergy; varying float upright,runoff; '+lights+laidHemp+
          shader.fragmentShader.replace('#include <map_fragment>',weather)
            .replace('#include <normal_fragment_maps>',grainNormal)
            .replace('#include <emissivemap_fragment>',`
            #include <emissivemap_fragment>
            ${slate?'':kitchenLight}
            float fixedLamp=lampEnergy.x, burnerFace=0.;
            if(surfaceID==3. && runoff>.5 && runoff<.95) {
              // Folded sheet metal shows both sides. Restore the signed
              // incidence on the visible face before adding the room light.
              burnerFace=clamp((255.*runoff-191.)*faceDirection/48.,0.,1.);
              fixedLamp*=.11+.89*burnerFace;
            }
            float localLamp=.729*(fixedLamp+homeLight*lampEnergy.y);
            totalEmissiveRadiance+=localLamp*vec3(1.,.306,.079)*(.22+1.85*diffuseColor.rgb);
          `)
        if(kind==='roof') {
          // A subpixel dormer spans many individual weathered facets. Spread
          // out a grazing highlight instead of letting one tile read white.
          shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',`
            #include <lights_fragment_end>
            float wetSlate=smoothstep(.235,.83,deep+.42*dust-.28*fine);
            reflectedLight.directSpecular*=.47+.53*wetSlate;
            reflectedLight.directSpecular/=1.+22.*reflectedLight.directSpecular;
          `)
        }
        const relief='varying float jointRelief;\n'
        shader.vertexShader=selector+relief+shader.vertexShader
        shader.fragmentShader=(slate?selector:'')+relief+shader.fragmentShader
      }
      return surface
    }
    const materials = {
      stone:wall('stone'), roof:wall('roof'), schist:wall('schist'), lit:glass(2.85),
      home:glass(.006), halo:glow(), reply:glow(true), lime:wall('lime'), joinery:wall('joinery'),
      pane:new MeshStandardMaterial({
        vertexColors:true,side:DoubleSide,transparent:true,opacity:.22,
        roughness:.19,metalness:.04,depthWrite:false,forceSinglePass:true
      })
    }
    glazing(materials.pane,reply,this.answeringSash)
    const watcher=sashActor()
    const entry=entryLights(intoKitchen.value,doorOpen.value,footlight.value)
    if(this.hall)materials.home.onBeforeRender=(_,scene)=>entry.update(scene)
    const clock={value:0}
    const halos=this.chunks.reply.i.length
    const closed=this.chunks.home.i.length
    if(this.hall)this.chunks.home.i.push(...this.hall)
    let replyUploaded=false
    let spill:BufferGeometry|undefined, hall:BufferGeometry|undefined
    if(this.answeringSash) kitchen(this.answeringSash,this.chunks.reply)
    // Warm lamps are nested inside each room. When the bell rings the
    // answering lamp reaches the left and right sashes in succession.
    for(const key of ['lit','home','reply','halo'] as const){
      const glass=materials[key]
      const answering=key==='home'||key==='reply'
      glass.customProgramCacheKey=()=>key==='reply'?'offing-welcome-1':answering?'offing-reply-1':low?'offing-low-2':'offing-1'
      glass.onBeforeCompile=shader=>{
        shader.uniforms.lightClock=clock
        shader.uniforms.answerTime=wake
        // Only the displayed rooms need headroom for additive light. Keep
        // full radiance in the sea mirrors and leave the kitchen spill alone.
        if(low&&!answering)shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',`
          if(moonDisplay) {
            #ifdef USE_MAP
              gl_FragColor.a/=1.+3.4*gl_FragColor.a;
            #else
              float excess=max(0.,gl_FragColor.r-.74);
              gl_FragColor.rgb/=1.+.23*excess;
            #endif
          }
          #include <tonemapping_fragment>
        `)
        const aperture=key==='home'?'attribute float homeBand;\n':''
        if(key==='home'){
          Object.assign(shader.uniforms,entry.uniforms,watcher)
          shader.uniforms.dormerArt=rooms?.atlas.map??{value:null}
          shader.uniforms.dormerReady=rooms?.atlas.active??{value:0}
          shader.uniforms.homeLight=reply
          shader.uniforms.roomArrival=welcome
          shader.uniforms.hallTimber={get value(){return atlas.map}}
          shader.fragmentShader=insideFragment+sashFragment+shader.fragmentShader.replace(
            '#include <color_fragment>','#include <color_fragment>\n'+insideColor)
          shader.uniforms.welcomeTime=landing
          shader.uniforms.intoKitchen=intoKitchen
          shader.vertexShader='varying vec4 passage; uniform vec4 entryLeaf; uniform mat4 intoKitchen; uniform float roomArrival;\n'+
            shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+wickVertex)
        }
        shader.vertexShader=aperture+roomClock+'uniform float lightClock,answerTime;\n'+
          shader.vertexShader.replace('#include <color_vertex>',`
            #include <color_vertex>
            // Folds and glazing bars merge in the distance. Restrict the
            // extra emission to firelit glass so dark panes stay dark.
            float bay=smoothstep(22.,62.,cameraPosition.z-position.z);
            float warmPane=smoothstep(.004,.048,vColor.r-vColor.b);
            vColor.rgb*=1.+bay*warmPane*vec3(1.12,.80,.55);
            #ifdef USE_MAP
              vColor.rgb*=mix(vec3(.92,.86,.81),vec3(3.45,1.23,.61),bay);
            #endif
            float phase=lightClock+.365*position.x+position.y+position.z;
            float lift=.037*sin(phase*2.77)+.021*sin(phase*5.2)+.025*sin(phase*.86);
            vColor.rgb*=vec3(1.+lift,1.+.84*lift,1.+.41*lift);
            ${answering?`
              ${key==='reply'?`
                float room=max(0.,floor(uv.x*.5));
                vMapUv.x-=2.*room;
                if(room==3.)vColor.rgb*=1.-.92*smoothstep(.05,.96,doorOpen.x);
              `:`
                float room=homeBand;
                ${insideVertex}
                ${sashVertex}
              `}
              float wait=roomTime(room);
              if(room<4.)vColor.rgb*=.002+.998*smoothstep(wait,wait+.48,answerTime);
            `:''}
          `)
        if(key==='halo'){
          shader.uniforms.shopLight=shopLight
          shader.uniforms.loftLight=loftLight
          // A free-standing glass lantern scatters light around the flame
          // even as we walk past it. Only the rings of haze turn toward the
          // viewer. The flame and the enclosing panes remain physical meshes.
          shader.vertexShader='attribute vec4 burner; uniform float shopLight,loftLight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            if(burner.w<0.)vColor.rgb*=burner.w< -1.5?loftLight:shopLight;
            if(burner.w>0.) {
              vec3 reach=position-burner.xyz;
              float size=sqrt(max(.001,2.*(dot(reach,reach)-burner.w*burner.w)));
              vec3 toEye=cameraPosition-burner.xyz;
              float distance2=max(.001,dot(toEye,toEye));
              vec3 ray=toEye*inversesqrt(distance2);
              vec3 normalOffset=vec3((uv-.5)*size,0.)*mat3(viewMatrix);
              // Light scattered inside the lantern sits behind the iron
              // frame. Only the weaker haze in the air crosses its edge.
              bool glass=size<.7;
              transformed=burner.xyz+normalOffset+ray*(glass?.008:burner.w+.062);
              // A soft silhouette from the lower tray or the hood hides
              // the flame when the lens is looking along the stem.
              float aperture=1.-.77*smoothstep(.48,.82,abs(ray.y));
              float sight=smoothstep(3.5,15.,sqrt(distance2));
              float nearby=glass?.535:.238;
              vColor.rgb*=mix(nearby,.78,sight)*aperture;
            }
          `)
        }
        if(key==='lit'){
          shader.uniforms.shopLight=shopLight
          shader.uniforms.loftLight=loftLight
          shader.uniforms.shopRange=shopRange
          const level='flat varying float shopShade;\n'
          shader.vertexShader=level+'uniform float shopLight,loftLight; uniform vec4 shopRange;\n'+
            shader.vertexShader.replace('#include <begin_vertex>',`
              #include <begin_vertex>
              float id=float(gl_VertexID);
              shopShade=id>=shopRange.x && id<shopRange.y ? 1.-shopLight :
                        id>=shopRange.z && id<shopRange.w ? 1.-loftLight : 0.;
            `)
          // Keep enough dusk light between the bottles for the silhouette
          // to survive the cool reflection on the glass. This follows the
          // painted wall when its map arrives, and works without the map.
          shader.fragmentShader=level+shader.fragmentShader.replace('#include <color_fragment>',`
            #include <color_fragment>
            if(shopShade>0.){
              float y=dot(diffuseColor.rgb,vec3(.213,.715,.072));
              vec3 bounce=diffuseColor.rgb*vec3(.395,1.68,7.98);
              float base=dot(bounce,vec3(.213,.715,.072));
              vec3 hue=mix(vec3(.6,.98,1.74),bounce/(.01+base),.32);
              vec3 cool=hue*(.0012+.055*y/(.27+y));
              diffuseColor.rgb=mix(diffuseColor.rgb,cool,shopShade);
            }
          `)
        }
        if(key==='reply'){
          // The new light shares the answering halos. Its UV pair carries
          // the negative arrival delay and local energy instead of a map.
          shader.uniforms.welcomeTime=welcome
          shader.uniforms.kitchenLantern=lantern
          shader.uniforms.doorOpen=doorOpen
          // Keep the selector flat. MSAA may sample a halo just outside
          // its UV range at the edge of a small or foreshortened window.
          const selector='flat varying float isSpill;\n'
          shader.vertexShader=selector+'uniform float welcomeTime,kitchenLantern; uniform vec3 doorOpen;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            isSpill=uv.x<0.?1.:0.;
            if(isSpill>.5){
              vColor.rgb=color.rgb;
              vMapUv.y=uv.y*smoothstep(-uv.x,.68-uv.x,welcomeTime);
              if(uv.x < -${LEFT_SASH_DELAY}) vMapUv.y*=1.+1.86*kitchenLantern;
              if(uv.x > -${LATCH_END}) vMapUv.y*=1.-smoothstep(0.,.16,doorOpen.x);
            }
          `)
          shader.fragmentShader=selector+shader.fragmentShader.replace('#include <map_fragment>',`
            if(isSpill>.5) diffuseColor.a=max(0.,vMapUv.y);
            else {
              #include <map_fragment>
            }
          `).replace('#include <tonemapping_fragment>',`
            if(isSpill<.5) {
              #include <tonemapping_fragment>
            }
          `)
        }
        // The glow stores only coverage. Its colour comes from the lamp.
        if(key==='halo'||key==='reply')shader.fragmentShader=shader.fragmentShader.replace(
          '#include <map_fragment>', 'diffuseColor.a*=texture2D(map,vMapUv).r;')
      }
    }
    for(const key of Object.keys(this.chunks) as Channel[]) {
      const layer=this.chunks[key]
      const p=layer.p.values(), c=layer.c.values(), uv=layer.uv.values(), i=layer.i
      if(!p.length) continue
      const g = new BufferGeometry()
      const positions=new Float32Array(p)
      g.setAttribute('position',new BufferAttribute(positions,3))
      // Quantize only shading attributes. Geometry stays in full-precision
      // metres for stable joins between the landing and the crossing.
      // Store wall colours with a square-root transfer so each byte retains
      // the shadow detail of the dark slates. Decode before interpolation.
      const colors = c instanceof Uint8Array ? c : glassColors(c)
      g.setAttribute('color',new BufferAttribute(colors,3,true))
      g.setIndex(i instanceof WallIndices ? i.attribute() : i)
      if(key==='stone'||key==='roof'||key==='schist'||key==='joinery'||key==='lime'||key==='pane') {
        g.setAttribute('uv',new BufferAttribute(uv instanceof Int16Array ? uv : coordinates(uv),2,true))
        const normals=vertexNormals(positions,g.index!.array)
        if(key==='joinery') {
          // Each panel has four distinct vertices. The outer edge of one
          // is the inner edge of its neighbour, including across the seam.
          const pair=(j:number,k:number)=>{
            n.fromArray(normals,j).add(v.fromArray(normals,k)).normalize()
            n.toArray(normals,j)
            n.toArray(normals,k)
          }
          for(let k=0;k<this.cordEdges.length;k+=2)pair(this.cordEdges[k],this.cordEdges[k+1])
          for(const [first,sides,continuous] of this.turned) {
            for(let j=0;j<sides;j++){
              const p=first+12*j, q=first+12*((j+1)%sides)
              pair(p+3,q)
              pair(p+6,q+9)
            }
            // A bent rail also runs smoothly along its length.
            if(continuous) for(let j=0;j<sides;j++){
              const p=first+12*j, q=p-12*sides
              pair(p,q+9)
              pair(p+3,q+6)
            }
          }
        }
        if(key!=='pane') {
          const lamps=bake(p,normals)
          if(key==='stone'||key==='lime') {
            for(const [vertex,damp] of this.runoff[key])lamps.setZ(vertex,damp)
          }
          if(key==='joinery') {
            for(const [first,end,burner] of this.metal) {
              if(!burner) {
                for(let i=first;i<end;i++) lamps.setZ(i,1)
                continue
              }
              // Timber stays at 0 and ordinary hardware at 255. Use bytes
              // 143–239 for the cosine to the flame, softened across 5 cm.
              // The hood and tray close off the flue and the stem.
              for(let i=first;i<end;i++) {
                const j=i*3, x=burner.x-p[j], y=burner.y-p[j+1], z=burner.z-p[j+2]
                const open=Math.min(1,Math.max(0,(.27-Math.abs(y))*10))
                const facing=(x*normals[j]+y*normals[j+1]+z*normals[j+2])/Math.sqrt(x*x+y*y+z*z+.0025)
                lamps.setZ(i,(191+48*open*facing)/255)
              }
            }
          }
          g.setAttribute('harborLamps',lamps)
        }
        g.setAttribute('normal',new BufferAttribute(packNormals(normals),3,true))
      } else if(key==='home') {
        // The side sash straddles the eaves. Every vertex belongs to the
        // same light even when the sill falls into a lower height band.
        g.setAttribute('homeBand',new BufferAttribute(new Uint8Array(uv),1))
        if(this.hall){
          hall=g
          hall.setDrawRange(0,closed)
        }
      } else if (key==='halo'||key==='reply') {
        g.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
        if(key==='halo') {
          const centers=new Float32Array(p.length/3*4)
          // Keep the rest centre for transparent sorting. The haze can turn
          // toward either eye, then move a lens depth plus 62 mm toward it.
          g.computeBoundingSphere()
          const sphere=g.boundingSphere!
          for(const [base,center] of this.burners) {
            for(let i=base;i<base+4;i++) {
              centers.set(center,i*4)
              const lens=centers[4*i+3]
              v.fromArray(centers,4*i)
              const reach=a.fromArray(positions,3*i).distanceToSquared(v)
              // The shader's four UV corners are size / sqrt(2) from the
              // centre. Allow an extra millimetre for shader arithmetic.
              const corner=Math.sqrt(Math.max(.0005,reach-lens*lens))
              sphere.radius=Math.max(sphere.radius,sphere.center.distanceTo(v)+corner+lens+.063)
            }
          }
          const {shop,loft}=this.windows
          for(let i=0;i<4;i++){
            if(shop)centers[(shop.halo+i)*4+3]=-1
            if(loft)centers[(loft.halo+i)*4+3]=-2
          }
          g.setAttribute('burner',new BufferAttribute(centers,4))
        }
      }
      if(key==='reply'){
        // Prime the indexed draw on first sight, including after context loss.
        g.index!.onUpload(()=>{replyUploaded=true})
        g.addEventListener('dispose',()=>{replyUploaded=false})
        if(this.answeringSash){
          spill=g
          spill.setDrawRange(0,halos)
        }
      }
      if(key==='lit')this.rooms?.install(g,materials.lit)
      const mesh = new Mesh(g,materials[key])
      mesh.name = 'Headland · '+key
      // The dressed landing shares this batch with the rendered masonry.
      // Carry the moving keeper and terrier shadows past the last causeway tile.
      mesh.receiveShadow = key==='lime'
      group.add(mesh)
    }
    // Keep the room atlas available for disposal without retaining the build buffers.
    const rooms=this.rooms
    return {group, cast:footlight.value, aperture:{doorOpen,footlight,intoKitchen,...watcher},shopLight,loftLight,
      setReply: (amount:number,age=0,time=0,arrival=-1,warmth=0,open=0,person=0,passage=arrival) => {
      if(lastShop!==shopLight.value){
        lastShop=shopLight.value
        for(const set of shopSpill)set(lastShop)
      }
      if(lastLoft!==loftLight.value){
        lastLoft=loftLight.value
        for(const set of loftSpill)set(lastLoft)
      }
      clock.value=time
      wake.value=age
      // Keep the extra triangles out of the crossing and classic mode.
      const lit=arrival>FIRST_LIGHT
      if(spill && lit!==(welcome.value>FIRST_LIGHT)) spill.setDrawRange(0,lit?Infinity:halos)
      welcome.value=arrival
      landing.value=passage
      lantern.value=warmth
      if(hall && (open>0)!==(doorOpen.value.x>0)) hall.setDrawRange(0,open>0?Infinity:closed)
      if(!open&&doorOpen.value.x>0)footlight.value.set(0,0,8,8)
      projectDoor(doorOpen.value,open,person)
      reply.value=amount
      materials.home.color.setRGB(.005+6*amount,.008+5*amount,.015+4*amount)
      materials.reply.opacity = amount*.91
      // The kitchen spill supplies its own alpha once the latch opens.
      materials.reply.visible = !replyUploaded || amount>0 || lit
    }, dispose: () => {
      rooms?.dispose()
      for(const obj of group.children) (obj as Mesh).geometry.dispose()
      for(const mat of Object.values(materials)) mat.dispose()
      for(const key of Object.keys(surfaceID) as Surface[]) atlas.surfaces.delete(materials[key])
      if(atlas.surfaces.size===0 && tile===atlas) {
        atlas.dispose()
        tile=undefined
      }
      haze?.dispose()
      group.removeFromParent()
    }}
  }
}
