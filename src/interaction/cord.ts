import { Vector3 } from 'three'
import type { Context } from '../api'
import { getShelter, routeWater } from '../journey/safety'
import { peg, waitingForPip } from '../story/cord'

/** A drawn line is a direction for Pip. His run and bite still follow
 * the ordinary whistle. Leave the wider tap targets alone on approach. */
export function cordStroke(ctx: Context, x: number, y: number, touch: boolean, r: DOMRect) {
  const { story, camera, keeper, controls, sim } = ctx
  function available() {
    return keeper.z === -46 && !controls.hidden && story?.rescued && waitingForPip(story) &&
      getShelter(keeper) === null && !routeWater(sim).alarm
  }
  if (!story || !available()) return
  const p = new Vector3()
  function project(at: Vector3, rise: number) {
    p.set(at.x,at.y+rise,at.z).applyMatrix4(camera.matrixWorldInverse)
    if (p.z >= -camera.near) return 0
    const scale = -.5*r.height*camera.projectionMatrix.elements[5]/p.z
    p.applyMatrix4(camera.projectionMatrix)
    if (Math.abs(p.x)>1 || Math.abs(p.y)>1 || p.z>1) return 0
    p.x = r.left + r.width*(1+p.x)*.5 - x
    p.y = r.top + r.height*(1-p.y)*.5 - y
    return scale
  }
  const dog = project(story.pet,.25)
  const fromDog = dog ? Math.hypot(p.x,p.y) : Infinity
  // The peg marks the lower bite point. The open eye sits just above it.
  const scale = project(peg,.065)
  if (!scale) return
  const gap = Math.hypot(p.x,p.y)
  const reach = Math.max(touch?17:10, .095*scale + (touch?8:4))
  const minimum = touch ? 16 : 13
  const tug = gap <= reach && gap < fromDog
  if (!tug && (fromDog > .32*dog + (touch?8:4) || gap < minimum)) return

  // The camera can follow between press and the first six pixels.
  // False returns control to orbit. Null cancels an interrupted offer.
  return (dx: number, dy: number, release: boolean) => {
    if (!available() || !project(peg,.065)) return null
    if (tug) return dy > 1.4*Math.abs(dx) && (!release || dy >= (touch?18:12))
    const span = Math.hypot(p.x,p.y)
    if (span < minimum) return false
    const along = (dx*p.x+dy*p.y)/span
    const across = Math.abs(dx*p.y-dy*p.x)/span
    return along > 0 && along <= span+reach &&
      across <= (touch?5:3) + .55*along &&
      (!release || Math.hypot(dx-p.x,dy-p.y) <= Math.min(reach,.5*span))
  }
}
