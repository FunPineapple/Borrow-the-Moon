import { Vector3 } from 'three'
import type { Context } from '../api'

/** Survey points at the gate, in its approach channel and on the tidal flats.
 * Projecting both ends keeps the indicated direction correct from either bank. */
const samples = [
  [5.35, -9.6], [5.45, -8.25], [5.45, -6.0], [5.45, -4.5], [5.45, -2.6],
  [2.55, -6.55], [3.2, -13.7], [-2.5, -8.3], [-2.3, -2.7], [-5.7, -13],
  [8.45, -6.2], [8.85, -10.8], [12.5, -18],
]

export function currentOverlay(ctx: Context, root: HTMLElement) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.classList.add('guide-vectors')
  svg.setAttribute('aria-hidden', 'true')
  root.prepend(svg)
  const arrows = samples.map(() => {
    const path = document.createElementNS(svg.namespaceURI, 'path')
    path.setAttribute('d', 'M-12 0H12M6 -5L12 0 6 5')
    svg.append(path)
    return path
  })
  const a = new Vector3(), b = new Vector3()
  return () => {
    const {camera, sim} = ctx
    const w = innerWidth / 2, h = innerHeight / 2
    for (let i = 0; i < samples.length; i++) {
      const [x, z] = samples[i], arrow = arrows[i]
      const sample = sim.sample(x,z)
      const speed = Math.hypot(sample.vx, sample.vz)
      a.set(x, sample.surface + .05, z).project(camera)
      if (speed < .04 || sample.depth < .017 || a.z >= 1 || Math.abs(a.x) > 1 || Math.abs(a.y) > 1) {
        if (!arrow.hasAttribute('display')) arrow.setAttribute('display', 'none')
        continue
      }
      b.set(x + sample.vx * .2, sample.surface + .05, z + sample.vz * .2).project(camera)
      const angle = Math.atan2((a.y-b.y)*h,(b.x-a.x)*w) * 180 / Math.PI
      const scale = (.69 + .55 * Math.min(speed/2.8,1)) * Math.min(1, innerWidth/510)
      arrow.removeAttribute('display')
      arrow.setAttribute('transform', 'translate('+((1+a.x)*w)+' '+((1-a.y)*h)+') rotate('+angle+') scale('+scale+')')
    }
  }
}
