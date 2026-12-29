import { fresnel } from './lighthouse/fresnel'
import { beamVolume } from './lighthouse/beam'
import type { Context } from '../api'
import type { Batch } from './batch'
import { clockwork } from './lighthouse/phase'
import { aperture, invitation, pilot, stations } from '../story/state'

type Point = [number, number, number]
const tau = 2 * Math.PI
const slate = 0x394058, iron = 0x3b3030, stone = 0x93877e, coping = 0xb4a797

// Clearances at the 100 m viewing distance keep the lead cames, voussoirs
// and bevels separate in both the main depth buffer and the reflection.
function lancet(b: Batch, x: number, y: number, z: number, yaw: number,
  width: number, height: number, lit: boolean, seed = 0) {
  const half = width / 2, spring = height - width * Math.sqrt(.75)
  const detail = !b.low
  const glass = [0xba572a, 0xd98243, 0xe89951, 0x913722, 0x976040]
  const jamb = [0x968578, 0xb2a592, 0xa29482, 0x847e74, 0xa69889]
  b.push(x, y, z, yaw)
  // The western gable has a shallower reveal than the nave.
  if (lit && yaw !== 0) b.scale(1, 1, .6)
  b.box(0, spring / 2, 0, width, spring, .055, 0x271f29)
  if (lit) {
    // True lead gaps. Each light contains two columns of old amber and
    // copper glass, with a burgundy border around the pointed head.
    const rows = detail ? 6 : 4
    for (let j = 0; j < rows; j++) for (const side of [-1, 1]) {
      const a = (j + .04) * spring / rows, d = (j + .96) * spring / rows
      const u = side * .03, v = side * (half - .033)
      const k = (j + seed + side + 5) % 5
      const bright = j === rows - 2 || j === 1
      const tone = bright ? glass[1 + (k % 2)] : glass[k]
      b.panel([u, a, .061], [v, a, .061], [v, d, .061], [u, d, .061], tone, [.88, .35, .43, .96])
      if (detail) {
        const mid = (u + v) * .5, m = (a + d) * .5
        b.panel([mid, a, .083], [v, m, .083], [mid, d, .083], [u, m, .083],
          bright ? 0xf5aa68 : k === 4 ? 0x60405b : 0xb96134, [1, .6, .75, .91])
      }
    }
    b.box(0, spring * .5, .076, .047, spring, .086, iron)
    for (const h of [spring * .5, spring]) b.box(0, h, .075, width, .044, .08, iron)
    const r = width * .171, cy = spring + width * .342
    const rosette = (n: number, t: number): Point => [Math.sin(n * tau / 8) * t, cy + Math.cos(n * tau / 8) * t, .074]
    for (let i = 0; i < 8; i++) {
      b.tri(rosette(i, r), rosette(i + 1, r), [0, cy, .074], (seed + i) % 2 ? 0xf8a155 : 0xaf6331, 'lit')
      b.quad(rosette(i, r), rosette(i + 1, r), rosette(i + 1, r + .044), rosette(i, r + .044), iron)
    }
    b.spill(0, spring * .72, .27, 1.57, .177)
    if (yaw === 0) b.glow(0, spring * .75, .26, 1.82, 0x6a2c14)
  } else {
    const rows = b.low ? 4 : 6
    for (let i = 0; i < rows; i++) {
      const h = (i + .47) * spring / rows
      b.box(0, h, .09, width, spring / rows * .36, .16, i % 2 ? 0x624c40 : 0x524240, .53)
    }
    if (width < .65 && detail) {
      b.cyl(0, spring + .154, .092, .048, .113, .192, 0x936945, 8)
      b.cyl(0, spring + .055, .092, .113, .153, .043, 0xae8952, 8)
      b.cyl(0, spring + .017, .092, .022, .024, .068, iron, 5)
    }
  }
  // Each archivolt is a splayed reveal, a projecting hood mould and a
  // return into the opening. The two arcs meet at a small keyed joint.
  b.box(0, -.087, .091, width + .43, .128, .33, 0x696162)
  b.box(0, -.016, .121, width + .39, .072, .38, coping, .13)
  for (const side of [-1, 1]) {
    const outer = side * (half + .07)
    b.quad([side * half, 0, .036], [outer, 0, .195], [outer, spring, .195], [side * half, spring, .036], 0x867260)
    const pieces = detail ? 5 : 1
    for (let j = 0; j < pieces; j++)
      b.box(side * (half + .135), (j + .5) * spring / pieces, .1, .136, spring / pieces - .008, .198, jamb[(j + seed) % 5])
    b.box(side * (half + .119), spring, .143, .217, .092, .216, coping)
    const segments = detail ? 6 : 4
    const arc = (i: number, off: number, forward: number): Point => {
      const a = i * Math.PI / (3 * segments)
      // Let the inner and outer edges resolve at the same centerline.
      return [side * (Math.cos(a) - .5) * (width + 2 * off),
      spring + (width + off) * Math.sin(a), forward]
    }
    for (let i = 0; i < segments; i++) {
      const v = i + 1, h = i === segments - 1 ? .226 : .198
      b.tri([0, spring, .042], arc(i, 0, .042), arc(v, 0, .042),
        lit ? (i >= segments - 2 ? 0x63282c : 0x803c1f) : 0x221e26, lit ? 'lit' : 'stone')
      b.quad(arc(i, 0, .042), arc(v, 0, .042), arc(v, .065, h), arc(i, .065, h), 0x645046)
      b.quad(arc(i, .065, h), arc(v, .065, h), arc(v, .204, h), arc(i, .204, h), jamb[(i + seed + side + 1) % 5])
      b.quad(arc(i, .204, h), arc(v, .204, h), arc(v, .204, 0), arc(i, .204, 0), 0x63554f)
    }
  }
  b.pop()
}

