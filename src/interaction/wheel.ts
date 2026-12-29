import { Frustum, MathUtils, Sphere, Vector3 } from 'three'
import type { Context } from '../api'
import {
  HANDLE_OFFSET, WHEEL_RADIUS, WHEEL_TRAVEL, WHEEL_X, WHEEL_Y, WHEEL_Z, handwheels,
} from '../street/gatePose'

const turn = Math.abs(WHEEL_TRAVEL)
const shaft = .26 * WHEEL_RADIUS
const crankZ = WHEEL_Z + .222
const hub = new Vector3(WHEEL_X, WHEEL_Y, WHEEL_Z)
const project = new Vector3()
const wheel = new Sphere(new Vector3(), .64)
const view = new Frustum()

/** A rim plus enough space for the handle and the pad of a fingertip.
 * The wheel stands proud of the near wall, especially in the close view. */
export function onWheel(ctx: Context, x: number, y: number, touch: boolean, r: DOMRect) {
  const {camera} = ctx
  const p = wheel.center.copy(hub).applyMatrix4(camera.matrixWorldInverse)
  // Near the eye plane, the projected reach grows faster than the hub's
  // distance off screen. Check the whole rim and crank before dividing.
  if (p.z >= -camera.near || !view.setFromProjectionMatrix(camera.projectionMatrix).intersectsSphere(wheel)) return false
  const focal = .5 * r.height * camera.projectionMatrix.elements[5]
  const reach = wheel.radius * focal * p.length() / (p.z * p.z)
  p.applyMatrix4(camera.projectionMatrix)
  const dx = x - r.left - r.width * (.5 + .5 * p.x)
  const dy = y - r.top - r.height * (.5 - .5 * p.y)
  return Math.hypot(dx,dy) <= Math.max(touch ? 34 : 25, reach + (touch ? 14 : 8))
}

/** Camera motion pauses during a grab. Resolve the hand position on the
 * actual brass plane so a foreshortened circle still turns through 90°. */
