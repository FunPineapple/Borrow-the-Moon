import { MathUtils, Vector3 } from 'three'
import type { Context } from '../api'
import { moonArc } from '../sky/arc'
import { knockDoor, type DoorNumber } from '../terrain/address'
import { cordStroke } from './cord'
import { doorAt } from './knock'
import { grabWheel, onWheel } from './wheel'
import { beginScratch, friendAt, lingerWithPip, type Scratch, takePaw } from './whistle'

const { clamp } = MathUtils
// Ten 0.1 keyboard steps must actually seal the sluice.
const clip = (n: number) => n < 1e-9 ? 0 : n > 1 - 1e-9 ? 1 : n
const zoom = (n: number) => clamp(n, .8, 1.45)
const yaw = (n: number) => clamp(n, -.6, .6)
const pitch = (n: number) => clamp(n, -.13, .22)

type Handle = 'moon' | 'gate' | 'orbit' | 'friend' | 'pet'
type Finger = { x: number, y: number }
// undefined leaves a normal tap available. null is a rejected or spent hold.
type Drag = Finger & { id: number, handle: Handle, moved: boolean, value: number, pet?: Scratch | null,
  door?: DoorNumber, cord?: ReturnType<typeof cordStroke> }

/** Resolve mouse and touch identically in CSS pixels, independent of render scale. */
export function gestures(ctx: Context, signal: AbortSignal, act: (name: string) => void) {
  const { canvas, camera, sim, controls } = ctx
  const point = new Vector3()
  const fingers = new Map<number, Finger>()
  let drag: Drag | undefined
  let petKey: {code: string, hand: Scratch} | undefined
  let wheel: ReturnType<typeof grabWheel> | undefined
  let pinch = 0
  let arcWidth = 0, arcRise = 0

  function pick(x: number, y: number, touch: boolean, r = canvas.getBoundingClientRect()): Handle {
    function hit(center: Vector3, radius: number, extra: number) {
      point.copy(center).applyMatrix4(camera.matrixWorldInverse)
      if (point.z >= -camera.near) return false
      const pixels = -radius * camera.projectionMatrix.elements[5] * r.height / (2 * point.z)
      point.applyMatrix4(camera.projectionMatrix)
      const dx = x - r.left - r.width * (.5 + .5 * point.x)
      const dy = y - r.top - r.height * (.5 - .5 * point.y)
      return Math.hypot(dx, dy) <= Math.max(touch ? 32 : 23, pixels + extra)
    }
    if (hit(ctx.moonPosition, ctx.moonRadius, touch ? 14 : 8)) return 'moon'
    if (onWheel(ctx, x, y, touch, r)) return 'gate'
    const friend = friendAt(ctx,x,y,touch,r)
    if (friend) return ctx.keeper.home && (friend === 'dog' || friend === 'keeper') ? 'pet' : 'friend'
    return 'orbit'
  }

  function free(id: number) {
    fingers.delete(id)
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }
  // P can start a fresh greeting while an older pointer holds the
  // moon or camera. Lifting that pointer must leave the key alone.
  function endPointers() {
    wheel?.release()
    wheel = undefined
    drag = undefined
    pinch = 0
    for (const id of fingers.keys()) free(id)
    delete canvas.dataset.dragging
    canvas.style.cursor = 'grab'
  }
  function cancel() {
    releaseP()
    endPointers()
  }
  function distance() {
    const [a, b] = fingers.values()
    return Math.max(8, Math.hypot(a.x - b.x, a.y - b.y))
  }
  // Home or End can move the moon under a stationary hand. Count only
  // travel after the key, including a final movement reported on release.
  function rebaseMoon() {
    if (drag?.handle === 'moon') Object.assign(drag, fingers.get(drag.id), {value: sim.moon})
  }
  function pointerDown(e: PointerEvent) {
    if (e.button !== 0 || fingers.size >= 2 || drag?.handle === 'moon') return
    e.preventDefault()
    const x = e.clientX, y = e.clientY
    const touch = e.pointerType !== 'mouse', rect = canvas.getBoundingClientRect()
    const handle = pick(x, y, touch, rect)
    if (handle === 'moon') endPointers()
    canvas.focus({ preventScroll: true })
    canvas.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, {x, y})
    if (fingers.size === 2) {
      wheel?.release()
      wheel = undefined
      pinch = distance()
      drag = undefined
      canvas.dataset.dragging = 'zoom'
      return
    }
    // Pick the position under the finger, even partway through a key stroke.
    if (handle === 'moon' && ctx.displayMoon !== undefined) {
      sim.moon = ctx.displayMoon
      ctx.displayMoon = undefined
    }
    const value = handle === 'moon' ? sim.moon : handle === 'pet' ? sim.time : sim.gateTarget
    if (handle === 'gate') wheel = grabWheel(ctx,x,y,e.pointerType !== 'mouse')
    if (handle === 'moon') {
      moonArc(ctx, 0, point).project(camera)
      const x0 = point.x, y0 = point.y
      moonArc(ctx, 1, point).project(camera)
      arcWidth = Math.max(24, canvas.clientWidth * .5 * (point.x-x0))
      arcRise = canvas.clientHeight * .5 * (point.y-y0)
    }
    const pet = handle === 'pet' ? takePaw(ctx) : undefined
    const door = handle === 'orbit' ? doorAt(ctx,x,y,touch,rect) : undefined
    const cord = handle === 'friend' ? cordStroke(ctx,x,y,touch,rect) : undefined
    drag = { id: e.pointerId, handle, x, y, value, moved: false, pet, door, cord }
    canvas.dataset.dragging = pet ? 'pet' : handle === 'friend' || handle === 'pet' ? 'orbit' : handle
    canvas.style.cursor = 'grabbing'
  }

  function pointerMove(e: PointerEvent) {
    const x = e.clientX, y = e.clientY
    const finger = fingers.get(e.pointerId)
    if (!finger) {
      if (!drag && e.pointerType === 'mouse') {
        const rect = canvas.getBoundingClientRect()
        const handle = pick(x, y, false, rect)
        canvas.style.cursor = handle === 'gate' || handle === 'friend' || handle === 'pet' ||
          handle === 'orbit' && doorAt(ctx,x,y,false,rect) ? 'pointer' : 'grab'
      }
      return
    }
    let lastX = finger.x, lastY = finger.y
    finger.x = x
    finger.y = y
    if (pinch) {
      const next = distance()
      controls.zoom = zoom(controls.zoom * next / pinch)
      pinch = next
      return
    }
    if (!drag || drag.id !== e.pointerId) return
    const dx = x - drag.x, dy = y - drag.y
    if (!drag.moved && Math.hypot(dx, dy) > 6) {
      // Once a pan wins over a tap, include the travel since contact.
      // The live finger above still gives a pinch its latest position.
      if (drag.handle === 'orbit') {
        lastX = drag.x
        lastY = drag.y
      }
      drag.moved = true
    }
    if (drag.handle === 'moon') {
      // Anchor at the point of contact, even on the limb of the disc.
      // Leave enough travel when pressing the upper limb against the screen edge.
      const full = Math.max(Math.abs(arcRise),clamp(canvas.clientHeight * .115, 42, 152))
      const vertical = dy < 0 ? Math.min(full, Math.max(8, (drag.y - 5) / (1 - drag.value || 1))) : full
      const value = drag.value + pullAlongArc(dx,-dy,arcWidth,arcRise,vertical)
      sim.moon = clip(value)
      // Reversing after an overshoot should respond on the very first pixel.
      if (value <= 0 || value >= 1) Object.assign(drag, {x, y, value: sim.moon})
    } else if (drag.handle === 'gate') {
      if (wheel?.move(x,y,e.type==='pointerup')) drag.moved = true
    } else if (drag.moved) {
      if (drag.cord) {
        const release = e.type === 'pointerup'
        const aimed = drag.cord(dx,dy,release)
        if (aimed === null) return endPointers()
        if (aimed) {
          // Hold the view while pointing. Only release sends the whistle.
          if (release) act('whistle')
          else canvas.dataset.dragging = 'story'
          return
        }
        // Give an abandoned stroke back to orbit, including its start.
        drag.cord = undefined
        canvas.dataset.dragging = 'orbit'
        lastX = drag.x
        lastY = drag.y
      }
      if (drag.pet) {
        drag.pet = null
        canvas.dataset.dragging = 'orbit'
      }
      controls.yaw = yaw(controls.yaw - (x - lastX) * 1.7 / canvas.clientWidth)
      controls.pitch = pitch(controls.pitch + (y - lastY) * .52 / canvas.clientHeight)
    }
  }

  function pointerEnd(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return
    // Some touch drivers deliver the last position only on pointerup.
    if (drag && drag.handle !== 'orbit' && e.type === 'pointerup') pointerMove(e)
    if (drag && !drag.moved && e.type === 'pointerup') {
      if (drag.handle === 'gate') {
        wheel?.release(true)
        act('gate')
      }
      if (drag.handle === 'friend' || drag.handle === 'pet' && drag.pet === undefined) act('whistle')
      if (drag.handle === 'orbit' && controls.hidden) act('hide')
      else if (drag.door && Math.hypot(e.clientX-drag.x,e.clientY-drag.y) <= 6 &&
          doorAt(ctx,e.clientX,e.clientY,e.pointerType !== 'mouse') === drag.door) {
        knockDoor(ctx,drag.door)
      }
    }
    endPointers()
  }
  // A stationary press on the pair starts the same whistle as a tap.
  // Only their pose waits for release. The reply from the house and the
  // sound of the call keep running on the original simulation clock.
  function pressP(code: string) {
    if (petKey) return
    const hand = takePaw(ctx)
    if (hand && canvas.dataset.dragging) return
    const pet = hand ?? beginScratch(ctx)
    if (pet) petKey = {code, hand: pet}
  }
  function releaseP(code?: string) {
    if (code === undefined || code === petKey?.code) petKey = undefined
  }
  function keyHeld() { return !!petKey?.hand.active }
  function linger() {
    if (petKey && !lingerWithPip(ctx, petKey.hand)) petKey = undefined
    if (drag?.handle !== 'pet' || drag.moved) return
    if (drag.pet === undefined && sim.time - drag.value >= .30 - 1e-8) drag.pet = beginScratch(ctx)
    if (!drag.pet) return
    if (!lingerWithPip(ctx, drag.pet)) {
      drag.pet = null
      canvas.dataset.dragging = 'orbit'
    } else if (drag.pet.active && canvas.dataset.dragging !== 'scratch') {
      canvas.dataset.dragging = 'scratch'
    }
  }
  function releasePet() {
    releaseP()
    if (drag?.handle === 'pet' && !drag.moved) endPointers()
  }
  canvas.style.cursor = 'grab'
  // A fast canvas swipe can swallow the next button click in Chrome.
  // Leave the swipe to pointer events and the buttons to native clicks.
  canvas.addEventListener('touchstart', e => {
    if (e.cancelable) e.preventDefault()
  }, {signal, passive: false})
  canvas.addEventListener('pointerdown', pointerDown, {signal})
  canvas.addEventListener('pointermove', pointerMove, {signal})
  canvas.addEventListener('pointerup', pointerEnd, {signal})
  canvas.addEventListener('pointercancel', pointerEnd, {signal})
  canvas.addEventListener('lostpointercapture', pointerEnd, {signal})
  canvas.addEventListener('contextmenu', e => e.preventDefault(), {signal})
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    if (drag || pinch) return
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1
    controls.zoom = zoom(controls.zoom * Math.exp(-e.deltaY * unit * .0012))
  }, {passive: false, signal})
  // Pass only a single, undecided press to a story control. Keep native
  // capture intact, and leave a simultaneous keyboard greeting alone.
  function takeOrbit(id: number) {
    if (fingers.size !== 1 || pinch || !drag || drag.id !== id || drag.moved ||
        (drag.handle !== 'orbit' && drag.handle !== 'friend')) return false
    fingers.delete(id)
    drag = undefined
    return true
  }
  // A second finger can turn a pending tap on the occupied skiff into a
  // pinch. Preserve the first finger's capture, but discard its tap action.
  return Object.assign(cancel, {linger, pressP, releaseP, keyHeld, releasePet, rebaseMoon, takeOrbit, adopt(id:number,x:number,y:number){fingers.set(id,{x,y})}})
}