/** Masonry is laid in alternating courses with deeper quoins. At the
 * signature distance, the larger changes in weathering carry the form. */
function courses(b: Batch, x: number, y: number, z: number, w: number, h: number, d: number, rows: number) {
  const tint = [0x827973, 0xa29588, 0x776e6b, 0x968d82, 0xa09081]
  for (let j = 0; j < rows; j++) {
    const f = (j + .5) / rows, profile = (j % 2 === 0 ? .034 : 0) + .01 * Math.sin(j * 17)
    b.box(x, y + h * f, z, w + profile, h / rows - .014, d - profile * .7, tint[(j + Math.floor(Math.abs(x) * 7)) % 5])
  }
}

// Cool damp above grade, lime bloom higher up and runoff under the slates.
// This broad variation sits beneath the individual masonry joints.
function weatheredFace(b: Batch, x: number, y: number, z: number, yaw: number, w: number, h: number) {
  const pitch = b.low ? .51 : .24, nx = Math.ceil(w / pitch), ny = Math.ceil(h / pitch)
  const shade = (u: number, v: number) => {
    const channels = Math.sin(u * 12.8 + Math.sin(v * .9) * .42) * .5 + .5
    const leak = (1 - .31 * channels ** 3 * Math.exp(-.458 * (h - v)))
    const humidity = v + .245 * Math.cos(u * 1.56) + .11 * Math.cos(u * 12)
    const shade = 1 - .57 * Math.exp(-5.64 * (h - v)) - .48 * Math.exp(-Math.max(0, humidity) * 1.63)
    const corner = 1 - .38 * Math.exp(-Math.min(w - u, u) * 4.32)
    return leak * shade * corner * (.904 + .064 * Math.sin(u * 4 + 2 * v) + .052 * Math.cos(u * 18.9 - v * 7.6))
  }
  b.push(x, y, z, yaw)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = w * i / nx, c = w * (i + 1) / nx, lo = h * j / ny, hi = h * (j + 1) / ny
    b.panel([a, lo, 0], [c, lo, 0], [c, hi, 0], [a, hi, 0], 0x9c9388,
      [shade(a, lo), shade(c, lo), shade(c, hi), shade(a, hi)], 'stone')
  }
  b.pop()
}

