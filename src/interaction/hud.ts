import { Vector3 } from 'three'
import type { Context } from '../api'
import { centerline, courtStone, lastStone, reading, station } from './survey'
import { apronReading } from './apronReading'
import './hud.css'

/** Survey from the doorstep to the quay. Both traces use fixed scales,
 * so a second visit at the same tide is directly comparable. */
export function createProfile(ctx: Context, panel: HTMLElement) {
  const profile = document.createElement('div')
  profile.className = 'road-profile'
  profile.tabIndex = 0
  profile.setAttribute('role', 'slider')
  profile.setAttribute('aria-label', 'Inspect a stone on the road from shore to quay')
  profile.setAttribute('aria-valuemin', '0')
  profile.setAttribute('aria-valuemax', String(lastStone))
  profile.title = 'Slide along the road to measure water depth and drying time'
  profile.innerHTML = `
    <div aria-hidden="true"><strong>Road ↔</strong><span class="road-depth">Depth</span><span class="road-wet">Wetness</span></div>
    <svg viewBox="0 0 192 24" aria-hidden="true" preserveAspectRatio="none">
      <path class="road-wet"/>
      <path class="road-depth"/>
      <path class="road-keeper" d="M0 3V24M-2 1H2L0 5Z"/>
      <path class="road-probe" d="M0 0V21M-3 21L0 15L3 21Z"/>
    </svg>`
  panel.insertBefore(profile, panel.querySelector('.guide-rate'))
  const [wet, depth, keeper, probe] = profile.querySelectorAll('path')
  const legend = profile.querySelector('strong')!
  const region = document.createElement('div')
  region.className = 'road-sight'
  region.setAttribute('aria-hidden', 'true')
  region.hidden = true
  panel.before(region)
  const point = new Vector3()
  let index = courtStone, lastTick = -6, inspecting = false, pointer = -1
  function attr(el: Element, key: string, value: string) {
    if (el.getAttribute(key) !== value) el.setAttribute(key, value)
  }
  function choose(next: number) {
    index = station(next)
    inspecting = true
    attr(probe, 'transform', 'translate(' + 3*index + ' 0)')
  }
  function move(x: number) {
    const bounds = profile.getBoundingClientRect()
    if (bounds.width) choose(lastStone * (x - bounds.left) / bounds.width)
  }
  profile.onpointerdown = event => {
    if (event.button || !event.isPrimary || pointer >= 0 || ctx.canvas.dataset.dragging) return
    event.preventDefault()
    pointer = event.pointerId
    profile.setPointerCapture(pointer)
    ctx.canvas.focus({preventScroll:true})
    move(event.clientX)
  }
  profile.onpointermove = event => { if (event.pointerId === pointer) move(event.clientX) }
  profile.onpointerup = event => {
    if (event.pointerId === pointer) {
      move(event.clientX)
      pointer = -1
    }
  }
  profile.onpointercancel = profile.onlostpointercapture = event => {
    if (event.pointerId === pointer) pointer = -1
  }
  profile.onfocus = () => choose(index)
  profile.onkeydown = event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return
    switch (event.key) {
      case 'ArrowRight': case 'ArrowUp': choose(index+1); break
      case 'ArrowLeft': case 'ArrowDown': choose(index-1); break
      case 'PageUp': choose(index+8); break
      case 'PageDown': choose(index-8); break
      case 'Home': choose(0); break
      case 'End': choose(lastStone); break
      case 'Enter': case ' ': ctx.canvas.focus({preventScroll:true}); break
      default: return
    }
    event.preventDefault()
  }

  // Graphics loss ends a drag without changing the selected stone.
  function cancelPointer() {
    if (pointer >= 0 && profile.hasPointerCapture(pointer)) profile.releasePointerCapture(pointer)
    pointer = -1
  }
  function reset() {
    cancelPointer()
    lastTick = -6
    index = courtStone
    inspecting = false
    region.hidden = true
    attr(probe, 'visibility', 'hidden')
  }
  reset()
  function draw() {
    const { sim } = ctx
    if (sim.tick >= lastTick && sim.tick - lastTick < 6) return
    lastTick = sim.tick
    let film = 'M', water = 'M'
    for (let i = 0; i < centerline.length; i++) {
      const sample = apronReading(ctx.scene,i,sim.sample(centerline[i], -i))
      const x = 3 * i
      film += x + ' ' + Math.round(23 - 21 * sample.wetness) + ' '
      water += x + ' ' + Math.round(23 - 21 * Math.min(1, sample.depth / 1.5)) + ' '
    }
    attr(wet, 'd', film)
    attr(depth, 'd', water)
    const pos = Math.min(192, Math.max(0, -3 * ctx.keeper.z)).toFixed(1)
    attr(keeper, 'transform', 'translate(' + pos + ' 0)')
  }
  function measure() {
    draw()
    const x = centerline[index], z = -index
    const sample = apronReading(ctx.scene,index,ctx.sim.sample(x,z))
    const {distance,state,moisture} = reading(index, sample)
    const label = inspecting ? distance+' m' : 'Road ↔'
    if (legend.textContent !== label) legend.textContent = label
    attr(profile, 'aria-valuenow', String(index))
    attr(profile, 'aria-valuetext', distance+' metres along the road, '+state+', '+moisture+'% wet')
    if (inspecting) {
      attr(probe, 'visibility','visible')
      point.set(x, Math.max(sample.bed, sample.surface)+.04,z).project(ctx.camera)
      const visible = Math.abs(point.z) < 1 && Math.abs(point.x) < 1 && Math.abs(point.y) < 1
      if (region.hidden === visible) region.hidden = !visible
      if (visible) {
        const transform = 'translate('+Math.round((1+point.x)*innerWidth*.5)+'px,'+Math.round((1-point.y)*innerHeight*.5)+'px)'
        if (region.style.transform !== transform) region.style.transform = transform
      }
    }
    return { name: inspecting ? state : 'Pool stone', wetness: sample.wetness }
  }
  return {measure, reset, cancelPointer}
}
