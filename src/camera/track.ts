import { MathUtils } from 'three'
import type { Context } from '../api'

const { lerp, smoothstep, degToRad, radToDeg } = MathUtils
export type Pose = { x: number, y: number, z: number, pitch: number, yaw: number, fov: number }

/** The crossing advances the evening. Free camera movement, a change of
 * lens and the final pull back to sea all leave this clock untouched. */
export const skyClock = new WeakMap<Context['camera'], number>()
export const skyRise = new WeakMap<Context['camera'], number>()
// Phase of the camera's final retreat, before the endpoint easing.
export const skyPull = new WeakMap<Context['camera'], number>()

// Ease slowly through the skiff approach, coast at walking pace for
// twelve metres, then settle at the outer signal. Total area is 23.5 m.
export function evening(s: number) {
  if (s <= 16) return 0
  if (s >= 51) return 1
  const area = s < 34 ? (s - 16) * (s - 16) / 36
    : s < 46 ? s - 25
    : 23.5 - (51 - s) * (51 - s) / 10
  return area / 23.5
}

// Dolly marks in metres. Angles in these tables are in degrees. The portrait
// lens backs away for the skiff and moves left to see both optics and beacon.
// Pass above the first drum, descend to the messenger line, then climb
// clear of the raised parapet before following the road around the bend.
type Mark = [x: number, y: number, z: number, pitch: number, yaw: number, fov: number]
const distances = [10, 18, 26, 32, 36, 43, 46, 48.5, 51, 54, 56, 61, 68.7]
const wide: Mark[] = [
  [4.2, 6.6, 4.2, -13.6, 4.5, 51],
  [4.7, 6.1, -6, -13, -5, 51],
  [4.6, 5.9, -15.7, -12.5, -1, 51],
  [7.35, 3.8, -24.1, -5.2, -4.8, 55],
  [8.26, 4.45, -27.45, -4, -4.8, 56],
  [4.9, 3.4, -37.09, -2, -10.9, 61],
  [7.87, 2.04, -42.1, -1, -2.4, 60],
  [9.44, 3.65, -41.67, -.7, -8, 64],
  [14.85, 4.13, -41.55, .75, -8.3, 62],
  [15.45, 5.52, -45.3, -2.4, -7, 67],
  [16.7, 5.24, -46.5, -.9, -3, 63.5],
  [20, 4.2, -53.9, -.85, 15, 61.5],
  [19.1, 4.48, -62.5, 3, 24, 55],
]
const narrow: Mark[] = [
  [1.2, 7, 4.6, -11, -13, 54],
  [1.6, 6.7, -4, -10, -14.5, 55],
  [2.7, 7.2, -9.5, -9, -8, 54],
  [4.85, 4.37, -23.9, -7.7, -16, 54],
  [4.75, 4.61, -26.8, -5.1, -15.45, 57],
  [4.88, 3.62, -37.42, -3.6, -11.6, 61],
  [7.56, 2.07, -42.1, -2.65, -.8, 63],
  [8.94, 3.98, -41.85, -1.9, -11, 65],
  [13.1, 5.28, -41.3, -1.2, -13, 62],
  [14.68, 5.85, -45, -2.6, -10, 68],
  [16.7, 5.6, -46.25, -1.9, -4, 65],
  [19.9, 4.57, -53.5, .25, 12, 64],
  [18.1, 4.65, -62.5, 3, 14, 63],
]
const finalView: Mark = [30, 11.5, -39, -3, 17, 66]
const finalPortrait: Mark = [26.2, 11.5, -37.6, -.9, -.7, 68]

// Offsets from the narrow dolly for tall screens. Back away to hold the
// keeper's scale with a longer lens. The last column adds angular room
// where the moon and the lighthouse must both fit across the frame.
const phone: Mark[] = [
  [0, 0, .75, 2.9, 0, 0],
  [0, .16, 1, 1.4, 0, 0],
  [-2.65, .28, 2.05, 1.2, -4.65, 0],
  [-.4, .05, 1.28, 2.4, 1.7, 6],
  [-.57, .14, 1.3, 1.6, .2, 8],
  [-.36, .28, .84, 1.5, 2.1, 3],
  // Slip inside the sloping handline on the 41 m refuge.
  [-.72, -.24, .8, 2.6, -7.7, 3],
  [0, .24, .9, 1.65, 1.3, 6],
  [0, .38, 1.5, 1.2, -.15, 11],
  [0, .2, 1.5, 1.6, -.15, 6],
  [0, .1, 1.7, 1.6, -2, 1],
  [0, .1, 1.45, 1.5, -3, 0],
  [-1.21, .12, .57, .25, -3.8, 0],
]
const phoneReturn: Mark = [-7.7, 0, 1.15, 1.4, -9.3, 5]

function handset(aspect: number) {
  return 1 - smoothstep(aspect, .44, .74)
}

function minFov(aspect: number) {
  return radToDeg(2 * Math.atan((.475 - .102 * handset(aspect)) / Math.max(.38, aspect)))
}