function nave(b: Batch) {
  const x = 29, z = -82
  b.box(x, 9.81, z, 10, 5.62, 5, stone)
  b.box(x, 8.13, z, 10.28, .38, 5.29, 0x635957)
  weatheredFace(b, x - 4.98, 8.32, z + 2.526, 0, 7.32, 4.12)
  weatheredFace(b, x - 5.024, 8.32, z - 2.45, -Math.PI / 2, 4.9, 4.12)
  for (const side of [-1, 1]) {
    const gable = x + side * 5
    b.tri([gable, 12.62, z - 2.5], [gable, 14.9, z], [gable, 12.62, z + 2.5], stone)
    b.box(x - 5.12, 13.79, z + side * 1.35, .23, .23, 3.75, coping, side * .736)
    const run = side > 0 ? 7.68 : 10.37, roofX = x - 5.18 + run * .5
    b.box(roofX, 12.48, z + side * 2.49, run, .21, .23, 0x675c55)
    b.box(roofX, 13.73, z + side * 1.36, run, .18, 3.73, slate, side * .736, 0, 0, 'roof')
    // Gutter, cast-iron shoes and the irregular joints of the lead rolls.
    b.cyl(roofX, 12.47, z + side * 2.735, .085, .085, run, iron, 8, 0, 0, Math.PI / 2)
    for (let i = 0; i < run; i += .88)
      b.box(x - 5.06 + i, 12.472, z + side * 2.678, .056, .19, .285, 0x53483e)
    if (side < 0) continue
    const tile = [0x494d60, 0x393d4e, 0x3e4354, 0x454a62, 0x3d435a]
    const rows = b.low ? 7 : 14
    const columns = b.low ? 10 : 24
    b.push(roofX, 13.73, z + 1.36, 0)
    for (let i = 0; i < rows; i++) {
      const v = 3.73 / rows
      const at = (u: number, d: number, thick: number): Point =>
        [u * run, Math.cos(.736) * thick - Math.sin(.736) * d, Math.sin(.736) * thick + Math.cos(.736) * d]
      for (let j = 0; j < columns + i % 2; j++) {
        const a = -.5 + Math.max(0, (j - (i % 2) * .5) / columns)
        const c = -.5 + Math.min(1, (j + 1 - (i % 2) * .5) / columns)
        const p = i * v - 1.865, q = p + v + .011 * Math.sin(j * 22 + i * 6.76)
        const lip = .139 + .008 * Math.sin(j * 7 + i * 1.2)
        const left = at(a, q, lip), right = at(c, q, lip)
        b.quad(at(a, p, .112), left, right, at(c, p, .112), tile[(i * 9 + j * j + 7 * j * i) % 5], 'roof')
        if (!b.low) b.quad(left, at(a, q, .106), at(c, q, .106), right, 0x333748, 'roof')
      }
    }
    b.pop()
    // Recessed salt-darkened footing and weathered set-offs below the eaves.
    for (let j = 0; j < 4; j++) {
      const buttress = x - 4.87 + 2.42 * j
      b.box(buttress, 10.15, z + 2.55, .47, 4.39, .36, 0x514c4b)
      courses(b, buttress, 10.27, z + 2.67, .335, 1.74, .59, b.low ? 2 : 5)
      courses(b, buttress, 7.97, z + 2.8, .44, 2.32, .65, b.low ? 3 : 6)
      b.box(buttress, 10.35, z + 2.823, .526, .17, .81, coping, .45)
      b.box(buttress, 12.066, z + 2.68, .409, .16, .84, coping, .69)
      if (j < 3) lancet(b, buttress + 1.21, 9.68, z + 2.51, 0, .74, 2.33, true, j)
    }
    b.cyl(x - 4.52, 10.27, z + 2.691, .062, .071, 4.34, iron, 7)
    for (const y of [8.69, 10.74, 12.21]) b.box(x - 4.52, y, z + 2.632, .16, .076, .32, 0x524535)
  }
  b.cyl(x, 14.992, z, .122, .122, 10.4, 0x767889, 8, 0, 0, Math.PI * .5)
  for (let j = 0; j < 12; j++) b.box(x - 4.83 + j * .885, 15.023, z, .053, .18, .29, 0x4b4651)
  b.box(x - 5.02, 15.36, z, .087, .96, .095, iron)
  b.box(x - 5.02, 15.48, z, .105, .1, .5, iron)
  for (let j = -1; j <= 1; j++)
    lancet(b, x - 5.015, 9.94, z + j, -Math.PI / 2, .64, j ? 2.31 : 3.11, true, 4 + j)
}

