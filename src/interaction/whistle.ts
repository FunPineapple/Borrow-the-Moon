import { MathUtils, Vector3 } from 'three'
import type { Context } from '../api'
import { answeringWindow } from '../village/answer'
import { peg, waitingForPip } from '../story/cord'
import { SCRATCH_AT } from '../story/state'

/** A call is just a timestamp. Each performer reacts on their own timeline. */
export function callPip({story, keeper, sim}: Context) {
  if (!story) return false
  // Honour the instruction even when the last greeting is still audible.
  const sent = waitingForPip(story)
  if (sent) story.pipLine=0
  if (sim.time - story.callAt + 1e-8 < (keeper.home ? 3.6 + (story.scratch ?? 0) : 1.6)) return sent
  story.callAt = sim.time
  story.scratch = 0
  if (keeper.home && story.welcomeAt < 0) story.welcomeAt = sim.time
  return true
}

export type Scratch = { call: number, at: number, active: boolean }
const dwell = .25, pawUp = 2.12

// A new whistle may start a scratch only if it began on the steps.
export function beginScratch(ctx: Context): Scratch | null {
  if (!callPip(ctx) || !ctx.keeper.home) return null
  return {call: ctx.sim.time, at: ctx.sim.time, active: true}
}

// Pip has raised a paw. Someone who tapped may put a hand back on
// him. Reserve just this greeting, leaving time to commit before he
// starts lowering the paw. A press before arrival cannot be carried in.
export function takePaw({story, keeper, sim}: Context): Scratch | undefined {
  if (!keeper.home || !story || story.welcomeAt < 0 || story.callAt < story.welcomeAt || story.scratch) return
  const age = sim.time - story.callAt
  if (age >= 1.20 - 1e-8 && age + dwell <= pawUp + 1e-8)
    return {call: story.callAt, at: sim.time + dwell, active: false}
}

export function lingerWithPip({story, keeper, sim}: Context, hand: Scratch) {
  if (!keeper.home || !story || story.callAt !== hand.call || story.welcomeAt < 0) return false
  const age = sim.time - hand.call
  const since = sim.time - hand.at
  if (!hand.active) {
    if (story.scratch || age > pawUp + 1e-8) return false
    if (since >= -1e-8) hand.active = true
    return true
  }
  // The paw, knee and camera are steady from 1.82 through 2.12 s.
  // Ease a late hold back within that plateau so the first extra frame
  // starts the ear and paw movements at zero, wherever we joined.
  const late = Math.max(0, hand.at - hand.call - SCRATCH_AT)
  story.scratch = Math.max(0, age - SCRATCH_AT - late * (1 - MathUtils.smoothstep(since, 0, .4)))
  return true
}

const foot = new Vector3(), top = new Vector3()

/** Resolve taps against soft capsules in CSS pixels, from paws to ears
 * and boots to hood. The hit is remembered at press time for a moving dog. */
export function friendAt(ctx: Context, x: number, y: number, touch: boolean, bounds?: DOMRect) {
  if (!ctx.story) return null
  const {camera,canvas,keeper:k} = ctx
  const rect = bounds ?? canvas.getBoundingClientRect()
  const w = rect.width/2, h = rect.height/2
  function distance(p: {x:number,y:number,z:number}, lower: number, upper: number, size: number) {
    foot.set(p.x, p.y+lower, p.z).applyMatrix4(camera.matrixWorldInverse)
    top.set(p.x, p.y+upper, p.z).applyMatrix4(camera.matrixWorldInverse)
    if (foot.z >= -camera.near || top.z >= -camera.near) return Infinity
    const radius = Math.max(touch ? 29 : 21, -h*size*camera.projectionMatrix.elements[5]/top.z + (touch ? 10 : 5))
    foot.applyMatrix4(camera.projectionMatrix)
    top.applyMatrix4(camera.projectionMatrix)
    const dx = w*(top.x-foot.x), dy = h*(foot.y-top.y)
    const u = x-rect.left-w*(1+foot.x), v = y-rect.top-h*(1-foot.y)
    const t = MathUtils.clamp((dx*u+dy*v)/Math.max(1,dx*dx+dy*dy),0,1)
    const gap = Math.hypot(dx*t-u,dy*t-v)
    return gap <= radius ? gap : Infinity
  }
  // Their walk up the steps is local to the house. Follow the rendered
  // poses there. In the wide view a fingertip can cover all three, so
  // leave the pair available for a hold even beside the watcher's wave.
  if(k.home) {
    const home=ctx.scene?.userData
    const p=answeringWindow(ctx)?.elements
    // Only the standing figure stays centred on the sash. Once she
    // kneels, keep her chest clear of Pip’s head underneath the hand.
    const chest=p && home?.watcherHome
    const watcher=chest?distance(chest,-.12,.27,.43):
      p?distance({x:p[12],y:p[13],z:p[14]},-.35,.35,.48):Infinity
    const dog=distance(home?.pipHome??ctx.story.pet,.12,.39,.4)
    const keeper=distance(home?.keeperHome??k,.22,1.48,.39)
    if(watcher<=Math.min(dog,keeper))return watcher<Infinity?'watcher':null
    return dog<=keeper?'dog':'keeper'
  }
  if (waitingForPip(ctx.story) && distance(peg,-.23,.34,.44)<Infinity)return 'line'
  if (distance(ctx.story.pet,.12,.39,.4)<Infinity) return 'dog'
  if (distance(k,.22,1.48,.39)<Infinity) return 'keeper'
  return null
}
