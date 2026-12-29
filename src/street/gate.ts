import {
  BoxGeometry, BufferGeometry, Color, Euler, LatheGeometry,
  Float32BufferAttribute, Group, Matrix4, Mesh, type MeshStandardMaterial,
  TorusGeometry, Vector2, Vector3,
} from 'three'
import { gateFinish } from './gateFinish'
import { ashlar, CourtStones } from './ashlar'
import { courtCaps, measureCap, type CourtCap } from './courtCaps'
import { foulCourt } from './gateFouling'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { turnedCasting } from '../propTopology'
import type { Context, System } from '../api'
import { COURT, roadWidth, roadX } from '../layout'
import {
  WHEEL_X as X, WHEEL_Y as Y, WHEEL_Z, WHEEL_RADIUS, windlass, HANDLE_OFFSET, handwheels,
} from './gatePose'

const Z = COURT.near, TAU = Math.PI * 2
const iron = 0x464044

// turnedCasting splits its flat discs from the sides. Omit only the
// buried disc, retaining the rim and its original normals. A quarter
// turn about X sends local +Y along +Z, even with a spin about Y.
function seated(blank: BufferGeometry, sign=1) {
  const { position, normal } = blank.attributes
  const p:number[]=[], n:number[]=[], map:number[]=[], indices:number[]=[]
  for(let i=0;i<position.count;i++){
    if(normal.getY(i)===-sign)continue
    map[i]=p.length/3
    p.push(position.getX(i),position.getY(i),position.getZ(i))
    n.push(normal.getX(i),normal.getY(i),normal.getZ(i))
  }
  for(const i of blank.index!.array)if(map[i]!==undefined)indices.push(map[i])
  return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(p,3))
    .setAttribute('normal',new Float32BufferAttribute(n,3)).setIndex(indices)
}

/** 24 vertices serve six flat faces, twelve softened edges and eight tips.
 * Sharing the edge normals gives small castings a rounded glint without
 * paying for a subdivided box on every rack tooth. */
function castingBlank() {
  const shape=new BufferGeometry()
  const p:number[]=[], n:number[]=[], indices:number[]=[]
  for(let i=0;i<8;i++)for(let a=0;a<3;a++)for(let k=0;k<3;k++){
    const sign=i&(1<<k)?1:-1
    p.push(sign*(a===k?.5:.396))
    n.push(a===k?sign:0)
  }
  const point=(i:number)=>new Vector3().fromArray(p,i*3)
  const tri=(a:number,b:number,c:number)=>{
    const v=point(a)
    const forward=point(b).sub(v).cross(point(c).sub(v)).dot(v)>0
    indices.push(a,forward?b:c,forward?c:b)
  }
  const quad=(a:number,b:number,c:number,d:number)=>{tri(a,b,c);tri(a,c,d)}
  for(let i=0;i<8;i++){
    const t=3*i
    tri(t,t+1,t+2)
    for(let a=0;a<3;a++){
      const b=(a+1)%3,c=(a+2)%3
      if(!(i&(1<<a))){
        const k=3*(i|(1<<a))
        quad(t+b,t+c,k+c,k+b)
      }
      if(!(i&((1<<b)|(1<<c)))) {
        const u=3*(1<<b),v=3*(1<<c)
        quad(t+a,t+a+u,t+a+u+v,t+a+v)
      }
    }
  }
  shape.setAttribute('position',new Float32BufferAttribute(p,3))
  shape.setAttribute('normal',new Float32BufferAttribute(n,3))
  shape.setIndex(indices)
  return shape
}

// Bake the metalwork, carpentry and masonry separately so the whole
// installation moves in a few rigid parts, independent of detail count.
class Cast {
  private p: number[] = []
  private c: number[] = []
  private n: number[] = []
  private indices: number[] = []
  private v = new Vector3()
  private normal = new Vector3()
  private rotation = new Matrix4()
  private euler = new Euler()
  private color = new Color()
  private tarnish = new Color(0x47766c)

  constructor(private bronzeWork = false) {}