function church(b: Batch) {
  nave(b)
  // Square belfry. The lantern side is chalked by salt and the clock sits
  // inside an iron bezel with hand-applied markers.
  const tx = 32.67, tz = -80.9
  b.push(tx, 0, tz, 0)
  b.box(0, 11.91, 0, 2.74, 9.82, 2.74, 0x837972)
  for (let i = 0; i < 2; i++) {
    const x = i ? -1.396 : -1.184, z = i ? -1.184 : 1.396
    weatheredFace(b, x, 12.21, z, -i * Math.PI / 2, 2.368, 2.07)
    weatheredFace(b, x, 14.46, z, -i * Math.PI / 2, 2.368, 2.02)
  }
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    courses(b, i * 1.285, 12.06, j * 1.285, .305, 4.62, .305, b.low ? 4 : 12)
    courses(b, i * 1.32, 7.99, j * 1.32, .436, 4.09, .45, b.low ? 4 : 8)
    b.box(i * 1.32, 12.23, j * 1.32, .44, .138, .5, coping)
    b.box(i * 1.37, 16.48, j * 1.37, .295, .325, .295, stone)
    b.cyl(i * 1.398, 16.878, j * 1.398, .045, .138, .64, 0x5d5154, 5)
  }
  for (const h of [12.12, 14.42, 16.59]) {
    b.box(0, h - .128, 0, 2.95, .19, 2.95, 0x544945)
    b.box(0, h, 0, 3.07, .129, 3.07, coping)
  }
  b.box(0, 16.74, 0, 3.2, .19, 3.2, 0x474142)
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4, s = Math.sin(a), c = Math.cos(a)
    if (i === 0 || i === 3) {
      for (const j of [-.452, .452]) lancet(b, s * 1.38 + c * j, 14.79, c * 1.38 - s * j, a, .527, 1.37, false, i)
      for (let j = -3; j <= 3; j++) b.box(s * 1.455 + c * j * .363, 16.377, c * 1.455 - s * j * .363, .111, .218, .143, stone, 0, a)
    }
    const roof = (u: number, f: number, leaf = 0): Point => {
      const radius = (1 - f) * 1.67 + leaf
      return [radius * (s + c * u), 16.83 + f * 1.55, radius * (c - s * u)]
    }
    const pitches = b.low ? 3 : 7
    for (let j = 0; j < pitches; j++) {
      const u = j * 2 / pitches - 1, v = (j + 1) * 2 / pitches - 1
      b.tri(roof(u, 0), roof(v, 0), [0, 18.38, 0], j % 2 ? 0x414657 : slate, 'roof')
      b.quad(roof(u, 0), roof(u, 0, .048), roof(u, .931, .015), roof(u, .931), 0x6d6b74)
    }
  }
  lancet(b, 0, 9.02, 1.414, 0, .87, 2.34, false)
  b.cyl(0, 13.48, 1.413, .617, .638, .14, 0x463d3b, 20, Math.PI / 2)
  b.cyl(0, 13.48, 1.49, .563, .577, .109, 0xc1935c, 20, Math.PI / 2)
  b.cyl(0, 13.48, 1.557, .485, .485, .062, 0x282632, 20, Math.PI / 2)
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12
    b.box(.41 * Math.sin(a), 13.48 + .41 * Math.cos(a), 1.608, .051, i % 3 ? .065 : .141, .04, 0xeac283, 0, 0, -a)
  }
  b.box(-.104, 13.536, 1.611, .062, .29, .048, 0xf6cd83, 0, 0, 1.06)
  b.box(.083, 13.611, 1.611, .049, .39, .05, 0xf6cd83, 0, 0, -.56)
  // Keep both post and bar about one pixel wide on the low tier's distant skyline.
  b.cyl(0, 18.38, 0, b.low ? .056 : .034, .094, .797, iron, 6)
  b.box(0, 18.61, 0, .557, b.low ? .096 : .05, .06, iron)
  b.tri([-.41, 18.61, 0], [-.226, 18.7, 0], [-.226, 18.518, 0], 0x7b5842)
  b.quad([.169, 18.572, 0], [.301, 18.519, 0], [.301, 18.703, 0], [.169, 18.648, 0], 0x594332)
  b.pop()
}

