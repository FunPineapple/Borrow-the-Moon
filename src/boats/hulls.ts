import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Int8BufferAttribute,
  Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { OAK, ENAMEL, STENCIL, IRON, BRONZE, CORD, CANVAS, LEATHER } from './wear'
export { timberGrain } from './wear'

const { abs, asin, cos, sin, PI, max, min } = Math
const point = (x: number, y: number, z: number) => new Vector3(x, y, z)
const scale = (length: number) => length / 4.15
export const beam = (length: number) => length * .372

// Stations run from the transom (-1) to the stem (+1).
function halfBeam(t: number, length: number) {
  const f = t < 0 ? 1 - .49 * t*t : 1 - .67*t*t - .305*t*t*t*t
  return f * beam(length) * .5
}
function keel(t: number) {
  return -.318 + .075*t*t + .245*max(t, 0)**6 + .048*max(-t, 0)**3
}
function rim(t: number) {
  return .409 + .191*t*t + .067*t
}
function plank(t: number, v: number, side: number, length: number, offset = 0) {
  const half = halfBeam(t, length)
  const x = half * (sin(v * 1.36) / sin(1.36)) ** .83
  const y = keel(t) + (rim(t) - keel(t)) * v * (.48 + .52 * v)
  return point(side * max(.001, x + offset), y * scale(length), t * length * .5)
}

/** Same sections used to sweep the shell, inverted to return its underside. */
export function hullBed(x: number, z: number, length: number) {
  const t = z * 2 / length
  if (abs(t) > 1) return Infinity
  if (abs(x) <= .035) return keel(t) * scale(length) - .045
  const fraction = max(0, abs(x) - .018) / halfBeam(t, length)
  if (fraction > 1) return Infinity
  const v = asin(fraction ** (1 / .83) * sin(1.36)) / 1.36
  const rail = abs(abs(x) - beam(length)*.26) < .032 && abs(t) <= .47
  return (keel(t) + (rim(t) - keel(t)) * v * (.48 + .52 * v)) * scale(length) - (rail ? .069 : 0)
}
export function bowEye(length: number) {
  return point(0, .424 * scale(length), .5 * length + .083)
}
export function sternEye(length: number) {
  return point(-.34, .475, -.5 * length - .063)
}

/** Board-aligned UVs and a finish tag per facet. A single vertex-colour batch is emitted
 * per tender so each boat can heel and drift independently. */
const darkMetal = '#4c4845', biscuit = '#baa388', bronze = '#9e7950'
function material(paint: string) {
  if (paint === darkMetal || paint === '#764228') return IRON
  if (paint === bronze || paint === '#d39a5f' || paint === '#916043' || paint === '#bc8a4f') return BRONZE
  if (paint === biscuit) return CORD
  if (paint === '#575c52' || paint === '#747567') return CANVAS
  if (paint === '#503729') return LEATHER
  return OAK
}
function stream(vertices:number) {
  return {
    xyz:new Float32Array(vertices*3), rgb:new Float32Array(vertices*3),
    uv:new Float32Array(vertices*2), stock:new Int8Array(vertices*2),
  }
}

