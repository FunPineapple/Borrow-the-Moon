import { Vector3 } from 'three'
import type { Context } from '../api'
import { addressState, doorAnchors, homePlate, IMPACT_DELAY, knockDoor, type DoorNumber } from '../terrain/address'
import type { Welcome } from '../village/homecoming'

const doors: readonly DoorNumber[] = [12,14]
const house: readonly DoorNumber[] = [13]
const point = new Vector3(), ray = new Vector3()

// The doors belong to the strip of street above the rising sea. A
// submerged ring cannot be lifted, even through perfectly clear water.
function visible(ctx: Context, door: DoorNumber) {
  const {pull, normal} = doorAnchors[door]
  if (!(pull.y > ctx.sim.sea + .08)) return false
  const {camera} = ctx
  if (point.subVectors(camera.position, pull).dot(normal) < .12) return false
  point.copy(pull).project(camera)
  return point.z > -1 && point.z < 1 && Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1
}

/** A ring that has started to rise needs .65 s to return to the oak.
 * The leaf begins to swing on the way out at entry=.85. */
function homeRingReady(ctx: Context) {
  if (!ctx.keeper.home || !ctx.story) return false
  const walk=ctx.scene?.userData.entrance as Welcome|undefined
  return !!walk && walk.open===0 && walk.entry<=.2 && visible(ctx,13)
}

// With the controls hidden, a tap here restores them. An explicit
// K press can still lift a visible ring without revealing the controls.
export function canKnockAtHome(ctx: Context) {
  return !ctx.controls.hidden && homeRingReady(ctx)
}

/** The house answers the impact. A whistle while the knocker is in the
 * air wins the greeting. Neither input should duplicate the other. */
export function answerKnock({sim,story}: Context) {
  if(!story || story.welcomeAt>=0)return
  const at=addressState(sim).thirteen
  if(at!==-Infinity && sim.time-at+1e-8>=IMPACT_DELAY)story.welcomeAt=sim.time
}

/** Check the foreshortened face of the leaf, with a small fingertip
 * allowance around the ring. This runs only after the other handles miss. */
export function doorAt(ctx: Context, x: number, y: number, touch: boolean, bounds?: DOMRect) {
  if (!ctx.story || ctx.controls.hidden) return
  const {camera,canvas} = ctx
  const {left,top,width,height} = bounds ?? canvas.getBoundingClientRect()
  if (x < left || x > left+width || y < top || y > top+height || !width || !height) return
  const u = (x-left)*2/width-1, v = 1-(y-top)*2/height
  for (const door of ctx.keeper.home ? house : doors) {
    if (door===13 ? !canKnockAtHome(ctx) : !visible(ctx,door)) continue
    if (Math.hypot((u-point.x)*width/2, (v-point.y)*height/2) <= (touch ? 21 : 8)) return door
    if(door===13) {
      point.copy(homePlate).project(camera)
      if(Math.hypot((u-point.x)*width/2,(v-point.y)*height/2)<=(touch ? 21 : 12))return door
    }
    const {center,normal,halfWidth,halfHeight} = doorAnchors[door]
    ray.set(u,v,0).unproject(camera).sub(camera.position)
    const rate = ray.dot(normal)
    if (rate >= 0) continue
    point.subVectors(camera.position,center)
    point.addScaledVector(ray,-point.dot(normal)/rate)
    if (Math.abs(point.y) > halfHeight || center.y+point.y < ctx.sim.sea) continue
    const along = point.x*normal.z - point.z*normal.x + (door === 14 ? .032*point.y : 0)
    if (Math.abs(along) <= halfWidth) return door
  }
}

/** Prefer the door the visitor has not tried yet. After both, alternate
 * as long as both are in view. No automatic movement of the camera. */
export function knockNearby(ctx: Context) {
  if (!ctx.story || ctx.canvas.dataset.dragging) return
  if(ctx.keeper.home)return homeRingReady(ctx)?knockDoor(ctx,13):undefined
  const {twelve,fourteen} = addressState(ctx.sim)
  const first = twelve < fourteen || twelve === fourteen &&
    ctx.camera.position.distanceToSquared(doorAnchors[12].pull) <=
    ctx.camera.position.distanceToSquared(doorAnchors[14].pull) ? 12 : 14
  const second = first === 12 ? 14 : 12
  if (visible(ctx,first)) return knockDoor(ctx,first)
  if (visible(ctx,second)) return knockDoor(ctx,second)
}
