import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DynamicDrawUsage,
  LatheGeometry, MathUtils, Mesh, MeshStandardMaterial, type Object3D, Quaternion, Sphere,
  TorusGeometry, TubeGeometry, Vector2, Vector3, type Vector4,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { harborPost, castWeather } from './piles'
import type { Sim, Story } from '../api'
import type { Dinghy } from './physics'
import { bed as surveyedBed, roadWidth, roadX, roadY } from '../layout'
import { BRONZE, CORD, IRON, OAK, STONE, TOW } from './wear'

/** Bearing point on the outboard lip of the iron shackle. */
export function tiePoint(index: number, bed: (x: number, z: number) => number) {
  const [x, z] = [[-5.23, -2.66], [-5.32, -15.64], [-3.71, -25.61]][index]
  return new Vector3(x, bed(x, z) + .88, z - .18)
}

/** Keep the cleat off the landing stone and on the outboard face of
 * the left curb, where the line cannot snag the dog's front paws. */
export function landingEye() {
  const z = -27.10
  return new Vector3(roadX(z) - .5 * roadWidth(z) - .034, roadY(z) + .34, z)
}

// A pair of straps on the timber knee carries a vertical guide, clear of
// both the cleat horns and the skiff as the stern swings into its berth.
const bitts = new Vector3(11.764,2.793,-25.241)
const pickup = new Vector3(11.22,2.38,-25.627)
const railX = -.10, railZ = -.218, stepY = .202
// Exit from the bronze fairlead and the first unsupported section. Both
// sweeps meet on the same circle, even when they update at different rates.
const throat = new Vector3(.040,.012,.016)
const lead = new Vector3(.047,.015,.020)
const leadAxis = lead.clone().normalize()
const leadSide = new Vector3(0,0,-1)

/** Salt-checked oak, iron hoops, tide marks and the last few turns
 * of old cable, combined into one static batch shared by all three posts. */