class Joinery {
  data = stream(32768)
  count = 0
  colors = new Map<string, Color>()
  private readonly grain = new Vector3()
  private readonly across = new Vector3()
  private readonly edge = new Vector3()
  seed: number
  constructor(index: number) { this.seed = 131 + index * 5107 }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: string, fade = 1,
       kind = material(paint), strake = -1, axis?:Vector3) {
    let ink = this.colors.get(paint)
    if (!ink) this.colors.set(paint, ink = new Color(paint))
    const tone = fade * (1 + (strake >= 0 ? .041 : .14) * (this.random()-.5))
    // Interpolating the projection onto the face avoids grain stretching
    // across the end of a curved rib and across the round of an oar. Strakes
    // already have board coordinates and need no projection basis.
    const along = axis ?? this.grain, cross = this.across
    if (strake < 0) {
      if (!axis) along.subVectors(a.distanceToSquared(b)>a.distanceToSquared(d)?b:d,a).normalize()
      cross.subVectors(b,a).cross(this.edge.subVectors(d,a)).cross(along).normalize()
    }
    // Grow the temporary streams together. Only the written prefix survives
    // as the final geometry, so an unusually large boat has no effect on others.
    if ((this.count+6)*3 > this.data.xyz.length) {
      const next = stream(this.data.xyz.length/3*2)
      for (const key of ['xyz','rgb','uv','stock'] as const) next[key].set(this.data[key])
      this.data = next
    }
    const { xyz,rgb,uv,stock } = this.data
    for (const p of [a, b, c, a, c, d]) {
      const j=this.count*3, n=this.count*2
      this.count++
      xyz[j]=p.x; xyz[j+1]=p.y; xyz[j+2]=p.z
      const k = tone * (.98 + .04 * this.random())
      rgb[j]=ink.r*k; rgb[j+1]=ink.g*k; rgb[j+2]=ink.b*k
      stock[n]=kind
      if (strake >= 0) {
        const upper = p===c || p===d
        uv[n]=p.z*.88 + strake*.217
        uv[n+1]=strake*.378 + (upper ? .32 : 0)
        stock[n+1]=upper ? 1 : -1
      } else {
        uv[n]=p.dot(along)*1.11
        uv[n+1]=p.dot(cross)*2.72
      }
    }
  }
  beam(a: Vector3, b: Vector3, width: number, depth: number, paint: string, sides = 4, taper = 1) {
    const axis = b.clone().sub(a).normalize()
    const ref = abs(axis.y) > .92 ? point(0,0,1) : point(0,1,0)
    const u = ref.cross(axis).normalize()
    const v = new Vector3().crossVectors(axis,u)
    const chamfer = sides===4 && width>=.081 && depth>=.025
    const n = chamfer ? 8 : sides
    const bevel = min(depth*.16,width*.1,.008)
    const near: Vector3[] = [], far: Vector3[] = []
    for (let j = 0; j < n; j++) {
      const angle = (j + (sides === 4 ? .5 : 0)) * PI * 2 / n
      const x = sides===4 ? Math.sign(cos(angle))*(width*.5-(chamfer&&(j%4===1||j%4===2)?bevel:0)) : width*.5*cos(angle)
      const y = sides===4 ? Math.sign(sin(angle))*(depth*.5-(chamfer&&(j%4===0||j%4===3)?bevel:0)) : depth*.5*sin(angle)
      const off = u.clone().multiplyScalar(x).addScaledVector(v,y)
      near.push(a.clone().add(off))
      far.push(b.clone().addScaledVector(off, taper))
    }
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n
      const fade = chamfer && !(j%2) ? 1.12 : .8 + .19 * abs(sin(2*PI*j/n))
      this.quad(near[j], near[k], far[k], far[j], paint, fade,material(paint),-1,axis)
    }
    if (sides === 4) {
      for (let j=1;j<n-1;j+=2) {
        this.quad(near[j+2], near[j+1], near[j], near[0], paint, .67)
        this.quad(far[0], far[j], far[j+1], far[j+2], paint, .76)
      }
    }
  }

  /** A continuous swept profile. Vary the two radii separately to fair a
   * round shaft into a broad thin blade, or keep them equal to turn a pot. */
  lathe(a:Vector3,b:Vector3,sections:[number,number,number,string][],sides=10,twist=0) {
    const axis=b.clone().sub(a).normalize()
    const ref=abs(axis.y)>.88?point(0,0,1):point(0,1,0)
    const u=ref.cross(axis).normalize().applyAxisAngle(axis,twist)
    const v=new Vector3().crossVectors(axis,u)
    let previous:Vector3[]=[]
    for(const [f,w,h,tint] of sections) {
      const mid=a.clone().lerp(b,f)
      const ring:Vector3[]=[]
      for(let j=0;j<sides;j++) {
        const t=j*2*PI/sides
        ring.push(mid.clone().addScaledVector(u,cos(t)*w*.5).addScaledVector(v,sin(t)*h*.5))
      }
      if (previous.length) {
        for(let j=0;j<sides;j++) {
          const r=(j+1)%sides
          this.quad(previous[j],previous[r],ring[r],ring[j],tint,1,material(tint),-1,axis)
        }
      }
      previous=ring
    }
  }

  // Continuous rings give a loose splice and thin wet cord a rounded edge.
  cord(steps:number,at:(i:number)=>Vector3,diameter:number,tint:string,sides=5) {
    let prev:Vector3[]=[]
    let u=point(0,1,0)
    for(let i=0;i<=steps;i++) {
      const middle=at(i)
      const axis=at(min(i+1,steps)).sub(at(max(i-1,0))).normalize()
      if(abs(u.dot(axis))>.95)u=point(1,0,0)
      const v=axis.clone().cross(u).normalize()
      u=v.clone().cross(axis).normalize()
      const ring:Vector3[]=[]
      for(let j=0;j<sides;j++) {
        const t=j*2*PI/sides
        ring.push(middle.clone().addScaledVector(u,cos(t)*diameter*.5).addScaledVector(v,sin(t)*diameter*.5))
      }
      for(let j=0;j<prev.length;j++) {
        const k=(j+1)%sides
        this.quad(prev[j],prev[k],ring[k],ring[j],tint,.89+.11*sin(i*1.36+j),CORD,-1,axis)
      }
      prev=ring
    }
  }
}

// Paint strokes for the local fishing port stencil, traced directly
// over the curved rail. Each member of the fleet has its own registration.
const stencils:Record<string,number[][]> = {
  B:[[0,0,0,1],[0,1,.66,1],[.66,1,1,.8],[1,.8,.74,.53],[0,.51,.74,.51],[.74,.51,1,.24],[1,.24,.72,0],[.72,0,0,0]],
  M:[[0,0,0,1],[0,1,.5,.34],[.5,.34,1,1],[1,1,1,0]],
  '4':[[.83,0,.83,1],[.83,1,0,.35],[0,.35,1,.35]],
  '7':[[0,1,1,1],[1,1,.19,0]],
  '3':[[0,1,.78,1],[.78,1,1,.75],[1,.75,.6,.53],[.36,.52,.74,.52],[.74,.52,1,.25],[1,.25,.75,0],[.75,0,0,0]],
  '2':[[0,.84,.36,1],[.36,1,.84,1],[.84,1,1,.76],[1,.76,0,0],[0,0,1,0]],
  '1':[[.14,.82,.63,1],[.63,1,.63,0],[.26,0,1,0]],
  '6':[[.85,1,.38,.92],[.38,.92,0,.5],[0,.5,.08,.13],[.08,.13,.52,0],[.52,0,1,.2],[1,.2,.8,.5],[.8,.5,0,.5]],
}

