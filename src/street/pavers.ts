import { BufferGeometry, Color, Float32BufferAttribute, Int16BufferAttribute, Mesh, Uint8BufferAttribute, Uint16BufferAttribute, Uint32BufferAttribute } from 'three'
import type { MeshStandardMaterial } from 'three'
import type { Context, System } from '../api'
import { REFUGES, refugeHalf, roadWidth, roadX, roadY, seabed } from '../layout'
import { ochreStar } from './ochreStar'
import { wrack, type LooseEnd } from './wrack'

// All dimensions in metres. The two lips and the low points get full courses
// ending at their exact station so the mesh follows the hydraulic profile.
const stations = [9.8, 5, 0, -5, -7, -10, -13, -16, -24, -38, -56, -60, -64, -65]
const curbWidth = .265
const paving = [0x7d818c, 0x747e87, 0x85888a, 0x696e78, 0x868286, 0x8e8992, 0x777479,
  0x747980, 0x726c66, 0x898179, 0x807975, 0x626973, 0x8e8175].map(c => new Color(c))
const granite = [0x848085, 0x928d84, 0x838389, 0x8f8277, 0x797680, 0x958d83].map(c => new Color(c))
const mortar = new Color(0x4a423b)

// Keep doubles for the mortar contact tests. The other channels can be
// rounded to their final precision as the stones are laid. The reservations
// are just capacity estimates and grow if the recipe needs more space.
class Masonry {
  positions: Float64Array
  normals: Int16Array
  colors: Uint8Array
  surface: Uint8Array
  private indices: Uint32Array
  private size = 0
  count = 0
  offset = .5
  family = .9

  constructor(vertices: number) {
    this.positions = new Float64Array(vertices * 3)
    this.normals = new Int16Array(vertices * 3)
    this.colors = new Uint8Array(vertices * 3)
    this.surface = new Uint8Array(vertices * 4)
    this.indices = new Uint32Array(vertices * 5)
  }

  private grow() {
    const vertices = this.count * 2
    const p = new Float64Array(vertices * 3), n = new Int16Array(vertices * 3)
    const c = new Uint8Array(vertices * 3), s = new Uint8Array(vertices * 4)
    p.set(this.positions)
    n.set(this.normals)
    c.set(this.colors)
    s.set(this.surface)
    this.positions = p
    this.normals = n
    this.colors = c
    this.surface = s
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: Color, light: number, edge = .92) {
    const i = this.count * 3, j = this.count * 4
    if (i === this.positions.length) this.grow()
    this.positions[i] = x
    this.positions[i+1] = y
    this.positions[i+2] = z
    const inv = 32767 / Math.sqrt(nx * nx + ny * ny + nz * nz)
    this.normals[i] = Math.round(nx * inv)
    this.normals[i+1] = Math.round(ny * inv)
    this.normals[i+2] = Math.round(nz * inv)
    const scale = 255 * light
    this.colors[i] = Math.round(color.r * scale)
    this.colors[i+1] = Math.round(color.g * scale)
    this.colors[i+2] = Math.round(color.b * scale)
    // Signed distance from the centreline feeds the stair contact shadow.
    const dx = this.family < .4 || this.family === .65 ? x - roadX(z) : -2
    this.surface[j] = Math.round(255 * edge)
    this.surface[j+1] = Math.round(255 * this.offset)
    this.surface[j+2] = Math.round(255 * this.family)
    this.surface[j+3] = Math.round(255 * Math.max(0, Math.min(1, .5 + dx*.25)))
    return this.count++
  }

  get triangles() { return this.indices.subarray(0, this.size) }

  face(a: number, b: number, c: number) {
    if (this.size + 3 > this.indices.length) {
      const next = new Uint32Array(this.indices.length * 2)
      next.set(this.indices)
      this.indices = next
    }
    this.indices[this.size++] = a
    this.indices[this.size++] = b
    this.indices[this.size++] = c
  }

  connect(start: number, count: number) {
    for (let i = 0; i < count; ++i) {
      const a = start + i, b = start + (i + 1) % count
      this.face(a, b, b + count)
      this.face(a, b + count, a + count)
    }
  }

  cap(start: number, count: number, center: number) {
    for (let i = 0; i < count; ++i) this.face(start + i, start + (i + 1) % count, center)
  }

  mesh(material: MeshStandardMaterial) {
    const geometry = new BufferGeometry()
    const n = this.count * 3
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions.subarray(0, n), 3))
    geometry.setAttribute('normal', new Int16BufferAttribute(this.normals.subarray(0, n), 3, true))
    geometry.setAttribute('color', new Uint8BufferAttribute(this.colors.subarray(0, n), 3, true))
    geometry.setAttribute('masonry', new Uint8BufferAttribute(this.surface.subarray(0, this.count * 4), 4, true))
    const Index = this.count > 65535 ? Uint32BufferAttribute : Uint16BufferAttribute
    geometry.setIndex(new Index(this.triangles, 1))
    geometry.computeBoundingSphere()
    return new Mesh(geometry, material)
  }
}

/** Tapered shoulder, rounded arris and worn crown. Each row describes inward
 * travel, vertical drop, outward normal weight and approximate edge occlusion. */
const closeProfile = [[0, 0, 1, .19, .08], [0, 1, .975, .58, .24], [.27, .29, .65, .86, .52], [1, .06, .11, .96, .73]]
const farProfile = [[0, 0, 1, .22, .08], [0, .9, .91, .72, .35], [1, .05, .09, .96, .73]]