const lx = 48.4, lz = -89, lampY = 18.46

function beacon(b: Batch) {
  const segments = b.low ? 16 : 28
  const band = (y: number, top: number, base: number, h: number, color: number) =>
    b.cyl(lx, y, lz, top, base, h, color, segments)
  const polar = (a: number, y: number, r: number): Point => [lx + r * Math.sin(a), y, lz + r * Math.cos(a)]
  const run = (y0: number, y1: number, r0: number, r1: number, palette: number[]) => {
    for (let j = 0; j < segments; j++) {
      const a = j * tau / segments, c = (j + 1) * tau / segments
      const tint = palette[(Math.floor((Math.cos(j * 7.2 + y0 * 3) + 1) * 5.3) + j) % palette.length]
      const p = polar(a, y0, r0), q = polar(c, y0, r0), r = polar(c, y1, r1), s = polar(a, y1, r1)
      b.quad(p, q, r, s, tint)
    }
  }
  // A battered limewashed shaft carried by three weathered foundation courses.
  band(13.68, 1.49, 1.63, 1.4, 0x796b62)
  band(14.22, 1.532, 1.568, .13, stone)
  band(14.41, 1.45, 1.493, .113, coping)
  const radius = (y: number) => 1.447 - (y - 14.29) * .09765
  const rows = b.low ? 6 : 13
  const wash = (a: number, y: number) => {
    const stain = .81 + .104 * Math.sin(a * 7 + .44 * Math.cos(y * 6)) + .055 * Math.cos(a * 12.1 + y * 3)
    const damp = 1 - .56 * Math.exp(-(y - 14.39) * 3) - .67 * Math.exp(-(17.47 - y) * 5.2)
    return stain * damp
  }
  for (let j = 0; j < rows; j++) {
    const y0 = 14.39 + 3.08 * j / rows, y1 = 14.39 + 3.08 * (j + 1) / rows
    for (let i = 0; i < segments; i++) {
      const a = i * tau / segments, t = (i + 1) * tau / segments
      b.panel(polar(a, y0, radius(y0)), polar(t, y0, radius(y0)), polar(t, y1, radius(y1)), polar(a, y1, radius(y1)),
        0xd6c5b4, [wash(a, y0), wash(t, y0), wash(t, y1), wash(a, y1)], 'stone')
    }
  }
  // Service entrance, tucked below the stair on the sheltered side.
  b.push(lx, 14.02, lz, -1.126)
  b.box(0, .826, 1.425, .761, 1.644, .164, 0x353b42, -.098)
  for (let i = -2; i <= 2; i++) b.box(i * .129, .805, 1.524, .121, 1.528, .054, 0x445664, -.098)
  for (const side of [-1, 1]) b.box(side * .392, .829, 1.526, .135, 1.672, .161, stone, -.098)
  for (const h of [.292, 1.276]) b.box(.106, h, 1.621 - h * .098, .512, .074, .084, iron)
  b.box(0, 1.655, 1.449, 1.024, .163, .332, coping, .152)
  b.pop()
  // Weathered sills step around the tower with the internal stair.
  for (let i = 0; i < 7; i++) {
    const a = -.44 + i * 1.28, y = 14.854 + i * .373, r = radius(y)
    b.box(...polar(a, y, r), .369, .554, .133, 0x8a806f, -.098, a)
    b.box(...polar(a, y, r + .07), .212, .355, .067, 0x282427, -.098, a)
    b.box(...polar(a, y - .24, r + .091), .427, .079, .171, 0xb5a690, .165, a)
    b.box(...polar(a, y + .237, r + .028), .441, .098, .144, 0x9e9381, -.098, a)
    b.box(...polar(a, y + .039, r + .13), .203, .032, .055, iron, 0, a)
  }
  band(17.29, 1.217, 1.173, .108, stone)
  band(17.401, 1.274, 1.217, .112, 0x514742)
  band(17.53, 1.458, 1.275, .158, 0x817064)
  band(17.669, 1.479, 1.468, .151, iron)
  band(17.774, 1.517, 1.517, .063, 0x825e43)
  band(17.92, .955, .955, .228, 0x6d4834)
  // The fixed frame surrounds the separate turning optical drum.
  for (let i = 0; i < 12; i++) {
    const a = i * tau / 12, mid = a + tau / 24
    b.box(...polar(a, 18.08, 1.399), .045, .594, .046, iron, 0, a)
    b.box(...polar(a, lampY, .907), .065, .996, .078, iron, 0, a)
    b.box(...polar(mid, 18.356, 1.35), .749, .054, .057, iron, 0, mid)
    b.box(...polar(mid, 18.109, 1.35), .734, .022, .025, 0x594435, 0, mid)
    b.box(...polar(a, 17.42, 1.295), .081, .568, .11, 0x524342, .677, a)
    if (!b.low) {
      b.box(...polar(a, 18.351, 1.387), .057, .1, .072, 0x754d32, 0, a)
      b.box(...polar(a, 18.334, .9), .125, .042, .087, 0x6a4727, 0, a)
    }
  }
  // Verdigris copper dome and kingpost.
  band(18.926, 1.04, 1.076, .094, 0x453437)
  band(19.015, 1.119, 1.085, .094, 0x8c6040)
  run(19.053, 19.206, 1.119, .803, [0x644635, 0x6d4c35, 0x534639])
  run(19.206, 19.52, .803, .381, [0x684230, 0x74493c, 0x77553b])
  run(19.52, 19.647, .381, .163, [0x705039, 0x624839])
  band(19.685, .207, .207, .146, 0x483533)
  band(19.79, .126, .236, .078, 0x815e42)
  band(19.952, .025, .045, .842, iron)
  band(20.009, .061, .126, .104, 0x845436)
  band(19.916, .126, .054, .087, 0x825338)
}

