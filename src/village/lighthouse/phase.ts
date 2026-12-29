import { MathUtils, Vector4, type Scene } from 'three'
import type { Context } from '../../api'

/** The rotating Fresnel lens, the beam and the sea share one optical axis.
 * xy is the unit horizontal direction in world XZ, z the normalized power,
 * and w the local Y rotation of the drum. Keep different harbors independent. */
const lamps = new WeakMap<Scene, {value: Vector4}>()
export function optic(scene: Scene) {
  let lamp = lamps.get(scene)
  if (!lamp) {
    lamp = {value: new Vector4(1, 0, 0, 0)}
    lamps.set(scene, lamp)
  }
  return lamp
}

const {smoothstep} = MathUtils
// Match the distance curve recorded by advanceStory.
function duskAt(distance: number) {
  return smoothstep(distance, 19, 59)
}
const bend = duskAt(34.45)
const dark = duskAt(35.72)

/** Let the wick catch once before it goes out. In still mode the
 * lamp holds steady until a single, uninterrupted fade. */
function wick(progress: number, time: number, reduced: boolean) {
  const t = (progress - bend) / (dark - bend)
  if (reduced) return .41 * (1 - smoothstep(t, 0, 1))
  const light = (.41 + .40 * progress) * (1 + .055 * Math.sin(.35 * time))
  const falter = 1 - .72 * smoothstep(t, 0, .36) + .26 * smoothstep(t, .36, .61)
  return light * falter * (1 - smoothstep(t, .61, 1))
}

/** Latch the detent at the actual ignition tick. A gallery bookmark advances
 * the same clock as a live crossing, even if no frame is drawn en route.
 * Release the drive from rest and reach cruising speed in one second. */
export function clockwork(ctx: Context) {
  const lamp = optic(ctx.scene)
  const turn = 2 * Math.PI
  let ignition = -1
  function update() {
    if (!ctx.story?.lit[1]) ignition = -1
    else if (ignition < 0) ignition = ctx.sim.time
  }
  function orient(time: number) {
    const story = ctx.story
    if (!story?.lit[1]) ignition = -1
    // Dusk records the furthest point reached before this tick's walk.
    // Include the current step so a retreat never relights the lamp.
    const progress = story && !story.lit[1] ? Math.max(story.dusk, duskAt(-ctx.keeper.z)) : 1
    const early = progress < dark
    const power = early ? wick(progress, time, ctx.controls.reduced) : story?.beacon ?? 1
    const age = ignition < 0 ? 0 : Math.max(0, time - ignition)
    // Integral of the cubic smoothstep ramp to constant angular velocity.
    const elapsed = age < 1 ? age * age * age * (1 - .5 * age) : age - .5
    const theta = ctx.controls.reduced ? -.42 :
      early ? -.81 - time * turn / 41 :
      story ? -1.01 - elapsed * turn / 15 : -.42 + time * turn / 36
    lamp.value.set(Math.cos(theta), -Math.sin(theta), power, theta)
    return lamp.value
  }
  return {lamp, update, orient}
}
