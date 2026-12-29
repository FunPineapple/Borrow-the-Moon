import { MathUtils } from 'three'
import { evening, greeting, mix, near, orbit, rescue, skyClock, skyPull, skyRise, track, type Pose } from './track'
import type { Context, System } from '../api'
import type { Welcome } from '../village/homecoming'
import { REFUGES, roadX } from '../layout'
import { getShelter } from '../journey/safety'

const { clamp, lerp, smoothstep, degToRad } = MathUtils

// The invitation can ask once for a cropped moon. Keep the original
// controls so a fresh turn between the request and the next frame wins.
export type MoonView = Pick<Context['controls'], 'yaw'|'pitch'|'zoom'> & { moon:number }
export const moonView = new WeakMap<Context['camera'], MoonView>()

/** Composition shared with the lunar arc. Angles in radians except Three's vertical field of view. */
export function signature(aspect: number) {
  // Keep a minimum horizontal field of view for the village and wheel. Shift
  // the lens left of the keeper and turn toward the island on narrow displays.
  const portrait = 1 - smoothstep(aspect, .8, 1.5)
  const narrow = 1 - smoothstep(aspect, .47, .76)
  const halfWidth = .347 + .024 * narrow
  const fov = Math.max(44, Math.min(86, 2 * Math.atan(halfWidth / Math.max(.25, aspect)) * 180 / Math.PI))
  return {
    x: -1.42 * portrait - .838 * narrow,
    y: 4.8 + .45 * portrait,
    z: 10 - 1.4 * portrait,
    pitch: degToRad(-11 + 2.5 * portrait),
    yaw: degToRad(-10.8 * portrait - .65 * narrow),
    fov,
  }
}

function arc(a: number, b: number, c: number, d: number, t: number) {
  const s = 1 - t
  return s * s * (s * a + 3 * t * b) + t * t * (3 * s * c + t * d)
}

/** Two short rails let the camera pass inside the near arch, then round the
 * first keel on the west side or look back through the wheel from the east.
 * Orbit coordinates are deliberately bounded to the surveyed harbor. */
function harbor(aspect: number, drift: number, yaw: number, pitch: number, lift: number, fixed: boolean, survey = 0) {
  const base = signature(aspect)
  // Hold the door and the first wet stones in the frame until the
  // causeway emerges, then move alongside the keeper at the bend.
  const approach = smoothstep(Math.min(lift, drift / 7.245), 0, 1)
  const crossing = smoothstep(drift, 11, 65)
  const distance = 1.9 * approach + 2.4 * crossing
  const t = Math.abs(yaw) / .6
  const mix = t * t * (3 - 2 * t)
  const bend = approach * (1 - smoothstep(drift, 8, 25)) * (1 - mix)
  let x = base.x + distance * .35, y = base.y + .44 * approach + .67 * crossing, z = base.z - distance
  let heading = base.yaw - .032 * approach - .035 * crossing
  let tilt = base.pitch, fov = base.fov
  if (bend) {
    const wide = smoothstep(aspect, .7, 1.45)
    const phone = 1 - smoothstep(aspect, .46, .76)
    if (fixed) {
      // Keep the still departure on the far lip of the court.
      x += bend * lerp(1.28, 3.55, wide)
      y += bend * 1.38
      z -= bend * (lerp(2.1, 3.9, wide) - .62 * phone)
      heading += .11 * bend * wide
      tilt -= (.045 - .048 * phone) * bend
      fov += (7 - 6 * phone) * bend
    } else {
      // Move over the first bend to see the current between the lantern
      // and the windlass. Leave room below the blade for the falling sheet.
      x += bend * (2.06 + 1.17 * phone - 1.025 * wide)
      y += bend * (1.22 + .2 * phone - .26 * wide)
      z -= bend * (4.05 + .1 * phone + 2.55 * wide)
      heading += bend * (.025 + .042 * phone - .0515 * wide)
      tilt -= bend * (.095 - .083 * phone + .002 * wide)
      fov += bend * (14.9 - 12.1 * phone - 1.3 * wide)
    }
  }
  // Start the orbit on the extended rail. Both ends stay in place
  // as the central view backs away from the two blue doors.
  const back = survey ? smoothstep(survey,0,1) * (1 - smoothstep(drift,1,7)) : 0
  if (back) {
    x += back * (.92-base.x)
    y += back * (9.15-base.y)
    z += back * (14.4-base.z)
    heading += back * (degToRad(1)-base.yaw)
    tilt += back * (degToRad(-7.8)-base.pitch)
  }
  const west = yaw < 0
  // Slip inside the left-hand jamb before curving back out to the boats.
  const px = west ? arc(x, Math.max(x, .06) - 1.71 * back, -.9, -10, t) : arc(x, x + 8, 15.5, 9.05, t)
  const pz = west ? arc(z, z - 8, -2.45, -3.25, t) : arc(z, z - 2, -5.1, -15.2, t)
  const py = lerp(y, west ? 3.35 : 6.25, mix) - pitch * 3
  const focusX = lerp(x - Math.tan(heading) * (z + 7), west ? -3.1 : 4.1, mix)
  const focusZ = lerp(-7, west ? -5.95 : -8.3, mix)
  const orbit = Math.atan2(px - focusX, pz - focusZ)
  tilt = lerp(tilt, degToRad(west ? -21.7 : -28), mix) + pitch
  return { x:px, y:py, z:pz, pitch:tilt, yaw:orbit, fov }
}