export function bollards(boats: Dinghy[], low = false, sim?: Sim) {
  const parts: BufferGeometry[] = []
  // The timber knee has its own sequence. Keep its original tool marks
  // when the number of vertices in the shoreward posts changes.
  let seed = low ? 589710170 : -679945156
  function random() {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
  for (const boat of boats) {
    const { x, y, z } = boat.anchor
    function add(shape: BufferGeometry, color: string, dx: number, dy: number, dz: number,
                 rough = 0, kind = STONE, u = 1, v = 1) {
      // When both ends land on the turning axis, the first and last
      // triangles of each sector have two coincident corners. Trim before
      // expanding the lathe, after any reshaping and normal computation.
      let sector = 0
      if (shape instanceof LatheGeometry && kind!==CORD) {
        const {points,segments} = shape.parameters
        if (points[0].x===0 && points.at(-1)!.x===0) {
          const ids = shape.index!.array
          sector = 6*(points.length-2)
          for (let i=0; i<segments; i++) {
            const from = i*(sector+6)+3
            ids.copyWithin(i*sector,from,from+sector)
          }
          shape.setIndex(new BufferAttribute(ids.subarray(0,segments*sector),1))
        }
      }
      // Keep the shared vertices of the turns. Randomising individual
      // triangles on the rope leaves sawteeth across its smooth crowns.
      const g = shape.index && kind!==CORD ? shape.toNonIndexed() : shape
      const attr = g.getAttribute('position')
      const uv = g.getAttribute('uv')
      const stock = new Float32Array(attr.count * 2)
      const colors = new Float32Array(attr.count * 3)
      const base = new Color(color)
      let tint = 1
      for (let i = 0; i < attr.count; i++) {
        const a = attr.getX(i), b = attr.getY(i), c = attr.getZ(i)
        // Keep one tint and three grain draws for each omitted triangle.
        if (sector && i%sector===0) for(let k=0;k<4;k++) random()
        if (kind!==CORD && i % 3 === 0) tint = .95 + .095 * random()
        const warp = 1 + rough * Math.sin(a * 39 + b * 29 - c * 13)
        attr.setXYZ(i, a * warp + x + dx, b + y + dy, c * warp + z + dz)
        const h = b + dy
        const wet = Math.max(0,Math.min(1,(-.17 - h + .032*Math.sin(a*39 + c*71))*2.75))
        const f = tint * (.916 + random() * .16) * (1 - .57*wet)
        colors[i*3] = base.r*f
        colors[i*3+1] = base.g*f
        colors[i*3+2] = base.b*f
        stock[i*2] = kind
        if (kind === CORD) stock[i*2+1]=1
        const s = uv.getX(i), t = uv.getY(i)
        if (kind===OAK) uv.setXY(i,t*u,s*v)
        else uv.setXY(i,s*u,t*v)
        if (sector && (i+1)%sector===0) for(let k=0;k<4;k++) random()
      }
      g.setAttribute('stock',new BufferAttribute(stock,2))
      g.setAttribute('color', new BufferAttribute(colors, 3))
      if (kind === STONE) g.computeVertexNormals()
      // The fixed shore posts share their edge vertices. Keep their index
      // in the merged batch alongside the individual cleat triangles.
      if (!g.index) g.setIndex(new BufferAttribute(Uint16Array.from({ length: attr.count }, (_,i)=>i), 1))
      parts.push(g)
    }
    if (boat.towed) {
      // Driftwood knee let into the curb. Two dark iron hoops are pinned
      // over it. The cast horns bend up and taper towards their round ends.
      const knee = '#706557', iron = '#66615b', brass = '#988566'
      const pin = (r:number,h:number) => new CylinderGeometry(r,r,h,low?7:13)
      const turned = (section:number[][],n=24) => new LatheGeometry(section.map(a=>new Vector2(a[0],a[1])),low?Math.ceil(n*.6):n)
      const post = .175
      add(new CylinderGeometry(.122,.137,.391,low?13:23,low?3:7),knee,post,-.176,0,.035,OAK,.9,3)
      for (let i=0; i<(low?5:15); i++) {
        const a=i*2.4, r=.126+.004*random()
        const h=.058+.155*random()
        add(new CylinderGeometry(.0006,.0025,h,4),i%3?'#3f332c':'#9d8b70',
          post+r*Math.cos(a),-.072-h*.41,r*Math.sin(a),0,OAK,.38,1)
      }
      for(const mid of [-.192,-.029]) {
        const radius = mid<-.1 ? .139 : .133
        add(turned([[radius-.013,-.021],[radius,-.019],[radius+.002,.014],[radius-.002,.019],[radius-.018,.023]]),
          iron,post,mid,0,.008,IRON,3,.19)
        for(let i=0;i<7;i++) {
          const a=i*Math.PI*2/7
          const stud=new CylinderGeometry(.012,.014,.009,7).rotateX(Math.PI*.5).rotateY(a)
          add(stud,i%3?brass:iron,post+radius*Math.sin(a),mid,radius*Math.cos(a),0,IRON,.16,.2)
        }
      }
      add(turned([[0,-.018],[.136,-.01],[.145,.002],[.147,.025],[.138,.038],[.091,.041],
        [.075,.05],[.062,.079],[.059,.144],[.075,.166],[.062,.189],[.015,.192],[0,.192]]),
        iron,post,0,0,.006,IRON,3,1.2)
      for(let i=0;i<4;i++){
        const a=i*Math.PI*.5+.36
        add(pin(.013,.024),brass,post+Math.sin(a)*.115,.04,Math.cos(a)*.115,0,BRONZE,.23,.16)
      }
      const horn=turned([[0,-.27],[.016,-.266],[.025,-.25],[.031,-.164],[.042,-.081],[.049,-.04],
        [.052,0],[.045,.052],[.036,.124],[.024,.253],[.018,.264],[0,.27]],16)
      const shape = horn.getAttribute('position')
      for(let i=0;i<shape.count;i++) {
        const y=shape.getY(i)
        shape.setZ(i,shape.getZ(i)-.83*y*y)
      }
      horn.computeVertexNormals()
      add(horn.rotateX(Math.PI*.5).rotateY(.30),iron,post,.189,0,0,IRON,1.2,2.57)
      // A clevis across the foot of the strop. Seat both jaws in the knee
      // strap and pass the transverse pin through the eye of the splice.
      const bolt = Math.atan2(-.28,.96)
      for (const s of [-1,1]) {
        const px=-.014-.008*s, pz=-.004+.027*s
        const jaw=new CatmullRomCurve3([new Vector3(.075,-.028,pz),new Vector3(.028,-.015,pz),
          new Vector3(px+.012,.001,pz),new Vector3(px-.004,.008,pz)])
        add(new TubeGeometry(jaw,low?4:7,.010,low?5:8),iron,0,0,0,0,IRON,.56,.35)
        add(pin(.011,.009).rotateX(Math.PI*.5).rotateY(bolt),brass,
          px-.002*s,.006,pz+.009*s,0,BRONZE,.29,.18)
      }
      add(pin(.006,.081).rotateX(Math.PI*.5).rotateY(bolt),brass,-.014,.006,-.004,0,BRONZE,.42,.33)
      const cord = [new Vector3(.03,.003,.024), new Vector3(.032,.046,.025), new Vector3(.049,.066,.041)]
      for (let j=0; j<=44; j++) {
        const a=2.68-j*.328, r=.0755+.005*Math.max(0,1-.12*j)
        cord.push(new Vector3(post+r*Math.cos(a),.062+.00171*j+.0016*Math.sin(1.4*a),r*Math.sin(a)))
      }
      cord.push(new Vector3(.256,.144,.043),new Vector3(.284,.124,.069),
        new Vector3(.285,.068,.091),new Vector3(.27,.024,.115),new Vector3(.243,-.141,.126))
      const path = new CatmullRomCurve3(cord)
      add(new TubeGeometry(path,low?48:96,.016,low?6:8),'#a38c6a',0,0,0,0,CORD,path.getLength()/.172,1)
      add(pin(.017,.029).rotateZ(-.16).translate(.245,-.127,.125),'#513b2a',0,0,0,0,CORD,.062,1)
      for (let i=0;i<6;i++) {
        add(new CylinderGeometry(.002,.0008,.035+.03*random(),4).rotateZ((random()-.5)*.65),
          '#998463',.237+random()*.018,-.153,.12+.014*random(),0,CORD)
      }
      // A narrow pin on the near lip of the refuge takes the return line.
      // Its timber foot and shoulder are both collared with iron.
      const dx = bitts.x-x, dy = bitts.y-y, dz = bitts.z-z
      const bracket = new CylinderGeometry(.052,.061,.73,low?6:9).rotateX(Math.PI*.5)
      add(bracket,knee,dx,1.604-y,dz-.271,.012,OAK,1,1.8)
      const stay=new Vector3(.233,.392,.574)
      const angle=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),stay.clone().normalize())
      add(pin(.026,stay.length()).applyQuaternion(angle),iron,
        dx-stay.x*.5,1.59-y-stay.y*.5,dz-stay.z*.5,.007,IRON,1.2,2)
      add(pin(.068,.051).rotateX(Math.PI*.5),iron,dx,1.604-y,dz+.08,0,IRON)
      const timber=turned([[0,-1.226],[.051,-1.226],[.05,-1.104],[.045,-.19],[.041,.071],
        [.035,.082],[0,.083]],13)
      // Follow the height of the oak. Almost a metre of shaft shares
      // a single pair of lathe rows, right beside an 11 mm bevel.
      const shaft=timber.getAttribute('position'), grain=timber.getAttribute('uv')
      for(let j=0;j<shaft.count;j++)grain.setY(j,.31+2.24*shaft.getY(j))
      add(timber,'#765f49',dx,dy,dz,.029,OAK,1,1)
      add(turned([[.05,-1.2],[.056,-1.2],[.056,-1.015],[.052,-1.003],[.046,-1.003]],12),
        iron,dx,dy,dz,.014,IRON,1.4,1.2)
      add(turned([[.042,-.108],[.05,-.106],[.05,-.064],[.042,-.059],
        [.042,.023],[.048,.028],[.048,.056],[.04,.061]],13),iron,dx,dy,dz,0,IRON)
      for(const h of [-1.053,-.085]) {
        add(pin(.013,.027).rotateX(Math.PI*.5),brass,dx,dy+h,dz+.054,0,BRONZE)
      }
      // Two riding turns, a locking tuck under the standing part, and a
      // short bound tail. The crossing is a full diameter off the timber.
      const turns: Vector3[] = []
      for(let j=0;j<=38;j++) {
        const a = -.61+j*.32, r=.056+.001*Math.sin(2.7*a)
        const h = -.0015*j+.001*Math.sin(a)+.007*Math.min(1,j/3)
        turns.push(new Vector3(r*Math.sin(a),h,r*Math.cos(a)))
      }
      turns.push(new Vector3(-.024,-.056,.058),new Vector3(-.003,-.054,.073),
        new Vector3(.014,-.043,.081),new Vector3(.021,-.027,.082),
        new Vector3(.019,-.010,.083),new Vector3(.011,.006,.084),
        new Vector3(-.004,.014,.085),new Vector3(-.020,.011,.082),
        new Vector3(-.031,-.001,.078),new Vector3(-.035,-.016,.076),
        new Vector3(-.032,-.033,.079),new Vector3(-.022,-.051,.087),
        new Vector3(-.002,-.073,.094),
        new Vector3(.029,-.112,.084),new Vector3(.037,-.171,.068))
      // Move a few rings from the straight tail to the tighter turn.
      // Sample the tangents and the grain at the same stations.
      function station(u:number) {
        return u<.565 ? u*.62/.565 : u<.94 ? .62+(u-.565)*.25/.375 : 1-(1-u)*.13/.06
      }
      class Hitch extends CatmullRomCurve3 {
        override getUtoTmapping(u:number,distance:number) {
          return super.getUtoTmapping(station(u),distance)
        }
      }
      const belayed = new Hitch(turns)
      const hitch=new TubeGeometry(belayed,low?40:68,.014,low?6:8)
      const binding=hitch.getAttribute('uv')
      for(let j=0;j<binding.count;j++)binding.setX(j,station(binding.getX(j)))
      add(hitch,'#b09873',dx,dy,dz,0,CORD,belayed.getLength()/.173,1)
      const tip=turns[turns.length-1], along=belayed.getTangent(1)
      const face=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),along)
      add(pin(.0158,.025).applyQuaternion(face).translate(tip.x,tip.y,tip.z),
        '#563e2c',dx,dy,dz,0,CORD,.1,1)
      for(let i=0;i<(low?4:8);i++) {
        const a=i*2.4, h=.019+.016*(1+Math.sin(a*.63))
        add(new CylinderGeometry(.0007,.004,h,4,1,true).translate(0,.5*h,.008)
          .rotateX(.23+.2*Math.sin(a)).rotateY(a).applyQuaternion(face).translate(tip.x,tip.y,tip.z),
          i%3?'#937a54':'#bc9c78',dx,dy,dz,0,CORD,.11,1)
      }
      const slope = Math.atan2(railX-post,railZ)
      for (const h of [-.192,-.029]) {
        add(pin(.019,.241).rotateX(Math.PI*.5).rotateY(slope),iron,-.013,h,-.149,0,IRON,.37,1)
        add(pin(.032,.039),brass,railX,h,railZ,0,BRONZE,.42,.28)
      }
      // Rolled stops keep the sliding fairlead captive at both tides.
      add(turned([[0,-.232],[.019,-.232],[.021,-.213],[.021,.002],[.041,.006],[.043,.017],
        [.042,.022],[.021,.025],[.021,.888],[.04,.89],[.046,.899],[.043,.918],[.031,.93],[0,.935]],14),
        '#726455',railX,0,railZ,0,IRON,.62,5)
      add(pin(.029,.033),brass,railX,.87,railZ,0,BRONZE,.5,.24)
      continue
    }
    // Turn each post so the eye is on its actual bearing.
    const heading = [.15,-1.1,-1.26][boat.index]
    parts.push(harborPost(boat.index, low).rotateY(heading).translate(x,y,z))
  }
  const geometry = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: .81 }))
  if (sim) castWeather(mesh.material,sim)
  mesh.name = 'Mooring irons'
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** Fit a hanging parabola to the length actually paid out. The small-sag
 * shortcut alone loses over 30 centimetres on the nearest stranded boat.
 * Two corrections use the arc length and its derivative, sampled together. */