  add(shape: BufferGeometry, x: number, y: number, z: number, w: number, h: number,
    d: number, tint: number, rx = 0, ry = 0, rz = 0, bevel = 0) {
    const { position, normal } = shape.attributes
    const start = this.p.length / 3
    const turn = this.rotation.makeRotationFromEuler(this.euler.set(rx, ry, rz))
    const color = this.color.setHex(tint)
    for (let i = 0; i < position.count; ++i) {
      const v = this.v.fromBufferAttribute(position, i)
      const n = this.normal.fromBufferAttribute(normal, i)
      if (bevel) {
        // Remap one plank to different dimensions without stretching
        // the radius. Low frequency offsets are continuous across UV seams.
        v.set(Math.sign(v.x) * (w*.5 - bevel), Math.sign(v.y) * (h*.5 - bevel),
          Math.sign(v.z) * (d*.5 - bevel)).addScaledVector(n, bevel)
        const chip = .27 * bevel * Math.sin((v.x + x) * 22 + (v.y + y) * 32 + (v.z + z) * 17)
        v.addScaledVector(n, chip)
      } else {
        v.set(v.x * w, v.y * h, v.z * d)
        n.set(n.x / w, n.y / h, n.z / d)
      }
      v.applyMatrix4(turn)
      v.x += x; v.y += y; v.z += z
      n.transformDirection(turn)
      let shade = n.y < -.2 ? .55 : 1
      this.p.push(v.x, v.y, v.z)
      this.n.push(n.x, n.y, n.z)
      let oxide = 0
      if (this.bronzeWork) {
        // Recesses and the lower, seaward arc keep their green patina.
        // The weather-facing edges are burnished by the keeper's hands.
        const blotch = Math.sin(v.y * 27 + v.x * 51) * Math.sin(v.x * 22 - v.y * 54)
        const underside = .46 - .55 * v.y - .32 * n.y
        oxide = Math.min(.95, Math.max(0, underside + .28 * blotch - 3.5 * v.z - .2))
        shade *= .79 + .37 * n.z + .23 * blotch + .24 * n.y
      }
      const g = this.tarnish
      this.c.push((color.r + oxide * (g.r - color.r)) * shade,
        (color.g + oxide * (g.g - color.g)) * shade, (color.b + oxide * (g.b - color.b)) * shade)
    }
    if (shape.index) {
      const { array } = shape.index
      for (let i = 0; i < array.length; ++i) this.indices.push(start + array[i])
    } else {
      for (let i = 0; i < position.count; ++i) this.indices.push(start + i)
    }
  }

  finish(group: Group, name: string, material: MeshStandardMaterial) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.c, 3))
    g.setIndex(this.indices)
    const mesh = new Mesh(g, material)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
}

