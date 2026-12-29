import { survey } from '../terrain/soundings'
import { foreshore } from '../terrain/flats'

/** World-space metres, y up. The island lies toward negative z. */
export const COURT = { left: 0.3, right: 6.3, near: -7, far: -13 } as const
export const BOATS = [
  { x: -4.1, z: -6.2, yaw: -0.68, length: 4.15 },
  { x: -1.8, z: -17, yaw: -1.30, length: 3.8 },
  { x: 0, z: -27, yaw: -1.25, length: 4 },
]

export function inCourt(x: number, z: number) {
  return x >= COURT.left && x <= COURT.right && z >= COURT.far && z <= COURT.near
}

function smooth(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t)
}

// Cubic Hermite in distance down the harbour. Retain z as a coordinate so
// boats, walking feet and the road mesh can query the same transverse slice.
const knots = [-10, -5, 0, 4, 7, 10, 13, 20, 26, 38, 46, 56, 64, 70]
const offsets = [-.9, -.65, 0, .45, 1.65, 2.65, 3.6, 8.3, 9.25, 5.2, 7.9, 18.8, 17, 14]
const tangent = knots.map((_,i) => {
  const a=Math.max(0,i-1), b=Math.min(i+1,knots.length-1)
  return (offsets[b]-offsets[a])/(knots[b]-knots[a])
})

export function roadX(z: number) {
  const s=-z
  if (s<=knots[0]) return offsets[0]
  if (s>=70) return 14
  let i=0
  while (knots[i+1]<s) ++i
  const length=knots[i+1]-knots[i], t=(s-knots[i])/length, f=1-t
  return offsets[i]+(offsets[i+1]-offsets[i])*smooth(t)
    + length*t*f*(f*tangent[i]-t*tangent[i+1])
}

export function roadWidth(z: number) {
  return 2.65 + .8*smooth((z+7)/6) + .4*smooth((-z-13)/4)
}

export function roadY(z: number) {
  const s=-z
  if (s<5) return 1.72 - .81*smooth(s/5)
  if (s<7) return .91 + .23*smooth((s-5)/2)
  if (s<13) return .26 + .88*smooth(Math.abs(s-10)/3)
  const lane=.338+.082*Math.sin(s*.52)+.052*Math.sin(s*1.17)
  if (s<16) return 1.14+(lane-1.14)*smooth((s-13)/3)
  return lane+(2.1-lane)*smooth((s-57)/7)
}

const sandbars = survey(BOATS)

/** Sheltered haul-outs are on the left of the causeway. A broken, sinuous
 * gully connects the deeper right-hand water to the sluice apron. */
export function seabed(x: number, z: number) {
  return surveyBed(x,z)
}

function surveyBed(x: number, z: number, mid?: number) {
  if (inCourt(x,z)) return -.57
  const xShelf = x + 3.4 + .12*z + .66*Math.sin(.37*z)
  const coast = smooth((Math.abs(xShelf)-4.8)/5.6)
  const offshore = smooth((-z-29)/15)
  const relief = .068*Math.sin(1.22*x-.83*z)+.035*Math.sin(2.35*z+.64*x)
    + .023*Math.cos(3.86*x+2.6*z)
  const bottom = -.39 + .009*z + relief - 1.2*coast - 1.15*offshore
  // The apron reaches 1.6 m either side of a centreline that bends by up to 0.2 m.
  const outfall = z>-7 && z<2 && Math.abs(x-5.45)<=1.8
    ? smooth(1 - Math.abs(x-5.45-.2*Math.sin((z+7)*.95))/1.6)
    * smooth((z+7)*2) * smooth((2-z)/4) : 0
  const sounded = sandbars(x,z,bottom - Math.max(0, bottom + 1.32) * outfall)
  const floor = z>-63 && z<5 && x>-14.2 && x<26 ? foreshore(x,z,sounded,mid ?? roadX(z)) : sounded
  if (x<=6.3 || z<=-60 || z>=-5) return floor
  // A drowned ridge of pale sand. Its shelf stays 15–25 cm below the
  // lowest tide and shoals the breakers without cutting off the bay.
  const centre=9-.35*z+2*Math.sin(.19*z)
  const distance=x-centre
  const radius=Math.abs(distance)
  if (radius>=8 || (z>=-27 && radius>=2.7)) return floor
  // A long, shallow face meets the swell. Shorter sand tongues spread
  // into the lee. Both banks meet with a level tangent on the surveyed
  // spine, where the breakers form. Descend before the chart ends.
  let cross=radius/2.7
  if (z< -27) {
    const reach=smooth((-27-z)/8)*smooth((z+59)/6)
    const lee=distance<0
    if (radius>=2.7+reach*(lee ? 3.72 : 5.21)) return floor
    const drift=z+.28*distance
    const lobe=.66*Math.sin(.71*drift+.95*Math.sin(.27*z))+.34*Math.sin(1.31*drift)
    const spread=smooth(lee ? .56+.75*lobe : .47-.69*lobe)
    const toe=lee ? 3.86+2.56*spread : Math.min(34-centre,4.73+3.18*spread)
    const width=2.7+reach*(toe-2.7)
    if (radius>=width) return floor
    const u=radius/width
    cross=u-u*(1-u)*reach*(lee ? .11+.88*spread : .45+.50*spread)
  }
  const weight=smooth(1-cross)*smooth((z+60)/5)*smooth((-5-z)/5)
  return floor + (-1.14+.05*Math.sin(.56*z)-floor)*weight
}

export const REFUGES = [-7,-13,-16,-21,-26,-31,-36,-41,-46,-51,-56]
export function refugeX(z: number) { return roadX(z)+2.15 }
export function refugeHalf(z: number) { return z>=-14 ? .48 : .35 }

export function bed(x: number, z: number) {
  if (z>10 || z< -70) return seabed(x,z)
  const mid=roadX(z), dx=x-mid
  const half=roadWidth(z)*.5
  if (dx>.1 && dx<=2.65 && (Math.abs(z+7)<=refugeHalf(z) || Math.abs(z+13)<=refugeHalf(z) ||
      (z>=-56.35 && z<=-15.65 && Math.abs(z+16+5*Math.round((-z-16)/5))<=refugeHalf(z)))) {
    const y=roadY(z)
    return y+(1.69-y)*Math.min(1,(dx-.1)/1.8)
  }
  return Math.abs(dx)<=half ? roadY(z) : surveyBed(x,z,mid)
}