// The current cubic needs four marks and the final return. Refill these
// five rows in place on a new segment or aspect ratio.
const [prev, from, to, next, end] = Array.from({ length: 5 }, (): Mark => [...finalView])
const rail = { aspect: NaN, segment: -1, portrait: 0, slim: 0, floor: 0 }
function blendMark(out: Mark, a: Mark, b: Mark, offset: Mark) {
  for (let j = 0; j < 6; j++) {
    out[j] = lerp(a[j], b[j], rail.portrait) + (j === 5 ? 0 : rail.slim * offset[j])
  }
}

/** Cubic interpolation with a shared tangent at each mark. Tracking uses
 * distance along the crossing so the camera settles when the keeper stops. */
export function track(s: number, aspect: number, flood: number): Pose {
  let i = 0
  while (i < distances.length - 2 && distances[i + 1] < s) i++
  const left = Math.max(i - 1, 0), right = Math.min(i + 2, distances.length - 1)
  const span = distances[i + 1] - distances[i]
  const t = (s - distances[i]) / span
  const u = 1 - t, blend = t*t*(3 - 2*t), curve = t*u
  if (rail.aspect !== aspect || rail.segment !== i) {
    rail.segment = i
    rail.aspect = aspect
    rail.portrait = 1 - smoothstep(aspect, .62, 1.52)
    rail.slim = handset(aspect)
    rail.floor = minFov(aspect)
    blendMark(prev, wide[left], narrow[left], phone[left])
    blendMark(from, wide[i], narrow[i], phone[i])
    blendMark(to, wide[i+1], narrow[i+1], phone[i+1])
    blendMark(next, wide[right], narrow[right], phone[right])
    blendMark(end, finalView, finalPortrait, phoneReturn)
  }
  const { portrait, slim, floor } = rail
  function axis(j: number) {
    const a = from[j], b = to[j]
    const m = (b - prev[j]) * span / (distances[i + 1] - distances[left])
    const n = (next[j] - a) * span / (distances[right] - distances[i])
    const position = lerp(a, b, blend) + curve*(u*m - t*n)
    return lerp(position, end[j], flood)
  }
  const extra = portrait * (3 * smoothstep(s, 29, 34) + 4 * smoothstep(s, 46, 51))
  const lens = slim ? lerp(lerp(phone[i][5], phone[i+1][5], blend), phoneReturn[5], flood) : 0
  // Stay east of the belfry until the pair have cleared its right post.
  // Ease back onto the home mark before the greeting and the final pull.
  const pass = s > 61 ? 16 * slim * curve * curve : 0
  return {
    x: axis(0) + 1.38 * pass * (.9 + .8*u*u*u*u), y: axis(1) + .42 * pass, z: axis(2) - .51 * pass,
    pitch: degToRad(axis(3)), yaw: degToRad(axis(4) + .54 * pass),
    fov: Math.max(floor + extra * (1 - .6 * slim) + slim * lens,
      axis(5) + headroom(s,aspect)*(1-flood)),
  }
}

function headroom(s: number, aspect: number) {
  const square = 1 - smoothstep(aspect, 1.1, 1.68)
  return (2 + 7*square)*smoothstep(s,10,23)*(1-smoothstep(s,56,64))
}

export function orbit(p: Pose, yaw: number, pitch: number, depth: number): Pose {
  const quay = smoothstep(-p.z, 50, 62)
  // The market side of the apron ends in a raised wall with tall lamps.
  const sweep = yaw > 0 ? .25 : .68
  const range = lerp(1.45, sweep, quay)
  const heading = p.yaw + yaw * (yaw > 0 ? lerp(range, 1.32, smoothstep(p.y, 8, 11.5)) : range)
  let { x, z } = p
  if (yaw !== 0) {
    const c = Math.cos(p.yaw)
    const radius = depth / c
    x += radius * (Math.sin(heading) - Math.sin(p.yaw))
    z += radius * (Math.cos(heading) - c)
  }
  // Only the rail up the steps travels past the edge of the quay.
  z = Math.max(Math.min(-63.2, p.z - .5), z)
  // Clear the bell yoke and the tide, even with the orbit pitched all
  // the way up. Let the lens skim the low road at the terrier's landing.
  const bell = (1 - smoothstep(Math.abs(z + 61), .6, 2.1)) *
    (1 - smoothstep(Math.abs(x - 17.05), 1.1, 2))
  const y = Math.max(1.88, p.y - 3 * pitch)
  return {
    x, y: lerp(y, Math.max(4.9, y), bell), z,
    yaw: heading, pitch: p.pitch + pitch, fov: p.fov,
  }
}

export function mix(a: Pose, b: Pose, f: number): Pose {
  return {
    x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), z: lerp(a.z, b.z, f),
    pitch: lerp(a.pitch, b.pitch, f), yaw: lerp(a.yaw, b.yaw, f), fov: lerp(a.fov, b.fov, f),
  }
}