// Keep the construction arrays out of the long-lived windlass callbacks.
function assembleGate(ctx: Context) {
  let state = 1290451
  const rnd = () => (state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296
  const choose = (colors: number[]) => colors[Math.floor(rnd() * colors.length)]
  const low = ctx.quality === 'low'
  const rounded = mergeVertices(new RoundedBoxGeometry(1, 1, 1, 1, .1).deleteAttribute('uv'))
  const box = new BoxGeometry(1, 1, 1)
  const casting = low ? box : castingBlank()
  const rod = turnedCasting(1, 1, 1, 10)
  const hex = turnedCasting(1, 1, 1, 6)
  const pinion = new Cast()
  const lathe = (profile: number[][], sides: number) =>
    new LatheGeometry(profile.map(pair => new Vector2(pair[0], pair[1])), sides)
  const stone = new CourtStones()
  const caps:CourtCap[]=[]
  const frame = new Cast(), wheel = new Cast(true)
  const planks = new Cast(), bands = new Cast()
  const granite = [0x777578, 0x777d8e, 0x827c79, 0x8d877f, 0x67747c, 0x868590, 0x616673]
  const coping = [0x96928e, 0xa8a096, 0xa7a19b, 0x86828a]
  function block(x: number, y: number, z: number, w: number, h: number, d: number, cap = false) {
    const tint = choose(cap ? coping : granite)
    // Keep the four original setting-out samples. Chipping a block must
    // never displace the next joint or change the ironwork.
    const seed = (rnd()*256|0)<<24 | (rnd()*256|0)<<16 | (rnd()*256|0)<<8 | (rnd()*256|0)
    ashlar(stone, low, x, y, z, w, h, d, tint, seed, cap)
  }
  // Through-stones alternate with headers. A narrow core of dark mortar
  // prevents light or an apparently unsupported waterline in the joints.
  function wall(start: number, end: number, axis: number, alongZ: boolean) {
    const length = end - start
    if (length < .1) return
    const middle = (start + end) / 2
    // Pull mortar behind the end stones. Near the jamb keep 10 mm of
    // overlap under the iron and tie the returns back into the road.
    const inner = length - (alongZ ? .03 : .051)
    // The channel scours down to -1.39 m outside the east wall.
    // Deepen its footing without lifting the bed under the coping.
    const under = alongZ && axis === COURT.right ? .25 : 0
    stone.core(alongZ ? axis : middle, .04 - .5*under, alongZ ? middle : axis,
      alongZ ? .316 : inner, 2.51 + under, alongZ ? inner : .316, 0x313039)
    if (!alongZ) {
      const a = start - .066, b = end + (axis === Z ? -.036 : .069)
      stone.core((a+b)/2, .04, axis + (axis === Z ? 0 : .076),
        b-a, 2.45, .136, 0x313039)
    }
    for (let row = 0; row <= 7; ++row) {
      const cap = row === 7, h = cap ? .19 : .334
      const y = cap ? 1.26 : 1.16 - (6.5 - row) * .34
      const count = Math.max(1, Math.round(length / (cap ? .86 : .67) + (row % 2 ? .4 : -.4)))
      let a = start
      for (let i = 0; i < count; ++i) {
        const b = i === count - 1 ? end : start + (i + 1 + (rnd() - .5) * .46) * length / count
        // Return the exposed end stones around the water plane. Changing
        // the clear length here would move every other joint in this row.
        const left = alongZ && i === 0 ? a - .038 : a
        const right = alongZ && i === count - 1 && end === Z ? b + .038 : b
        const span = right - left - .009
        const across = (cap ? .48 : .38) + .046 * rnd()
        const centre = (left + right) / 2
        const first=stone.indices.length
        block(alongZ ? axis : centre, y + (rnd() - .5) * .018, alongZ ? centre : axis,
          alongZ ? across : span, h, alongZ ? span : across, cap)
        if(alongZ && cap)caps.push(measureCap(stone,first,axis,centre,across*.5,span*.5))
        a = b
      }
    }
  }
  wall(COURT.far, Z, COURT.left, true)
  // Bed the chipped shoulder into the road where its retaining face
  // stops just below the sill. Keep the mortar shy of both top faces.
  stone.core(COURT.left + .119, 1.092, Z - .012, .055, .09, .054, 0x313039)
  // Let the core overlap the jamb behind its hand-cut bevels.
  wall(COURT.far, Z - .20, COURT.right, true)
  for (const z of [Z, COURT.far]) {
    wall(COURT.left + .18, roadX(z) - roadWidth(z)/2, z, false)
    wall(roadX(z) + 2.65, z === Z ? X - .68 : COURT.right - .18, z, false)
  }
  // The long cores stop 15 mm inside the court. Tie their ends into
  // the landing and road, bearing 8 mm beyond the water and leaving
  // 25 mm of dressed stone in front. Carry the far left return under
  // the first transverse header as well. The gate jamb closes the fourth.
  function returnBed(a:number,b:number,z:number) {
    stone.core((a+b)/2,.04,z,b-a,2.45,.108,0x313039)
  }
  returnBed(COURT.left-.139,COURT.left+.139,Z-.046)
  returnBed(COURT.left-.139,COURT.left+.254,COURT.far+.046)
  returnBed(COURT.right-.139,COURT.right+.139,COURT.far+.046)
  // Low stone apron tucked beneath the gate. The blade slides through
  // the slot between the two sets of guide angles.
  block(X, -.64, Z, 1.54, .24, .59)
  block(X-.35, -.916, Z, .88, .34, .66)
  block(X+.46, -.916, Z, .73, .34, .66)
  // The discharge channel falls below the courtyard bed. Carry the
  // backing through its two foundation stones to the scoured floor.
  stone.core(X, -.964, Z, 1.46, .726, .354, 0x313039)
  const washer = turnedCasting(1, 1.15, 1, low ? 8 : 14)
  const front = { nut:seated(hex), pin:seated(rod), flange:seated(washer) }
  const back = { nut:seated(hex,-1), pin:seated(rod,-1), flange:seated(washer,-1) }
  const wet = { nut:hex, pin:rod, flange:washer }
  function bolt(x:number,y:number,z:number,sign:number,scale=1,overhang=false) {
    // Keep full stock wherever the water mirror might cut into a seat.
    // Above flood the straps and lugs swallow the entire flange. The
    // narrow crosshead plates leave its sides exposed.
    const stock=y>1.5 ? sign>0 ? front : back : wet
    frame.add(overhang?washer:stock.flange,x,y,z,.045*scale,.016,.045*scale,0x5a5050,Math.PI/2)
    frame.add(stock.nut,x,y,z+.015*sign,.032*scale,.029,.032*scale,0xbd834d,Math.PI/2,rnd()*.7)
    if(!low) frame.add(stock.pin,x,y,z+.03*sign,.016*scale,.008,.016*scale,0x776b5f,Math.PI/2)
  }
  for (const side of [-1, 1]) {
    const x = X + side * .9
    stone.core(x, .38, Z, .345, 3.3, .45, 0x2a2934)
    for (let i = 0; i < 10; ++i) {
      const y = -1.1 + i * .336
      block(x, y, Z, .445 + .04 * rnd(), .33, .57 + .04 * rnd())
    }
    block(x, 2.183, Z, .549, .195, .665, true)
    block(x, 2.316, Z, .445, .084, .57, true)
    // A slate drip ledge under the coping and a mortised staple on its
    // crown. Both ends of the staple pass through the iron shoes.
    stone.core(x,2.272,Z,.422,.027,.511,0x4a4443,true)
    frame.add(new TorusGeometry(.081,.016,low?5:8,low?10:16,Math.PI),
      x,2.363,Z,1,.894,1,0x786653,0,.32*side)
    for(const end of [-1,1]){
      const x0=x+.081*end*Math.cos(.32),z0=Z-.081*end*side*Math.sin(.32)
      frame.add(washer,x0,2.353,z0,.039,.031,.039,iron)
      frame.add(rod,x0,2.343,z0,.017,.053,.017,0x78513b)
    }
    // The U straps wrap both jambs.
    for (const sign of [-1, 1]) {
      frame.add(box, X + side * .693, .79, Z + .153*sign, .104, 2.66, .062, iron)
      frame.add(box, X + side * .661, .79, Z + .168*sign, .033, 2.67, .078, 0x98795a)
      for (const y of [-.32, .44, 1.18, 1.92]) {
        frame.add(casting, x, y, Z + .306*sign, .484, .122, .044, 0x5d585a)
        if (sign > 0) {
          frame.add(box, x + .219*side, y, Z, .049, .119, .626, iron)
          // A short return meets each guide flange on the inboard face.
          for(const back of [-1,1])frame.add(box,x-.219*side,y,Z+.24*back,.047,.118,.158,iron)
        }
        frame.add(box, x, y+.048, Z + .327*sign, .475, .014, .008, 0x8f7965)
        for (const off of [-.134, .134]) bolt(x + off,y,Z+.332*sign,sign)
      }
    }
    // Tie-back rings and the cast scrolls supporting the headstock.
    const lug = X + side * .982
    frame.add(casting,lug,1.91,Z-.333,.095,.116,.087,iron)
    frame.add(box,lug,1.912,Z-.384,.083,.047,.031,0xac8252)
    frame.add(rod,lug,1.91,Z-.402,.021,.024,.021,0x643d25,Math.PI/2)
    frame.add(new TorusGeometry(.084,.016,low?5:8,low?16:28),lug,1.83,Z-.366,1,1,1,0x806347)
    frame.add(box,X+side*.592,1.708,Z+.257,.057,.407,.085,iron,0,0,side*.84)
    frame.add(box,X+side*.592,1.717,Z+.304,.023,.409,.019,0x977455,0,0,side*.84)
    frame.add(casting,X+side*.758,1.569,Z+.273,.166,.156,.081,0x725541)
    // Fold the back of the lug against the guide, clear of the blade.
    frame.add(box,X+side*.702,1.569,Z+.216,.062,.149,.101,iron)
    bolt(X+side*.745,1.571,Z+.314,1,.82)

    // Shore rings lie flat against their beds. The iron staples pass
    // through the ring at its near edge and bed deep in the coping.
    for (const distance of [1.15,4.43]) {
      const ax = side > 0 ? COURT.right : COURT.left
      const az = Z-distance-side*.15
      frame.add(box,ax,1.351,az,.137,.041,.115,iron)
      frame.add(new TorusGeometry(.049,.013,5,14,Math.PI),ax,1.366,az,
        1,1,1,0x7b492d,0,.14,0)
      frame.add(new TorusGeometry(.093,.015,low?5:8,low?14:24),ax+.005,1.381,az-.089,
        1,1,1,0x966648,1.55,.085,0)
    }
  }
  frame.add(box, X, Y, Z + .269, 1.57, .148, .069, 0x6e6362)
  for (const dy of [-.083,.083]) {
    frame.add(box, X, Y + dy, Z + .28, 1.64, .026, .088, 0x866049)
    frame.add(box, X, Y + dy, Z + .328, 1.62, .014, .015, 0xb48c60)
  }
  for(const s of [-1,1]) for(const offset of [.26,.62]) {
    frame.add(box,X+s*offset,Y,Z+.316,.072,.154,.034,0x635247)
    bolt(X+s*offset,Y,Z+.336,1,.81,true)
  }
  // Split bush, grease cup and jam nut behind the handwheel.
  const journal=lathe([[.037,.292],[.136,.309],[.167,.313],[.171,.321],
    [.166,.372],[.131,.38],[.104,.408],[.083,.411]],low?14:24)
  frame.add(journal,X,Y,Z,1,1,1,iron,Math.PI/2)
  frame.add(back.pin,X,Y+.17,Z+.344,.031,.086,.031,0x8b724d)
  frame.add(hex,X,Y+.208,Z+.344,.039,.034,.039,0xc39263)
  if(!low)frame.add(front.flange,X,Y+.228,Z+.344,.027,.013,.027,0xd19554)
  frame.add(rod, X, Y, Z + .376, .105, .075, .105, 0x9d7142, Math.PI/2)

  // A streaked, iron-strapped timber drop gate with a continuous rack
  // advancing past the fixed pinion. Coordinates relative to its invert.
  const wood = [0x336377, 0x446e76, 0x345e70, 0x446677, 0x355565]
  for (let i = 0; i < 8; ++i) {
    const x = (i - 3.5) * .171
    planks.add(rounded, x, .97, 0, .168, 1.94, .173, choose(wood), 0, 0, 0, .011)
  }
  // The bevels leave dark grooves on each face. A recessed timber tongue
  // bridges the seven joints so the far water cannot shine through them.
  // The rebate runs to the invert. Stopping at the bevel leaves a
  // daylight gap under each joint when the gate is fully down.
  planks.add(box, 0, .97, 0, 1.24, 1.94, .042, 0x1d2b33)
  for (const y of [.059, .58, 1.365, 1.875]) {
    for (const sign of [-1, 1]) {
      bands.add(box, 0, y, .099 * sign, 1.37, .109, .031, 0x5e5050)
      bands.add(box,0,y+.047,.115*sign,1.34,.014,.013,0xb88050)
      for (let i = -3; i <= 3; ++i) {
        if(sign===1 && i===-1 && y>.9) continue
        bands.add(hex, i * .186, y, .125 * sign, .024, .023, .024, 0xb98d5d, Math.PI/2)
        if (!low) bands.add(washer,i*.186,y,.117*sign,.032,.008,.032,iron,Math.PI/2)
      }
    }
  }
  bands.add(box, 0, .974, .094, 1.365, .066, .027, 0x925640, 0, 0, -.56)
  bands.add(box, 0, .974, -.094, 1.365, .066, .027, 0x925640, 0, 0, .56)
  // The windlass clutch drives a pinion. Tooth pitch and gear angle both
  // use the rack's travel so the teeth mesh during a partial reversal.
  const pitch = .089, teeth = 13, radius = pitch * teeth / TAU
  bands.add(box,-radius-.064,1.74,.167,.08,1.812,.082,iron)
  // Feet bed down on the planks. The rack clears the reinforcing bands
  // by eleven millimetres. The feet also tie its lower end to the blade.
  for(const y of [.934,1.365,1.875]){
    const x=-radius-.064
    bands.add(casting,x,y,.108,.145,.137,.058,0x635050)
    bands.add(washer,x,y,.208,.037,.015,.037,0x523e30,Math.PI/2)
    bands.add(hex,x,y,.217,.024,.019,.024,0xdfa863,Math.PI/2,y)
  }
  bands.add(casting,-radius-.064,2.637,.167,.1,.048,.093,0x916a4f)
  for(let j=0;j<20;j++) {
    bands.add(casting,-radius-.009,.91+j*pitch,.172,.047,.032,.063,0xb98a62)
  }
  for (let j = 0; j < teeth; ++j) {
    const a = j * TAU / teeth
    pinion.add(casting, (radius-.006)*Math.cos(a),(radius-.006)*Math.sin(a),0,.056,.036,.051,0x936646,0,0,a)
  }
  pinion.add(new TorusGeometry(radius-.043,.022,6,39),0,0,0,1,1,1,0x73605a)
  pinion.add(rod,0,0,.079,.046,.219,.046,0xb37d57,Math.PI/2)
  pinion.add(washer,0,0,-.017,.066,.008,.066,0x382b22,Math.PI/2)
  pinion.add(back.nut,0,0,-.024,.043,.014,.043,0xd79848,Math.PI/2)
  pinion.add(back.pin,0,0,-.03,.02,.006,.02,0x735144,Math.PI/2)
  for(let j=0;j<3;j++) pinion.add(box,0,0,0,.318,.03,.029,iron,0,0,j*TAU/6)
  // The brass is worn bright at the grips. Off-centre crank and banding
  // keep the direction of travel legible even from across the causeway.
  const rimSteps = low ? 48 : 88
  const ring = (radius:number, gauge:number, z:number, tint:number, steps:number, sides=6) =>
    wheel.add(new TorusGeometry(radius,gauge,sides,steps),0,0,z,1,1,1,tint)
  ring(WHEEL_RADIUS,.045,0,0xe7a956,rimSteps,low?8:12)
  ring(.454,.011,.009,0x845934,rimSteps)
  if(!low) ring(.527,.005,.034,0xffdc93,rimSteps)
  ring(.145,.016,.021,0xe9b36b,low ? 22 : 36)
  ring(.112,.012,.051,0x744126,low ? 18 : 32)
  const spoke = lathe([
    [.036,.092],[.039,.145],[.041,.158],[.027,.172],[.023,.26],
    [.025,.385],[.036,.415],[.04,.428],[.041,.49],
  ],low?6:12)
  for(let i=0;i<6;i++) {
    const a = (i-2) * TAU/6 + HANDLE_OFFSET
    const x=Math.cos(a), y=Math.sin(a)
    wheel.add(spoke,0,0,0,1,1,1,0xf0bd6f,0,0,a-Math.PI/2)
    for(const p of [.167,.421]) {
      wheel.add(rod,p*x,p*y,0,.044,.013,.044,0x8f5c32,0,0,a-Math.PI/2)
    }
    // Reinforced feet where the cast spokes meet the hand-polished rim.
    wheel.add(casting,.451*x,.451*y,0,.068,.097,.056,0xb3793a,0,0,a-Math.PI/2)
    if(!low){
      wheel.add(rod,.391*x,.391*y,0,.031,.015,.031,0xf5c979,0,0,a-Math.PI/2)
      wheel.add(rod,.18*x,.18*y,0,.035,.007,.035,0xffdaa2,0,0,a-Math.PI/2)
      wheel.add(rod,.499*x,.499*y,-.044,.032,.019,.032,0x6a4422,Math.PI/2)
      wheel.add(hex,.499*x,.499*y,-.058,.026,.016,.026,0xbd9047,Math.PI/2,a)
    }
    wheel.add(washer, .499*x,.499*y,.037,.044,.031,.044,0x794423,Math.PI/2)
    wheel.add(hex, .499*x,.499*y,.056,.029,.029,.029,0xffda88,Math.PI/2,a)
    if(i!==2 && !low){
      wheel.add(rod,.499*x,.499*y,.072,.012,.006,.012,0x845833,Math.PI/2)
      wheel.add(box,.499*x,.499*y,.075,.019,.003,.003,0x392920,0,0,a+.73)
    }
    if(i===2) {
      // Turned cherry grip with a free-running sleeve and brass end cap.
      const grip = lathe([
        [.024,.056],[.024,.082],[.047,.087],[.051,.101],[.04,.123],
        [.042,.178],[.053,.225],[.056,.244],[.045,.261],[.029,.265],
      ],low?9:18)
      wheel.add(grip,.499*x,.499*y,0,1,1,1,0x834023,Math.PI/2)
      for(const t of [.094,.238,.261]) {
        const r=t===.261?.043:.054
        wheel.add(rod,.499*x,.499*y,t,r,.013,r,0xf1c674,Math.PI/2)
      }
      for(const t of [.119,.14,.161,.182]) {
        wheel.add(rod,.499*x,.499*y,t,.043,.005,.043,0x502617,Math.PI/2)
      }
      wheel.add(hex,.499*x,.499*y,.275,.023,.024,.023,0xb67b38,Math.PI/2)
      wheel.add(rod,.499*x,.499*y,.286,.012,.009,.012,0xffdf9c,Math.PI/2)
    }
  }
  // Raised ribs around the clutched bearing, with a keyed central axle.
  const bearing = lathe([
    [.074,-.084],[.095,-.065],[.109,-.047],[.11,.046],
    [.098,.064],[.092,.079],[.082,.089],[.0,.089],
  ],low?12:26)
  wheel.add(bearing,0,0,0,1,1,1,0x925129,Math.PI/2)
  ring(.085,.008,.088,0xffcd7a,low?18:32)
  // The locking ring seats on the bearing behind the split pin.
  wheel.add(washer,0,0,.087,.078,.018,.078,0x6a401f,Math.PI/2)
  wheel.add(front.nut,0,0,.098,.061,.031,.061,0xe2a355,Math.PI/2)
  wheel.add(front.pin,0,0,.114,.033,.013,.033,0x96522d,Math.PI/2)
  wheel.add(box,0,0,.121,.047,.008,.008,0x3b2b21,0,0,-.4)
  if(!low) for(let i=0;i<24;++i) {
    const a=TAU*i/24
    wheel.add(box,.119*Math.cos(a),.119*Math.sin(a),-.026,.041,.014,.037,0x8c5b32,0,0,a)
  }
  const group = new Group()
  group.name = 'Sluice court'
  const growth = foulCourt(group,low,stone)
  const finish = gateFinish(ctx)
  const { steel, brass, masonry, oak } = finish
  stone.finish(group, 'Tide-worn court', masonry)
  frame.finish(group, 'Fixed guides and windlass', steel)
  const blade = planks.finish(group, 'Drop gate', oak)
  const rack = bands.finish(group, 'Lifting rack', steel)
  const crank = wheel.finish(group, 'Brass handwheel', brass)
  const cog = pinion.finish(group, 'Rack pinion', steel)
  cog.position.set(X, Y, Z+.172)
  crank.position.set(X, Y, WHEEL_Z)
  ctx.scene.add(group)
  courtCaps.set(ctx,caps)
  return { group, growth, finish, blade, rack, cog, crank, pitch, radius }
}

export function createGate(ctx: Context, _film?: MeshStandardMaterial): System {
  const { group, growth, finish, blade, rack, cog, crank, pitch, radius } = assembleGate(ctx)
  const { brass, spark } = finish
  const hand = windlass(ctx.sim)
  handwheels.set(ctx, hand)
  function setPose(fraction: number) {
    blade.position.set(X, -.52 + 1.5 * fraction, Z)
    rack.position.copy(blade.position)
    cog.rotation.z = Math.PI + (.91 + .5*pitch + blade.position.y - Y) / -radius
    crank.rotation.z = hand.angle
    const waiting = ctx.keeper.waiting && fraction < .05 && ctx.sim.court > ctx.sim.sea + .08
    const t = ctx.controls.reduced ? 0 : ctx.sim.time * 2.95
    const shine = ctx.controls.reduced ? .45 : Math.pow(.5 + .5 * Math.cos(t), 5)
    const angle = 1.85 + 1.18 * Math.sin(t)
    const bearing = hand.held ? HANDLE_OFFSET : angle - hand.angle
    spark.set(.5 * Math.cos(bearing), .5 * Math.sin(bearing), hand.held ? 1.14 : waiting ? 2.4 * shine : .13)
    brass.emissiveIntensity = hand.held ? .12 : waiting ? .087 : .026
  }
  setPose(hand.lift)
  return {
    update: hand.update,
    render(_dt, alpha) { setPose(hand.show(alpha)) },
    reset() {
      hand.reset()
      setPose(hand.lift)
    },
    dispose() {
      handwheels.delete(ctx)
      courtCaps.delete(ctx)
      group.removeFromParent()
      for (const mesh of group.children) (mesh as Mesh).geometry.dispose()
      growth.dispose()
      finish.dispose()
    },
  }
}