export function grabWheel(ctx: Context, x0: number, y0: number, touch: boolean) {
  const {camera, sim, canvas} = ctx
  const r = canvas.getBoundingClientRect()
  const hand = handwheels.get(ctx)
  const radiusPx = WHEEL_RADIUS * .5 * r.height * camera.projectionMatrix.elements[5] /
    -project.copy(hub).applyMatrix4(camera.matrixWorldInverse).z
  const stroke = MathUtils.clamp(radiusPx * 1.25, 38, 80)
  const goal = sim.gateTarget
  const initial = hand?.lift ?? sim.gate
  // Stop an automatic stroke at pointer-down, before the drag threshold.
  hand?.place(initial, hand.rotation)
  const baseAngle = hand?.angle ?? WHEEL_TRAVEL * initial
  const origin = camera.position
  let z = WHEEL_Z
  function local(x: number, y: number, plane = z) {
    project.set(2 * (x-r.left)/r.width-1, 1-2 * (y-r.top)/r.height, 0).unproject(camera).sub(origin)
    if (Math.abs(project.z) < 1e-8) return {x:0, y:0}
    const d = (plane-origin.z)/project.z
    return {x:origin.x - WHEEL_X + d*project.x, y:origin.y - WHEEL_Y + d*project.y}
  }
  // Selecting the protruding handle uses its own plane, without moving the
  // pivot on the wheel itself or snapping the player's finger to a spoke.
  const grip = baseAngle + HANDLE_OFFSET
  project.set(WHEEL_X + Math.cos(grip)*WHEEL_RADIUS, WHEEL_Y + Math.sin(grip)*WHEEL_RADIUS,
    crankZ).project(camera)
  const gripDistance = Math.hypot(x0 - r.left - r.width*(1+project.x)*.5, y0-r.top-r.height*(1-project.y)*.5)
  // The crank can project several pixels across the shaft on a side
  // view. Only a contact following its brass plane uses that offset.
  // A free circle always winds around the visible wheel centre.
  project.copy(hub).project(camera)
  let cx = r.left + r.width * (1+project.x)*.5
  let cy = r.top + r.height * (1-project.y)*.5
  let prev = local(x0,y0)
  let radius = Math.hypot(prev.x,prev.y)
  let active = false, arc = false, winding = false
  let lastX = x0, lastY = y0, area = 0, reach = 0, farX = 0, farY = 0
  let ux = 0, uy = 0, direction = 1, rotation = 1
  let previousAlong = 0, handoff = 0, offset = 0
  let pull: number | undefined
  let returnFrom: number | undefined
  let restingLift = initial
  const fromStop = initial === 0 ? 1 : initial === 1 ? -1 : 0
  const threshold = touch ? 3 : 1.8
  let hubStart = Math.hypot(cx-x0,cy-y0) < threshold
  const gearing = hand?.rotation ?? -1
  function slide(d: number) {
    return d / stroke + (handoff ? offset * MathUtils.clamp(d / handoff, 0, 1) : 0)
  }
  return {
    move(x: number, y: number, finalSample = false) {
      // A stationary device can repeat the same point while held.
      if (pull !== undefined && !finalSample && x === lastX && y === lastY) return true
      const dx = x-x0, dy = y-y0, length = Math.hypot(dx,dy)
      if (!active && length < threshold) return false
      let cur = !active || arc ? local(x,y) : prev
      let dist = !active || arc ? Math.hypot(cur.x,cur.y) : 0
      // On a small screen the crank can lie within a pixel of the rim.
      // Compare both contacts against the two circles before choosing.
      if (!active && !hubStart && gripDistance < radiusPx*.15) {
        const start = local(x0,y0,crankZ)
        const end = local(x,y,crankZ)
        const r0 = Math.hypot(start.x,start.y), r1 = Math.hypot(end.x,end.y)
        if (Math.abs(r0-WHEEL_RADIUS)+Math.abs(r1-WHEEL_RADIUS) <
            Math.abs(radius-WHEEL_RADIUS)+Math.abs(dist-WHEEL_RADIUS)) {
          z = crankZ
          prev = start
          cur = end
          radius = r0
          dist = r1
        }
      }
      const angle = !active || arc ? Math.atan2(prev.x*cur.y - prev.y*cur.x, prev.x*cur.x + prev.y*cur.y) : 0
      if (!active) {
        active = true
        ux = dx/length
        uy = dy/length
        // The first movement takes up the pawl in either direction at a
        // stop. Between stops, clockwise, up and right open the gate.
        const canTurn = !hubStart && radius > shaft && radius < 1.8 * WHEEL_RADIUS &&
          Math.abs(angle) < .8*Math.PI &&
          Math.abs(z-origin.z) > .22 * hub.distanceTo(origin)
        arc = canTurn && Math.abs(dist - radius) < .68 * Math.hypot(cur.x-prev.x,cur.y-prev.y)
        const linear = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : -Math.sign(dy)
        direction = fromStop || (arc ? gearing * Math.sign(angle) : linear)
        rotation = arc ? Math.sign(angle)*direction : gearing
      }

      const leavingHub = reach < 6 && length >= 6 && (hubStart || radius <= shaft)
      if (length > reach) {
        reach = length
        farX = dx
        farY = dy
      }
      // A loop can start and finish at the shaft itself. If the return
      // follows a circle through the press and its farthest point, use
      // that diameter to carry the hand smoothly through the shaft.
      if (winding && hubStart && length > .2*reach && length < .72*reach &&
          Math.abs(dx*(dx-farX)+dy*(dy-farY)) < .1*reach*reach) {
        cx = x0 + farX*.5
        cy = y0 + farY*.5
        hubStart = false
      }
      // A straight tangent sweeps a substantial angle too. Measure the
      // area between the pointer path and the chord from the press. It
      // stays zero for a pull, even one that crosses the entire wheel.
      const ax = lastX-cx, ay = cy-lastY, bx = x-cx, by = cy-y
      const cross = ax*by-ay*bx, dot = ax*bx+ay*by
      const face = origin.z >= z ? 1 : -1
      const previousRadius = Math.hypot(ax,ay)
      const currentRadius = Math.hypot(bx,by)
      const step = Math.hypot(x-lastX,y-lastY)
      const nearHub = Math.min(previousRadius,currentRadius) < threshold ||
        (dot < 0 && Math.abs(cross) < threshold*step)
      let target = pull ?? sim.gateTarget
      let brake = false
      if (!winding) {
        const prior = area
        area += (lastY-y0)*dx - (lastX-x0)*dy
        // Require sustained curvature or a clear turn. A single bump
        // during a straight pull should not engage the circular drive.
        const bend = Math.max(threshold,.075*reach)*reach
        const sign = Math.sign(cross)
        const curved = area*sign > bend && (prior*sign > .5*bend || Math.abs(area) > 2*bend) &&
          Math.abs(cross) > .4*previousRadius*step
        // Between stops the previous turn fixes the gearing. A reach
        // from the hub can pull the wrong way before the hand curls
        // around it. Respond early to a sustained bend against that pull.
        const pickup = !fromStop && (hubStart || radius <= shaft)
        const across = Math.abs(dx*uy-dy*ux)
        const against = pickup && sign*face*rotation*direction < 0
        // A fast outward reach may be straight for its first few
        // samples. Accept its first clear bend while it still extends.
        // Keep one-pixel wobble and isolated sideways hooks as pulls.
        const reversing = against && across > 1.1 &&
          area*sign > Math.max(.7,.05*reach)*reach &&
          (prior*sign > .05*reach || currentRadius-previousRadius > .7*threshold) &&
          Math.abs(cross) > .15*previousRadius*step
        if (!nearHub && curved && (!pickup || across > 2.5)) {
          // A hub press or a radial reach may only start turning several
          // events later. Take up the pawl without resetting the lift.
          if (fromStop && (!arc || target === initial)) rotation = sign*face*fromStop
          // Brake from the visible hand. Discard only the untravelled
          // part of the conflicting pull, leaving the solver in charge.
          if (against && hand && direction*(target-hand.lift) > 0) target = hand.lift
          winding = true
        } else if (leavingHub && Math.abs(dx*ux+dy*uy) < .5*length) {
          // A small slip can set the first axis almost perpendicular to
          // the pull. Choose it again only on leaving the hub, measuring
          // once from contact. Keep a turn or a straight reversal intact.
          ux = dx/length
          uy = dy/length
          direction = fromStop || (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : -Math.sign(dy))
          target = initial
          previousAlong = 0
        } else if (!finalSample && !nearHub && reversing) {
          // A bend alone can also be a wobble. Keep the exact pull
          // available if the hand straightens out or releases. An
          // interruption must never apply a deferred command on its own.
          brake = true
        }
      }
      // A tangent that leaves the rim can still start a circle later.
      const along = dx*ux + dy*uy
      if (arc && (dist < radius*.60 || dist > radius*1.27)) {
        arc = false
        // On a straight pull, remember how much of the rack the first
        // few pixels turned. Unwind that same lift when retracing them.
        const lift = (sim.gateTarget - initial)*direction
        if (!winding && previousAlong >= threshold && along > .9*length && lift > 0) {
          handoff = previousAlong
          offset = lift - handoff/stroke
        }
      }
      // Keep the exact projected angle on brass. A free circle can grow
      // well beyond the perspective plane. Re-anchor through the centre
      // instead of counting a jump across the shaft as half a revolution.
      const orbit = arc ? angle : winding && !nearHub ? Math.atan2(cross,dot)*face : 0
      const delta = arc || winding ? (Math.abs(orbit) < .8*Math.PI ? orbit : 0)*rotation/turn :
        (slide(along)-slide(previousAlong))*direction
      const raw = target + delta
      // Snap only toward a stop. The very next pixel away from it counts.
      const snap = arc || winding ? MathUtils.clamp(.8 / (radiusPx*turn), .012, .055) : .01
      let lift = delta > 0 && raw > 1-snap ? 1 : delta < 0 && raw < snap ? 0 :
        MathUtils.clamp(raw,0,1)
      // A quick pull can run ahead of the blade even short of a stop.
      // Accumulate the return from its first sample until the player
      // pushes forward again or the blade reaches the new command.
      if (!hand || sim.gateVelocity*(lift-hand.lift) <= 0) {
        // A new stroke can pass the old starting point without resting.
        if (hand) restingLift = hand.lift
        returnFrom = undefined
      } else if (brake || pull !== undefined || sim.gateVelocity*delta > 0) returnFrom = undefined
      else if (delta) {
        const from = returnFrom ??= target
        const span = arc || winding ? turn*Math.min(previousRadius,currentRadius) : stroke
        // At a stop the first deliberate return catches the load.
        // Give fine adjustments inside the stroke up to six CSS pixels
        // of play, including the last few pixels as the hand catches up.
        const play = Math.min(6-threshold, Math.min(from,1-from)*span)
        if (Math.abs(lift-from)*span >= threshold+play-1e-8) {
          if (Math.abs(lift-hand.lift)*span > play) {
            // The first tick can have speed before the hand has moved
            // on screen. Ease in the catch over a pixel of visible rim.
            const travel = Math.abs(hand.lift-restingLift)*turn*radiusPx
            lift = MathUtils.lerp(lift,hand.lift,MathUtils.smoothstep(travel,.5,1.5))
          }
          returnFrom = undefined
        }
      }
      pull = brake && hand && direction*(lift-hand.lift) > 0 ? lift : undefined
      if (hand) hand.turn(pull === undefined ? lift : hand.lift,rotation)
      else sim.gateTarget = lift
      prev = cur
      lastX = x
      lastY = y
      previousAlong = along
      return true
    },
    release(tap = false) {
      if (hand) hand.held = false
      // A second tap reverses an automatic move, even on its first tick.
      if (tap) sim.gateTarget = goal
    },
  }
}