export function createPavers(ctx: Context, material: MeshStandardMaterial): System {
  let seed = 0x5eaf09
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const jitter = (radius: number) => (random() * 2 - 1) * radius
  const pick = (palette: Color[]) => palette[Math.floor(random() * palette.length)]
  // Keep surface damage independent of the layout seed, including on low.
  let grainSeed = 1916659
  const damage = () => (grainSeed = Math.imul(grainSeed, 22695477) + 1 >>> 0) / 4294967296
  const near = new Masonry(ctx.quality === 'low' ? 56_000 : 61_000)
  const far = new Masonry(ctx.quality === 'low' ? 34_000 : 38_000)
  const batch = (z: number) => z > -16 ? near : far
  const ledges: {x:number, y:number, z:number, side:number}[] = []

  // Follow the longitudinal curvature with a skewed frame. A transverse cut
  // stays on the same z throughout the width, as in layout.bed.
  function stone(z: number, u: number, width: number, length: number, curb: number, rise=0, grade=0) {
    const m = batch(z)
    const detailed = z > -14
    const profile = detailed ? closeProfile : farProfile
    const color = pick(curb ? granite : paving)
    m.offset = .02 + damage() * .96
    m.family = curb ? .3 : .13
    const albedo = (curb ? .87 : .75) + jitter(.22)
    const top = (curb ? .068 + jitter(.029) : .002 + jitter(.007)) + rise
    const across = roadWidth(z) - 2 * curbWidth
    const centerX = (s: number) => roadX(s) + (curb
      ? curb * (roadWidth(s) * .5 - curbWidth * .5 + .012)
      : u * (roadWidth(s) - 2 * curbWidth) / across)
    const slopeX = (centerX(z + .025) - centerX(z - .025)) * 20
    const slopeY = (roadY(z + .025) - roadY(z - .025)) * 20
    const lean = jitter(.047), pitch = jitter(.038) - grade
    const h = width * .5 - (.006 + random() * .004)
    const d = length * .5 - (.006 + random() * .004)
    const bevel = Math.min(.022 + jitter(.011), .22 * h, .22 * d)
    const cut = () => (.015 + random() ** 2 * .077) * Math.min(1, h * 6, d * 6)
    // Clockwise in x,z, counterclockwise viewed from above. Corner cuts vary
    // independently. Occasionally a missing flake breaks a long straight edge.
    const outline: number[][] = []
    const add = (x: number, s: number) => outline.push([x + jitter(.004), s + jitter(.004)])
    add(-h + cut(), -d)
    if (detailed) {
      add(-h * (.17 + random() * .23), -d + random() ** 5 * .024)
      add(h * (.15 + random() * .22), -d + random() ** 5 * .021)
    }
    add(h - cut(), -d)
    add(h, -d + cut())
    if (detailed) add(h - random() ** 4 * .018, jitter(d * .33))
    add(h, d - cut())
    add(h - cut(), d)
    if (detailed) {
      add(h * (.18 + random() * .22), d - random() ** 5 * .022)
      add(-h * (.12 + random() * .21), d - random() ** 5 * .019)
    }
    add(-h + cut(), d)
    add(-h, d - cut())
    if (detailed) add(-h + random() ** 4 * .019, jitter(d * .35))
    add(-h, -d + cut())
    const n = outline.length
    for (let i = 0; i < n; ++i) {
      const a = outline[(i + n - 1) % n], b = outline[i], c = outline[(i + 1) % n]
      const invA = 1 / Math.hypot(b[0] - a[0], b[1] - a[1])
      const invC = 1 / Math.hypot(c[0] - b[0], c[1] - b[1])
      const nx = (b[1] - a[1]) * invA + (c[1] - b[1]) * invC
      const nz = (b[0] - a[0]) * invA + (c[0] - b[0]) * invC
      const inv = 1 / Math.max(.001, Math.hypot(nx, nz))
      const chip = Math.max(0, damage() - .75) * 4
      const flake = .7 + damage() * .47 + chip * .69
      b.push(nx * inv, nz * inv, jitter(.005) - .011 * chip, 1 + jitter(.22), flake, chip)
    }
    // Keep the walking strip and refuge crossing intact through the bend.
    const tread = !curb && z < .9 && Math.abs(u) < .3 + h
    const refuge = (curb ? curb > 0 : u > 0) && Math.abs(z + 7) < .5 + d
    const exposed = z >= -10.6 && z <= 7.75 && !tread && !refuge
    // A spall has two lips and an off-centre hollow. The separate stream
    // leaves every original stone and piece of wrack at its seeded position.
    const rim: number[][] = exposed ? [] : outline
    let salt = seed
    const spray = () => (salt = Math.imul(salt, 1103515245) + 12345 >>> 0) / 4294967296
    const low = ctx.quality === 'low'
    for (let i = 0; exposed && i < n; ++i) {
      const a = outline[i], b = outline[(i + 1) % n]
      rim.push(a)
      const dx = b[0] - a[0], ds = b[1] - a[1], span = Math.hypot(dx, ds)
      if (span < .14) continue
      const chance = spray(), center = .35 + .3 * spray(), size = .5 + .5 * spray()
      if (chance > (curb ? (low ? .41 : .88) : (low ? .06 : .2))) continue
      const radius = Math.min(.24, (.025 + size * .023) / span)
      for (let j = -1; j <= 1; ++j) {
        const t = center + j * radius * (1 + j * (center - .5) * 1.7)
        const chip = size * (j ? .12 + j * (center - .5) * .76 : 1)
        const mix = (k: number) => a[k] + (b[k] - a[k]) * t
        // Retract radially, keeping angular order even on long narrow curbs.
        const shrink = 1 - chip * (curb ? .023 : .014) / Math.hypot(mix(0), mix(1))
        rim.push([mix(0) * shrink, mix(1) * shrink, ds / span, dx / span,
          mix(4) - chip * (curb ? .022 : .012), mix(5) * (1 - chip * .12),
          mix(6) * (1 + chip * .22), chip])
      }
    }
    // The old apron has settled unevenly. Warp the *shared* joint lines,
    // keeping the hydraulic lips and the inside edges of the curbs fixed.
    const bend = (x: number, s: number) => {
      const settled = Math.min(detailed ? 1 : .49, 1.65 * Math.abs(s + 7), 1.65 * Math.abs(s + 13))
      return curb ? s : s + settled * (.035 * Math.sin(2.3 * x + 5.1 * s)
        + .014 * Math.sin(8.4 * x - 3.7 * s) + .013 * Math.sin(4.3 * x + 7.6 * s))
    }
    const creep = (x: number, s: number) => curb ? 0 :
      .026 * Math.sin(7.5 * x + 4.1 * s) * Math.min(detailed ? 1 : .60, 4 * (across * .5 - Math.abs(x)))
    for (let ring = 0; ring < profile.length; ++ring) {
      const [inset, drop, tilt, shade, edge] = profile[ring]
      const start = m.count
      for (const [a, b, ox, oz, wear, grain, flake, chip] of rim) {
        const dx = a * (1 - inset * bevel * flake / h)
        const ds = b * (1 - inset * bevel * flake / d)
        const s = bend(u + dx, z - ds)
        const x = centerX(s) + (dx + creep(u + dx, s)) * (curb ? 1 : (roadWidth(s) - 2 * curbWidth) / across)
        const crown = top - bevel * drop * (.77 + flake*.31) + wear + lean * dx + pitch * ds
        const y = roadY(s) + (ring === 0 ? (curb ? -.139 : -.085) : crown)
        const rake = Math.min(1, tilt * (.89 + flake*.11) + (1-tilt)*chip*.23)
        const up = Math.sqrt(1 - rake * rake)
        const nx = ox * rake - lean * up
        const nz = oz * rake + (pitch - slopeY) * up - slopeX * nx
        m.vertex(x, y, s, nx, up, nz, color, albedo * grain * shade, edge)
      }
      if (ring > 0) m.connect(start - rim.length, rim.length)
    }
    const cz = bend(u, z), cx = centerX(cz) + creep(u, cz)
    const apex = top + .006 - damage()*.009
    const detailedFace = ctx.quality !== 'low' || detailed && !curb
    if (detailedFace && z < 6.7) {
      const start = m.count - rim.length
      let j = 0
      for (let i=0; i<n; ++i) {
        const k = (start+j)*3
        const t = .43 + damage()*.16
        const x = cx + (m.positions[k] - cx)*t, s = cz + (m.positions[k+2] - cz)*t
        const relief = damage()-.5
        const middle = apex * (1-t) + (m.positions[k+1] - roadY(m.positions[k+2])) * t
        const grain = outline[i][5]
        const inner = m.vertex(x,roadY(s)+middle+relief*.007,s,-lean+relief*.1,1,pitch-slopeY+slopeX*lean+(damage()-.5)*.094,
          color,albedo*(.6+.4*grain),.86)
        // Bridge at the hollow so neither lip cuts across the inward fold.
        const next = start + rim.length + (i + 1) % n
        const count = rim[(j+1)%rim.length] === outline[(i+1)%n] ? 1 : 4
        const bridge = count >> 1
        for (let k = 0; k < count; ++k)
          m.face(start+j+k, start+(j+k+1)%rim.length, k < bridge ? inner : next)
        m.face(start+j+bridge, next, inner)
        j += count
      }
    } else if (!detailedFace && z < 6.7) {
      // Lower detail omits the ring of interior vertices. Keep each
      // following stone's offsets and grain aligned with the full mesh.
      for (let i = 0; i < 3 * n; ++i) damage()
    }
    const center = m.vertex(cx, roadY(cz) + apex, cz, -lean, 1, pitch - slopeY + slopeX * lean, color, albedo * 1.02, 1)
    const cap = detailedFace && z < 6.7 ? n : rim.length
    m.cap(center - cap, cap, center)
    if (curb && z > -9 && z < 6) ledges.push({x:cx, y:roadY(cz)+top, z:cz, side:curb})
  }

  // Recessed bedding under the joints. It continues down to the seabed on
  // either side, backing the relief of the exposed retaining courses.
  function backing(a: number, b: number) {
    const m = batch((a + b) / 2)
    m.family = .65
    m.offset = .5
    const n = Math.ceil((a - b) * 8)
    for (let i = 0; i <= n; ++i) {
      const z = a + (b - a) * i / n
      const y = roadY(z) - .026
      const slope = (roadY(z + .025) - roadY(z - .025)) * 20
      const side = (sign: number) => roadX(z) + sign * (roadWidth(z) * .5 - .045)
      for (const sign of [-1, 1]) {
        const x = side(sign)
        const normalZ = sign * (roadX(z - .05) - roadX(z + .05)) * 10
        const low = seabed(x + sign * .15, z) - .48
        const k = m.vertex(x, y, z, 0, 1, -slope, mortar, .7)
        m.vertex(x, y, z, sign, 0, normalZ, mortar, .8)
        m.vertex(x, low, z, sign, 0, normalZ, mortar, .28)
        if (!i) continue
        if (sign < 0) {
          m.face(k - 6, k - 3, k + 3)
          m.face(k - 6, k + 3, k)
          m.face(k - 5, k + 1, k + 2)
          m.face(k - 5, k + 2, k - 4)
        } else {
          m.face(k - 5, k + 2, k + 1)
          m.face(k - 5, k - 4, k + 2)
        }
      }
    }
  }

  function ashlar(z: number, length: number, side: number, row: number) {
    const m = batch(z)
    m.family = .45
    m.offset = .02 + .96 * damage()
    const height = .323
    const top = .12 + height * row
    const middle = top + height * .5
    const blockX = (s: number) => roadX(s) + side * roadWidth(s) * .5
    if (roadY(z) - top < seabed(blockX(z) + side * .1, z) - .24) return
    const base = pick(paving)
    const depth = .009 + jitter(.014)
    const light = (.63 + jitter(.17)) * (1 - .065 * Math.min(5, row))
    const w = length * .5 - .009, h = height * .5 - .008
    const edge = .021 + random() * .028
    // The lamp tests the wall plane, independent of a chipped lip's
    // normal. Encode side and slope in the fourth byte on .45 stones
    // only. Reserve 0 for the end wall, .12–.18 for headers and .44+
    // for stair contact. Give the east face finer angular resolution.
    const first=m.count, slope=(blockX(z-.08)-blockX(z+.08))/.16
    const stampBearing=()=>{
      const gradient=Math.max(-1,Math.min(1,slope/1.6))
      const bearing=side>0?.32+.095*gradient:.0625+.0525*gradient
      const key=Math.round(255*bearing)
      for(let i=first*4+3;i<m.count*4;i+=4)m.surface[i]=key
    }
    // The camera looks along the east wall towards the sluice. Carry the
    // dressed courses around both returns and down into the lowest wash.
    const level = roadY(z) - middle
    const approach = side > 0 ? (z > -7 && z < -2.4) || (z < -13 && z > -15.6)
      : Math.abs(z + 7) < .94 || Math.abs(z + 13) < .94
    if (approach && level > -.51) {
      // Six cuts per corner use the same 24 draws as the two old rings.
      // The layout, mineral offset and all subsequent stones stay in step.
      const cuts = Array.from({length:4}, () => ({
        a:edge*(.61+.71*random()), b:edge*(.65+.86*random()), at:.28+.44*random(),
        loss:.027*random()**2, bruise:.021*random()**4, hue:.88+.23*random(),
      }))
      const low = ctx.quality === 'low'
      const outline: number[][] = []
      // Work in the longitudinal / down-face plane. Leave more stone
      // near the ends and break the long arrises at unequal distances.
      for (let i=0; i<4; i++) {
        const c=cuts[i], next=cuts[(i+1)%4], sign=i<2?1:-1
        const span=i%2?h:w, depth=i%2?w:h
        const point=(run:number, gouge:number, spall:number, tone:number)=>{
          const a=sign*run, b=sign*(depth-gouge)
          outline.push(i%2 ? [b,a,spall,tone] : [a,-b,spall,tone])
        }
        const from=-span+c.a, to=span-next.b
        point(from,.13*c.loss,c.bruise,c.hue)
        if (!low || i%2===0) point(from+(to-from)*c.at,.49*c.loss,c.loss,.5*(c.hue+next.hue))
        point(to,.19*next.loss,.68*next.bruise,next.hue)
      }
      const n=outline.length, rings=!low && level>0 ? 4 : 3
      const phase=m.offset*6.283, rake=.041*Math.sin(phase*3)
      const grade=(roadY(z+.08)-roadY(z-.08))/.16
      for(let j=0;j<n;j++){
        const a=outline[(j+n-1)%n], b=outline[j], c=outline[(j+1)%n]
        const p=1/Math.hypot(b[0]-a[0],b[1]-a[1]),q=1/Math.hypot(c[0]-b[0],c[1]-b[1])
        const nx=(b[1]-a[1])*p+(c[1]-b[1])*q, ny=(a[0]-b[0])*p+(b[0]-c[0])*q
        const inv=1/Math.hypot(nx,ny)
        b.push(nx*inv,ny*inv)
      }
      for(let k=0;k<rings;k++) {
        for(const [u,v,spall,tone,nx,ny] of outline) {
          // Nest the broken lips on the same ray. The hewn edge turns
          // from the shadowed bed through a worn shoulder to a flatter
          // split face. The scoured top catches more sky than the foot.
          const wave=Math.sin(phase+13*u+17*v)
          const beat=.017+.004*wave+spall
          const span=Math.max(.107,nx*u+ny*v)
          const r=k===0?1:k===1?1-.25*beat/span:k===2?1-beat/span:.49+.036*wave
          const s=z+side*u*r
          const face=depth+r*(.004*wave+rake*v)
          const height=k===0?-.059:k===1?Math.max(-.041,face-.011-.46*beat):k===2?face-.18*spall:face+.006
          const tilt=k===0?3.5:k===1?1.47:k===2?.29+6*spall:.047
          const up=rake-ny*tilt
          // The washed mineral is paler than the sheltered bedding.
          const gain=k===0?.33:k===1?.82-.21*ny:k===2?1.30-.12*ny:1.21
          m.vertex(blockX(s)+side*height,roadY(s)-middle-v*r,s,
            side,up,side*(slope+nx*tilt)-grade*up,base,light*gain*tone,
            k===0?.21:k===1?.47:k===2?.72:.86)
        }
        if(k)m.connect(first+(k-1)*n,n)
      }
      const center=m.vertex(blockX(z)+side*(depth+.007),level,z,
        side,rake,side*slope-grade*rake,base,light*1.24)
      m.cap(center-n,n,center)
      stampBearing()
      return
    }
    const contour = [[-w + edge, -h], [w - edge, -h], [w, -h + edge], [w, h - edge],
      [w - edge, h], [-w + edge, h], [-w, h - edge], [-w, -h + edge]]
    for (let ring = 0; ring < 2; ++ring) {
      for (const [ds, dy] of contour) {
        const s = z + side * ds * (1 - ring * .03 / w)
        const y = roadY(s) - middle - dy * (1 - ring * .025 / h) + jitter(.005)
        const x = blockX(s) + side * (ring ? depth + jitter(.009) : -.059)
        const angle = ring ? .23 : 2.6
        m.vertex(x, y, s, side, -angle * dy / h, side * (slope + angle * ds / w),
          base, light * (ring ? 1 : .33), ring ? .72 : .21)
      }
    }
    const center = m.vertex(blockX(z) + side * (depth + .009), roadY(z) - middle, z,
      side, 0, side * slope, base, light)
    m.connect(center - 16, 8)
    m.cap(center - 8, 8, center)
    stampBearing()
  }

  for (let segment = 1; segment < stations.length; ++segment) {
    const a = stations[segment - 1], b = stations[segment]
    backing(a, b)
    const rows = Math.round((a - b) / (a > -14 ? .385 : .46))
    let hi = a
    for (let i = 0; i < rows; ++i) {
      const lo = i === rows - 1 ? b : a + (b - a) * (i + 1 + jitter(.11)) / rows
      const z = (hi + lo) * .5
      const width = roadWidth(z) - 2 * curbWidth
      const count = Math.max(4, Math.round(width / (.52 + jitter(.052))))
      let left = -width * .5
      for (let j = 0; j < count; ++j) {
        const right = j === count - 1 ? width * .5 : width * ((j + 1 + jitter(.23)) / count - .5)
        stone(z, (left + right) * .5, right - left, hi - lo, 0)
        left = right
      }
      hi = lo
    }
    for (const side of [-1, 1]) {
      const blocks = Math.max(1, Math.round((a - b) / .61))
      hi = a
      for (let i = 0; i < blocks; ++i) {
        const lo = i === blocks - 1 ? b : a + (b - a) * (i + 1 + jitter(.13)) / blocks
        let head = hi, toe = lo
        if (side > 0) {
          for (const r of REFUGES) {
            if (head < r - refugeHalf(r) || toe > r + refugeHalf(r)) continue
            if ((head + toe) * .5 < r) head = r - refugeHalf(r)
            else toe = r + refugeHalf(r)
          }
        }
        if (head - toe > .145) {
          // This flight clears the high curb on its way to the tide
          // pier. Continue the adjacent blocks under the stone stringer.
          if (side > 0) {
            // Allow for a cutoff shorter than the minimum block above.
            const pier = -46, reach = refugeHalf(pier) + .145
            if (toe > pier && toe < pier + reach) toe = pier
            if (head < pier && head > pier - reach) head = pier
          }
          stone((head + toe) * .5, 0, curbWidth + .028, head - toe, side)
        }
        hi = lo
      }
      for (let row = 0; row < 9; ++row) {
        hi = a
        while (hi > b) {
          let lo = hi - .673 - jitter(.115) + (hi === a && row % 2 ? .28 : 0)
          if (lo < b + .26) lo = b
          ashlar((hi + lo) * .5, hi - lo, side, row)
          hi = lo
        }
      }
    }
  }

  // The east orbit looks back past the door. Close the shoreward end with
  // dressed blocks laid across the full width, right down to the sea floor.
  function endWall(z:number) {
    const x = roadX(z), y = roadY(z) - .04
    const half = roadWidth(z) / 2 - .043
    const bottom = Math.min(seabed(x-half,z),seabed(x,z),seabed(x+half,z)) - .55
    const a = near.vertex(x-half,bottom,z,0,0,1,mortar,.5)
    near.vertex(x+half,bottom,z,0,0,1,mortar,.5)
    near.vertex(x+half,y,z,0,0,1,mortar,.7)
    near.vertex(x-half,y,z,0,0,1,mortar,.7)
    near.face(a,a+1,a+2)
    near.face(a,a+2,a+3)
    for(let i=0; y-.32*i>bottom; ++i) {
      let left = x-half
      while(left<x+half) {
        let right = left + .62 + jitter(.08) - (left===x-half && i%2 ? .25 : 0)
        if (right>x+half-.2) right=x+half
        const cx = (left+right)*.5, cy = y-.165-.32*i, w = (right-left)*.5-.006
        const color = pick(paving)
        for (let ring=0; ring<2; ++ring) {
          for(const [dx,dy] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
            near.vertex(cx+dx*(w-.025*ring),cy+dy*(.152-.026*ring),z-.009+.042*ring,
              dx,dy,ring ? 3 : .6,color,ring ? .62 : .29)
          }
        }
        const center = near.vertex(cx,cy,z+.041,0,0,1,color,.69)
        near.connect(center-8,4)
        near.cap(center-4,4,center)
        left = right
      }
    }
  }
  near.family=.45
  endWall(stations[0])
  near.family=.9

  // The spring tide packs empty mussels and tangles of wrack against the
  // inner curb. Small shells also cling to the top edge of the blocks.
  // Sample the actual stone under shells, wrack and each piece of shingle.
  // The 25 cm squares cover x [-4,22) and z [-62,7). Keep the two batches
  // in a single index so both sides of the joint at -16 m are supported.
  const stride=26*4, rows=69*4
  const bins=new Array<number[]>(rows*stride)
  const cellX = (x:number) => Math.floor((x+4)*4)
  const cellZ = (z:number) => Math.floor((z+62)*4)
  const faces=[near.triangles,far.triangles], points=[near.positions,far.positions]
  for (let part=0;part<2;part++) {
    const f=faces[part], p=points[part], surface=(part?far:near).surface
    // No wrack reaches the central 1.1 m strip, and the upper course
    // of the sidewall sits well below the bedding.
    const clear = (part ? .96 : .55)*255/4
    const inLane = (v:number) => Math.abs(surface[4*v+3]-127.5)<clear
    for (let i=0; i<f.length; i+=3) {
      if (surface[f[i]*4+2]===Math.round(255*.45)) continue
      if (inLane(f[i]) && inLane(f[i+1]) && inLane(f[i+2])) continue
      const a=f[i]*3, b=f[i+1]*3, c=f[i+2]*3
      if ((p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])<1e-8) continue
      const x0=cellX(Math.min(p[a],p[b],p[c])), x1=cellX(Math.max(p[a],p[b],p[c]))
      const z0=Math.max(0,cellZ(Math.min(p[a+2],p[b+2],p[c+2])))
      const z1=Math.min(rows-1,cellZ(Math.max(p[a+2],p[b+2],p[c+2])))
      for (let z=z0; z<=z1; ++z) for (let x=x0; x<=x1; ++x) (bins[z*stride+x]??=[]).push(i*2+part)
    }
  }
  function support(x:number,z:number) {
    let y=roadY(z)-.03
    const candidates=bins[cellZ(z)*stride+cellX(x)]
    if (candidates) for (const id of candidates) {
      const i=id>>1, f=faces[id&1], p=points[id&1]
      const a=f[i]*3, b=f[i+1]*3, c=f[i+2]*3
      const dx=x-p[a], dz=z-p[a+2]
      const ux=p[b]-p[a], uz=p[b+2]-p[a+2], vx=p[c]-p[a], vz=p[c+2]-p[a+2]
      const u=dz*vx-dx*vz, v=dx*uz-dz*ux, area=uz*vx-ux*vz
      if (u<0 || v<0 || u+v>area) continue
      y=Math.max(y,p[a+1]+(u*(p[b+1]-p[a+1])+v*(p[c+1]-p[a+1]))/area)
    }
    return y
  }
  const shellColors = [0x39364c,0x2b334a,0x384451,0x53414a,0x675546,0x998574].map(c=>new Color(c))
  const kelp = [0x8e6829,0x604222,0x836122,0x63532a,0x523619,0xa76b24].map(c=>new Color(c))
  const stranded = [0x74612b,0x503c21,0x676126,0x57522b,0x49381c,0x825923].map(c=>new Color(c))
  const chalk = new Color(0xc6b598), nacre = new Color(0x968f95), pore = new Color(0x392d2b)
  const gutter = (s:number,side:number) => roadX(s)+side*(roadWidth(s)*.5-curbWidth)
  function shell(x:number,z:number,size:number,limpet:boolean) {
    const angle = random() * 6.28
    const y = support(x,z)
    const color = limpet ? chalk : pick(shellColors)
    const long = limpet ? 1.08 : 1.74
    const ca = Math.cos(angle), sa = Math.sin(angle)
    const n = limpet ? 7 : 6
    for (let ring = 0; ring < 2; ++ring) {
      for (let j = 0; j < n; ++j) {
        const a = 2 * Math.PI * j / n
        const nx = Math.sin(a), nz = Math.cos(a)
        const rad = size * (ring ? (limpet ? .34 : .76) : 1) * (1 + jitter(.09))
        const dx = rad*nx*(limpet ? 1 : 1-.39*nz), dz = rad*nz*long
        const h = ring ? size * (.71 + jitter(.11)) : -size * .18
        const s=z+sa*dx+ca*dz, rib=limpet && j%2===0
        const rim=!limpet && (j===2 || j===4) && ring && size>.021
        near.vertex(x+ca*dx-sa*dz,y+h+roadY(s)-roadY(z),s,
          ca*nx-sa*nz, ring ? 1.16 : .28,sa*nx+ca*nz,rim ? nacre : color,ring ? (rib ? .65 : 1) : .27)
      }
    }
    const vent = limpet && size<.016, apex = vent ? 0 : size*.24
    const c = near.vertex(x-sa*apex,y+size*(vent ? .54 : .98),z+ca*apex,0,1,0,
      vent ? pore : color,limpet ? 1.18 : .9)
    near.connect(c - 2 * n, n)
    near.cap(c - n, n, c)
  }
  function frond(z:number, side:number, direction:number, size:number, keep:boolean) {
    const length = size * (.13 + random() * .24)
    const a = direction + jitter(.54), bend = jitter(.92), lift = .005 + random() * .024
    const width = .011 + random() * .019, color = pick(z>0 ? stranded : kelp)
    const twist = jitter(Math.PI)
    // The shells on the next block share this seed. Consume the blade's
    // samples even where the last wash carried it away.
    if (!keep) return
    let inset=.022, pz=z
    const segments = ctx.quality === 'low' ? 5 : 7
    for(let j=0; j<=segments; ++j) {
      const t = j/segments, angle = Math.max(-1.5,Math.min(1.5,a + bend*t + .11*Math.sin(10*t+twist)))
      const dx = -side * Math.cos(angle), dz = Math.sin(angle)
      if (j) {
        inset -= side * dx * length / segments
        pz += dz * length / segments
      }
      const fold = Math.sin(8*t + twist)
      const w = width * (.15 + Math.sin(Math.PI * Math.pow(t,.72)) * (.88 + .2 * fold))
      const px=gutter(pz,side)-side*inset
      const floor=support(px,pz)
      const h = Math.sin(Math.PI*t)*(lift*(1-t*.68)+.005*fold)
      const y = !j || j===segments ? floor-.001 : Math.max(floor,roadY(pz)-.006)+.003+h
      for(let k=-1; k<=1; ++k) {
        const zz = pz - dx * w * k
        const yy = y+roadY(zz)-roadY(pz)+w*(k ? k*fold*.31 : .2)
        const tilt = (k*.36-fold*.4)
        const v = near.vertex(px+dz*w*k,yy,zz,dz*tilt,1,-dx*tilt,
          color,(.61+t*.46)*(k ? .82 : 1.19))
        if(j && k>-1) {
          near.face(v-4, v, v-3)
          near.face(v-4, v-1, v)
        }
      }
    }
  }
  // Most of the wrack spills over two adjoining blocks on the east.
  // Some deposits now carry only salt and shells. Keep the animated
  // tips beyond the landing in their original positions.
  const catches = [
    [1,4.83,2,.18],[1,3.25,7,.92],[1,2.94,3,.08],[1,1.72,0,.27],[1,.19,2,.84],
    [-1,3.29,0,.13],[-1,2.36,5,.39],[-1,.83,0,.74],
    [1,-1.42,7,.6],[-1,-2.04,8,.29],[1,-3.57,6,.7],[-1,-4.86,5,.78],
    [1,-5.77,5,.46],[-1,-6.46,7,.57],[-1,-7.79,5,.34],
  ]
  const deposits = catches.filter(([,z,n])=>z>0 && n>0)
  seed = 2957037995
  let starPlaced = false
  for (const {x,z,side} of ledges) {
    if (side < 0 && z > 4.25 && z < 5.1 && !starPlaced) {
      // The disc rests just south of two limpets on the raised granite.
      starPlaced = true
      ochreStar(near,x,z+.055,support,ctx.quality==='low',random)
    }
    if (random() < .58) {
      const cx = x + side * (.055 + jitter(.04))
      const cz = z + jitter(.14)
      for(let j=0; j<4; ++j) {
        const s = cz + jitter(.053)
        const dx = Math.min(.071,side*(cx+jitter(.03)-x))
        shell(gutter(s,side)+side*(curbWidth*.5+.012+dx),s,.009+random()*.013,true)
      }
    }
    if (random() > (z>0 ? .65 : .42)) continue
    const s = z+jitter(.18)
    for(let j=0; j<8; ++j) {
      const v=s+jitter(.142), drift=random()**2*.18, size=.009+random()*.022
      shell(gutter(v,side)-side*(drift+size*1.32+.006),v,size,false)
    }
    const direction = -1.23 + random() * 1.67, size = .58 + random() * .56
    const count = 3 + Math.floor(random() ** 1.5 * 12)
    // The gutters collect short lengths along the direction of the ebb.
    // Give a tangle a clear stretch of stone before the next catch.
    let keep=count
    if (s>0) {
      keep=deposits.some(([bank,at])=>bank===side && Math.abs(s-at)<.84) ? 0 : Math.ceil(count*.34)
      if (keep) deposits.push([side,s])
    }
    for(let j=0; j<count; ++j) frond(s+jitter(.09),side,s>0 ? direction-.48 : direction,size,j<keep)
  }

  // A handful of streamers are still hooked over the raised edge. The
  // outer ends hang free, the shorter inner ones settle onto the wash.
  const low=ctx.quality==='low'
  const ends:LooseEnd[]=[]
  function streamer(z:number,side:number,out:boolean) {
    const dir=out ? side : -side
    const center=(s:number)=>gutter(s,side)+side*(curbWidth*.5+.012)
    const start=jitter(.044), length=.095+random()*(out ? .29 : .14)
    const width=.014+random()*.018, roll=jitter(Math.PI), skew=jitter(.17)
    const color=pick(z>0 ? stranded : kelp), crown=support(center(z)+dir*start,z)-roadY(z)
    const steps=low ? 6 : 9, shoulder=steps/3
    if (out && z > -7 && z < 0)
      ends.push({first:near.count+3*shoulder,rows:steps-shoulder,side,length})
    for (let j=0; j<=steps; ++j) {
      const t=j/steps, u=Math.max(0,(t*3-1)*.5)
      const fold=Math.sin(12*t+roll), s=z+skew*t+.014*Math.sin(7*t+roll)*t
      const w=width*(.14+Math.sin(Math.PI*t)*(.92+.21*fold))
      const drop=out ? 1 : Math.max(0,1-u*2.4)
      const bend=Math.min(1,Math.max(0,(j-shoulder+1)*.66))*drop
      const d=j<=shoulder ? start+(.17-start)*t*3 :
        .17+(out ? .033*Math.sqrt(u)+.012*fold*u : length*u)
      const x=center(s)+dir*d
      const y=roadY(s)+crown
      const h=z>0 && j<=shoulder ?
        Math.max(y-.018,support(x,s))-.001+(.008+.005*Math.sin(roll))*Math.sin(t*6.2) :
        j<=shoulder ? y-.002+.018*Math.sin(t*6.2) : out ?
        y+.014-(length+.014)*u : (y+.014)*drop+(1-drop)*support(x,s)+.01*Math.sin(Math.PI*u)-.001
      for (let k=-1; k<=1; ++k) {
        const zz=s-dir*w*k
        const ridge=w*(k ? .42*fold*k : .28), tilt=dir*(fold*.42-k*.53)
        const q=near.vertex(center(zz)+dir*(d+ridge*bend),
          h+roadY(zz)-roadY(s)+ridge*(1-bend),zz,dir*bend,1-bend,tilt,
          color,(k ? .78 : z>0 ? 1.2 : 1.46)*(.64+.5*Math.sin(Math.PI*t)))
        if (j && k>-1) {
          near.face(q-4,q,q-3)
          near.face(q-4,q-1,q)
        }
      }
    }
  }
  for (const [side,z,count,out] of catches) {
    for (let i=0; i<count; i+=low ? 2 : 1) {
      seed=84371+Math.round(z*1000)+Math.imul(i,2654435761)
      streamer(z+jitter(.054),side,random()<out)
    }
    // Broken blooms of dried salt, with the palest specks against the
    // edge of a shell. The salt is only a few millimetres proud of stone.
    seed=3371+Math.round(z*1000)
    const across=.072+random()*.105
    for (let i=0; i<(low ? 5 : 13); ++i) {
      const s=z+jitter(.091), x=gutter(s,side)+side*(across+jitter(.024)+.18*(s-z))
      const y=support(x,s), size=.003+.011*random()**2
      const first=near.count
      for (let k=0; k<5; ++k) {
        const a=k*Math.PI*.4+jitter(.26)
        near.vertex(x+size*.67*Math.cos(a),y-.002,s-size*Math.sin(a),.34*Math.cos(a),1,-.34*Math.sin(a),chalk,.49)
      }
      near.cap(first,5,near.vertex(x,y+size*.39,s,0,1,0,chalk,.79+random()*.42))
    }
    seed=73271+Math.round(z*1000)
    for (let i=0; i<(low ? 1 : 3); ++i) {
      const s=z+.043*(i-1)+jitter(.013)
      shell(gutter(s,side)+side*(across+jitter(.026)),s,.012+random()*.013,true)
    }
  }
  // The last outgoing water leaves a scatter of crushed cockles, rounded
  // shale and quartz in the channels along each curb. The bottoms are
  // embedded in the bedding to keep the pieces seated through the wash.
  const chips = [0x4f4541,0x2d333a,0x70624d,0x64676a,0x937969,0xafa699,0xaca391,0x787267].map(c=>new Color(c))
  seed = 1148094
  for (let i=0; i<96; ++i) {
    const s = i<46 ? 5.8-random()*12.8 : -7-random()*54
    const sign = random()>.5 ? 1 : -1
    const m = batch(s)
    m.family=.9
    const count = 2+Math.floor(random()*7)
    for (let j=0; j<count; ++j) {
      const z=s+jitter(.168)
      const x=roadX(z)+sign*(roadWidth(z)*.5-curbWidth-.019-random()**3*.116)
      const size=.004+random()**2*.023
      const n=5, y=support(x,z), worn=size>.011
      const base=m.count
      const color=pick(chips)
      m.offset=damage()
      for(let k=0;k<n;k++){
        const a=k*2*Math.PI/n + jitter(.24)
        const nx=Math.sin(a), nz=Math.cos(a), r=size*(1+jitter(.24))
        const sx=x+nx*r, sz=z+nz*r*.81
        const bottom=Math.min(y+size*(jitter(.22)-.3),support(sx,sz)-.001)
        m.vertex(sx,bottom,sz,nx,.22,nz,color,.49)
      }
      // Water-worn shoulders leave a flat face on the larger chips.
      if(worn){
        for(let k=0;k<n;k++){
          const a=3*(base+k), dx=m.positions[a]-x, dz=m.positions[a+2]-z
          const t=.67+.12*dx/size
          const field=Math.max(y-.34*size,Math.min(y+.16*size,support(x+t*dx,z+t*dz)))
          m.vertex(x+t*dx,field+.44*size+.05*dz,z+t*dz,dx/size,1.18,dz/size,color,1.16)
        }
        m.connect(base,n)
      }
      const peak=m.vertex(x+size*jitter(.25),y+size*(worn ? .59 : .83),z+size*jitter(.25),jitter(.29),1,jitter(.29),color,1.29)
      m.cap(peak-n,n,peak)
    }
  }
  bins.length=0
  // Lay the landward run last so the original stones and wrack stay put.
  // Continue the dressed edges until they disappear under the bank.
  seed=87391
  grainSeed=948126
  let joint=stations[0]
  for (const next of [10.38,11.03]) {
    stone((joint+next)*.5,0,curbWidth+.028,next-joint,1)
    joint=next
  }
  seed=194341
  grainSeed=731722
  joint=stations[0]
  for (const next of [10.44,11.07]) {
    stone((joint+next)*.5,0,curbWidth+.028,next-joint,-1)
    joint=next
  }
  // The road rises gently into the cart track. Tilt each crown to the
  // tangent of that rise, keeping its foot buried in the original bed.
  joint=stations[0]
  for (const next of [10.17,10.56,10.98]) {
    const width=roadWidth(next)-2*curbWidth
    const count=Math.round(width/(.52+jitter(.052)))
    let left=-width*.5
    for (let i=0;i<count;++i) {
      const right=i===count-1 ? width*.5 : width*((i+1+jitter(.23))/count-.5)
      const end=next+(next>10.9 ? jitter(.11) : 0)
      const z=(joint+end)*.5, d=z-stations[0]
      stone(z,(left+right)*.5,right-left,end-joint,0,d*(.148-.087*d),.148-.174*d)
      left=right
    }
    joint=next
  }
  return install(ctx, [near.mesh(material), far.mesh(material)], ends)
}

// Keep disposal outside the construction scope. Only the two finished
// meshes need to stay reachable for the lifetime of the street.
function install(ctx: Context, meshes: Mesh[], ends: LooseEnd[]): System {
  for (const [i, mesh] of meshes.entries()) {
    mesh.name = i ? 'Quay causeway' : 'Harbor setts'
    mesh.castShadow = i === 0
    mesh.receiveShadow = true
    ctx.scene.add(mesh)
  }
  return {
    ...wrack(ctx,meshes[0].geometry,ends),
    dispose() {
      for (const mesh of meshes) {
        mesh.removeFromParent()
        mesh.geometry.dispose()
      }
    },
  }
}