/** Glide to the moored skiff, then descend to the dog's eye line as the
 * keeper steps off the refuge. The cleat must stay left of the landing. */
export function rescue(p: Pose, s: number, aspect: number, tied: number, leap: number, greet: number) {
  const weight = tied * smoothstep(s, 19, 26) * (1 - smoothstep(s, 28.64, 33.81))
  if (weight === 0) return p
  const portrait = 1 - smoothstep(aspect, .8, 1.45)
  const lean = smoothstep(s, 26, 30)
  const slim = handset(aspect)
  // Keep the low moon within reach during the push to the skiff. On
  // wider frames, slide along the landing instead of panning across it.
  const heading = degToRad(-12 + 4.2 * slim)
  const turn = .85 * Math.max(0, p.yaw - heading)
  const line = {
    x: 7.4 + .44 * slim + 7 * turn, y: 4.1, z: -19.08 + .65 * portrait + slim,
    pitch: degToRad(-12 + 3.9 * slim), yaw: heading + turn, fov: p.fov,
  }
  const close = {
    x: 8.1 - .36 * Math.max(s - 28, 0) * smoothstep(s, 28, 30),
    y: 1.88 + .51 * lean,
    z: -s + 3.7 + lean * 1.2 + .23 * portrait + slim * (.86 * lean + .78 * (1 - greet)),
    pitch: degToRad(-9.8 + 3.2 * slim),
    yaw: degToRad(lerp(1.7 - 3.4 * slim, -7.6, greet) + lean * (16 - 5*portrait)),
    fov: Math.max(45.5 + lean * 2 + headroom(s,aspect), minFov(aspect)),
  }
  const beat = mix(line, close, leap)
  return mix(p, beat, weight)
}

/** Slide down the middle of the apron. At full reach the lens sits just
 * above the pair, avoiding both quayside lamps and the stair rail. */
export function greeting(aspect: number): Pose {
  // Square frames put the moon directly over the chimney pots.
  const lift = smoothstep(aspect, .48, .65) * (1 - smoothstep(aspect, 1.25, 1.65))
  const slim = handset(aspect)
  return {
    x: 15.89 - .39 * slim, y: 3.74 + .30 * lift, z: -64.76 + .35 * slim,
    pitch: degToRad(.12 + 1.1 * lift + 2 * slim),
    yaw: degToRad(14 + 5.5 * smoothstep(aspect, .67, 1.4) - 3.9 * slim),
    fov: Math.max(61 + 4 * lift, minFov(aspect) + 3),
  }
}

/** Look up the flight from Pip's side, then rise above the keeper as Pip
 * clears his shoulder. One quadratic through step four, the top stair
 * and the doorway keeps the moon above the roof on the way in and out. */
export function near(aspect: number, run = 0): Pose {
  const wide = smoothstep(aspect, .56, 1.55)
  const tall = 1 - smoothstep(aspect, .46, .83)
  const lift = smoothstep(aspect, .49, .74) * (1 - smoothstep(aspect, 1.1, 1.55))
  const phone = 1 - smoothstep(aspect, .49, .95)
  const side = smoothstep(aspect, .88, 1.6)
  // Around 5:4 the moon passes over a chimney. Give the slates some
  // clearance and open the lens enough to leave space below the paws.
  const stack = 1 - smoothstep(Math.abs(aspect - 1.27), .07, .23)
  const first = (1 - run) * (1 - 2 * run), top = 4 * run * (1 - run), door = run * (2 * run - 1)
  const field = first * (68 + 17.5 * phone) + top * (73 + 2 * (1 - wide) + 12 * phone) +
    door * (66 + 6 * (1 - wide) + 12.5 * phone + 1.45 * stack)
  // Let Pip clear the last steps before coming closer to the hand
  // at the door. Leave the top of the moon in reach on a tall phone.
  const closer = smoothstep(run, .46, 1)
  const halfWidth = .393 + .006 * run - .015 * closer
  const height = 6.68 + .16 * lift - .13 * tall - .1 * wide + .17 * stack
  return {
    // On the upper landing the keeper walks in on the right. Keep
    // the doorway lamp to the left of his sleeve as he takes his place.
    x: first * 13.32 + top * (14.54 + .22 * wide) + door * (15.85 + .32 * side),
    y: first * 5.03 + top * (6.19 - .08 * phone) + door * height - .055 * closer,
    z: first * -65.1 - top * 68.85 - door * (72.8 + .50 * tall) - .115 * closer,
    pitch: degToRad(-1.62 * first - top * (3.65 - 1.53 * phone) - door * (2.65 - 1.05 * phone) + .54 * closer),
    yaw: degToRad(.36 * first + top * (3.8 + 2.45 * wide) + door * (9.35 + 4 * (1 - phone) + 3.65 * side)),
    fov: Math.max(field - closer * (3.36 - .46 * tall), radToDeg(2 * Math.atan(halfWidth / Math.max(.38, aspect)))),
  }
}