function register(wood:Joinery,index:number,length:number,side:number,stations:number) {
  const code=['BM47','BM32','BM16'][index]
  function onBoard(x:number,y:number) {
    const t=.378-side*x*2/length
    const s=(1+t)*.5*stations, start=Math.floor(s)*2/stations-1
    const at=(t:number)=>plank(t,7/9,side,length,.029).lerp(plank(t,8/9,side,length,.011),.106+.676*y)
    return at(start).lerp(at(start+2/stations),s%1)
  }
  for(let i=0;i<code.length;i++) {
    const x0=(i-2)*.078+(i>1?.017:0)
    for(const [ax,ay,bx,by] of stencils[code[i]]) {
      const x=ax*.051+x0,z=bx*.051+x0
      const norm=Math.hypot(z-x,(by-ay)*.082)
      const dx=(by-ay)*.082/norm*.0064, dy=(x-z)/norm*.071
      wood.quad(onBoard(x+dx,ay+dy),onBoard(z+dx,by+dy),onBoard(z-dx,by-dy),onBoard(x-dx,ay-dy),
        '#e4d9bf',.92+wood.random()*.14,STENCIL)
    }
  }
}

const blue = ['#47372c','#604438','#72513d','#866148','#a99375','#c6b79f','#d5c8ae','#435e71','#354f61']
const red = ['#422b27','#624234','#8c533c','#a38366','#b19983','#c1b197','#cfc2a2','#80392c','#944539']
const green = ['#3d322c','#544234','#745741','#997457','#a18d6c','#bcad8f','#cdc2ac','#46665d','#405950']

/** A pair of risers carries the ends of the rowing seats into the frames.
 * Corner knees brace the transom against the side rails. Each end of the
 * hull is fitted individually, even where the net hides most of a joint. */
function fittedEnds(wood: Joinery, index: number, length: number, low: boolean) {
  const k=scale(length)
  const v=(x:number,y:number,z:number)=>point(x*k,y*k,z*k)
  const oak='#75533c', rimwood='#9b7753', splice='#bb9060'
  const beam=wood.beam.bind(wood)
  const dowel=(p:Vector3,diameter=.025) => {
    const crown=p.clone().add(v(0,.005,0))
    beam(p,crown,diameter,diameter,darkMetal,6,.86)
    if (!low) beam(crown,crown.clone().add(v(0,.005,0)),diameter*.81,diameter*.81,'#d39a5f',6,.06)
  }
  // A built-up knee with the cut edge facing the inside of the boat.
  function block(a:Vector3,b:Vector3,c:Vector3,d:Vector3,tint:string) {
    const base=[a,b,c,d], edge=base.map(p=>p.clone().add(v(0,-.042,0)))
    wood.quad(a,b,c,d,tint)
    wood.quad(edge[3],edge[2],edge[1],edge[0],oak,.64)
    for(let j=0;j<4;j++) {
      const n=(j+1)%4
      wood.quad(base[j],base[n],edge[n],edge[j],tint,.73)
    }
  }
  for(const side of [-1,1]) {
    const riser=(t:number)=>{
      // The shell narrows quickly at the bow. Invert plank height at the
      // bottom of the riser so the corners never pierce the outside skin.
      const a=(.144-keel(t))/(rim(t)-keel(t))
      const f=(Math.sqrt(.48**2+2.08*a)-.48)/1.04
      const inner=plank(t,f,1,length,-.025).x-.036*k
      return point(min(halfBeam(t,length)*.785,inner)*side,.182*k,t*length*.5)
    }
    for(let i=0;i<10;i++) beam(riser(-.8+.15*i),riser(-.65+.15*i),.066*k,.06*k,oak)
    const aft=(x:number,y:number,z:number)=>v(side*x,y,z)
    block(aft(.13,.512,-2.041),aft(.373,.512,-2.041),
      aft(.461,.472,-1.72),aft(.411,.472,-1.72),rimwood)
    beam(aft(.278,.445,-2.012),aft(.436,.413,-1.797),.054,.059,oak)
    dowel(aft(.225,.506,-1.995))
    dowel(aft(.39,.485,-1.841))
    // Dark leather pads protect the gunwale from the oar loom.
    const socket=(t:number)=>plank(t,1,side,length,-.013).add(v(0,.024,0))
    beam(socket(-.339),socket(-.221),.087*k,.009,'#503729')
    if(!low) for(const t of [-.321,-.239])dowel(socket(t).add(v(0,.003,0)),.018)
    // Two straps run round the transom, each with hammered copper roves.
    // The boards end at -2.075. Bed the strap into the wood and bring
    // its toe inboard where the lower planks taper towards the keel.
    const toe=aft(.214,.035,-2.083), head=aft(.311,.504,-2.083)
    beam(toe,head,.048,.020*k,'#764228')
    if(!low) for(const t of [.095,.39,.68,.94]) {
      const p=toe.clone().lerp(head,t).add(v(0,0,-.009))
      beam(p,p.clone().add(v(0,0,-.01)),.028,.028,bronze,6,.15)
    }
  }
  // Raked breasthook fitted just under the fore rail.
  for(let j=0;j<3;j++){
    const corner=(q:number,side:number)=>plank(.811+q*.06,1,side,length,-.046).add(v(0,-.007,0))
    block(corner(j,-1),corner(j,1),corner(j+.978,1),corner(j+.978,-1),
      j===1 ? splice : rimwood)
    for(const s of [-1,1])dowel(corner(j+.48,s).multiply(point(.68,1,1)))
  }
  const crown=v(0,.734,2.109)
  beam(v(0,.701,2.104),crown,.122*k,.107*k,bronze)
  dowel(crown.clone().add(v(0,-.001,0)))
  // Reinforced socket at the transom centre for a removable rudder.
  for(const y of [.104,.364]) {
    const mid=v(0,y,-2.083)
    beam(v(-.182,y,-2.083),v(.182,y,-2.083),.020*k,.054,darkMetal)
    const pin=v(0,y,-2.138)
    beam(mid,pin,.071,.051,darkMetal)
    if(low)continue
    wood.lathe(pin.clone().add(v(0,-.035,0)),pin.clone().add(v(0,.035,0)),[
      [0,.035,.035,darkMetal],[0,.07,.07,bronze],[1,.07,.07,darkMetal],
      [1,.035,.035,bronze],[0,.035,.035,darkMetal],
    ],8)
    for (const x of [-.15,-.057,.057,.15])beam(v(x,y,-2.092),v(x,y,-2.105),.025,.025,bronze,6,.1)
  }
  // A retaining strip and lanyard keep the pot floats together at sea.
  if(index===0) {
    for(const s of [-1,1]) {
      beam(v(-.282,.274,1.13+s*.13),v(.282,.274,1.13+s*.13),.026,.038,oak)
      beam(v(.264*s,.274,.99),v(.264*s,.274,1.27),.023,.039,oak)
    }
    const loop=(j:number)=>{
      if(j===0)return v(-.27,.283,1.13)
      if(j===5)return v(.27,.283,1.13)
      return v((j-2.42)*.13-.021,.419+.008*sin((j-1)*3.5),1.147+.053*cos((j-1)*2.6))
    }
    wood.cord(5,loop,.014,biscuit,4)
  }
}