const FIRST_DOLLY = 3.68
const BEYOND_BELL = 63.1
const STILL_MARKS = [68.7, BEYOND_BELL, 61, 51, 46, 36, 26, 13] as const

/** With reduced motion hold a still composition until a new stop is reached. */
function staticMark(distance: number) {
  for (const mark of STILL_MARKS) if (distance >= mark) return mark
  return 0
}

export default function harborCamera(ctx: Context): System {
  const { camera, controls, keeper, canvas } = ctx
  let sweep = 0, survey = 0
  let locked = false
  let yaw = 0, pitch = 0, zoom = 1, drift = 0
  let progress = 0, flood = 0, landing = 0, leap = 0, hello = 0
  let arrived = Infinity, lastCall = -100, push = 0, startPush = 0
  const stepZ = REFUGES[REFUGES.length - 1], stepX = roadX(stepZ)
  let departing = false, dolly = 0, retreat = 0, stairs = 0
  let ascent = 0, chase = 0, together = 0, offshore = false
  let answering = false

  // Leaving the steps is a new shot. Ease a previous orbit back into the
  // wide composition. Give it straight back at the first manual adjustment.
  let settle: { time:number, yaw:number, pitch:number, zoom:number,
    sentYaw:number, sentPitch:number, sentZoom:number } | undefined
  function widen(delta:number, held:boolean) {
    if (!ctx.story || !keeper.home || transition || locked) {
      if (keeper.home) moonView.delete(camera)
      settle = undefined
      return
    }
    const {yaw:y,pitch:p,zoom:z} = controls
    let request = moonView.get(camera)
    if (request && (controls.reduced || departing || flood || ctx.sim.moon !== request.moon)) {
      moonView.delete(camera)
      request = settle = undefined
    }
    // A tap or a partial lift pauses the move. Only a new turn or zoom
    // makes the remaining offset the player's choice of framing.
    if (settle ? y !== settle.sentYaw || p !== settle.sentPitch || z !== settle.sentZoom :
        request && (y !== request.yaw || p !== request.pitch || z !== request.zoom)) {
      moonView.delete(camera)
      settle = undefined
      return
    }
    if (held || !request && ctx.sim.moon >= .15) return
    if (!settle && !departing && !flood && (y || p || z !== 1)) {
      settle = { time:0, yaw:y, pitch:p, zoom:z, sentYaw:y, sentPitch:p, sentZoom:z }
    }
    if (!settle) return
    settle.time += delta
    const a = controls.reduced ? 0 : 1 - smoothstep(settle.time, 0, request ? 1.18 : 2.95)
    controls.yaw = settle.sentYaw = settle.yaw * a
    controls.pitch = settle.sentPitch = settle.pitch * a
    controls.zoom = settle.sentZoom = 1 + (settle.zoom - 1) * a
    if (a === 0) {
      if (request) moonView.delete(camera)
      settle = undefined
    }
  }
  let transition: {
    time: number, duration: number, distance: number, drift: number, rise: number,
    destination: number, earlyFollow: boolean,
    inputYaw: number, inputPitch: number, inputZoom: number,
    yaw: number, pitch: number, zoom: number, sweep: number, shot: Pose,
  } | undefined

  function reframe(lock: boolean) {
    locked = lock
    canvas.dataset.follow = lock ? 'off' : 'on'
    controls.yaw = controls.pitch = 0
    controls.zoom = 1
    const { x, y, z } = camera.position
    const destination = lock ? 0 : progress
    const span = ctx.story ? Math.abs(destination - drift) : 0
    const distance = progress > 10 ? span : 0
    // Center and Follow cover more ground per metre on the first bend.
    // Return to the usual travel time before the long crane moves.
    const secondsPerMeter = lerp(.074, .056, smoothstep(progress, 7.28, 10))
    transition = {
      time: 0, duration: .8 + span * secondsPerMeter, distance, drift, yaw, pitch, zoom, sweep,
      destination, earlyFollow: !lock && progress < FIRST_DOLLY,
      inputYaw: 0, inputPitch: 0, inputZoom: 1,
      rise: skyRise.get(camera) ?? 0,
      shot: { x, y, z, pitch: camera.rotation.x, yaw: camera.rotation.y, fov: camera.fov },
    }
  }
  const center = () => reframe(true)
  const follow = () => reframe(false)
  canvas.dataset.follow = 'on'
  canvas.addEventListener('center-view', center)
  canvas.addEventListener('follow-view', follow)

  function update() {
    if (keeper.home && arrived === Infinity) arrived = ctx.sim.time
    // A fresh invitation can begin and finish under a held moon.
    if (offshore && ctx.sim.moon < .045) {
      const walk: Welcome | undefined = ctx.scene?.userData.entrance
      if (walk?.apron && !walk.dash.touch) offshore = false
    }
  }

  // A fresh call continues from the current reach. Clamp both directions
  // independently of simulation time so a held drag cannot skip the retreat.
  function answer(delta: number, dragging: boolean) {
    const { story, sim } = ctx
    if (!story || !keeper.home) return 0
    const age = sim.time - story.callAt - (story.scratch ?? 0)
    if (lastCall !== story.callAt) {
      lastCall = story.callAt
      startPush = push
      answering = story.callAt >= arrived && age >= 0
    }
    if (locked || transition || dragging || ascent || controls.yaw || controls.pitch || controls.zoom !== 1 ||
        controls.reduced || flood > 0 || sim.moon < .15 || age >= 3.6) answering = false
    const goal = answering ? Math.min(lerp(startPush, 1, clamp(age / 1.48, 0, 1)), (3.6 - age) / 1.2) : 0
    push += clamp(goal - push, -delta / 1.2, delta / 1.48)
    if (controls.reduced || locked) push = 0
    return smoothstep(push, 0, 1)
  }

  function render(delta: number, alpha = 1) {
    const held = canvas.dataset.dragging
    const frozen = held === 'moon' || held === 'story' || held === 'gate'
    // A finger coming back to Pip can still join the pat. Yield the
    // greeting only when it actually starts to move into an orbit.
    const approach = answer(frozen ? 0 : delta, !!held && held !== 'scratch' && held !== 'pet')
    widen(delta, !!held)
    if (frozen) {
      // Once the lens has stopped under the finger, set off from rest.
      if (held === 'moon') dolly = 0
      return
    }
    const { aspect } = camera
    const fixed = controls.reduced
    const story = ctx.story
    // Refuge runs can reverse direction. Keep the camera on the furthest
    // crossed stones rather than weaving in and out on every flood alarm.
    progress = Math.max(progress, clamp(-keeper.z, 0, 68.7))
    let target = story ? progress : clamp(-keeper.z, 0, 65)
    if (fixed) target = story ? staticMark(progress) : 0
    // On the last diagonal step to the high refuge the keeper has
    // reached the next landing, although he is still turning onto it.
    if (fixed && target === 46 && progress >= 50.8 && getShelter(keeper) === -51) target = 51
    if (locked) target = 0

    // The keeper can walk on while a grab holds the lens. Catch up at
    // walking pace, including the moving endpoint of a Follow transition.
    const limit = delta * (delta < .25 ? 2.5 : 9)
    const easing = fixed ? 1 : 1 - Math.exp(-13 * delta)
    let blend = 1
    if (transition) {
      if (story && !fixed) {
        target = Math.min(target, transition.destination + limit)
        transition.destination = target
      }
      transition.time += delta
      blend = fixed ? 1 : smoothstep(transition.time, 0, transition.duration)
      // A fresh turn or zoom during Follow gets the same damping as
      // ordinary input, even on the last frame of the move.
      transition.inputYaw = lerp(transition.inputYaw, controls.yaw, easing)
      transition.inputPitch = lerp(transition.inputPitch, controls.pitch, easing)
      transition.inputZoom = lerp(transition.inputZoom, controls.zoom, easing)
      yaw = lerp(transition.yaw, transition.inputYaw, blend)
      pitch = lerp(transition.pitch, transition.inputPitch, blend)
      zoom = lerp(transition.zoom, transition.inputZoom, blend)
      drift = lerp(transition.drift, target, blend)
      // A Follow begun in the doorway leaves the first glide on its
      // own clock. Crossing the threshold cannot skip ahead in the shot.
      if (!transition.earlyFollow) sweep = lerp(transition.sweep, locked ? 0 : 1, blend)
      if (blend === 1) transition = undefined
    } else {
      yaw = lerp(yaw, clamp(controls.yaw, -.6, .6), easing)
      pitch = lerp(pitch, clamp(controls.pitch, -.13, .22), easing)
      zoom = lerp(zoom, clamp(controls.zoom, .8, 1.45), easing)
      const lag = (target - drift) * (1 - Math.exp(-2.4 * delta))
      drift = fixed ? target : drift + clamp(lag, -limit, limit)
      if (Math.abs(drift - target) < .0005) drift = target
    }

    // On long recenter moves take the crane straight across open water.
    // Reversing the road spline at speed would whip through every bend.
    const crane = transition && transition.distance > 0 ? transition : undefined
    const s = crane ? target : drift
    const weight = story ? smoothstep(s, 10, 18) : 0
    // Keep drifting in over 3.6 seconds, even while the keeper waits.
    // A held wheel suspends this motion at the exact frame of the grab.
    if(!transition || crane || transition.earlyFollow){
      if(s<FIRST_DOLLY)sweep=0
      else if(fixed||crane)sweep=1
      else sweep=Math.max(smoothstep(s,6.6,10),Math.min(1,sweep+delta/3.6))
    }
    let shot: Pose
    if (story && weight > 0) {
      if (keeper.home && !approach) {
        // A second deliberate ebb can take us back to the pair. Wait for the
        // last submerged step, then give an orbit or held gesture priority.
        if (ctx.sim.moon < .15) {
          // A long hold can last through the whole run to the door.
          if (!departing && ctx.sim.moon < .045) offshore = false
          departing = true
        } else if (departing && ctx.sim.moon > .80 &&
          ctx.sim.sample(stepX, stepZ).depth < .02) departing = false
        const walk: Welcome | undefined = ctx.scene?.userData.entrance
        if (offshore && !flood && !walk?.apron) offshore = false
        let leave = departing, elapsed = delta
        if (fixed) {
          flood = departing ? 1 : 0
          ascent = chase = together = 0
          offshore = departing
        } else if (walk?.dash && !offshore) {
          // Let the actors set the pace up the steps and back. A held
          // moon freezes this shot, so limit the catch-up on release.
          const apron = lerp(walk.previousApron, walk.apron, alpha)
          const climb = lerp(walk.previousClimb, walk.climb, alpha)
          const stride = lerp(walk.previousDash.stride, walk.dash.stride, alpha)
          const steps = .24 * apron + .19 * climb
          ascent += clamp((steps - ascent) * easing, -.62 * delta, .33 * delta)
          chase += clamp((stride / 16 - chase) * easing, -.36 * delta, .29 * delta)
          if (delta && Math.abs(steps - ascent) < 1e-5) ascent = steps
          if (delta && Math.abs(stride / 16 - chase) < 1e-5) chase = stride / 16
          if (!walk.declined) {
            const touch = lerp(walk.previousDash.touch, walk.dash.touch, alpha)
            // Leave time to see the greeting even if the moon was held
            // through the run. Unwind the same rail on an early ebb.
            if (chase <= .95 || walk.dash.retreat) together = 0
            else if (!flood || together > 1.75) together = Math.min(touch, together + delta)
            leave = departing && !walk.dash.retreat && together > 1.75
            if (leave) elapsed = Math.min(delta, together - 1.75)
          } else if (ctx.sim.moon > .16) leave = false
        }
        if (!fixed && (leave || (flood && !held && !controls.yaw && !controls.pitch && controls.zoom === 1))) {
          // The endpoints already ease to rest. Limit acceleration on a
          // reversal in the middle, integrating the ramp before coasting.
          // On the longer rail coast back over the market and out above
          // the tide. Retain the original retreat for a declined invitation.
          // Sample the acceleration at the simulation cadence.
          // A slow frame or a chapter jump must not stretch the whole shot.
          let left = Math.min(10, elapsed)
          while (left > 1e-9 && flood !== (leave ? 1 : 0)) {
            const dt = leave && flood < .54 ? Math.min(1/60,left) : left
            // Share the return speed with the climb when they overlap.
            const speed = !leave ? -1 / (ascent ? 9.6 : 6.9) : ascent
              ? lerp(.070,.16,smoothstep(flood,0,.54))
              : lerp(.025,.204,smoothstep(flood,0,.45))
            if (flood === 0 || flood === 1) dolly = speed
            const ramp = Math.min(dt, Math.abs(speed - dolly) * 2)
            const next = dolly + clamp(speed - dolly, -.5 * ramp, .5 * ramp)
            flood = clamp(flood + next * dt + (dolly - next) * ramp * .5, 0, 1)
            dolly = next
            left -= dt
          }
          if (flood === 1) {
            offshore = true
            ascent = chase = together = 0
          }
        }
      }
      // When the rising sea interrupts a step, follow the selected refuge.
      // Keep the clock on the furthest crossing and ease the lens back
      // just far enough to see them regain the road.
      const manual = held || controls.yaw || controls.pitch || controls.zoom !== 1
      const site = manual || fixed || locked ? null : getShelter(keeper)
      const offset = site !== null && site <= -26 ? s + site : retreat > 0 ? s + keeper.z : 0
      const aim = fixed || locked || manual ? 0 : clamp(offset, 0, 2.55)
      const pull = (aim - retreat) * (1 - Math.exp(-7 * delta))
      retreat += clamp(pull, -1.8 * delta, 3.6 * delta)
      if (Math.abs(retreat - aim) < .0005) retreat = aim
      if (fixed || locked) retreat = stairs = 0
      const mark = s - retreat
      const outgoing = smoothstep(flood, 0, 1) * smoothstep(s, 51, 68.7)
      const close = smoothstep(ascent, 0, 1) * smoothstep(s, 61, 68.7)
      let base = track(mark, aspect, close ? 0 : outgoing)
      // On phones pass the empty tender before Pip calls, then rise
      // back to the landing for the entire length of the hauling line.
      if (!fixed && aspect < .74 && mark > 12 && mark < 26) {
        const call = (1 - smoothstep(aspect, .49, .74)) * smoothstep(mark, 12, 18.1) * (1 - smoothstep(mark, 19, 26))
        base.x = lerp(base.x, 2.36, call)
        base.y = lerp(base.y, 3.7, call)
        base.z = lerp(base.z, -6.45, call)
        base.yaw = lerp(base.yaw, degToRad(-11), call)
      }
      let focus = mark
      if (close) {
        // Accelerate and brake over the first and last two strides.
        const t = Math.min(chase, 1 - chase)
        const ramp = (t < .125 ? 4 * t * t : t - .0625) / .875
        const run = chase > .5 ? 1 - ramp : ramp
        base = mix(base, near(aspect, run), close)
        if (outgoing) base = mix(base, track(mark, aspect, 1), outgoing)
        focus = lerp(mark, 70.187 + run * (3.413 + 4.402 * run), close * (1 - outgoing))
      }
      // The still bell view looks through the post once the keeper turns.
      // Cut to a single clear sightline for the rest of the approach.
      if (fixed && s === BEYOND_BELL) {
        base.x = 20.45
        base.z = -56.35
        base.fov += 3 * (1 - smoothstep(aspect, .46, .74))
      }
      // At the last step a late retreat leaves the moon high over the
      // belfry. Tilt toward it and lower the lens by the same arc.
      if (retreat > 0 && mark > 54) {
        const tilt = .026 * retreat * smoothstep(mark, 54, 56)
        base.pitch += tilt
        base.y -= tilt * (mark + base.z)
      }
      // The red cord is framed at dog's-eye height. Back out gently
      // for a clear view of the high step and both ends of the climb.
      stairs = clamp(stairs + delta * (site === -46 ? 1.1 : -1), 0, 1)
      if (stairs > 0) {
        const room = smoothstep(stairs, 0, 1)
        const narrow = 1 - smoothstep(aspect, .62, 1.52)
        // The phone lens already faces the steps. Leave room on its left
        // for the cord and low moon as the keeper climbs the side refuge.
        const phone = 1 - smoothstep(aspect, .44, .74)
        base.x += room * (.74 + .31 * narrow - .22 * phone)
        base.y += room * .79
        base.z += room * .63
        base.yaw -= room * degToRad(1.8 + 1.6 * narrow - 2.4 * phone)
      }
      // In the still view the cord and the approach to the next signal
      // share a single shot, including the shelter on the eastern side.
      if (fixed && s === 46 && aspect < 1.5) {
        const wide = smoothstep(aspect, .85, 1.5)
        const tall = 1 - smoothstep(aspect, .47, .78)
        const phone = 1 - smoothstep(aspect, .44, .74)
        base.x = lerp(7.18 + .18 * phone, base.x, wide)
        // Keep the terrier clear of the two-line caption on small phones.
        const height = lerp(2.55 + .84 * tall, 2.10, 1 - smoothstep(aspect, .62, .74))
        base.y = lerp(height, base.y, wide)
        base.z = lerp(-41.25 - .64 * tall + 1.05 * phone, base.z, wide)
        base.pitch = lerp(degToRad(-2 - 2 * tall + 1.5 * phone), base.pitch, wide)
        base.yaw = lerp(degToRad(-14 + 2.7 * phone), base.yaw, wide)
        base.fov += 4 * phone
      }
      // A long moon hold can let the keeper pass the signal while the
      // lens stays beside the skiff. Leave the close-up on its own rail.
      if (story.secured && s < 36 && !fixed) {
        landing = Math.min(1, landing + delta / 2.85)
        const low = story.rescued ? 1 - smoothstep(ctx.sim.sea, -.4, .5)
          : 1 - smoothstep(ctx.sim.sea, -.63, .36)
        // Wait for the keeper to leave the tall refuge, even if the
        // falling water is already below the landing.
        const descent = story.rescued && site === -26 ? 0 : 1 - smoothstep(keeper.x, 9.25, 11.3)
        leap += clamp(Math.min(low, descent) - leap, -delta, delta * .96)
        hello = story.rescued ? Math.min(1, hello + delta / 1.19) : 0
        base = rescue(base, mark, aspect, smoothstep(landing, 0, 1), leap, smoothstep(hello, 0, 1))
      }
      shot = orbit(base, yaw, pitch, Math.min(16, focus + base.z))
      // At the far end of the flood, a portrait pinch would crop the
      // house and both friends out on the left. Aim closer to the door
      // as the lens tightens, keeping the full manual orbit available.
      if (flood && zoom > 1 && aspect < 1) {
        const house = (zoom - 1) * smoothstep(flood,.3,1) * (1 - smoothstep(aspect,.76,1))
        shot.yaw += .33 * house
        shot.pitch += .15 * house
      }
      if (weight < 1) shot = mix(harbor(aspect, 10, yaw, pitch, sweep, fixed), shot, weight)
      if (approach > 0) {
        const near = greeting(aspect)
        shot = mix(shot, near, approach)
      }
    } else {
      // With a short horizontal angle of view the net loft and the
      // eastern arch lie outside the frame. At the end of a pinch,
      // back out of the lane without using an even wider lens.
      if (s < 7 && story) {
        const target = (1 - smoothstep(controls.zoom,.8,1)) * (1 - smoothstep(aspect,1,1.5))
        survey = fixed ? target : survey + clamp(target-survey,-delta*1.38,delta*1.38)
      } else survey = 0
      shot = harbor(aspect, story ? Math.min(10, s) : s, yaw, pitch, sweep, fixed, survey)
    }
    if (crane) {
      shot = mix(crane.shot, shot, blend)
      shot.y += Math.min(8, crane.distance * .16) * 4 * blend * (1 - blend)
    }
    // An orbit at the red cord can carry the lens through the previous
    // landing's sloping handline. Ride over its cap, looking back down at
    // the pair. Apply to the final pose so Center can leave the same way.
    // The taller post peaks at 2.526 m. Ease over the cap and the
    // three turns of rope along the road side of the landing.
    const rail = shot.z + 41.34
    if (shot.y < 2.73 && Math.abs(rail) < .56) {
      const cap = smoothstep(shot.x, 7.42, 7.95)
      const line = rail - .09 * (1 - cap)
      const post = 1 - smoothstep(Math.abs(shot.x - 8.02), .075, 1.14)
      const reach = 1 - smoothstep(Math.abs(line), lerp(.015, .18, cap), lerp(.34, .47, cap))
      const rise = Math.max(0, 1.88 + .85 * post * reach - shot.y)
      shot.y += rise
      shot.pitch -= .075 * rise
    }
    skyClock.set(camera, story ? drift : 0)
    if (keeper.home) skyPull.set(camera, locked || transition ? 0 : flood)
    // The crane goes straight across open water. Take one continuous
    // arc between its endpoints, even when the player reverses mid-shot.
    skyRise.set(camera, crane ? lerp(crane.rise, evening(target), blend) : evening(story ? drift : 0))

    camera.position.set(shot.x, shot.y, shot.z)
    camera.rotation.set(shot.pitch, shot.yaw, 0, 'YXZ')
    if (camera.fov !== shot.fov || camera.zoom !== zoom) {
      camera.fov = shot.fov
      camera.zoom = zoom
      camera.updateProjectionMatrix()
    }
    camera.updateMatrixWorld()
  }

  render(0)
  return {
    update, render,
    reset() {
      skyPull.delete(camera)
      moonView.delete(camera)
      arrived = Infinity
      lastCall = -100
      push = startPush = 0
      departing = false
      ascent = chase = together = 0
      offshore = false
      settle = undefined
      dolly = retreat = stairs = 0
      answering = false
      sweep = survey = 0
      locked = false
      transition = undefined
      canvas.dataset.follow = 'on'
      yaw = pitch = drift = progress = flood = landing = leap = hello = 0
      zoom = 1
      render(0)
    },
    dispose() {
      moonView.delete(camera)
      skyClock.delete(camera)
      skyRise.delete(camera)
      skyPull.delete(camera)
      canvas.removeEventListener('center-view', center)
      canvas.removeEventListener('follow-view', follow)
    },
  }
}
