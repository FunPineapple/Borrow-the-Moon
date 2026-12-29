import { BufferAttribute, BufferGeometry } from 'three'
import { seabed } from '../../layout'
import { vertexNormals } from '../normals'

function clamp(t:number) { return Math.max(0,Math.min(1,t)) }
function shoulder(t:number) { t=clamp(t); return t*t*(3-2*t) }
function random(seed:number) {
  return () => ((seed = Math.imul(seed,1664525) + 1013904223 | 0) >>> 0) / 4294967296
}
export function lattice(seed:number) {
  const field = Float32Array.from({length:4096},random(seed))
  return (x:number,y:number) => {
    const i = Math.floor(x), j = Math.floor(y)
    const a=shoulder(x-i), b=shoulder(y-j)
    const next=(i+1)&63, u=i&63, v=(j&63)*64, w=((j+1)&63)*64
    return ((1-a)*field[v+u]+a*field[v+next])*(1-b) + ((1-a)*field[w+u]+a*field[w+next])*b
  }
}

// A continuous promontory with a bench near the beacon and a fault that
// drops out of sight into the sea. Outcrops split along the same joint set.
const grain = lattice(31401)
function height(x:number,z:number) {
  const u=x-48.4, v=z+89, s=grain(.31*x,.31*z)-.5
  const q=grain(.13*x,.13*z)-.5
  const r=Math.sqrt((u+.18*v)**2+.57*v*v)
  let h = Math.max(
    15.94-.36*r-.031*r*r,
    9.6-.58*Math.hypot(x-42,(z+82)*1.04),
    5.2-.60*Math.hypot((x-55)*.84,z+80),
    2.6-.62*Math.hypot((x-40)*.55,z+68),
    1.6-.66*Math.hypot((x-34)*.69,z+65),
    3.6-.48*Math.hypot(x-34,z+75))
  const erosion = s*1.45+q*2.8+(grain(.85*x,.85*z)-.5)*.44
  const step = shoulder((h-6.4)*1.3+erosion*.58)
  h += erosion+.64*step-.63
  // Soil washes out along the joints. Furrows run down the headland to
  // the water, but stop clear of both the town and the lantern footing.
  const run=shoulder((x-42)*.32)*shoulder((r-4)*.5)*shoulder((h-.5)*.45)
  const joint=Math.abs((x-.48*z)*.263+.25*q+.14*s)
  h-=run*1.12*shoulder((.16-Math.abs(joint-Math.round(joint)))*6.25)
  // The lighthouse stands over the end of a resistant bed. Below the
  // abrupt eastern scarp, soil collects in the gaps between inclined ribs.
  const hollow=shoulder((x-37)*.27)*shoulder((-z-67)*.4)*shoulder((r-3.8)*.36)
  const arm=x+.53*(z+89)+.49*s
  const scarp=shoulder((arm-52.65)*.69)*shoulder((65-arm)*.23)
  const skirt=.56+2.66*scarp+.38*shoulder((z+84)*.2)
  h-=hollow*skirt*(.82+.45*grain(.38*x,.25*z))
  // A sloping grassy runnel marks the second bench above the wash.
  // The gully twists between fractured masses on its approach to the sea.
  const gully=z+.28*(x-42)+75.42+.87*q+.42*s
  const moss=shoulder((x-33.6)*.23)*shoulder((56-x)*.26)
  const brim=8.32-.22*(x-38)+s*.86+q*.54-.17*gully-.046*gully*gully
  const rise=shoulder((4.63-Math.abs(gully+.21))*.39)*moss
  h+=rise*Math.max(0,brim-h)
  const cut=shoulder((x-40)*.36)*shoulder((50-x)*.41)
  h-=.85*cut*shoulder((2.1-Math.abs(gully-4.6))*.72)
  h = Math.min(13.82+erosion*.18,h)
  h += (13.77-h)*shoulder((4-r)*.7)
  // Level the terraces below inhabited plots; no boulder through a window.
  const crown=shoulder((x-42.16+.85*s+.57*q)/3.39)
  const terrace=shoulder((-z-81.2)/2.37)
  h=Math.min(h,8.21+5.96*crown+1.26*(1-terrace))
  if (x < 38.3 && z < -80) h=Math.min(h,6.42)
  // Cut the bed to the pitch of the stair climbing to the last cottage.
  // One extra sample at either end keeps coarse triangles below the treads.
  if (x < 38.74 && z < -80.08 && z > -84.4) h=Math.min(h,6.42+.47*Math.max(0,-81-z))
  if (x < 32.45 && z < -65) h=Math.min(h,3.72)
  return Math.max(-3,h)
}

// A small overhead raster of this mesh measures occlusion. It also locates
// the bases of coastal grasses on the actual ledges rather than inside them.
class Exposure {
  private readonly width=496
  private readonly depth=320
  readonly chart = new Float32Array(this.width*this.depth).fill(-5)
  at(x:number,z:number) {
    const i=Math.round((x+13)*6),j=Math.round((z+109)*6)
    return this.chart[j*this.width+i]??-5
  }
  constructor(p:number[],indices:number[]) {
    const w=this.width
    for(let i=0;i<indices.length;i+=3){
      const a=3*indices[i], b=3*indices[i+1], c=3*indices[i+2]
      const u=(p[a]+13)*6, v=(p[a+2]+109)*6
      const x=(p[b]-p[a])*6, z=(p[b+2]-p[a+2])*6
      const dx=(p[c]-p[a])*6, dz=(p[c+2]-p[a+2])*6
      const det=x*dz-z*dx
      if(Math.abs(det)<.001)continue
      const lx=Math.max(0,Math.ceil(u+Math.min(0,x,dx))), hx=Math.min(w-1,Math.floor(u+Math.max(0,x,dx)))
      const lz=Math.max(0,Math.ceil(v+Math.min(0,z,dz))), hz=Math.min(this.depth-1,Math.floor(v+Math.max(0,z,dz)))
      for(let j=lz;j<=hz;j++) for(let k=lx;k<=hx;k++){
        const s=((k-u)*dz-(j-v)*dx)/det,t=((j-v)*x-(k-u)*z)/det
        if (s<0||t<0||s+t>1) continue
        const y=p[a+1]+s*(p[b+1]-p[a+1])+t*(p[c+1]-p[a+1])
        const ix=j*w+k
        this.chart[ix]=Math.max(this.chart[ix],y)
      }
    }
  }
  private shadow(a:number,b:number,y:number) {
    const h=this.chart[a]??-5, far=this.chart[b]??-5
    return clamp(Math.max((h-y-.13)*1.46,(far-y-.33)*.53))
  }
  light(x:number,y:number,z:number) {
    // Near and far horizons share the same eight directions. Quantize
    // each x and z once so the packed lighting can be rebuilt on phones.
    const u=(x+13)*6,v=(z+109)*6,w=this.width
    const xc=Math.round(u),zc=Math.round(v)*w
    const x0=Math.round(u-3.12),x1=Math.round(u+3.12)
    const x2=Math.round(u-9.42),x3=Math.round(u+9.42)
    const z0=Math.round(v-3.12)*w,z1=Math.round(v+3.12)*w
    const z2=Math.round(v-9.42)*w,z3=Math.round(v+9.42)*w
    const dark=this.shadow(x0+z0,x2+z2,y)+this.shadow(xc+z0,xc+z2,y)+
      this.shadow(x1+z0,x3+z2,y)+this.shadow(x0+zc,x2+zc,y)+
      this.shadow(x1+z1,x3+z3,y)+this.shadow(x1+zc,x3+zc,y)+
      this.shadow(x0+z1,x2+z3,y)+this.shadow(xc+z1,xc+z3,y)
    return .32+.68*(1-dark*.125)**1.35
  }
}