/** Follow the projected sky track at the user's original contact offset.
 * A side sweep or straight lift is equally valid. In a down-right or
 * up-left sweep let the stronger motion win instead of stalling halfway. */
export function pullAlongArc(right: number, up: number, width: number, rise: number, lift: number) {
  if (!up) return right/width
  if (!right) return up/lift
  if (up*right<0) {
    const ratio = Math.abs(right)/(Math.abs(right)+Math.abs(up))
    return MathUtils.lerp(up/lift,right/width,MathUtils.smoothstep(ratio,.38,.62))
  }
  const along = (right*width+up*rise)/(width*width+rise*rise)
  const across = Math.abs(right*rise-up*width)/(Math.hypot(right,up)*Math.hypot(width,rise))
  return MathUtils.lerp(along,lunarTravel(right/width,up/lift),MathUtils.smoothstep(across,.08,.32))
}

export function lunarTravel(horizontal: number, vertical: number) {
  return Math.max(0, horizontal, vertical) + Math.min(0, horizontal, vertical)
}

/** A tap takes a measurable step. Holding advances with simulation time. */
export function nudge(ctx: Context, key: string, amount: number) {
  const { controls: c, sim } = ctx
  switch (key) {
    case 'ArrowUp': case 'ArrowRight': case 'ArrowDown': case 'ArrowLeft':
      ctx.displayMoon = undefined
      sim.moon = clip(sim.moon + (key === 'ArrowUp' || key === 'ArrowRight' ? amount : -amount))
      break
    case '[': case ']':
      sim.gateByHand = false
      sim.gateTarget = clip(sim.gateTarget + (key === ']' ? amount : -amount))
      break
    case 'a': c.yaw = yaw(c.yaw - amount * .74); break
    case 'd': c.yaw = yaw(c.yaw + amount * .74); break
    case 'w': c.pitch = pitch(c.pitch + amount * .28); break
    case 's': c.pitch = pitch(c.pitch - amount * .28); break
    case '=': case '+': c.zoom = zoom(c.zoom + amount * .62); break
    case '_': case '-': c.zoom = zoom(c.zoom - amount * .62); break
    default: return false
  }
  return true
}
