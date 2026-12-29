import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RGFormat,
  type BufferGeometry,
} from 'three'

/** Project the assembled joinery along the hull's up axis once. Two soft
 * contact masks sit in the resulting little plan, one for the sole boards
 * and one for the thwarts. The rope coil, oars and bait pail leave distinct
 * footprints. They travel with the timber during a roll, independent of the
 * moving directional shadow. */
export function deckContact(g: BufferGeometry, beam: number, length: number, low: boolean) {
  const w = low ? 48 : 96, h = low ? 128 : 256
  const area = w*h
  const p = g.getAttribute('position').array
  const y = 4.15 / length, u = w / beam, v = h / length
  const top = new Float32Array(area)
  // The hull is one non-indexed batch. Ignore edges too steep to cast a
  // measurable patch of shade on a board directly below them.
  for (let i=0; i<p.length; i+=9) {
    const a = p[i+1]*y, b = p[i+4]*y, c = p[i+7]*y
    if (Math.max(a,b,c)<.108) continue
    const x = p[i]*u + (w-1)*.5, z = p[i+2]*v + (h-1)*.5
    const dx = (p[i+3]-p[i])*u, dz = (p[i+5]-p[i+2])*v
    const ex = (p[i+6]-p[i])*u, ez = (p[i+8]-p[i+2])*v
    const det = dx*ez-dz*ex
    if (Math.abs(det)<.025) continue
    const left = Math.max(0,Math.ceil(x+Math.min(0,dx,ex)))
    const right = Math.min(w-1,Math.floor(x+Math.max(0,dx,ex)))
    const front = Math.max(0,Math.ceil(z+Math.min(0,dz,ez)))
    const back = Math.min(h-1,Math.floor(z+Math.max(0,dz,ez)))
    for (let r=front; r<=back; r++) for (let j=left; j<=right; j++) {
      const f = ((j-x)*ez-(r-z)*ex)/det
      const t = ((r-z)*dx-(j-x)*dz)/det
      if (f>=0 && t>=0 && f+t<=1) {
        const k = r*w+j
        top[k] = Math.max(top[k],a+f*(b-a)+t*(c-a))
      }
    }
  }

  const data = new Uint8Array(2*area)
  const blur = new Float32Array(area)
  for (let channel=0; channel<2; channel++) {
    const support = channel ? .259 : .1005
    // Overhead planks occlude a smaller cone than objects in direct
    // contact. Keep a short penumbra under each of the two oar handles.
    for(let i=0; i<area; i++) {
      const gap = top[i]-support
      blur[i] = gap>.008 ? 1/(1+3.2*gap) : 0
    }
    const radius = low ? 1 : 2, row=w*radius
    for (let r=radius; r<h-radius; r++) for (let j=radius; j<w-radius; j++) {
      const k = r*w+j
      const left = k-radius, right=k+radius
      const side = blur[left]+blur[right]+blur[k-row]+blur[k+row]
      const corner = blur[left-row]+blur[left+row]+blur[right-row]+blur[right+row]
      const halo = blur[k-w]+blur[k+w]+blur[k-1]+blur[k+1]
      data[2*k+channel] = 255*(.27*blur[k]+.076*side+.039*corner+.0675*halo)
    }
  }
  const tex = new DataTexture(data,w,h,RGFormat)
  tex.name = 'Contact beneath the fishing gear'
  tex.generateMipmaps = true
  tex.magFilter = LinearFilter
  tex.minFilter = LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}