// Keep the submerged rim and every triangle that might break the surface.
// Each joint has a foot extending into the hillside. Once the surface normals
// are known, its buried triangles and orphan vertices can be discarded.
function pack(g:BufferGeometry,points:number[],i:number[],color:number[],chart:Exposure,m:number,n:number,solid:number,roots:number[],skyBlockers:boolean){
  const p=new Float32Array(points)
  const nrm=vertexNormals(p,i)
  const grid=(m+1)*(n+1), stride=3*(m+1)
  function below(o:number,d:number,e:number,a:number,b:number,c:number){
    const x=p[d]-p[o],z=p[d+2]-p[o+2],y=p[d+1]-p[o+1]
    const u=p[e]-p[o],v=p[e+2]-p[o+2],w=p[e+1]-p[o+1]
    const nx=y*v-z*w,ny=z*u-x*v,nz=x*w-y*u
    const level=p[o]*nx+(p[o+1]-.022)*ny+p[o+2]*nz
    return p[a]*nx+p[a+1]*ny+p[a+2]*nz<level &&
      p[b]*nx+p[b+1]*ny+p[b+2]*nz<level &&
      p[c]*nx+p[c+1]*ny+p[c+2]*nz<level
  }
  function buried(a:number,b:number,c:number) {
    const x0=Math.min(p[a],p[b],p[c]), x1=Math.max(p[a],p[b],p[c])
    const z0=Math.min(p[a+2],p[b+2],p[c+2]), z1=Math.max(p[a+2],p[b+2],p[c+2])
    if(x0<33.5||x1>65.8||z0< -103.1||z1> -59.95)return false
    const y=Math.max(p[a+1],p[b+1],p[c+1])+.022
    // Expand by the maximum lattice jitter, and require every vertex
    // to lie under both planes of every cell its footprint can touch.
    const lx=Math.floor((x0-29)*m/38-.2),hx=Math.ceil((x1-29)*m/38+.2)
    const lz=Math.floor((-z1-59)*n/45-.2),hz=Math.ceil((-z0-59)*n/45+.2)
    for(let j=lz;j<hz;j++)for(let k=lx;k<hx;k++) {
      const l=j*stride+3*k,r=l+3,v=l+stride,u=v+3
      const top=Math.min(p[l+1],p[r+1],p[v+1],p[u+1])
      if(top< -1.8)return false
      if(top>=y)continue
      if(!below(l,r,u,a,b,c)||!below(l,u,v,a,b,c))return false
    }
    return true
  }
  const map=new Uint32Array(p.length/3)
  let count=0
  for(let j=0;j<i.length;j+=3){
    const a=i[j],b=i[j+1],c=i[j+2]
    if(a>=grid&&a<solid&&buried(a*3,b*3,c*3))continue
    map[a]=map[b]=map[c]=1
    i[count++]=a;i[count++]=b;i[count++]=c
  }
  // Run only the submerged foot rings into the surveyed bed. Allow for
  // interpolation on the coarser offshore grid. The exposed fractures
  // retain their original normals, wind shelter and mineral weathering.
  for(const k of roots)if(map[k]){
    const j=3*k
    p[j+1]=Math.min(p[j+1],seabed(p[j],p[j+2])-.41)
  }
  // Only the offline sky projection needs the full survey extent.
  if(skyBlockers)map.fill(1,0,grid)
  let size=0
  for(let k=0;k<map.length;k++)size+=map[k]
  const normal=new Int8Array(size*3),weather=new Uint8Array(size*3)
  let kept=0
  for(let k=0;k<map.length;k++)if(map[k]){
    map[k]=kept
    const to=kept*3,from=k*3
    // Shade only the surviving vertices. Use the original double-precision
    // survey, before rounding positions and bedding the submerged feet.
    const x=points[from],y=points[from+1],z=points[from+2]
    const ao=chart.light(x,y,z)
    const variation=.82+grain(.47*x+.5*y,.44*z)*.28
    weather[to]=Math.round(Math.min(1,color[from]*variation*ao*.88)*255)
    weather[to+1]=Math.round(color[from+1]*255)
    weather[to+2]=k>=solid?255:0
    for(let j=0;j<3;j++){
      p[to+j]=p[from+j]
      normal[to+j]=Math.round(127*nrm[from+j])
    }
    ++kept
  }
  i.length=count
  for(let j=0;j<count;j++)i[j]=map[i[j]]
  g.setIndex(i)
  g.setAttribute('position',new BufferAttribute(p.slice(0,kept*3),3))
  g.setAttribute('normal',new BufferAttribute(normal,3,true))
  g.setAttribute('weather',new BufferAttribute(weather,3,true))
}