function suspended(span:number, dy:number, cable:number) {
  const slack = cable - span
  if (slack <= 0) return 0
  const run2 = Math.max(.0001,span*span - dy*dy)
  let sag = Math.sqrt(.375 * slack * span * span*span / run2)
  for (let j=0;j<2;j++) {
    let arc=0, gradient=0
    for (let k=0;k<12;k++) {
      const slope = (2*k-11)/3
      const h = dy + slope*sag
      const part = Math.sqrt(run2+h*h)
      arc += part
      gradient += slope*h/part
    }
    sag -= (arc - 12*cable)/Math.max(.001,gradient)
  }
  return Math.max(0,sag)
}

type ReturnLine = { points: Float32Array, visible: boolean }
const travellers = new WeakMap<Object3D, { tow: Vector3[], bight: Float32Array, line: ReturnLine }>()

/** A hollow float slides along the iron and carries a standing fairlead
 * above the waves. A short strop under its socket runs down to the fixed
 * shackle. The running part passes through the eye to the keeper. */
function fairlead(end: Vector3, low: boolean) {
  const eye = new TorusGeometry(.048,.0145,low?6:8,low?14:18)
    .rotateY(Math.atan2(lead.x,lead.z)).translate(end.x+.026,.025,end.z+.010)
  const socket = new LatheGeometry([[.013,-.067],[.022,-.067],[.024,-.059],[.021,-.047],
    [.029,-.04],[.025,-.025],[.015,-.022]].map(([r,h])=>new Vector2(r,h)),low?8:12)
    .translate(end.x+.026,0,end.z)
  const arm = new CylinderGeometry(.017,.019,.217,low?6:10)
    .rotateX(Math.PI*.5).rotateY(Math.atan2(railX-.026,railZ))
    .translate(end.x+.026+(railX-.026)*.42,-.044,end.z+railZ*.42)
  const float = new LatheGeometry([[.024,-.177],[.044,-.177],[.072,-.146],[.076,-.124],
    [.076,-.074],[.071,-.053],[.048,-.037],[.048,-.025],[.024,-.025],[.024,-.177]]
    .map(([r,h])=>new Vector2(r,h)),low?9:14).translate(end.x+railX,0,end.z+railZ)
  const g = mergeGeometries([eye,arm,float,socket])
  eye.dispose()
  socket.dispose()
  arm.dispose()
  float.dispose()
  return g
}

function swell(x:number, z:number, time:number) {
  const phase = z*2.6+x*.88+Math.sin(x*1.18+z*.25)*.68-time*2.55
  const gust = Math.sin(z*1.84-x*.44-time*1.9)
  return .028*(Math.sin(phase)+.55*gust+.29*Math.sin(phase*1.77+gust))
}

// Only the suspended part follows the parabola. Stop at the first ring
// that shifts onto the sand, before the complicated lateral bends.
const painters = new WeakMap<Dinghy, {
  eye:Vector3, sag:number, span:number, free:number, visible:boolean
}>()

/** First descending crossing of the rendered painter. Store the direction
 * down the line attenuated by immersion. The sea keeps moving even when
 * the eye and its cached geometry are stationary. */
export function painterContact(boat:Dinghy,sim:Sim,level:number,time:number,out:Vector4) {
  out.set(0,0,0,0)
  const line=painters.get(boat)
  if(!line?.visible || boat.flotation<.5)return
  const {eye,sag,span,free}=line, end=boat.anchor
  const dx=end.x-eye.x, dz=end.z-eye.z, dy=end.y-eye.y
  const run=Math.sqrt(dx*dx+dz*dz)
  if(run<.001)return
  // Most of the line is nowhere near the surface. Evaluate the swell
  // only at the rings near the water and within the existing wake patch.
  let prior=0, attenuation=0, surface=0, depth=0
  for(let j=1;j<=free;j++) {
    const t=j/span, y=eye.y+t*(dy-4*(1-t)*sag)
    if(t*run>1)return
    if(y>level+.095)continue
    if(!attenuation) {
      const w=sim.sample(eye.x+t*dx,eye.z+t*dz)
      if(w.depth<.16)return
      depth=w.depth
      surface=w.surface
      attenuation=MathUtils.smoothstep(depth,-.06,.59)
      const u=(j-1)/span
      prior=eye.y+u*(dy-4*(1-u)*sag)-surface-attenuation*swell(eye.x+u*dx,eye.z+u*dz,time)
    }
    const gap=y-surface-attenuation*swell(eye.x+t*dx,eye.z+t*dz,time)
    if(gap<=0 && prior>0) {
      const at=(j-1+prior/(prior-gap))/span
      const strength=MathUtils.smoothstep(depth,.16,.41)*MathUtils.smoothstep(boat.flotation,.5,.91)
        *MathUtils.smoothstep((prior-gap)*span/run,.14,.55)
        *(1-MathUtils.smoothstep(at*run,.63,.9))
      out.set(eye.x+at*dx,eye.z+at*dz,dx*strength/run,dz*strength/run)
      return
    }
    prior=gap
  }
}

/** Capture once after the fleet is built. The samples remain in place as
 * the stern swings, the line sags or a running game is restarted. */
export function towPath(scene: Object3D): readonly Vector3[] {
  const lines = scene.getObjectByName('Hemp moorings')
  return lines && travellers.get(lines)?.tow || []
}

/** Nine packed xyz centres for the contact shade, from the curb towards the
 * pin. Bind once after the fleet is built. The keeper updates them in place. */
export function bightPath(scene: Object3D): Float32Array | undefined {
  const lines = scene.getObjectByName('Hemp moorings')
  return lines && travellers.get(lines)?.bight
}

/** The same working span used to weave the keeper's line. The nine
 * shadow centres miss both places where it meets a rising tide. */
export function returnLine(scene: Object3D): ReturnLine | undefined {
  const lines = scene.getObjectByName('Hemp moorings')
  return lines && travellers.get(lines)?.line
}

// The fleet and keeper write at different times. Union their vertex spans
// until a draw consumes them, even if the mesh is culled for many frames.
function dirtySpan(attribute: BufferAttribute) {
  const range = {start:0,count:0}
  // Three clears ranges after subData, but the initial upload and a restored
  // context both use bufferData, which replaces the entire buffer.
  attribute.onUpload(()=>attribute.clearUpdateRanges())
  return (first:number, end:number) => {
    let start = first * attribute.itemSize, stop = end * attribute.itemSize
    if (attribute.updateRanges.length) {
      start = Math.min(start,range.start)
      stop = Math.max(stop,range.start+range.count)
    } else {
      attribute.updateRanges.push(range)
      attribute.needsUpdate = true
    }
    range.start = start
    range.count = stop-start
  }
}

/** Moving lines are a single indexed mesh. Its topology and buffers never
 * change, including during a reset. A suspended parabola approximates the
 * catenary. On the sand the remaining slack bows sideways. */