export function createHull(index: number, length: number, rescue = false, low = false) {
  const wood = new Joinery(index)
  const paint = [blue,red,green][index]
  const k = scale(length), layers = paint.length, stations = index ? 16 : 24
  const oak = '#776151', edge = '#a88b68', iron = darkMetal, salt = '#cfc4aa'
  const seam = '#382b26', mahogany = '#614334', floor = '#57493e'
  const v = (x: number, y: number, z: number) => point(x*k, y*k, z*k)
  const face = wood.quad.bind(wood), rail = wood.beam.bind(wood)
  for (let s = 0; s < stations; s++) {
    const t = -1 + 2*s/stations, t1 = -1 + 2*(s+1)/stations
    for (const side of [-1,1]) {
      const p = (f: number, off: number) => plank(t, f, side, length, off)
      const q = (f: number, off: number) => plank(t1, f, side, length, off)
      for (let j = 0; j < layers; j++) {
        const lo = j/layers, hi = (j+1)/layers
        const a = p(lo,.023), b = q(lo,.023), c = q(hi,.004), d = p(hi,.004)
        const weather = (.954 + .042 * wood.random()) * (j < 3 ? .8 : 1)
        // The overhanging lower arris catches a line of light. The narrow
        // return face below each strake remains dark, even out of the water.
        // A replacement section at the end of an old scarf joint still
        // carries the previous season's paint.
        const repair = !index && j===6 && s<5 && side===1 ? '#c1a884'
          : index===2 && j===5 && s>=stations-4 && side===1 ? '#a49b86' : paint[j]
        face(a,b,c,d,repair,weather,j>=4?ENAMEL:OAK,j)
        face(a,p(lo,.004),q(lo,.004),b,seam,.7)
        face(p(lo,-.025),q(lo,-.025),q(hi,-.025),p(hi,-.025),j > 5 ? oak : floor,.34+.063*j,OAK,j)
        if (j === 6 || j === 8) face(p(lo,.024),q(lo,.024),q(lo+.009,.023),p(lo+.009,.023),j === 8 ? salt : edge)
        // Patched paint over old nail heads. All wear is seeded in object space.
        if (wood.random() < (index===1 ? .25 : .44)) {
          const f = .19 + wood.random() * .45
          const w = .018 + wood.random() * .06
          const L = a.clone().lerp(d, f), R = b.clone().lerp(c, f)
          const r = wood.random() * .45
          const m = .02 + wood.random() * .39
          const l = L.clone().lerp(R, r), u = L.clone().lerp(R, r+m)
          const slope = d.clone().sub(a).multiplyScalar(w)
          l.x += side * .003
          u.x += side * .003
          face(l,u,u.clone().add(slope),l.clone().addScaledVector(slope,.35),j > 6 ? '#b59f7f' : mahogany)
          // A chip breaks into the primer and then exposes a thinner line
          // of grey wood deep inside, following the grain of the lap.
          if (j>3 && wood.random()>.44) {
            const start=l.clone().lerp(u,.27),stop=l.clone().lerp(u,.74)
            start.x+=side*.0014
            stop.x+=side*.0014
            face(start,stop,stop.clone().addScaledVector(slope,.27),start.clone().addScaledVector(slope,.42),'#544738')
          }
        }
      }
      rail(p(1,-.012),q(1,-.012),.09,.045,edge)
      rail(p(.978,.018),q(.978,.018),.043,.037,iron)
      rail(p(.992,.024),q(.992,.024),.024,.016,salt)
      if (!index) rail(p(.94,-.042),q(.94,-.042),.045,.034,oak)
      if (s%2===1) {
        const head = p(1,-.022).add(point(0,.023,0))
        const dz=point(0,0,.009), dx=point(.009,0,0)
        face(head.clone().sub(dz),head.clone().sub(dx),head.clone().add(dz),head.clone().add(dx),iron,.62,IRON)
        const slip = .35+.44*wood.random()
        const begin = p(1,-.037).lerp(q(1,-.037),.12).add(point(0,.023,0))
        const end = p(1,-.037).lerp(q(1,-.037),slip).add(point(0,.023,0))
        face(begin,end,end.clone().add(point(.001,0,.008)),begin.clone().add(point(.004,0,.003)),salt,.81)
      }
    }
    // The steep last keel timber has a square cut. Recess its projecting
    // lower edge inside the raked stem, clear of the heel and iron shoe.
    const end = t1===1 ? point(0,-.0075,-.022) : point(0,-.009,0)
    rail(plank(t,0,1,length).add(point(0,-.009,0)),plank(t1,0,1,length).add(end),.069,.072,seam)
  }
  // A lapped transom and a tall, brass-bound stem close the ends.
  for (let j=0; j<layers; j++) {
    const lo=j/layers, hi=(j+1)/layers
    face(plank(-1,lo,-1,length),plank(-1,lo,1,length),plank(-1,hi,1,length),plank(-1,hi,-1,length),j<7?oak:paint[j])
    rail(plank(-1,hi,-1,length),plank(-1,hi,1,length),.028,.012,j===layers-1?edge:seam)
  }
  rail(plank(-1,1,-1,length),plank(-1,1,1,length),.079,.045,edge)
  // Bury the plank ends at +2.075 in the stem all the way to the
  // forefoot. Its heel laps onto the keel and a thin iron shoe follows
  // the exposed face, leaving room for the painter at the bow eye.
  rail(v(0,-.038,2.041),v(0,.726,2.099),.105,.080*k,mahogany)
  rail(v(0,-.034,2.079),v(0,.712,2.137),.039,.017*k,iron)
  rail(v(0,.657,2.10),v(0,.704,2.104),.116,.098,'#bd8750')
  const eye = bowEye(length)
  const ring = (i: number) => eye.clone().add(point(0, .045*sin(i*PI/7), .045*cos(i*PI/7)-.045))
  for (let i=0;i<14;i++) rail(ring(i),ring(i+1),.015,.015,'#bc8a4f',6)

  // Repaired strakes are held by clenched rivets and blackened iron straps.
  // The feet of the straps carry old rust down past the lower white plank.
  for (const side of [-1,1]) {
    register(wood,index,length,side,stations)
    for (let s=1; s<stations; s+=2) {
      const t = -1+2*s/stations
      const strap = s === 3 || s === stations-3 || s === (stations/2+1)
      if (strap) {
        // The strap follows the fair curve on either side of this frame.
        // At the forefoot a flat strip would disappear into the plank.
        const lip=(j:number,d:number,off=.031)=>plank(t,j/layers,side,length,off)
          .lerp(plank(t+d*2/stations,j/layers,side,length,off),.024*stations/length)
        for (let j=2;j<layers;j++) {
          const tint=j>5?iron:'#764228'
          face(lip(j,-1),lip(j,1),lip(j+1,1),lip(j+1,-1),tint)
          if(!low) for(const d of [-1,1]) {
            face(lip(j,d,.021),lip(j,d),lip(j+1,d),lip(j+1,d,.004),tint,.65)
          }
        }
        const cap=plank(t,1,side,length,.042)
        rail(cap,cap.clone().add(point(-side*.117,0,0)),.057,.052,iron)
        if(!low) {
          const stud=cap.clone().add(point(-side*.057,.026,0))
          rail(stud,stud.clone().add(point(0,.007,0)),.024,.024,bronze,7,.4)
        }
      }
      for (let j=index===1?4:3;j<layers;j++) {
        if ((!strap && j===7 && t>.262 && t<.485) || (index===1 && !strap && (j&1))) continue
        const base=plank(t,(j+.44)/layers,side,length,strap ? .039 : .029)
        const radius=strap ? .016 : .009
        const r=point(0,0,radius), h=point(0,radius,0)
        const left=base.clone().sub(r), right=base.clone().add(r)
        const top=base.clone().add(h), bottom=base.clone().sub(h)
        face(left,top,right,bottom,iron,.93,IRON)
        if (index!==1 || strap) {
          const dot=base.clone().add(point(side*.003,.004,.002))
          face(dot.clone().sub(r.clone().multiplyScalar(.57)),dot.clone().add(h.clone().multiplyScalar(.57)),
            dot.clone().add(r.clone().multiplyScalar(.57)),dot.clone().sub(h.clone().multiplyScalar(.57)),strap?'#d39a5f':'#916043')
          const trail=plank(t,(j+.03)/layers,side,length,.029)
          if (!strap && wood.random()>.27) {
            face(bottom,right,trail.clone().add(point(0,0,.007)),trail,'#8e6040')
            const drop=trail.clone().add(point(side*.001,-.006,.005))
            face(bottom,left,trail,drop,'#694838')
          }
          if (!low && strap && j>4) {
            const cap=base.clone().add(point(side*.007,0,0))
            rail(base,cap,.017,.017,bronze,6,.82)
            const end=cap.clone().add(point(side*.004,0,0))
            rail(cap,end,.014,.014,bronze,6,.06)
          }
        }
      }
    }
  }

  // Oak bilge runners protect the planking when hauled up a shingle beach.
  // These also provide side contacts in hullBed for the heeled resting pose.
  for (const side of [-1,1]) {
    const x=side*beam(length)*.26
    const shoe = (j:number) => {
      const z=j*.0575*length
      return point(x,hullBed(x,z,length)+.045,z)
    }
    for (let j=-4;j<4;j++) rail(shoe(j),shoe(j+1),.064,.09,'#513122')
  }

  // Bent frames, worn sole boards and the three thwart assemblies.
  for (let i=0;i<(index ? 7 : 11);i++) {
    const t = -.9 + i*(index ? .28 : .178)
    for (const side of [-1,1]) for (let j=low ? 3 : 1;j<8;j++) {
      rail(plank(t,j/8,side,length,-.046),plank(t,(j+1)/8,side,length,-.046),.043,.038,oak)
    }
  }
  for (let j=-3;j<=3;j++) {
    const x = j*.13, w = abs(j)
    rail(v(x,.078,-1.764+w*.16),v(x,.078,1.6-w*.19),.126,.045,j%2?'#6c5948':'#76634f')
    for(const end of [-1,1]) {
      const z=end*(1.19-w*.068)
      const bolt=v(x,.101,z)
      rail(bolt,bolt.clone().add(point(0,.004,0)),.018,.018,iron,6,.1)
    }
  }
  // Small caulked stern locker keeps spray clear of the aft cargo.
  for(let j=0;j<3;j++) {
    const z=-1.968+.132*j
    // Each board ends inside the narrower aft corner of that station.
    const width=halfBeam((z-.067)/2.075,length)*.735
    rail(point(-width,.174*k,z*k),point(width,.174*k,z*k),.127*k,.044*k,j===0?oak:floor)
  }
  for (const z of [-1.27,-.15,1.13]) {
    const width = halfBeam(z/2.075,length)*.794
    for (const side of [-1,1]) {
      rail(point(side*width*.87,.20*k,z*k),point(side*width*.63,-.104*k,z*k),.064,.049,oak)
      rail(point(side*width*.92,.24*k,z*k),point(side*width*1.085,.34*k,z*k),.069,.044,mahogany)
      for (let j=0;j<2;j++) {
        const a=point(side*width*.84,.258*k,(z+.089-j*.168)*k)
        const cap=a.clone().add(point(0,.007,0))
        rail(a,cap,.027,.027,iron,8,.83)
        rail(cap,cap.clone().add(point(0,.003,0)),.022,.022,bronze,8,.04)
      }
    }
    for (let j=-1;j<=1;j+=2) {
      const y=.235*k, u=(z+j*.079)*k
      rail(point(-width,y,u),point(width,y,u),.149*k,.048*k,j>0?'#aa8964':'#987957')
    }
  }
  // A matched pair of oars, leather sleeves and iron thole pins.
  for (const sign of [-1,1]) {
    const a = v(.323*sign,.294,-1.635), b = v(.349*sign,.281,1.265+.1*sign)
    const along = (t:number) => a.clone().lerp(b,t)
    const ash='#b79c74', grip='#8c6f4c', leather='#503729'
    wood.lathe(a,b,[
      [0,.003,.003,grip],[.003,.034,.034,grip],[.008,.039,.039,grip],[.015,.032,.032,grip],
      [.076,.035,.035,grip],[.081,.048,.048,grip],[.15,.055,.055,ash],[.328,.056,.056,ash],
      [.335,.061,.061,leather],[.38,.061,.061,leather],[.385,.051,.051,ash],[.521,.051,.051,ash],
      [.522,.058,.058,leather],[.56,.057,.057,leather],[.562,.049,.049,ash],
      [.723,.048,.041,ash],[.776,.069,.038,ash],[.853,.126,.029,ash],[.921,.14,.024,ash],
      [.932,.14,.023,salt],[.968,.14,.021,paint[8]],[.986,.131,.021,paint[8]],
      [.998,.098,.017,grip],[1,.006,.006,grip],
    ],low ? 6 : 10,sign*.15)
    if (!low) for (const f of [.337,.376,.525,.557]) {
      const p=along(f)
      wood.cord(10,j=>p.clone().add(point(.031*cos(j*PI/5),.031*sin(j*PI/5),0)),.006,biscuit,4)
    }
    // Scratches following the broad faces, and the oxblood neck of the loom.
    for (let j=0;j<6;j++) {
      const u=.86+wood.random()*.087, w=wood.random()*.084-.042
      const p=along(u).add(point(w,.015-sign*w*.15,0))
      const q=along(u+.06*wood.random()).add(point(w,.015-sign*w*.15,0))
      face(p,q,q.clone().add(point(.002,0,0)),p.clone().add(point(.003,0,0)),j%3?grip:salt)
    }
    const pin = plank(-.28,1,sign,length,-.01)
    rail(pin,pin.clone().add(v(0,.087,0)),.042,.042,iron,7)
    rail(pin.clone().add(v(0,.027,0)),pin.clone().add(v(0,.057,0)),.058,.058,'#c69456',7)
    for (const end of [-1,1]) {
      const joint=pin.clone().add(v(0,.095,end*.048))
      rail(pin.clone().add(v(0,.07,0)),joint,.022,.022,iron,6)
      rail(joint,joint.clone().add(v(0,.079,end*.009)),.023,.023,'#88542e',6)
    }
  }
  // Loose coil on the centre seat. A shorter hand line on the red boat.
  const turns = index===1 ? 2 : 5, loops = low ? 8 : index===1 ? 12 : 18
  const cord = (j:number) => {
    const t = j*2*PI/loops, r = .067 + .014*j/loops+.006*sin(t*3.14)
    return v(.065+cos(t)*r,.273+.006*j/loops+.004*sin(t*3.25),-.15+.78*sin(t)*r)
  }
  wood.cord(turns*loops,cord,.019,biscuit)
  const tail=cord(turns*loops)
  wood.cord(18,j=>{
    const t=j/18
    return tail.clone().add(v(-.032*t+.023*sin(t*PI),-.031*min(1,t*2.1)-.146*max(0,(t-.52)/.48)**2,
      .18*sin(t*1.77)))
  },.017,biscuit)
  // Fenders woven from old warps, each hung off its own gunwale cleat.
  const cleats: Array<() => void> = []
  for (const side of [-1,1]) {
    const t=index===1 ? -.49 : index===2 ? .66 : .579
    const top=plank(t,1,side,length,-.019)
    const shoulder = top.clone().add(v(.128*side,-.082,.012))
    const boot = shoulder.clone().add(v(.015*side, index===2?-.268:-.209, .042*side))
    // Seat the post on the actual straight length of capping between
    // stations. A tangent to the ideal curve misses the wood at the bow.
    const s=(1+t)*stations*.5
    const cap=(j:number)=>plank(2*j/stations-1,1,side,length,-.012)
    const base=cap(Math.floor(s)), end=cap(Math.floor(s)+1)
    const along=end.clone().sub(base).normalize()
    const out=point(0,1,0).cross(along).normalize()
    const up=along.clone().cross(out)
    base.lerp(end,s%1).addScaledVector(up,.0225)
    const at=(x:number,y:number,z:number)=>base.clone()
      .addScaledVector(out,x*side).addScaledVector(up,y).addScaledVector(along,z)
    const bend=at(.055,.004,.006), lead=at(.043,.011,.011)
    rail(lead,bend,.017,.017,biscuit,7)
    rail(bend,shoulder,.017,.017,biscuit,7)
    // Fit new hardware last to preserve the seeded wear on all older work.
    cleats.push(()=>{
      rail(at(0,-.006,0),at(0,.036,0),.031,.031,iron,6)
      rail(at(0,.035,-.057),at(0,.035,.057),.029,.021,bronze)
      // Round the narrow neck, cross the horn and tuck the end inboard.
      const turns=[
        lead,at(.016,.011,.024),at(-.016,.011,.024),at(-.024,.011,.016),
        at(-.024,.011,-.016),at(-.016,.011,-.024),at(.016,.011,-.024),
        at(.024,.011,-.016),at(.026,.011,.001),at(.024,.037,.007),
        at(.011,.053,.017),at(-.011,.053,.024),at(-.025,.036,.022),at(-.026,.016,.008),
      ]
      wood.cord(turns.length-1,j=>turns[j].clone(),.017,biscuit,low?4:5)
    })
    const fibre = index===1?'#79604a':'#8d7b60'
    wood.lathe(shoulder,boot,[
      [0,.015,.015,biscuit],[.07,.064,.064,fibre],[.177,.101,.101,fibre],
      [.48,.12,.12,oak],[.75,.119,.119,oak],[.92,.095,.095,fibre],[1,.025,.025,biscuit],
    ],9)
    for (const sign of low ? [-1] : [-1,1]) {
      const mid=shoulder.clone().lerp(boot,.5)
      const wrap = (j:number)=>{
        const a = j*PI/6
        const r = .031+.036*max(0,sin(PI*j/30))**.66
        return mid.clone().addScaledVector(boot.clone().sub(shoulder),.86*(j/30-.5))
          .add(v(r*cos(a),.003,r*sin(a)*sign))
      }
      wood.cord(30,wrap,.012,sign<0?'#635743':'#aa9a78',4)
    }
  }

  // A lashed slatted creel and the ochre floats from a short pot line.
  if (rescue) {
    // The dog rides on the lid, directly over the aft thwart. Keep this in
    // unscaled metres to share an exact contact point with the jumping rig.
    const seat = -1.28
    for (const x of [-.22,.22]) for (const z of [-.25,.25]) {
      rail(point(x,.239,seat+z),point(x,.48,seat+z),.044,.044,seam)
    }
    for (const s of [-1,1]) {
      for (let j=0; j<3; j++) {
        const y=.282+j*.078
        rail(point(-.25,y,seat+s*.264),point(.25,y,seat+s*.264),.032,.063,j===1?oak:edge)
        rail(point(s*.236,y,seat-.25),point(s*.236,y,seat+.25),.028,.063,j===1?oak:edge)
      }
      rail(point(s*.16,.49,seat-.285),point(s*.16,.254,seat-.285),.022,.015,iron)
    }
    for(let j=-2;j<=2;j++) {
      rail(point(j*.1,.494,seat-.28),point(j*.1,.494,seat+.28),.094,.032,j%2?'#99856c':'#857057')
      for(const side of [-1,1]) {
        const hole=point(j*.1+wood.random()*.01,.51,seat+.24*side)
        rail(hole,hole.clone().add(point(0,.002,0)),.018,.018,iron,7,.47)
      }
    }
    for(const side of [-1,1]) {
      for(const z of [-.21,.21]) {
        const strap=point(.252*side,.26,seat+z)
        rail(strap,strap.clone().add(point(0,.215,0)),.021,.008,iron)
        for(let j=0;j<3;j++){
          const head=strap.clone().add(point(.007*side,.023+.078*j,0))
          rail(head,head.clone().add(point(.008*side,0,0)),.014,.014,bronze,6,.33)
        }
      }
      wood.cord(14,j=>point(.255*side+.019*side*sin(j*PI/14),.416-.071*sin(j*PI/14),seat-.11+j*.0158),.016,biscuit)
    }
    // A bronze towing eye is displaced from the take-off line.
    const eye = sternEye(length)
    const link = (i:number) => eye.clone().add(point(0,.046*sin(i*PI/7),.046-.046*cos(i*PI/7)))
    rail(eye.clone().add(point(0,-.061,.049)),eye.clone().add(point(0,.061,.049)),.061,.029,iron)
    for(let j=0;j<14;j++) rail(link(j),link(j+1),.016,.016,bronze,6)
  } else if (index !== 1) {
    const bx=-.039, by=.268, bz=-1.28
    for (const x of [-.27,.27]) for (const z of [-.147,.147]) {
      rail(v(bx+x,by,bz+z),v(bx+x,by+.225,bz+z),.028,.028,seam)
    }
    for(let j=0;j<3;j++) {
      const y=by+.036+j*.078
      for (const side of [-1,1]) {
        rail(v(bx-.29,y,bz+side*.153),v(bx+.29,y,bz+side*.153),.025,.055,j%2?oak:edge)
        rail(v(bx+.283*side,y,bz-.17),v(bx+.283*side,y,bz+.17),.026,.057,j%2?edge:oak)
      }
    }
    for (const x of [-.21,.21]) {
      for (const sign of [-1,1]) rail(v(x,by,bz+sign*.17),v(x,by+.258,bz+sign*.176),.017,.017,biscuit,6)
      rail(v(x,by+.258,bz-.176),v(x,by+.258,bz+.176),.017,.017,biscuit,6)
    }
    // Net spilling over the near edge of the creel, with a loose draw cord.
    const bag = (a:number,b:number) => {
      const lap=max(0,a-.71)
      const span=min(1,a/.74)
      const sag=sin(PI*span)*sin(b*PI)
      return v(bx-.231+b*.474+.008*sin(a*14+b*5),
        .519+.086*sag+.008*sin(b*8+a*10)-lap*.834,
        bz-.14+span*.342+.039*sin(lap*9))
    }
    const mesh=low ? 6 : 9
    for(let i=0;i<=mesh;i++) wood.cord(mesh+4,j=>bag(j/(mesh+4),i/mesh),.008,'#6c6752',4)
    for(let i=0;i<=mesh;i++) wood.cord(mesh+1,j=>bag(i/mesh,j/(mesh+1)),.008,'#8e886e',4)
    wood.cord(15,j=>bag(.955,j/15),.015,biscuit)
    for(let i=0;i<4;i++){
      const a=bag(.97,.08+i*.262),b=a.clone().add(point(.062,.004,.015))
      wood.lathe(a,b,[[0,.015,.015,oak],[.16,.039,.039,edge],[.81,.039,.039,edge],[1,.009,.009,oak]],6)
    }
  }
  if (index===1) {
    // A mended oilcloth folded over the forward bench. The two seams keep
    // the outer folds weighted, leaving the middle free to sag.
    const sheet=(x:number,z:number) => v((x-.5)*.498+.014*sin(4*z),
      .286+.02*sin(26*x+.7*cos(z*6))+.008*sin(z*17)-.14*max(0,(z-.654)/.346),
      1.295-min(z,.74)*.521+.018*cos(x*7+z*9))
    for(let i=0;i<18;i++) for(let j=0;j<8;j++) {
      const x=i/18,z=j/8
      face(sheet(x,z),sheet(x+1/18,z),sheet(x+1/18,z+.125),sheet(x,z+.125),
        i===1||i===16?'#747567':'#575c52', j===7 ? .71 : 1,CANVAS)
    }
    for(const x of [.08,.93])wood.cord(14,j=>sheet(x,j/14).add(point(0,.005,0)),.009,biscuit,4)
  } else if(index===2) {
    // A blackened iron bait pail, soldered lip and swivelling handle.
    const a=v(-.073,.259,1.11), b=a.clone().add(v(0,.239,0))
    wood.lathe(a,b,[[0,.205,.205,iron],[.09,.207,.207,iron],[.14,.209,.209,bronze],
      [.90,.247,.247,iron],[.94,.251,.251,iron],[.99,.259,.259,bronze],[1,.247,.247,iron],
      [.95,.234,.234,iron],[.07,.197,.197,seam],[.06,.001,.001,iron]],16)
    for (let j=0;j<16;j++) {
      const at=(j:number)=>b.clone().add(v(.123*cos(j*PI/16),.112*sin(j*PI/16)-.026,-.082*sin(j*PI/16)))
      rail(at(j),at(j+1),.009,.009,j>=6&&j<=9?oak:iron,6)
    }
  }
  for (let i=0;i<(index===2?1:index===1?3:4);i++) {
    const center=v(index===2 ? .145 : (i-1.42)*.13,.333+.008*sin(i*3.5),(index===1?-1.27:1.13)+.053*cos(i*2.6))
    const tint=i%2?'#954831':'#ae7a41'
    const a=center.clone().add(v(.019,-.066,0)), b=center.clone().add(v(-.018,.086,.017))
    wood.lathe(a,b,[[0,.029,.029,oak],[.11,.089,.089,tint],[.29,.133,.133,tint],[.40,.134,.134,salt],
      [.73,.116,.116,tint],[.91,.066,.066,tint],[1,.021,.021,oak]],10)
    rail(b,b.clone().add(v(-.007,.017,.005)),.018,.018,iron,6)
  }
  // Lanyard wound round the bow chock. It terminates at the live cable eye.
  const wrap = (j:number) => {
    const t = j*PI*.25
    return v(.073*cos(t),.518+.0028*j,2.083+.071*sin(t))
  }
  wood.cord(27,wrap,.019,biscuit,6)
  rail(wrap(27),eye,.021,.021,biscuit,6)

  fittedEnds(wood,index,length,low)
  for(const fit of cleats)fit()
  const geometry = new BufferGeometry()
  const { data, count } = wood
  geometry.setAttribute('position',new Float32BufferAttribute(data.xyz.subarray(0,count*3),3))
  geometry.setAttribute('color',new Float32BufferAttribute(data.rgb.subarray(0,count*3),3))
  geometry.setAttribute('uv',new Float32BufferAttribute(data.uv.subarray(0,count*2),2))
  geometry.setAttribute('stock',new Int8BufferAttribute(data.stock.subarray(0,count*2),2))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const paintwork = new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:.61,metalness:.045})
  paintwork.userData.stations = stations
  const batch = new Mesh(geometry,paintwork)
  batch.name = ['Gannet','Cormorant','Plover'][index]
  batch.castShadow = batch.receiveShadow = true
  const group = new Group()
  group.add(batch)
  return group
}