export function formation(low:boolean,skyBlockers=false) {
  const p:number[]=[],i:number[]=[],c:number[]=[],roots:number[]=[]
  function add(x:number,y:number,z:number,tone:number,moss:number,foot=false){
    const k=p.length/3
    if(foot&&y< -1.9&&x>20.75&&x<30&&z> -65.2)roots.push(k)
    p.push(x,y,z)
    c.push(tone,moss,0)
    return k
  }
  function quad(a:number,b:number,c:number,d:number) {
    i.push(a,b,c,c,d,a)
  }
  // Grid order is east, north, then up. Variable pitch keeps low quality
  // from changing the lighthouse seat or the shoreline of the outer spurs.
  const rnd=random(1321), pitch=low?.64:.42
  const m=Math.round(38/pitch), n=Math.round(45/pitch)
  for(let j=0;j<=n;j++) for(let k=0;k<=m;k++) {
    const x=29+38*k/m+(rnd()-.5)*pitch*.38
    const z=-59-45*j/n+(rnd()-.5)*pitch*.38
    const y=height(x,z)
    const t=add(x,y,z,.78+.26*grain(x*.34,z*.4),.82+grain(x*.31,z*.34)*.18)
    if(!k||!j||Math.max(y,p[3*(t-1)+1],p[3*(t-m-2)+1],p[3*(t-m-1)+1])< -1.9)continue
    if(x<32&&z< -66)continue
    quad(t-m-2,t-m-1,t,t-1)
  }

  // Each joint face is clipped at both ends. Two short rings describe a
  // frost-rounded lip, preserving angular planes along the flanks. Ledges
  // share a consistent regional dip, with small individual variations.
  let out=random(low?1472813505:2804927081)
  const corners=[[-1,-.34],[-.46,-.98],[.38,-1],[.97,-.43],[.91,.28],[.48,.91],[-.44,.98],[-.92,.56]]
  function slab(x:number,y:number,z:number,w:number,h:number,d:number,angle:number,green:number,tidal=false) {
    const levels=low||w<.39?3:4
    // The market shelf below replaces this part of the talus. Reserve
    // its draws so the blocks east of the slip keep their original cuts.
    if(tidal&&x<9.56) {
      for(let j=0;j<6+8*(3+3*levels);j++)out()
      return
    }
    const center=p.length/3
    const ca=Math.cos(angle),sa=Math.sin(angle)
    const lean=(out()*.19-.24)*h, tilt=-.21+(out()-.5)*.14
    const lamp=.82+out()*.23
    const tiltZ=.105+(out()-.5)*.16
    const a=out()-.5,b=out()-.5
    const skew=.19+.48*a
    const drift=lean+a*w*.28, slip=b*d*.27
    // Nearby crowns follow a single inclined bed. Clip each joint
    // individually where frost and wave action have eaten away the lip.
    const bed=(y+.83*h+.21*x-.105*z)/.77
    const top=y+.83*h+(.77*(Math.round(bed)-bed))*Math.min(.8,.31*h)
    const apex=tidal?Math.min(1.08,top):top
    for(let j=0;j<8;++j) {
      const cut=out()
      const sx=(corners[j][0]+corners[j][1]*skew+(out()-.5)*.26)*w
      const sz=(corners[j][1]+(out()-.5)*.31)*d
      const u=sx*ca+sz*sa, v=sz*ca-sx*sa
      const dip=Math.max(-.42*h,Math.min(.42*h,tilt*u+tiltZ*v))
      // Let weathered shards on steep slopes follow the face beneath
      // them. Otherwise a thin flake turns into a vertical column.
      const bevel=y>7.2&&x<47
        ?Math.min(0,(height(x+u*.79+drift,z+v*.79+slip)-y+.16)*.67):0
      for(let k=0;k<levels;k++){
        const l=k/(levels-1)
        const rim=k===levels-1, lip=k===levels-2
        const f=k===0?-.86:rim?1:lip?.51+.23*cut:.035
        const radius=(k===0?1.24:rim?.42+cut*.36:lip?.84+.17*cut:1.06)+.12*(out()-.5)
        const dx=u*radius+drift*f+w*.085*(out()-.5)
        const dz=v*radius+slip*f
        const raw=y+(f<0?h*f:(apex-y+dip*radius)*f)+(.08*(out()-.5)-(rim?.14*(1-cut):0))*h
        const surface=tidal?Math.min(1.13,raw):raw+bevel*(rim?.74:1)
        const y0=k===0?Math.min(y<1.65?-2.27:height(x+dx,z+dz)-.19,surface):surface
        add(x+dx,y0,z+dz,lamp*(.51+l*.48),Math.min(green,rim?1:lip?.36+.28*cut:.15),!k)
      }
    }
    const peak=add(x+drift,apex,z+slip,lamp,green)
    // Extra courses in the loose talus below the eastern pier.
    const bank=tidal&&z> -65.98&&x>22.85&&x<32.3
    // Smaller shards have settled into the sand. Limit the exposed height
    // above the lowest tide in proportion to the width of each chip.
    if(bank&&w<.54) {
      const roof=-.897+w*(1.1+.47*Math.sin(1.87*x-z*2.1))
      const offset=Math.min(0,roof-apex)*(.91-.33*shoulder((w-.32)/.22))
      for(let j=0;j<8;j++) for(let k=1;k<levels;k++) {
        const id=3*(center+j*levels+k)
        const lift=k/(levels-1)
        p[id+1]+=offset
        p[id]+=.14*w*lift*Math.cos(x+z)
        p[id+2]+=.1*w*lift*Math.sin(x-z)
      }
      p[peak*3+1]+=offset
      p[peak*3]+=.14*w*Math.cos(x+z)
      p[peak*3+2]+=.1*w*Math.sin(x-z)
    }
    if(bank&&w>.235) {
      const large=w>(low?.44:.34)
      const sections:number[][]=[]
      for(let j=0;j<8;++j) {
        const a=center+j*levels,top=a+levels-1
        const phase=x*1.81+z*2.38
        const fold=Math.cos(3.9*j+phase), notch=Math.max(0,Math.sin(j*2.23-phase))
        const row=[a]
        // A sloping shoulder lies close to the low water line. Follow each
        // joint into the foot instead of extending the face vertically.
        const toe=a+1
        const target=-.869+.13*fold+.067*Math.sin(phase+1.6*j)
        const t=Math.max(.42,Math.min(.89,(target-p[a*3+1])/(p[toe*3+1]-p[a*3+1])))
        const tx=p[a*3]+(p[toe*3]-p[a*3])*t
        const tz=p[a*3+2]+(p[toe*3+2]-p[a*3+2])*t
        const radius=1.036+.16*fold+.113*Math.cos(j*.93-phase)
        const ty=p[a*3+1]+(p[toe*3+1]-p[a*3+1])*t
        row.push(add(x+(tx-x)*radius,ty,z+(tz-z)*radius,lamp*.65,.07))
        for(let k=1;k<levels-1;k++) {
          const l=(a+k)*3
          const back=.96+.056*fold-.127*notch
          p[l]=x+(p[l]-x)*back
          p[l+2]=z+(p[l+2]-z)*back
          row.push(a+k)
        }
        // The exposed rim turns towards the inclined bed. Each fissure
        // removes material from both the rim and its companion bevel.
        const end=3*top,lip=end-3
        const cx=x+drift,cz=z+slip
        const spread=.925-.127*notch+.048*fold
        p[end]=cx+(p[end]-cx)*spread
        p[end+2]=cz+(p[end+2]-cz)*spread
        p[end+1]=Math.min(1.127,p[end+1]-.051*h*notch)
        if(large) {
          const r=.58+.089*fold
          const u=p[lip]+(p[end]-p[lip])*r, v=p[lip+2]+(p[end+2]-p[lip+2])*r
          const height=p[lip+1]+(p[end+1]-p[lip+1])*r
          const scale=1.075-.034*fold
          const lift=.034+.024*Math.cos(phase-1.96*j)
          row.push(add(cx+(u-cx)*scale,Math.min(1.126,height+h*lift),
            cz+(v-cz)*scale,lamp*(.86+.04*fold),.08))
        }
        row.push(top)
        sections.push(row)
      }
      // Use ragged intermediate joints on the widest slabs. Their profiles
      // descend with the same rake as the fractured blocks around them.
      const faces:number[][]=[]
      for(let j=0;j<8;j++){
        const row=sections[j],next=sections[(j+1)%8]
        faces.push(row)
        if(w<(low?1.14:.82))continue
        const s=.49+.15*Math.cos(1.92*j+x)
        const seam=Math.sin(4.16*j+z)
        const length=1.024+.114*seam
        faces.push(row.map((id,k)=>{
          const a=3*id,b=3*next[k]
          const u=p[a]+(p[b]-p[a])*s,v=p[a+2]+(p[b+2]-p[a+2])*s
          const y0=p[a+1]+(p[b+1]-p[a+1])*s
          const f=k/(row.length-1)
          const cx=x+drift*f,cz=z+slip*f
          const erosion=(k===0?0:.044*h)*seam
          return add(cx+(u-cx)*length,Math.min(1.129,y0+erosion),cz+(v-cz)*length,
            (c[a]+c[b])*.5*(.94+.069*seam),.075,!k)
        }))
      }
      for(let j=0;j<faces.length;j++){
        const a=faces[j],b=faces[(j+1)%faces.length]
        for(let k=1;k<a.length;k++)quad(a[k-1],a[k],b[k],b[k-1])
        i.push(a[a.length-1],peak,b[b.length-1])
      }
      return
    }
    for(let j=0;j<8;j++){
      const x0=center+j*levels,x1=center+((j+1)%8)*levels
      for(let k=0;k<levels-1;k++)quad(x0+k,x0+k+1,x1+k+1,x1+k)
      i.push(x0+levels-1,peak,x1+levels-1)
    }
  }

  // On the seaward flank the cleavage dips to the north-east. The harder
  // beds stand out from a weathered slope. Each crag has its own two sets
  // of crossing joints but their upper planes share a consistent regional
  // dip. Broken edges follow the planes all the way down to the wave cut.
  const cut=random(282901)
  function crag(cx:number,cy:number,cz:number,w:number,d:number,angle:number,grass:number) {
    const large=Math.max(w,d)>1.4, fine=!low||large
    const ca=Math.cos(angle),sa=Math.sin(angle)
    const scale=Math.min(2,Math.sqrt(w*d))
    const run=.36+.31*(cut()-.5),rise=.21+.32*(cut()-.5)
    const bed=(cy+.36*cx-.21*cz)/1.59
    const base=cy+(.5+Math.floor(bed)-bed)*Math.min(.84,.34*scale)
    const tint=.79+.27*cut(), cap=Math.min(13.91,base)
    const lean=cy>11?.31:1
    const rake=(.56*cut()-.34)*lean, sweep=(.34+.58*cut())*lean
    const spread=.13+.39*cut()
    const bias=.1+.32*cut(), skew=(cut()-.5)*.41
    const peak=add(cx,cap,cz,tint,grass)
    const corners=[
      [-1,-.94+bias],[-.37-cut()*.5,-1],[.59+cut()*.33,-.94],[1,-.46-cut()*.31],
      [1,.61+cut()*.33],[.38+cut()*.44,1],[-.55-cut()*.33,.91],[-1,.19+cut()*.54],
    ]
    const shape:number[][]=[]
    for(let j=0;j<8;j++) {
      const [a,b]=corners[j], [e,f]=corners[(j+1)%8]
      const l=Math.hypot((e-a)*w,(f-b)*d)
      const tip=(cut()-.5)*.13
      shape.push([a+tip,b+tip*.7,cut(),cut()])
      if(l>.93) {
        const t=.24+.47*cut()
        // A cleft removes a wedge at the top and turns a darker facet
        // toward the ground. Shorter lips only need the outer breaking edge.
        const notch=.068+.21*cut(), split=.017+.087*cut()
        const u=a+(e-a)*t,v=b+(f-b)*t
        shape.push([u-(e-a)*split,v-(f-b)*split,.66,cut()],
          [u*(1-notch),v*(1-notch),.02,cut()],[u+(e-a)*split,v+(f-b)*split,.73,cut()])
      }
    }
    const rows:number[][]=[]
    for(const [u,v,gap,chop]of shape){
      const a=(u+skew*v)*w,b=v*d
      const x=a*ca+b*sa, z=b*ca-a*sa
      const along=-run*x+rise*z
      const loss=.178*scale*(.28+chop+1.34*(1-gap)**2)
      const crown=Math.min(13.91-.27*chop,cap+along-loss)
      const lip=Math.min(.63,scale*(.112+.22*chop))
      const anchor=Math.min(crown-1.4*scale,height(cx+x,cz+z)-.27)
      const foot=anchor<1.55?-2.16:anchor
      const tall=crown-foot
      const dx=(rake+x*.08)*Math.min(2.7,tall),dz=(sweep+z*.093)*Math.min(2.7,tall)
      const row:number[]=[]
      function point(t:number,r:number,shade:number,turf:number){
        const rem=1-t
        const X=cx+x*r+rem*dx,Z=cz+z*r+rem*dz
        let Y=foot+t*tall
        if(!t)Y=Math.min(Y,height(X,Z)-.24)
        if(X<35&&Z< -65){
          const toe=shoulder((Z+72.92)*3)*shoulder((-Z-69.6)*2)
          Y=Math.min(Y,3.59+.83*toe+Math.max(0,X-33)*1.45,4+.8*(X-32))
        }
        if(X<38.3&&Z< -80)Y=Math.min(Y,6.42)
        row.push(add(X,Y,Z,tint*shade,turf,!t))
      }
      point(0,1.07+.86*spread,.39,.04)
      const crop=1-.26*spread-.04*chop
      if(fine) {
        const fault=.34+.16*chop
        point(fault-.055,1+.07*gap+.67*spread,.54+.19*gap,.055)
        if(large) {
          point(fault,.91+.067*gap+.18*spread,.46+.11*gap,.065)
          point(fault+.046,.98+.042*gap+.27*spread,.71+.17*gap,.088)
        }
      }
      point(1-1.29*lip/tall,.93+.17*gap,.79+.13*gap,.15)
      point(1-lip*.29/tall,crop*(.78+.16*gap),.9+.08*gap,.34*grass)
      if(fine)point(1,crop*(.63+.114*gap),.84+.16*gap,.92*grass)
      rows.push(row)
    }
    for(let j=0;j<rows.length;++j) {
      const a=rows[j],b=rows[(j+1)%rows.length]
      for(let k=1;k<a.length;++k)quad(a[k-1],a[k],b[k],b[k-1])
      i.push(a[a.length-1],peak,b[b.length-1])
    }
  }
  // Buttresses under the lantern, paired shelves on the west face and
  // a submerged apron. Keep strips of turf on the flatter crests.
  const stacks=[
    [48.75,13.56,-86.2,2.86,2.33,.49,.97],
    [51.02,13.84,-86.7,1.14,1.33,.12,.48],
    [52.43,11.84,-85.84,1.09,1.22,.33,.52],
    [53.36,10.58,-84.26,1.12,.84,.43,.24],
    [50.37,10.49,-81.57,2.98,1.21,.38,.31],
    [46.7,12.13,-81.91,2.15,1.36,.23,.92],
    [45.26,11.75,-79.34,2.31,1.74,.52,.88],
    [45.19,9.82,-78.34,1.85,1.94,.57,.71],
    [48.67,8.49,-78.91,2.61,1.21,.18,.55],
    [54.83,7.73,-80.51,2.83,1.21,.42,.61],
    [56.02,6.38,-79.51,2.21,1.37,.53,.74],
    [58.1,4.74,-79.81,2.42,1.44,.42,.17],
    [58.71,3.19,-78.43,3.11,.9,.49,.42],
    [61.22,2.21,-79.78,1.82,1.19,.36,.17],
    [40.61,5.92,-74.12,3.91,1.42,.31,.91],
    [39.16,5.26,-71.91,2.58,1.64,.18,.36],
    [41.58,5.16,-71.53,1.59,1.28,.11,.25],
    [45.85,4.41,-71.42,3.47,1.34,.51,.48],
    [48.88,5.34,-74.43,2.4,1.85,.41,.78],
    [53.26,4.63,-74.89,3.57,1.28,.42,.52],
    [50.9,3.29,-72.95,2.98,.93,.22,.32],
    [46.38,2.48,-69.47,3.61,1.18,.44,.12],
    [50.9,1.91,-69.71,1.88,1.07,.14,.1],
    [38.84,6.46,-73.74,2.05,.96,.24,.73],
    [36.31,5.24,-75.43,1.21,.85,.3,.64],
    [37.21,4.85,-72.87,2.62,1.14,.41,.48],
    [34.38,4.37,-74.51,1.46,1.28,.52,.28],
    [34,3.67,-70.92,2.02,1.19,.46,.28],
    [35.32,3.54,-69.61,1.73,1.04,.77,.37],
    [37.65,3.75,-70.83,2.13,1.57,.63,.28],
    [40.51,2.95,-69.4,1.83,1.21,.14,.1],
  ] as const
  for(const [x,y,z,w,d,a,g]of stacks)crag(x,y,z,w,d,a,g)

  // A few thinner flakes split away at the same pitch. The seed for
  // these scars does not disturb the stones under the western timberwork.
  const splinter=random(85102)
  for(let j=0;j<(low?105:257);j++){
    const x=33.52+splinter()*26,z=-66-splinter()*21
    const y=height(x,z)
    if(y<.5 || (x<43&&z< -78) || Math.hypot(x-48.4,z+89)<4.6)continue
    const w=.19+splinter()**2*.9, d=w*(.29+.46*splinter())
    const top=y+.22+w*(.2+.42*splinter())
    crag(x,top,z,w,d,.29+.39*splinter(),.42+splinter()*.48)
  }

  // Shelves above the cottage and little scales at the lip of the cap.
  crag(43.82,11.04,-85.43,.84,1.4,.26,.79)
  crag(44.78,12.67,-84.02,.71,1.33,.18,.86)
  crag(44.9,13.33,-85.94,.77,.93,.34,.74)
  crag(48.86,13.76,-83.45,1.06,.78,.75,.71)

  // Angular debris strewn where the cliff has been undercut. Small
  // fragments lie further down the strand and submerge on the flood.
  const shingle=random(29483)
  for(let j=0;j<(low?51:110);++j) {
    const x=33.5+shingle()*22
    const z=-64.48-3.17*shingle()-.44*Math.sin(x*.72)-Math.max(x-46,0)*.34
    const debris=grain(.42*x,.38*z)
    const w=.16+shingle()**2*(1.05*debris+.22)
    crag(x,1.35+.56*w+.72*debris-.43*shingle(),z,w,w*(.5+.63*shingle()),.18+.72*shingle(),.07)
  }

  // Two facing lips support the return of the lowest granite coping.
  // Their crowns lie south of the terrace and clear the stairs behind it.
  crag(32.87,4.33,-71.61,.87,.91,.35,.29)
  crag(33.39,3.66,-70.74,.62,.93,.57,.34)

  const r=random(3215749030)

  // Stranded talus follows the sea wall without occupying the arrival lane.
  // Its lower edge is discontinuous, leaving water between the larger rocks.
  for (const [x0,x1,front] of [[-8.3,9.55,-63.7],[22.9,33,-64.1],[33,55,-64.8]]) {
    for(let x=x0;x<x1;) {
      const w=.35+r()**2*1.43
      const z=front+.87*Math.sin(x*.85)+r()*1.3
      const h=.73+w*(.28+r()*.58)
      const top=x>32?Math.max(0,height(x,z)):0
      slab(x,top-.45,z,w,h,w*(.62+r()*.43),.27+r()*.57,.08,top<.68)
      x+=Math.max(.53,w*.88)
    }
  }
  function rubble(count:number,west:boolean) {
    for(let j=0;j<count;j++){
      const x=west?-8+17*r():23+37*r()
      const z=west?-63+r()*3:-71+11*r()+1.1*Math.sin(x)
      if (x<31&&x>10&&z< -63.4) continue
      const w=.13+r()**2*(west?.63:1.19)
      const top=west?-.45:Math.max(-1.17,height(x,z))
      const toe=x>35&&x<37.8&&z>-68.3
      slab(x,top-r()*.32,z,w,w*(.42+.75*r()),w*(.47+.34*r()),.14+r()*.79,.08,top<1.08||toe)
    }
  }
  rubble(low?61:146,true)
  rubble(low?141:324,false)

  // At the market the quay was cut into bedrock. Trace the surviving
  // plates in plan, in metres east and seaward of the wall. The higher
  // beds break along dipping joints and overhang softer, scoured seams.
  // A third coordinate offsets the lip where part of the crown is lost.
  type Lip=[number,number,number?]
  function reef(y:number,dip:number,rim:Lip[],heelX?:number) {
    let cx=0,cz=0
    for(const [x,z] of rim){cx+=x;cz+=z}
    cx/=rim.length
    cz/=rim.length
    const tint=.65+.33*grain(1.21*cx,1.03*cz)
    const rake=.19+.33*grain(cx,cz)
    const bed=.44+.36*grain(.72*cx,.63*cz)
    const raised=y>.09
    const peak=add(cx,y,cz-64,tint,.08)
    let stride=0
    function profile(x:number,z:number,lift:number,split:number){
      const u=x-cx,v=z-cz
      const wear=grain(2.19*x,2.76*z)
      const scar=grain(x*1.56,z*1.38)
      const bite=.15*wear+.21*split
      const loss=(.11*wear+(.14+.26*scar)*split)*clamp(y+.94)
      const roof=Math.min(1.12,y-dip*u+.105*v+lift-loss)
      const room=Math.max(.12,clamp(roof+1.04))
      const shoulderDrop=.14+.18*wear+.07*split
      const joint=room*Math.max(shoulderDrop+.15,bed+.16*scar)
      const start=p.length/3
      // Follow a fracture from its fresh broken edge to the submerged
      // root. Broader joints fill with dark weed in the shelter of the lip.
      function point(r:number,drop:number,light:number,foot=false) {
        const dx=u*r+rake*drop,dz=v*r+(.17+.44*scar)*drop
        add(cx+dx,roof-drop,cz-64+dz,tint*light*(1-.57*split),.08,foot)
      }
      point(1.22-.4*bite,roof+2.27,.34,true)
      if(raised) {
        // The west end of the bed beside the outfall retains a solid
        // heel. Let the undercut deepen over the next metre to the east.
        const heel=heelX===undefined?0:shoulder(heelX-x)
        point(1.19-bite+.11*heel,joint+.14,.58)
        point(.90-.58*bite+.19*heel,joint,.27+.09*heel)
        point(1.07-bite,joint-.084*room,.64)
      }
      point(1.05-bite,shoulderDrop*room,.77)
      if(!low||raised)point(.96-bite,(.05+.087*wear+.15*split)*room,.94)
      point(.78-.51*bite,(.014+.05*wear+.13*split)*room,1.05)
      stride=p.length/3-start
    }
    for(let j=0;j<rim.length;j++){
      const [x,z,h=0]=rim[j],[a,b,k=0]=rim[(j+1)%rim.length]
      const dx=a-x,dz=b-z,span=Math.hypot(dx,dz)
      profile(x,z,h,0)
      if(span<(low?.93:.63))continue
      // A V cut with one broken shoulder interrupts the longer planes.
      const t=.27+.46*grain(x*3.17,z*3.22)
      const width=Math.min(.22,(.14+.27*grain(a,b))/span)
      const slope=k-h
      profile(x+dx*(t-width),z+dz*(t-width),h+slope*(t-width),.08)
      profile(x+dx*t,z+dz*t,h+slope*t,.34+.66*grain(x,z))
      const far=t+.68*width
      profile(x+dx*far,z+dz*far,h+slope*far,0)
    }
    const end=p.length/3
    for(let a=peak+1;a<end;a+=stride) {
      const b=a+stride===end?peak+1:a+stride
      for(let k=1;k<stride;k++)quad(a+k-1,a+k,b+k,b+k-1)
      i.push(a+stride-1,peak,b+stride-1)
    }
  }

  // A low return under the crane ladder, then a long, split ridge. The
  // seaward plates step down the same incline into the old harbour.
  reef(-.09,-.23,[[-6.96,.24],[-5.84,-.2],[-5.17,.91],[-5.59,2.26],[-6.38,2.84,-.34],[-6.89,2.14]])
  reef(-.31,.19,[[-6.28,2.12],[-5.28,1.34],[-4.78,2.54],[-5.24,3.16,-.15],[-5.99,3.43],[-6.34,3.06]])
  reef(.81,.22,[[-5.62,-.42],[-2.56,-.71],[-1.97,.89,-.21],[-2.49,1.69],[-3.39,1.93,.09],[-4.88,2.49,-.32],[-5.5,1.72]])
  reef(.19,.36,[[-4.83,2.58],[-2.52,1.72],[-2.19,2.14],[-3.29,2.83,.2],[-4.27,3.44,-.13],[-4.91,3.18,-.22]])
  reef(-.42,.05,[[-5.17,3.12],[-2.89,2.59],[-2.38,3.37],[-4.41,3.83,-.26],[-5.07,3.65]])
  reef(-.11,.2,[[-2.51,-.32],[.28,-.08],[.7,1.02],[-.41,1.98],[-2.07,2.29,.21],[-2.59,1.43]])
  reef(.58,.17,[[-.19,-.43],[1.37,-.18],[1.91,.63,-.29],[1.43,1.76,-.21],[.38,2.04],[-.42,2.45,-.08],[-.84,2.18,-.39]])
  reef(.01,.42,[[-.72,1.46],[.14,1.53],[.6,2.69,-.18],[-.38,3.38],[-.93,3.23,-.27],[-1.34,2.69,-.39]])
  reef(-.48,-.21,[[-1.58,2.71],[-.78,2.46],[-.39,3.61],[-1.16,4.3,-.14],[-1.71,4.12]])

  // The outfall at x=2.68 has scoured a channel past the first pile.
  // A second, deeper notch gives the tide ladder a clear fall to sea.
  reef(.67,.26,[[3.72,-.44],[6.62,-.24,-.25],[6.85,.65,-.34],[5.87,1.44],[4.88,1.77,-.04],[4.33,2.23,.06],[3.85,2.08,-.31],[3.59,1.39,-.27]],4.66)
  reef(.18,.04,[[3.96,1.94],[5.12,1.57],[5.53,2.17,-.27],[4.81,3.29,-.16],[4.33,3.31,.05],[3.78,2.56,-.31]])
  reef(-.52,.13,[[3.88,2.73],[5.28,2.55],[5.61,3.3,-.3],[4.82,3.74],[4.15,3.98,-.21],[3.46,3.29]])
  reef(-.01,-.38,[[5.58,2.07],[6.51,1.13],[6.76,2.29,-.23],[6.16,3.02,.07],[5.74,3.47,-.35],[5.19,2.97,-.24]])
  reef(.09,-.14,[[7.81,-.3],[9.37,-.22],[9.74,1.11,-.4],[8.72,1.85,-.09],[7.97,1.76,.21],[7.64,1.09]])
  reef(-.52,.24,[[8.09,1.53],[9.24,1.27],[9.68,1.87],[9.16,2.28],[8.37,2.78,-.09],[7.89,2.19]])

  // Broken offcuts sit in pockets at the ends of the wash. Leave broad
  // gaps between clusters, particularly beneath the two ladders.
  function chip(x:number,z:number,y:number,w:number,d:number,turn:number){
    const a=Math.cos(turn),b=Math.sin(turn)
    const rim:Lip[]=corners.map(([u,v])=>{
      const r=.71+.4*grain(x+u*4,z+v*3)
      return [x+r*(w*u*a+d*v*b),z+r*(d*v*a-w*u*b),-.36*w*grain(x-v,z-u)]
    })
    reef(y,.64*turn,rim)
  }
  chip(-6.13,3.18,-.43,.57,.31,-.54)
  chip(-5.66,3.74,-.74,.24,.29,.11)
  chip(-3.34,3.84,-.72,.46,.38,.27)
  chip(-2.71,3.31,-.19,.61,.51,.49)
  chip(-2.22,3.84,-.67,.25,.23,.13)
  chip(-2.03,3.41,-.58,.31,.41,-.46)
  chip(-.63,3.97,-.71,.21,.28,-.27)
  chip(.31,3.23,-.41,.53,.43,.31)
  chip(.88,3.27,-.62,.32,.19,.61)
  chip(1.51,2.07,-.29,.67,.56,.07)
  chip(1.83,2.59,-.68,.22,.26,-.21)
  chip(3.64,3.28,-.37,.43,.54,-.55)
  chip(3.82,3.94,-.62,.32,.23,.36)
  chip(4.24,4.13,-.74,.24,.29,.61)
  chip(5.22,3.43,-.29,.51,.42,.73)
  chip(5.72,3.71,-.61,.29,.27,-.34)
  chip(5.14,4.02,-.68,.31,.14,-.27)
  chip(6.62,2.93,-.51,.31,.36,-.21)
  chip(8.04,2.29,-.39,.38,.47,.34)
  chip(8.42,2.72,-.69,.23,.17,.54)

  out=random(low?293913741:186734047)
  // The western skerry protects the end of the drying yard. Tall exposed
  // rocks give way to tide-washed ledges at its southern end.
  const west=random(79537)
  for(let j=0;j<(low?38:87);j++){
    const z=-65.5-19*west()
    const distance=west()
    const x=-6.45-3.7*distance+.43*Math.sin(.78*z)
    const h=.69+shoulder((-z-66)*.115)*3.84*(1-distance*.67)+.36*west()
    const w=.57+.97*west()
    slab(x,h*.775-.62,z,w,h*.27+.47,.87*w,.12+west()*.74,.82)
  }
  // The fault continues around the far side behind the church.
  for(let j=0;j<(low?6:14);j++){
    const x=43.49+.86*west(),z=-87.1-9.4*west()
    const w=.61+west()*.74
    slab(x,height(x,z)-.37,z,w,w*.94,w*.63,.29+.35*west(),.94)
  }
  // Last chips of granite on the windward face of the cut.
  crag(40.15,9.84,-80.19,.61,.74,.45,.86)
  crag(40.76,9.27,-79.43,.76,.59,.24,.68)
  crag(41.32,10.35,-80.04,.78,.45,.26,.9)
  crag(42.58,11.16,-80.04,.67,.46,.19,.76)
  crag(43.15,11.45,-80.04,.38,.33,.23,.4)
  crag(44.47,13.81,-84.63,.44,.79,.27,.95)
  crag(44.29,13.36,-85.99,.64,.64,.51,.98)
  crag(44.51,13.78,-87.16,.59,.77,.32,.97)
  crag(44.12,13.05,-88.46,.51,.67,.4,.8)

  // A narrow cut links the last public stair to the lighthouse sill.
  // Landings turn with the face of the outcrop. The outward side has a
  // slender iron handrail that appears between the rocks and tufts.
  // Each run gives start x,z, end x,z, bottom, top, slab count and handrail side.
  const flights=[
    [36.81,-84.88,39.12,-84.88,8.422,8.422,4,0],
    [39.12,-84.88,40.36,-84.88,8.422,9.164,4,0],
    [40.36,-84.88,41.34,-84.88,9.164,9.164,1,0],
    [40.85,-84.39,40.85,-81.15,9.164,10.647,8,1],
    [40.36,-80.66,41.34,-80.66,10.647,10.647,1,0],
    [41.34,-80.66,44.56,-80.66,10.647,12.5,10,1],
    [44.56,-80.66,45.54,-80.66,12.5,12.5,1,0],
    [45.05,-81.15,45.05,-83.64,12.5,13.984,8,0],
    [45.05,-83.64,45.05,-88.56,13.984,13.984,7,0],
    [45.54,-88.07,46.72,-88.07,13.984,13.984,2,0],
  ]
  const path=random(159)
  function flightEdge(x:number,z:number,a:number,b:number,c:number,d:number){
    return Math.max(Math.abs(x-.5*(a+c))-.5*(a===c?.98:Math.abs(c-a)),
      Math.abs(z-.5*(b+d))-.5*(b===d?.98:Math.abs(d-b)))
  }
  function stairDistance(x:number,z:number) {
    if(x<35.6||x>47.8||z> -78.92||z< -89.74)return 4
    let dx=4
    for(const [a,b,c,d] of flights)dx=Math.min(dx,flightEdge(x,z,a,b,c,d))
    return dx
  }
  for(let k=0;k<p.length;k+=3){
    const x=p[k],z=p[k+2]
    if(x<38.8||x>46.39||z< -84.6||z> -78.36||p[k+1]<7.93)continue
    let distance=3
    let cut=19
    for(const [a,b,c,d,y,t] of flights){
      const gap=flightEdge(x,z,a,b,c,d)
      if(gap>=distance)continue
      distance=gap
      const run=(x-a)*(c-a)+(z-b)*(d-b)
      const v=clamp(run/((c-a)**2+(d-b)**2))
      cut=y+(t-y)*v-.185
    }
    const fill=shoulder((1.6-distance)*.88)*shoulder((x-38.4)*1.5)*shoulder((z+85.75)*1.7)
    if(k<3*(m+1)*(n+1))p[k+1]+=Math.max(0,cut-p[k+1])*fill
    p[k+1]+=Math.min(0,cut-p[k+1])*shoulder((.95-distance)*1.94)
  }
  function rail(a:number,y:number,b:number,u:number,h:number,v:number,r:number){
    const start=p.length/3
    for(const t of [0,1]){
      for(let j=0;j<4;j++){
        const m=j>1?-r:r,n=(j+1)&2?-r:r
        if(u===0&&v===0)add(a+m,y+h*t,b+n,.29,0)
        else if(v===0)add(a+t*u,y+h*t+n,b+m,.52,0)
        else add(a+m,y+h*t+n,b+v*t,.52,0)
      }
    }
    for(let j=0;j<4;j++)quad(start+j,start+(j+1)%4,start+(j+1)%4+4,start+j+4)
    quad(start+4,start+5,start+6,start+7)
  }
  for(const [a,b,c,d,y,t,steps,hand] of flights){
    const x=c-a,z=d-b
    const sideX=-Math.sign(z),sideZ=Math.sign(x)
    const span=Math.abs(x+z)
    for(let j=0;j<steps;j++){
      const top=y+(t-y)*(j+1)/steps
      const width=.49+.03*path(),depth=a<38?2.68:1.86
      const foot=p.length/3, tint=.93+.16*path()
      for(const k of [0,1,2])for(const s of [0,1])for(const g of [1,-1]){
        const portion=(j+s)/steps+(s?0:-.011)/span
        const w=g*(k===0?width-.04:width)
        const u=a+x*portion+sideX*w,v=b+z*portion+sideZ*w
        add(u,k===0?top-depth:k===1?top-.074:top,v,k===0?.42:k===1?.79*tint:1.32*tint,0)
      }
      for(let r=foot;r<foot+8;r+=4){
        quad(r,r+4,r+5,r+1)
        quad(r+3,r+7,r+6,r+2)
        quad(r+2,r+6,r+4,r)
        quad(r+1,r+5,r+7,r+3)
      }
      quad(foot+8,foot+10,foot+11,foot+9)
    }
    if(!hand)continue
    const posts=Math.ceil(span/1.27), r=a+.488*sideX*hand,s=b+.488*sideZ*hand
    for(let j=0;j<=posts;j++){
      const w=j/posts
      rail(r+x*w,y+(t-y)*w-.125,s+z*w,0,.935,0,.028)
    }
    rail(r,y+.79,s,x,t-y,z,.026)
  }
  rail(40.362,10.54,-80.172,0,.916,0,.028)
  rail(40.362,11.437,-81.15,0,0,.978,.026)
  rail(40.362,11.437,-80.172,.978,0,0,.026)

  const chart=new Exposure(p,i)
  const solid=p.length/3
  // Wind combs the thrift along the sheltered lips of shallow ledges.
  // Root both sides of each spray at measured points on the rock.
  const moss=random(401)
  const occupied=new Uint8Array(496*320)
  for(let k=0;k<(low?648:1270);k++){
    const rim=k>=(low?456:935), stair=k>=(low?556:1085)
    const x=stair?39.13+moss()*2.9:rim?43.35+moss()*2:35.5+moss()*20
    const z=stair?-78.9-moss()*3.7:rim?-83-moss()*6.1:-70-moss()*21
    const y=chart.at(x,z)
    if(y<3.04 || (x<38.6&&z< -78)||(x<42.4&&z< -84)||Math.hypot(x-48.4,z+89)<2.14)continue
    const crown=shoulder((y-8)/5)
    const soil=.59*grain(.213*x,.216*z)+.41*grain(.47*x+.34*y,.29*z)
    if(soil<.35-.14*crown||Math.abs(chart.at(x-.16,z)-chart.at(x+.16,z))>.49)continue
    const shelter=shoulder((soil-.29)*2.42+.19*crown)
    const radius=.21+.52*shelter+.27*moss()
    const rise=.11+.128*shelter+.073*moss()
    const brine=shoulder((grain(.39*x,.36*z)-.33)*2)
    const tint=.83+.34*moss(), gust=.14+.33*moss()
    const tufts=6+Math.round(radius*(low?4:14))
    for(let j=0;j<tufts;j++){
      const a=moss()*6.283,r=Math.sqrt(moss())
      const u=Math.round((x+radius*r*Math.cos(a))*6)
      const v=Math.round((z+radius*r*Math.sin(a)*.79)*6)
      const ix=u+78+(v+654)*496
      if(occupied[ix]||stairDistance(u/6,v/6)<.13)continue
      const dx=moss()>.25?1:0, dz=!dx||moss()>.48?1:0
      const b=u/6,e=v/6,f=chart.at(b,e)
      const lx=(u+dx)/6,lz=(v+dz)/6,ly=chart.at(lx,lz)
      if(Math.abs(f-y)>.44||Math.abs(f-ly)>.131||Math.hypot(b-48.4,e+89)<2.08)continue
      if(f-chart.at((u-1)/6,e)>.19 || f-chart.at(b,(v+1)/6)>.17)continue
      occupied[ix]=1
      const h=rise*(1.19-.53*r*r)*(.64+.51*moss()), g=h*gust
      const straw=(.19+.81*brine)*(.39+.61*moss())
      const n=add(b,f-.041,e,.39,0)
      add(lx,ly-.041,lz,.35,0)
      add((b+lx)*.5+g*.43,(f+ly)*.5+h*.54,(e+lz)*.5+g*.21,.71*tint,.19*straw)
      add(b+g,f+h*(.75+.51*moss()),e-g*.24,tint*1.09,straw)
      add(lx+g*.82,ly+h*(.52+.49*moss()),lz-g*.62,tint*1.13,.08+.61*straw)
      i.push(n,n+1,n+2, n,n+2,n+3, n+2,n+1,n+4)
    }
  }

  const g=new BufferGeometry()
  pack(g,p,i,c,chart,m,n,solid,roots,skyBlockers)
  return g
}