/** Both parts of the optic and the reflection use a single bearing and
 * power. Illuminating the lamp never changes the static masonry. */
function sweep(ctx: Context) {
  const drive = clockwork(ctx)
  const toRelay = stations[1].clone().sub(stations[2]).normalize()
  const {glass, illuminate} = fresnel(ctx.quality === 'low', drive.lamp, toRelay)
  glass.name = 'Headland · beacon'
  glass.position.set(lx, lampY, lz)
  glass.renderOrder = 3
  const beam = beamVolume(ctx.quality === 'low', drive.lamp)
  beam.name = 'Headland • revolving optic'
  beam.position.set(lx, lampY, lz)
  beam.renderOrder = 4
  ctx.scene.add(beam, glass)
  const animate = (time: number) => {
    const { z: power, w: theta } = drive.orient(time)
    const s = ctx.story
    const fixed = s && power < .78 ? Math.max(invitation(ctx, .64), pilot(s, ctx.controls.reduced)) : 0
    illuminate(fixed, s?.shutter?.age ? aperture(s) : 0)
    beam.visible = power > .0001
    beam.rotation.y = theta
  }
  animate.update = drive.update
  animate.dispose = () => {
    for (const mesh of [glass, beam]) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
  }
  return animate
}

export function landmarks(ctx: Context, batch: Batch) {
  batch.push(.55, 0, -9, 0)
  church(batch)
  batch.pop()
  beacon(batch)
  return sweep(ctx)
}
