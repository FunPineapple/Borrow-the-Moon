import type { Texture, Vector3 } from 'three'
import { filtered } from './aperture.generated'

// Integrate the apparent area of the lunar disk, independent of camera pose.
// Equal-area spiral quadrature avoids visible concentric bands as the edge of
// the moon moves across the bank. Samples remain fixed in time and space.
const count = 144
const east = new Float32Array(count), north = new Float32Array(count)
for (let k = 0; k < count; ++k) {
  const radius = Math.sqrt((k + .5) / count)
  east[k] = Math.cos(k * 2.39996323) * radius
  north[k] = Math.sin(k * 2.39996323) * radius
}

function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t*t*(3 - 2*t)
}

const width = 256, height = 64
// The sky texture and the aperture meter share these bytes. The first
// two red-channel octaves dominate exposure across the lunar aperture.
export function skyNoiseBytes() {
  const noise = new Uint8Array(256*256*4)
  let seed = 491
  for (let i = 0; i < noise.length; ++i) {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    noise[i] = seed >>> 24
  }
  return noise
}

function lookup(data: Uint8Array, u: number, v: number, ice = false) {
  const w = ice ? 256 : width, h = ice ? 256 : height
  const x = u*w-.5
  const y = ice ? v*h-.5 : Math.min(h-1,Math.max(0,(1-v)*h-.5))
  const i = Math.floor(x), j = Math.floor(y)
  const a = i & (w-1), b = (i+1) & (w-1)
  const c = (ice ? j & 255 : j)*w
  const d = (ice ? (j+1) & 255 : Math.min(j+1,h-1))*w
  const px = x-i, py = y-j
  // Ice is packed RGBA8. The area-filtered stratus is a single byte.
  const shift = ice ? 2 : 0
  const ca = data[(c+a)<<shift], da = data[(d+a)<<shift]
  const p = ca + px*(data[(c+b)<<shift]-ca)
  const q = da + px*(data[(d+b)<<shift]-da)
  return (p + py*(q-p)) / 255
}

export function makeTransmission(cloudMap: Texture, ice: Uint8Array) {
  // Area-filter the original WebP opacity once at asset build time. Letting
  // a browser draw the full 8192-wide image into a second CPU canvas triggers
  // another synchronous decode. This table is shared by both quality tiers.
  const bytes = atob(filtered)
  const opacity = new Uint8Array(bytes.length)
  for (let i=0; i<bytes.length; ++i) opacity[i] = bytes.charCodeAt(i)
  // Angular sine offsets along the same east and north basis as the sky.
  const centroid = {x:0, y:0}
  const flip = cloudMap.flipY
  function stratus(u: number, v: number) {
    return lookup(opacity, u, flip ? v : 1-v)
  }
  // A display can draw the same simulation instant more than once. Keep
  // private scalars because the caller reuses both vectors between draws.
  let lastTime: number | undefined, lastDusk=0, lastTangent=0, raised=false
  let lastX=0, lastY=0, lastZ=0, light=0, offsetX=0, offsetY=0
  function sample(direction: Vector3, tangent: number, time: number, dusk: number) {
    if (Object.is(time,lastTime) && (raised || Object.is(dusk,lastDusk)) &&
        Object.is(tangent,lastTangent) && Object.is(direction.x,lastX) &&
        Object.is(direction.y,lastY) && Object.is(direction.z,lastZ)) {
      centroid.x=offsetX
      centroid.y=offsetY
      return light
    }
    const norm = Math.sqrt(1+tangent*tangent), r = tangent/norm
    const s = direction.y, c = Math.hypot(direction.x,direction.z)
    const a = Math.atan2(direction.x,-direction.z)
    const ca = Math.cos(a), sa = Math.sin(a)
    const column = .946-.253*smooth(.138,.244,s)
    const wind = -.033*Math.sin(.006*time)
    const drift = (time*.000085)%1
    const shear = .002*Math.sin(.035*time), lift = .004*Math.sin(.028*time)
    let total = 0, cx = 0, cy = 0
    for (let k=0;k<count;++k) {
      const x = r*east[k], y = r*north[k], z = Math.sqrt(1-x*x-y*y)
      const h = s*z + c*y
      if (h <= -.013) continue
      const along = c*z-s*y
      const vx = x*ca + along*sa, vz = x*sa - along*ca
      const az = a+Math.atan2(x,along)
      const H = Math.max(0,h)
      const v0 = 2*H/(.392+Math.sqrt(.153664+1.232*H))
      const u = .5+az*.159154943-drift-v0*shear
      const v = v0+lift*(.55+.35*vx)*smooth(0,.16,H)
      const path = smooth(.003,.053,H)*(1-smooth(.42,.675,H))
      const mass = stratus(u,v)*path
      const outer = H>.26
        ? .17324*stratus(u+.019+wind*.61,-.58+v*1.25+.035*vx)*smooth(.263,.356,H)*(1-smooth(.69,.88,H))
        : .0765*stratus(2*u+.061+1.04*wind,1.23*v)*path*(.92-.25*dusk)*(1-smooth(.11,.26,H))
      const px = vx*.025/(H+.13)+wind, py = vz*.06/(H+.13)
      const n = .54*lookup(ice,px*.21,py*.21,true)+.27*lookup(ice,px+.0095,py+.0095,true)+.11
      const haze = .122*smooth(.46,.78,n)*smooth(0,.076,H)+outer
      const direct = (1-haze)*(1-column*mass)
      const horizon = smooth(-.013,.004,h)*(.78+.22*smooth(0,.039,H))
      const flux = direct*(.63+.37*direct)*horizon
      total += flux
      cx += x*flux
      cy += y*flux
    }
    // Fade the shift out with the light if the whole disc sets.
    const scale = 1/Math.max(.001*count,total)
    // Only the lower bank depends on dusk. Every sample on the raised
    // disk has h >= (s - c*abs(tangent))/norm. Leave a rounding margin.
    raised = s - c*Math.abs(tangent) > .260001*norm
    lastTime=time
    lastDusk=dusk
    lastTangent=tangent
    lastX=direction.x
    lastY=direction.y
    lastZ=direction.z
    centroid.x = offsetX = cx*scale
    centroid.y = offsetY = cy*scale
    return light = total/count
  }
  return {sample, centroid}
}