export function mooringLines(boats: Dinghy[], bed: (x: number, z: number) => number, low = false) {
  const span = low?36:56, sides = low?10:13
  const fold = 7, segments = span + fold*2
  const guide = new Vector3()
  const rescue = boats.find(boat=>boat.towed)
  const slider = rescue && fairlead(rescue.anchor,low)
  const lineSize = (segments + 1) * sides, keeperBase = boats.length * lineSize
  const reach = low ? 24 : 32, tailRing = reach + (low ? 6 : 8)
  const lineCount = keeperBase + (rescue ? (tailRing+1)*sides : 0)
  const sliderCount = slider?.getAttribute('position').count ?? 0
  const heights = new Float32Array(sliderCount)
  const n = lineCount + sliderCount
  const points = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage)
  const normals = new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage)
  const colors = new BufferAttribute(new Float32Array(n * 3), 3)
  const stock = new BufferAttribute(new Float32Array(n * 2), 2).setUsage(DynamicDrawUsage)
  const uv = new BufferAttribute(new Float32Array(n * 2), 2).setUsage(DynamicDrawUsage)
  const markPoints = dirtySpan(points), markNormals = dirtySpan(normals)
  const markUV = dirtySpan(uv), markStock = dirtySpan(stock)
  function markDress(first:number,end:number) {
    markUV(first,end)
    markStock(first,end)
  }
  function markLine(first:number,end:number) {
    markPoints(first,end)
    markNormals(first,end)
    markDress(first,end)
  }
  const cos = Float32Array.from({length:sides}, (_,i)=>Math.cos(i*Math.PI*2/(sides-1)))
  const sin = Float32Array.from({length:sides}, (_,i)=>Math.sin(i*Math.PI*2/(sides-1)))
  const path = Array.from({ length: segments + 1 }, () => new Vector3())
  const shift = new Float32Array(span+1), clearance = new Float32Array(span+1)
  const index: number[] = []
  const half = span*.5, towRun = span-9, mouth = fold+towRun+5
  for (let b = 0; b < boats.length; b++) {
    const tow = boats[b].towed
    const base = new Color(tow ? '#d6b78a' : '#ae9068')
    for (let j = 0; j <= segments; j++) {
      const start = (b * (segments + 1) + j) * sides
      for (let k = 0; k < sides; k++) {
        const i = start + k
        const tail = j<fold || j>fold+span
        const f = (tail || (tow && j>mouth) ? .66 : 1) * (1 + .067*Math.sin(2.87 * (k%(sides-1)) + j * 1.082))
        colors.setXYZ(i,base.r*f,base.g*f,base.b*f)
        stock.setXY(i,TOW,0)
        const next = i+1
        if (j < segments && k < sides-1 && !(tow && j===mouth))
          index.push(i, next, i + sides, next, next + sides, i + sides)
      }
    }
  }
  if (rescue) {
    const rope = new Color('#d6b78a')
    for (let j=0; j<=tailRing; j++) for (let k=0; k<sides; k++) {
      const i = keeperBase + j*sides+k
      const light = .98+.07*Math.sin(j*1.17+2.76*(k%(sides-1)))
      colors.setXYZ(i,rope.r*light,rope.g*light,rope.b*light)
      stock.setXY(i,TOW,.13)
      if (j<tailRing && k<sides-1) index.push(i,i+1,i+sides,i+1,i+1+sides,i+sides)
    }
  }
  if (slider) {
    const bronze = new Color('#c0985d'), copper = new Color('#97573d')
    const p = slider.getAttribute('position'), normal = slider.getAttribute('normal')
    const tex = slider.getAttribute('uv'), faces = slider.index!
    for (let j=0;j<sliderCount;j++) {
      const i = lineCount+j
      const c = p.getY(j)<-.12 ? copper : bronze
      heights[j] = p.getY(j)
      points.setXYZ(i,p.getX(j),0,p.getZ(j))
      normals.setXYZ(i,normal.getX(j),normal.getY(j),normal.getZ(j))
      uv.setXY(i,tex.getX(j),tex.getY(j))
      colors.setXYZ(i,c.r,c.g,c.b)
      stock.setXY(i,BRONZE,0)
    }
    for (let j=0;j<faces.count;j++) index.push(lineCount+faces.getX(j))
    slider.dispose()
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', points)
  geometry.setAttribute('normal', normals)
  geometry.setAttribute('color', colors)
  geometry.setAttribute('uv',uv)
  geometry.setAttribute('stock',stock)
  geometry.setIndex(index)
  geometry.boundingSphere = new Sphere(new Vector3(0, 1, -15), 17)
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true, roughness: .84 }))
  mesh.name = 'Hemp moorings'
  mesh.receiveShadow = true
  const tow = rescue ? Array.from({length:9},()=>new Vector3()) : undefined
  // Eight rope stations plus the fixed eye form the nine pointer targets.
  // If the mesh is hidden, only those stations need wave and bed samples.
  const pickupRings = Array.from({length:8},(_,j) =>
    Math.round((j<=4 ? half*j : half*4+(towRun+3-half)*(j-4))*.25))
  // The lantern catches the first descending span above the curb. Keep
  // the remaining samples close to the bends along the stones.
  const bightRings = low ? [7,8,10,11,12,13,15,16,17] : [9,10,13,14,16,17,20,21,22]
  const bight = tow && new Float32Array(bightRings.length*3)
  const line = tow && { points: new Float32Array(tailRing*3), visible: true }
  if (tow && bight && line) travellers.set(mesh,{tow,bight,line})
  const a = new Vector3(), tangent = new Vector3(), perpendicular = new Vector3()
  const side = new Vector3(), normal = new Vector3(), across = new Vector3()
  // Turn the cork blank to a fixed profile around the line. The final
  // narrow stations are the bound neck and the bare line at the bore.
  const steps = low ? [.0,.056,.096,.121,.133,.161] : [.0,.044,.078,.103,.121,.131,.148,.161]
  const widths = low ? [.086,.082,.067,.043,.027,.020] : [.086,.084,.077,.064,.044,.027,.026,.020]
  const slopes = low ? [0,.20,.66,1.42,.22,0] : [0,.113,.33,.76,1.56,.46,.07,0]
  const neck = steps.length-1, blend = low ? 9 : 18, middleRing = fold+half
  const corkAxis = new Vector3()
  const sleeve = Array.from({length:blend*2+1},()=>new Vector3())
  const distanceAlong = new Float64Array(blend+1), correction = new Float64Array(blend*2+1)
  function turnCork(slant:number) {
    const centre=path[middleRing]
    sleeve[blend].copy(centre)
    corkAxis.subVectors(path[middleRing+1],path[middleRing-1]).normalize()
    // At the low stop the pull comes round the offset guide. The cork
    // bears on the lower leg and the dry bight sets away from the curb.
    corkAxis.x+=.17*slant
    corkAxis.normalize()
    for(let sign=-1;sign<=1;sign+=2) {
      let extent=0, edge=0
      for(let k=1;k<=blend;k++) {
        const i=middleRing+sign*k
        extent+=path[i].distanceTo(path[i-sign])
        distanceAlong[k]=extent
      }
      const fit=Math.min(1,extent/(.161+.003*(blend-neck)))
      for(let k=1;k<=neck;k++) {
        const i=blend+sign*k
        edge=steps[k]*fit
        sleeve[i].copy(centre).addScaledVector(corkAxis,sign*edge)
        correction[i]=sign*(edge-distanceAlong[k])
      }
      // Redistribute the spare stations along the original curve instead
      // of leaving a long chord across a crest. Only the displayed sleeve
      // changes. Keep the physical samples and paid-out length untouched.
      // Match the angle as well as the centre where the hemp emerges
      // from the cork. Ease back to the sampled curve within 44 cm.
      let j=1
      while(j<blend && distanceAlong[j]<edge)j++
      const prev=path[middleRing+sign*(j-1)]
      across.subVectors(path[middleRing+sign*j],prev).normalize()
      perpendicular.subVectors(sleeve[blend+sign*neck],prev)
        .addScaledVector(across,distanceAlong[j-1]-edge)
      across.negate().addScaledVector(corkAxis,sign)
      const free=Math.max(.001,Math.min(.44,extent-edge))
      for(let k=neck+1;k<blend;k++) {
        const i=blend+sign*k, f=(k-neck)/(blend-neck), t=f*(.57+.43*f), s=edge+t*(extent-edge)
        while(j<blend && distanceAlong[j]<s)j++
        const u=(s-distanceAlong[j-1])/Math.max(.00001,distanceAlong[j]-distanceAlong[j-1])
        const p=sleeve[i].lerpVectors(path[middleRing+sign*(j-1)],path[middleRing+sign*j],u)
        const a=Math.min(1,(s-edge)/free), b=(1-a)*(1-a)
        p.addScaledVector(perpendicular,b*(1+2*a)).addScaledVector(across,b*a*free)
        // The hanging part takes a set in the direction of its weight.
        const bow=slant*b*a*a
        p.x-=.196*bow
        p.y-=.164*bow
        correction[i]=sign*(s-distanceAlong[k])
      }
      sleeve[blend+sign*blend].copy(path[middleRing+sign*blend])
    }
  }
  // Fixed berths have a static bed and shackle.
  const fixed = boats.map(boat=>{
    if(boat.towed)return null
    const line={eye:new Vector3(NaN,0,0),sag:0,span,free:0,visible:false}
    painters.set(boat,line)
    return line
  })
  // Fold the end back through the shackle and taper its tail into the
  // standing part under the whipping. Keep the eye on the true anchor.
  const tucked = [-.8,-1.02,-.63,.38,1.98,3.68,5.23]
  const lift = [.32,1.11,1.84,2.07,1.76,1.22,0]
  let pull = 0, last = -1, sliderY = -Infinity
  let returnLevel=-Infinity, returnTime=0, returnWave:((x:number,z:number)=>number)|undefined
  // Work reaches the palm before the offshore span straightens. These
  // two responses advance on simulation ticks, including missed draws.
  let handLoad=0, spanLoad=0, hauling=false
  const dryEye = new Vector3()
  let drySag = NaN, lastSlant = 0, lastSweep=0
  // Nine stations put one sample exactly under the cork. Limit the
  // tangents at each crest so the dry-span bound holds between samples.
  const waveY=new Float64Array(9), waveSlope=new Float64Array(9)
  function towWave(t:number) {
    const i=Math.min(7,Math.floor(8*t)), u=8*t-i, v=1-u
    return waveY[i]+(waveY[i+1]-waveY[i])*u*u*(3-2*u)
      +u*v*(v*waveSlope[i]-u*waveSlope[i+1])
  }
  function guideHeight(end:Vector3,surface:number,time:number) {
    return end.y+Math.max(stepY,Math.min(.88,surface+swell(end.x+railX,end.z+railZ,time)+.122-end.y))
  }
  function splice(root: number, step:number, r:number, fixed = false) {
    const knot = path[root]
    tangent.subVectors(path[root+step],knot).normalize()
    // The splice through the lower shackle does not swivel with the skiff.
    if (fixed) perpendicular.set(.96,0,.28)
    else perpendicular.crossVectors(tangent,side).normalize()
    for (let j=0;j<fold;j++) {
      path[root-step*(j+1)].copy(knot).addScaledVector(tangent,r*tucked[j])
        .addScaledVector(perpendicular,step*r*lift[j])
    }
  }
  // Write a complete ring at once. A zero cork slope still normalizes
  // the shoulder. The strands use their helical tangent only in relief.
  function weave(start:number,p:Vector3,width:number,x:number,y:number,
                 slope:number|undefined,travel:number,kind:number,finish:number) {
    const pos=points.array,norm=normals.array,map=uv.array,tag=stock.array
    for(let k=0;k<sides;k++) {
      const i=start+k, c=cos[k], s=sin[k], lay=3*k%(sides-1)
      let nx=across.x*c+perpendicular.x*s
      let ny=across.y*c+perpendicular.y*s
      let nz=across.z*c+perpendicular.z*s
      const relief=cos[lay]*x+sin[lay]*y, r=width*(1+relief)
      pos[i*3]=p.x+nx*r; pos[i*3+1]=p.y+ny*r; pos[i*3+2]=p.z+nz*r
      if(slope!==undefined || x || y) {
        const t=slope ?? .84*(cos[lay]*y-sin[lay]*x)
        nx+=tangent.x*t
        ny+=tangent.y*t
        nz+=tangent.z*t
        const inv=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
        nx*=inv; ny*=inv; nz*=inv
      }
      norm[i*3]=nx; norm[i*3+1]=ny; norm[i*3+2]=nz
      map[i*2]=travel; map[i*2+1]=k/(sides-1)
      tag[i*2]=kind; tag[i*2+1]=finish
    }
  }
  function update(b: number, position: Vector3, rotation: Quaternion, surface = -Infinity, time = 0, visible = true,
                  sample?: (x:number,z:number)=>number) {
    const boat = boats[b], end = boat.anchor
    if (boat.towed && line) line.visible = visible
    const painter = fixed[b]
    if (painter) painter.visible = visible
    if (!visible && !boat.towed) return
    a.copy(boat.eye).applyQuaternion(rotation).add(position)
    if (painter && painter.eye.equals(a)) return
    const radius = boat.towed ? .020 : b ? .017 : .019
    side.set(end.z - a.z, 0, a.x - end.x).normalize()
    // At spring tide the fixed cleat is submerged. Allow the sliding eye
    // to ride the swell until it meets the stops. Hauling lifts the cork
    // out gradually, paying out lets it settle back onto the local wave.
    const run = boat.towed ? towRun : span
    const target = boat.towed ? guide : end
    if (boat.towed) {
      // The slider bottoms out long before the lower bight touches stone.
      // Keep the current draw's water even if the stern span is cached.
      returnLevel=surface
      returnTime=time
      returnWave=sample
      guide.copy(end)
      const local = sample ? surface+sample(end.x+railX,end.z+railZ) : surface
      guide.y = guideHeight(end,local,time)
      const dt = time-last
      if(hauling)pull=.075+.925*spanLoad
      else pull += (boat.tension-pull)*(dt<0 || dt>.5 ? 1 : 1-Math.exp(-13*dt))
      last = time
    }
    const distance = a.distanceTo(target)
    let sag = boat.towed ? distance*(.049-.044*pull) : suspended(distance,end.y-a.y,boat.cable)
    if (painter) {
      painter.eye.copy(a)
      painter.sag=sag
      painter.free=span
    }
    let bowX=0, bowZ=0
    if (boat.towed) {
      // Loose hemp lies across the current at high tide. The first
      // pull takes this bend out before the hull has appreciable speed.
      // Fade it before the cork reaches the bronze or the curb dries.
      const sweep=.194*MathUtils.smoothstep(distance,1.48,4.15)
        *MathUtils.smoothstep(guide.y,1.36,1.59)*(1-pull)
      bowX=-.029+side.x*sweep
      bowZ=side.z*sweep
      const x = (a.x+end.x)*.5+bowX, z = (a.z+end.z)*.5+bowZ
      let high = surface
      if (sample) {
        // Match the slight bow of the working span in plan. Hidden picks
        // share the same profile as the visible rings on both tiers.
        for(let i=0;i<=8;i++) {
          const t=i/8,w=4*t*(1-t)
          waveY[i]=sample(a.x+t*(end.x-a.x)+bowX*w,a.z+t*(end.z-a.z)+bowZ*w)
          high=Math.max(high,surface+waveY[i])
        }
        waveSlope[0]=waveY[1]-waveY[0]
        waveSlope[8]=waveY[8]-waveY[7]
        for(let i=1;i<8;i++) {
          const left=waveY[i]-waveY[i-1], right=waveY[i+1]-waveY[i]
          waveSlope[i]=left*right>0 ? 2*left*right/(left+right) : 0
        }
      }
      const middle = sample ? surface+waveY[4] : surface
      sag = Math.min(sag,(a.y+guide.y)*.5-middle-swell(x,z,time)-.036)
      // A parabola drops by at most its positive sag. Keep a millimetre
      // clear of the wave test on both frames. Hidden picks move separately.
      const dry = visible && Math.min(a.y,guide.y)-Math.max(0,sag)>high+.096
      const slant = (1-.69*pull)*(1-MathUtils.smoothstep(distance,1.3,2.65))
        *MathUtils.smoothstep(Math.min(a.y,guide.y)-surface,.08,.24)
      if (dry && drySag===sag && lastSlant===slant && lastSweep===sweep && sliderY===guide.y && dryEye.equals(a) && dryTow()) return
      lastSweep=sweep
      lastSlant=slant
      drySag = dry ? sag : NaN
      if (dry) dryEye.copy(a)
    }
    // Redistribute the same rings around the cork to give the bevel a
    // consistent physical size on both tiers, even with all six metres out.
    const stride = Math.min(1/span,.036/distance), outer = (.5-4*stride)/(half-4)
    // Keep the bend clear of the rim even with the skiff beached far
    // below the cleat. Its radius is measured in plan, independent of heel.
    const plan = boat.towed ? Math.max(.46,Math.hypot(a.x-end.x,a.z-end.z)) : 0
    const turn = boat.towed ? .104/plan : 0
    const inner = (.5-4*stride-turn)/(run-half-4)
    let touches = false
    const count = visible ? run+1 : pickupRings.length
    for (let index = 0; index < count; index++) {
      const j = visible ? index : pickupRings[index]
      const d = j-half
      let t = j / span
      if (boat.towed) {
        if (Math.abs(d)<=4) t=.5+d*stride
        else if (d<0) t=j*outer
        else t=1-turn-(run-j)*inner
      }
      const w = 4 * t * (1 - t)
      const p = path[j+fold].lerpVectors(a,target,t)
      if (!j || j===span) continue // The two splices stay pinned to their eyes.
      p.y -= w * sag
      if (boat.towed) {
        p.x += w*bowX
        p.z += w*bowZ
        const local = sample ? surface+towWave(t) : surface
        if (p.y < local+.095) {
          const lift = local+swell(p.x,p.z,time)+.022-p.y
          if (lift>-.018) p.y += lift>.018 ? lift : (lift+.018)*(lift+.018)/.072
        }
        const q = 1-(1-turn-t)*plan*4.35
        if (q>0) p.y += Math.max(0,guide.y-.01-p.y)*q*q*(3-2*q)
      }
      // Away from the causeway the highest point of the surveyed flats
      // is .048 m. Allow .028 m for the contact transition and .004 spare.
      if (bed===surveyedBed && p.y>radius+.080 && p.z>=-70 && p.z<=10 &&
          p.x-roadX(p.z)<-.5*roadWidth(p.z)) {
        shift[j]=0
        continue
      }
      const floor = bed(p.x,p.z) + radius
      // Ease through the short bend where a heavy wet line kisses sand.
      const gap = floor-p.y
      shift[j] = gap < -.028 ? 0 : gap > .028 ? gap : (gap+.028)*(gap+.028)/.112
      if (shift[j] > 0) {
        if (!touches && painter) painter.free=j-1
        touches = true
        clearance[j] = Math.max(0,shift[j]-gap)
        p.addScaledVector(side,shift[j])
        p.y = bed(p.x,p.z) + radius + clearance[j]
      }
    }
    if (touches && !boat.towed) {
      // The sideways bow preserves arc length on flat sand. On a slope,
      // refit the contact patch once, accounting for its lateral gradient.
      let length = 0, gradient = 0
      for (let j=1;j<=span;j++) {
        const lengthHere = path[j+fold].distanceTo(path[j+fold-1])
        const delta = shift[j] - shift[j-1]
        length += lengthHere
        gradient += delta*delta / Math.max(.001,lengthHere)
      }
      const adjust = Math.max(-.3,Math.min(.2,(boat.cable - length)/Math.max(.01,gradient)))
      for (let j=1;j<span;j++) if (shift[j] > 0) {
        const p = path[j+fold].addScaledVector(side,shift[j]*adjust)
        p.y = bed(p.x,p.z) + radius + clearance[j]
      }
    }
    if (tow && boat.towed) {
      for (let j=0;j<8;j++) tow[j].copy(path[fold+pickupRings[j]])
      tow[8].copy(end)
      if (!visible) return
      // Lead the running part through the bronze eye. The independent
      // strop hangs from the socket below it on the same moving slider.
      const from = path[fold+run]
      path[mouth].copy(guide).add(throat)
      const lip = path[mouth-1].copy(path[mouth]).addScaledVector(lead,-.41)
      // Match both tangents through the short turn into the bearing.
      tangent.subVectors(from,path[fold+run-1]).normalize()
      const bend = lip.distanceTo(from)
      for (let j=1;j<=3;j++) {
        const t = j*.25, u=1-t
        path[fold+run+j].lerpVectors(from,lip,t*t*(3-2*t))
          .addScaledVector(tangent,bend*t*u*u).addScaledVector(leadAxis,-.84*bend*t*t*u)
      }
      path[mouth+1].set(guide.x+.026,guide.y-.053,guide.z)
      for (let j=1;j<=3;j++) path[mouth+1+j].lerpVectors(path[mouth+1],end,j/3)
      turnCork(lastSlant)
    }
    if (boat.towed && sliderY!==guide.y) {
      sliderY=guide.y
      for (let j=0;j<sliderCount;j++) points.setY(lineCount+j,guide.y+heights[j])
      markPoints(lineCount,n)
    }
    splice(fold,1,radius)
    splice(fold+span,-1,boat.towed?.014:radius,boat.towed)
    let arc = 0, previousRun = 0
    // Follow the returning end through each splice. Resetting its UV at
    // the pin used to pack metres of fibre into a single centimetre.
    for (let j=1;j<=fold;j++) arc -= path[j].distanceTo(path[j-1])
    for (let j = 0; j <= segments; j++) {
      const exit = boat.towed && j===mouth, strop = boat.towed && j>mouth
      const seated = exit || (boat.towed && j===mouth-1)
      const d=j-middleRing, ring=Math.abs(d)
      const dressed=boat.towed && ring<blend, cork=dressed && ring<=neck
      if (cork) tangent.copy(corkAxis)
      else if (dressed) tangent.subVectors(sleeve[d+blend+1],sleeve[d+blend-1]).normalize()
      else if (seated) tangent.copy(leadAxis)
      else tangent.subVectors(path[Math.min(segments, j + 1)], path[strop && j===mouth+1 ? j : Math.max(0, j - 1)]).normalize()
      perpendicular.crossVectors(tangent, seated || strop ? leadSide : side).normalize()
      across.crossVectors(perpendicular,tangent)
      const p = dressed ? sleeve[d+blend] : path[j]
      const step = j ? path[j].distanceTo(path[j-1]) : 0
      arc = j===fold || (strop && j===mouth+1) ? 0 : arc+step
      if (exit) paidOut=arc
      const tail = j<fold || j>fold+span
      const pitch = strop ? .168 : boat.towed ? .238 : .201
      const materialArc = dressed ? arc+correction[d+blend] : arc
      const travel = materialArc/pitch
      // Filter the silhouette as well as the shader. On the long span the
      // mesh can sample less than one ring per strand. Coarse lobes there
      // would wind backwards as the boat comes in.
      // The gauge narrows through the guide. Count the twists by the
      // same length of yarn on both sides of the bearing.
      const running = boat.towed && !strop
      const spacing = Math.abs(materialArc-previousRun)/(running?.204:pitch)
      previousRun=materialArc
      const depth = seated || cork || !j ? 0 : .132*(1-MathUtils.smoothstep(spacing,.087,.166))
      const braid = Math.PI*6*(running?materialArc/.204:travel)
      const x = depth ? depth*Math.cos(braid) : 0, y = depth ? depth*Math.sin(braid) : 0
      const distanceToEye = boat.towed ? p.distanceTo(strop ? end : a) : Math.min(p.distanceTo(a),p.distanceTo(end))
      const gauge = strop ? .014 : boat.towed ?
        .015+(radius-.015)*MathUtils.smoothstep(mouth-j,0,7) : radius
      const taper = tail ? Math.max(.08,.68-46*Math.max(0,distanceToEye-gauge*3.8)) :
        .68+.32*Math.min(1,distanceToEye/.103)
      const station = cork ? Math.sign(d)*steps[ring] : 0
      // Negative values follow the tow, including the signed distance
      // along the cork. The keeper has positive marks. Fixed splices
      // are offset into a separate range on this same attribute.
      const finish = running ? -.4-station : TOW+distanceToEye
      const kind = cork ? TOW+1-steps[ring]/.161 : boat.towed && !tail && !strop
        ? fibre(materialArc) : TOW
      if (kind<TOW) drySag=NaN // Reweave through the last drying frame.
      weave((b*(segments+1)+j)*sides,p,cork ? widths[ring] : gauge*taper,x,y,
        cork ? Math.sign(d)*slopes[ring] : undefined,travel,kind,finish)
    }
    markLine(b*lineSize,(b+1)*lineSize)
  }
  // The working end rests across the stones and runs just outboard of the
  // gangway. On the flood its bight floats clear, before the keeper takes
  // the strain. Cache this path once, sharing the fleet's weave and buffers.
  const pin = bitts.clone().add(new Vector3(-.033,-.002,.047))
  const dry = rescue && new CatmullRomCurve3([
    new Vector3(7.575,1.018,-27.046),new Vector3(7.656,1.034,-27.008),
    new Vector3(7.73,1.014,-26.957),
    new Vector3(7.787,.952,-26.904),
    new Vector3(7.856,.649,-26.673),new Vector3(7.941,.466,-26.418),
    new Vector3(8.109,.358,-25.701),new Vector3(8.393,.354,-25.389),
    new Vector3(8.868,.343,-25.229),new Vector3(9.16,.355,-25.21),
    new Vector3(9.54,.471,-25.206),new Vector3(9.96,.79,-25.217),
    new Vector3(10.624,1.54,-25.212),new Vector3(11.22,2.246,-25.207),
  ])
  const resting = dry && Array.from({length:reach-2},(_,j)=>{
    // Move a few rings from the straight run to the curve where the
    // slack leaves the paving and rises toward the pin.
    // Borrow rings from the descending length, keeping the stone contact
    // stations intact. Both tiers now sample the rounded shoulder.
    const crest=low?3:4, join=low?8:9
    let u=(j/(reach-3))**1.32
    if (j<join) {
      const t=(j-crest)/(join-crest), end=(join/(reach-3))**1.32
      u=j<=crest ? .045*j/crest : .045+(end-.045)*t*(1-(low?.27:.45)*(1-t))
    }
    const p=dry.getPointAt(u-.30*Math.max(0,Math.min(u-.45,1-u)))
    // The broken curb stands proud of the central flags.
    p.y=Math.max(p.y,roadY(p.z)+.012+Math.max(0,Math.min(.078,(8.114-p.x)*.44)))
    return p
  })
  let lastGuide=-Infinity, held=false, floating=false, paidOut=0, lastPaidOut=0
  const returnArc = new Float64Array(tailRing+1)
  // Follow the whipping's material coordinate in decimetres from the
  // stern. Separate dips can leave dry rope between them.
  const scale=10, until=new Float32Array(128), drain=24
  let clock=0, finish=0, freeAt=0, hauled=0, refresh=false
  // A matching shape has the same paid-out length. Check all material up
  // to the eye plus the interpolation neighbour. The keeper dries in belay.
  function dryTow() {
    if (clock>=finish) return true
    const end=Math.min(until.length,Math.floor(scale*paidOut)+2)
    for(let i=0;i<end;i++)if(until[i]>clock)return false
    return true
  }
  function fibre(run:number) {
    if(clock>=finish)return TOW
    const q=scale*run, i=Math.floor(q)
    if(i+1>=until.length)return TOW
    const left=Math.max(0,until[i]-clock), right=Math.max(0,until[i+1]-clock)
    return TOW-.4*Math.min(1,(left+(right-left)*(q-i))/drain)
  }
  // The low bend carries a little more soaked hemp than its two shoulders.
  // Its crown just dips under. The free shoulders ride the moving surface.
  const ballast=resting?.map(p=>1-MathUtils.smoothstep(Math.abs(p.x-8.72),.2,.62))
  function hanging(base:Vector3, incoming:Vector3, lift:number, reachFor:number, cast:number,
                   surface:number, time:number, wave?:(x:number,z:number)=>number) {
    path[0].copy(base).add(throat)
    path[1].copy(path[0]).add(lead)
    let lastWet=0
    for (let j=2;j<reach-1;j++) {
      shift[j]=0
      const t=(j-1)/(reach-2), w=4*t*(1-t)
      const p=path[j].lerpVectors(base,incoming,t)
      p.y-=w*(.026+.163*(1-cast))*(.89+.22*t)
      p.lerp(resting![j-2],(1-lift)*(1-reachFor*Math.max(0,5*t-4)))
      if (p.x<7.734) p.y=Math.max(p.y,1.015-.002*(j-2)+.27*(base.y-.977))
      if(surface<.3 || p.y>surface+(wave?.39:.08))continue
      const level=surface+(wave?wave(p.x,p.z):0)
      if(p.y>level+.08)continue
      const soaked=ballast![j-2], depth=surface-roadY(p.z)
      const chop=MathUtils.smoothstep(depth,-.06,.59)*swell(p.x,p.z,time)
      const gap=level+chop*(1-.82*soaked)-.002-.026*soaked-p.y
      // A rounded transition leaves the exact stone and suspended shapes
      // intact beyond contact. The orbit dies away as each ring grounds.
      if(gap<=-.024)continue
      shift[j]=gap>=.024?gap:(gap+.024)*(gap+.024)/.096
      p.y+=shift[j]
      lastWet=j
      if(gap>0){
        const drift=MathUtils.smoothstep(gap,0,.16)*swell(p.x,p.z,time-.56)
        p.x+=drift*.16
        p.z+=drift*.42
      }
    }
    // The strand leaving the water toward the pin turns across several
    // rings. Relax upward toward the local chord, using horizontal lengths
    // because the stations are closer together on the lower bend.
    const end=Math.min(lastWet+1,reach-3)
    for(let j=3;j<=end;j++){
      clearance[j]=0
      if(resting![j-2].x<9)continue
      const edge=MathUtils.smoothstep(Math.abs(shift[j-1]-shift[j+1]),.005,.054)
      if(!edge)continue
      const a=path[j-1], p=path[j], b=path[j+1]
      const left=Math.hypot(p.x-a.x,p.z-a.z), right=Math.hypot(b.x-p.x,b.z-p.z)
      const h=(a.y*right+b.y*left)/Math.max(.0001,left+right)-p.y
      clearance[j]=.5*edge*h*MathUtils.smoothstep(h,.003,.018)
    }
    for(let j=3;j<=end;j++)path[j].y+=clearance[j]
  }
  // The keeper is posed only on a draw. Sample the unattended bight on
  // simulation ticks instead, allowing time for the last grip to open.
  const stop=new Vector3()
  function soak(story:Story,surface:number,now:number,reset=false) {
    if(!rescue || !resting)return
    if(reset) {
      until.fill(0)
      finish=freeAt=hauled=0
      drySag=NaN
      clock=now
      refresh=true
      handLoad=spanLoad=pull=0
      last=-1
    }
    hauling=story.afloat && !story.secured
    const dt=Math.max(0,now-clock)
    // The hand first takes the suspended weight. A moving skiff still
    // loads the line between strokes. Paying out lets it settle again.
    const effort=hauling ? Math.max(story.towTension,.68*MathUtils.smoothstep(story.towSpeed,.015,.34)) : 0
    handLoad+=(effort-handLoad)*(1-Math.exp(-(effort>handLoad?54:15)*dt))
    spanLoad+=(handLoad-spanLoad)*(1-Math.exp(-(handLoad>spanLoad?29:10)*dt))
    if(clock<finish)refresh=true
    // Leave a frame for interpolation and 1.2 ticks to release each tick
    // of work (the keeper takes up at 2.52/s and lets go at 2.15/s).
    if(Math.abs(story.hauled-hauled)>.00003 || (story.afloat && !story.secured && Math.abs(story.haul-story.hauled)>.001))
      freeAt=Math.min(now+.5,Math.max(now,freeAt)+2.2*(now-clock))
    clock=now
    hauled=story.hauled
    if(now<freeAt || surface<.3)return
    stop.copy(rescue.anchor)
    stop.y=guideHeight(stop,surface,now)
    if(stop.y>=1.527)return
    const taut=MathUtils.smoothstep(stop.y,1.017,1.527)
    const hand=path[reach].lerpVectors(stop,pin,.881)
    hand.y-=.067
    hand.lerp(resting[reach-3],1-taut)
    const incoming=path[reach-1].copy(hand).addScaledVector(tangent.subVectors(pin,hand).normalize(),-.072)
    hanging(stop,incoming,taut,0,0,surface,now)
    // The fairlead adds 44 mm. The free, unloaded span has about 4.6%
    // sag, adding another 5.8 mm per metre to the chord. The woven
    // length still controls the marks and wet fibres on readout.
    a.copy(rescue.eye).applyQuaternion(rescue.rotation).add(rescue.position)
    let start=(a.distanceTo(stop)*1.0058+.044)*scale
    for(let j=1;j<reach-1;j++) {
      const p=path[j-1], q=path[j], end=start+scale*p.distanceTo(q)
      if(Math.min(p.y,q.y)<surface+.015) {
        for(let k=Math.ceil(start);k<end && k<until.length;k++) {
          const y=p.y+(q.y-p.y)*(k-start)/(end-start)
          // The 30 mm line saturates as its crown goes under.
          const wet=MathUtils.smoothstep(surface-y,.005,.025)
          if(wet<=0)continue
          until[k]=Math.max(until[k],now+drain*wet)
          finish=Math.max(finish,until[k])
          refresh=true
        }
      }
      start=end
    }
  }
  // The eye can reach its lower stop while the stern is still moving.
  // Slide the lashings and the lay independently of the resting shape.
  function dressRing(j:number) {
    const run=paidOut+returnArc[j]
    const kind=fibre(run)
    const whipping=.052+.36*Math.min(Math.abs(run-1.25),Math.abs(run-3.8))
    for(let k=0;k<sides;k++) {
      const i=keeperBase+j*sides+k
      uv.setXY(i,run/.173,k/(sides-1))
      stock.setXY(i,kind,whipping)
    }
  }
  // At a shallow refloat the keeper is still on the road. Lift an
  // earlier piece of the bight instead of bringing the high end down
  // the full length of the gangway. Start and finish on the idle curve.
  const roadRing=low?16:21
  function takeBight(start:Vector3,palm:Vector3,axis:Vector3,lift:number,grip:number,load:number){
    const hand=a.lerpVectors(start,palm,grip)
    const before=perpendicular.copy(hand).addScaledVector(axis,-.072)
    const after=across.copy(hand).addScaledVector(axis,.068)
    for(let j=2;j<tailRing;j++){
      const p=path[j]
      if(j<roadRing-1){
        const t=(j-1)/(roadRing-2), w=4*t*(1-t)
        normal.lerpVectors(path[1],before,t)
        normal.y-=w*(.021+.085*(1-load))
        normal.z-=w*.049*(1-load)
        if(normal.x<7.734)normal.y=Math.max(normal.y,1.015-.002*(j-2)+.27*(guide.y-.977))
        const d=normal.distanceTo(before)
        if(d<.41)normal.lerp(tangent.copy(before).addScaledVector(axis,-d),load*(1-d/.41)**2)
      }else if(j>roadRing+1){
        const t=(j-roadRing-1)/(tailRing-roadRing-1), w=4*t*(1-t)
        normal.lerpVectors(after,pin,t)
        // The lifted return hangs outboard of the rising gangboards,
        // passing around the keeper's sleeve before it reaches the pin.
        normal.y-=w*(.37+.068*load)
        normal.z+=w*(.105+.12*load)
      }else normal.copy(j===roadRing?hand:j<roadRing?before:after)
      p.lerp(normal,lift)
    }
  }
  function belay(palm:Vector3, axis:Vector3, reachFor:number, grip:number, cast:number, gather:number,
                 roadPickup?:Vector3) {
    if (!resting || !line?.visible) return
    const moving=returnLevel>=.3 && (guide.y<1.527 || !!returnWave)
    if (!held && !gather && !moving && !floating && guide.y===lastGuide) {
      if (paidOut!==lastPaidOut) {
        for(let j=0;j<=tailRing;j++) dressRing(j)
        markDress(keeperBase,lineCount)
      } else if(refresh) {
        for(let j=0;j<=tailRing;j++) {
          const start=keeperBase+j*sides, kind=Math.fround(fibre(paidOut+returnArc[j]))
          if(stock.getX(start)===kind)continue
          for(let k=0;k<sides;k++)stock.setX(start+k,kind)
          markStock(start,start+sides)
        }
      }
      refresh=false
      lastPaidOut=paidOut
      return
    }
    lastPaidOut=paidOut
    lastGuide=guide.y
    floating=moving
    held=gather>0
    const load=grip*handLoad
    const roadReach=reachFor,roadGrip=grip
    if(roadPickup)reachFor=grip=cast=gather=0
    const flood=Math.max(0,Math.min(1,(guide.y-1.017)/.51))
    const taut=flood*flood*(3-2*flood)
    const lift=taut+(1-taut)*gather
    const hand=path[reach].lerpVectors(guide,pin,.881)
    hand.y-=.067
    hand.lerp(resting[reach-3],1-taut).lerp(pickup,reachFor).lerp(palm,grip)
    // The bight passes beneath the open fingers and turns along the
    // hollow of the fist. The wool cuff remains clear on the way back.
    const dip=4*reachFor*(1-reachFor)
    hand.y-=(.185-.038*reachFor)*dip
    hand.z-=(.087+.29*reachFor**4)*dip
    const incoming=path[reach-1].copy(hand).addScaledVector(axis,-.072)
    const outgoing=path[reach+1].copy(hand).addScaledVector(axis,.068)
    if (reachFor<1) {
      tangent.subVectors(pin,hand).normalize().lerp(axis,reachFor).normalize()
      incoming.copy(hand).addScaledVector(tangent,-.072)
      outgoing.copy(hand).addScaledVector(tangent,.068)
    }
    const pullAtPin=roadPickup?0:load
    hanging(guide,incoming,lift,reachFor,Math.max(cast,pullAtPin),returnLevel,returnTime,returnWave)
    // Turn gradually into the fingers under strain. Keep all three
    // rings through the palm fixed to the supplied wrist pose.
    if(pullAtPin>0){
      for(let j=reach-2;j>1;j--){
        const p=path[j], d=p.distanceTo(incoming)
        if(d>=.53)break
        const u=1-d/.53
        p.lerp(a.copy(incoming).addScaledVector(axis,-d),pullAtPin*u*u)
      }
    }
    // The part abaft the fist pays out as he reaches forward. Bow the
    // surplus outside his sleeve when his wrist draws back to his side.
    for (let j=reach+2;j<=tailRing;j++) {
      const t=(j-reach-1)/(tailRing-reach-1), w=4*t*(1-t)
      const p=path[j].lerpVectors(outgoing,pin,t)
      p.y-=w*(.005+.162*reachFor+cast*(-.071+.44*Math.max(0,hand.x-10.78))+.047*pullAtPin)
      p.z+=w*(.005+.022*cast+.031*pullAtPin)
    }
    if(roadPickup && roadReach>0)takeBight(roadPickup,palm,axis,roadReach,roadGrip,load)
    // Copy only when the shape changes, before the fleet reuses the path.
    if (bight) for (let j=0;j<bightRings.length;j++) path[bightRings[j]].toArray(bight,j*3)
    // The first short section inside the guide is above the surface.
    for (let j=1;j<=tailRing;j++) path[j].toArray(line.points,(j-1)*3)
    let arc=0
    side.set(0,0,-1)
    for (let j=0;j<=tailRing;j++) {
      const p=path[j]
      if(j) arc+=p.distanceTo(path[j-1])
      tangent.subVectors(path[Math.min(tailRing,j+1)],path[Math.max(0,j-1)]).normalize()
      perpendicular.crossVectors(tangent,side).normalize()
      across.crossVectors(perpendicular,tangent)
      const r=Math.abs(j-(roadPickup?roadRing:reach))<=1 ? .015-.005*roadReach : .015
      returnArc[j]=arc
      dressRing(j)
      for(let k=0;k<sides;k++) {
        const i=keeperBase+j*sides+k
        normal.copy(across).multiplyScalar(cos[k]).addScaledVector(perpendicular,sin[k])
        points.setXYZ(i,p.x+r*normal.x,p.y+r*normal.y,p.z+r*normal.z)
        normals.setXYZ(i,normal.x,normal.y,normal.z)
      }
    }
    markLine(keeperBase,lineCount)
    refresh=false
  }
  return { mesh, update, guide, soak, belay: rescue ? belay : undefined }
}
