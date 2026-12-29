import type { Context, Stop } from '../api'
import { MathUtils, Matrix4, Vector3 } from 'three'
import { skyRise } from '../camera/track'
import { currentOverlay } from './current'
import { adjustedView, viewAction } from './view'
import { createProfile } from './hud'
import { announcements } from './announcements'
import { cues } from './prompts'
import { moonArc } from '../sky/arc'
import './guide.css'
import { addChapters, helpMarkup, prepareHelp } from './help'
import { checkpoints } from '../story/checkpoints'
import { bindSource } from './source'
import { advice } from './advice'
import { canKnockAtHome } from './knock'

const images: Record<string, string> = {
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.4 9a2.7 2.7 0 1 1 4.3 2.1c-1 .7-1.7 1.1-1.7 2.3M12 16.3v.1"/>',
  center:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
  shore:'<circle cx="12" cy="5" r="2.4"/><path d="M12 7.5V21M8 10.3h8M3 13.5Q4 19 12 21Q20 19 21 13.5M3 17v-3.5l3.3 1.3M21 17v-3.5l-3.3 1.3"/>',
  inspect:'<path d="M2 11q2.5-2.5 5 0t5 0 5 0 5 0M2 16q2.5-2.5 5 0t5 0 5 0 5 0M2 6q2.5-2.5 5 0t5 0 5 0 5 0"/>',
  mute:'<path d="M4 9h3l5-4v14l-5-4H4zM15.5 9a5 5 0 0 1 0 6M18 6a8.7 8.7 0 0 1 0 12"/>',
  silent:'<path d="M4 9h3l5-4v14l-5-4H4zM16 10l4 4M20 10l-4 4"/>',
  close:'<path d="M5 5l14 14M5 19 19 5"/>',
  reset:'<path d="M4 10a8 8 0 1 1 2 8M4 5v5h5"/>',
}
function glyph(name: string) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><g>'+images[name]+'</g></svg>'
}
function icon(name: string, label: string, id = name) {
  return '<button class="guide-icon" data-do="'+name+'" aria-label="'+label+'" title="'+label+'">'+glyph(id)+'</button>'
}

/** Preview the same track the hand will uncover. At home, show only
 * the part still to travel back down. */
function lunarGuide(ctx: Context, node: HTMLElement) {
  const path = node.querySelector('path')!
  const disc = node.querySelector('circle')!
  const stars = node.querySelectorAll('use')
  const ends = [0,0,0,0]
  const point = new Vector3()
  const {camera,canvas} = ctx
  const eye = new Vector3(), view = new Matrix4(), lens = new Matrix4()
  let lastW = -1, lastH = -1, lastExtent = -1, lastRise = -1, lastAspect = -1
  function set(el: Element, name: string, value: string) {
    if(el.getAttribute(name)!==value) el.setAttribute(name,value)
  }
  function trace(full: boolean, w: number, h: number) {
    // After a partial return, only trace the remaining way down. The far
    // star would otherwise point back up at low tide.
    const extent = full ? 1 : ctx.displayMoon ?? ctx.sim.moon
    // The disc moves every drag frame. The path only changes with the
    // viewport, camera, sky bearing or a partial return.
    const rise = skyRise.get(camera) ?? 0
    if (extent === lastExtent && w === lastW && h === lastH && rise === lastRise &&
        camera.aspect === lastAspect && eye.equals(camera.position) &&
        view.equals(camera.matrixWorldInverse) && lens.equals(camera.projectionMatrix)) return
    lastW = w
    lastH = h
    lastExtent = extent
    lastRise = rise
    lastAspect = camera.aspect
    eye.copy(camera.position)
    view.copy(camera.matrixWorldInverse)
    lens.copy(camera.projectionMatrix)
    let line=''
    for(let i=0;i<=12;i++) {
      moonArc(ctx,extent*i/12,point).project(camera)
      const x=(point.x+1)*w, y=(1-point.y)*h
      const position=x.toFixed(2)+' '+y.toFixed(2)
      line+=(i?'L':'M')+position
      if(i===0||i===12){
        const j=i/12
        ends[2*j]=x
        ends[2*j+1]=y
        set(stars[j],'transform','translate('+position+')')
      }
    }
    set(path,'d',line)
  }
  return (held: boolean, waiting: boolean, opening = false) => {
    const draw = held || waiting || opening
    if (node.hidden===draw) node.hidden=!draw
    if(!draw)return
    const w=(opening ? innerWidth : canvas.clientWidth)/2, h=(opening ? innerHeight : canvas.clientHeight)/2
    trace(held || opening,w,h)
    point.copy(ctx.moonPosition).applyMatrix4(camera.matrixWorldInverse)
    const radius = -ctx.moonRadius*camera.projectionMatrix.elements[5]*h/point.z
    point.applyMatrix4(camera.projectionMatrix)
    const x=(point.x+1)*w, y=(1-point.y)*h, rim=Math.max(0,radius+3)
    set(disc,'cx',x.toFixed(2))
    set(disc,'cy',y.toFixed(2))
    set(disc,'r',rim.toFixed(2))
    node.classList.toggle('opening',opening)
    node.classList.toggle('held',held)
    node.classList.toggle('still',ctx.controls.reduced)
    // As a guide star passes behind the moon, dim its last visible tip.
    // Use the projected gap so the cue follows the hand on reversal.
    for(let i=0;i<2;i++){
      const gap=Math.hypot(ends[2*i]-x,ends[2*i+1]-y)-rim
      set(stars[i],'opacity',MathUtils.smoothstep(gap,0,7).toFixed(2))
    }
    if (opening) return ends[3]
  }
}

export function createHud(ctx: Context, act: (name: string) => void, petKeyHeld?: () => boolean) {
  const ui = document.createElement('div')
  ui.className = 'guide'
  ui.innerHTML = `
  <div class="guide-arc" aria-hidden="true" hidden>
    <svg width="100%" height="100%">
      <defs>
        <mask id="guide-limb" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
          <rect width="100%" height="100%" fill="white"/><circle fill="black"/>
        </mask>
        <polygon id="guide-star" points="0,-7 1.4,-1.4 5,0 1.4,1.4 0,7 -1.4,1.4 -5,0 -1.4,-1.4"/>
      </defs>
      <g mask="url(#guide-limb)"><path fill="none"/><use href="#guide-star"/><use href="#guide-star"/></g>
    </svg>
  </div>
  <div class="guide-hint"></div>
  <button class="guide-gate" data-do="gate" aria-label="Lift the sluice" aria-keyshortcuts="G" hidden>Lift the sluice</button>
  <nav aria-label="Harbor controls">
    ${icon('reset','Restart the crossing (R)')}${icon('center','Restore the view (C)')}
    ${icon('inspect','Inspect the tide (I)')}${icon('mute','Mute sound (M)')}${icon('help','How to play (?)')}
  </nav>
  <section class="guide-display" hidden aria-label="Tidal measurements">
    <h2>Harbor gauge</h2>
    <div class="guide-level"><span>Harbor</span><b></b><i></i></div>
    <div class="guide-level"><span>Pool</span><b></b><i></i></div>
    <div class="guide-level"><span>Sluice</span><b></b><i></i></div>
    <div class="guide-level"><span>Wet stone</span><b></b><i></i></div>
    <div class="guide-rate" aria-label="Gate flow"></div>
  </section>
  ${helpMarkup(icon('help', 'Close help', 'close'), !!ctx.story)}`
  // A player returning from the controls may have missed the live cue.
  const keys = document.createElement('span')
  keys.id = 'guide-keys'
  keys.hidden = true
  keys.textContent = 'Use the arrow keys to move the moon. Press ? for controls.'
  ui.append(keys)
  // Keep one live region mounted even when H removes the visible controls.
  const status = document.createElement('div')
  status.id = 'guide-status'
  status.className = 'guide-status'
  status.setAttribute('role','status')
  status.setAttribute('aria-live','polite')
  status.setAttribute('aria-atomic','true')
  document.getElementById('ui')!.append(ui,status)
  ctx.canvas.setAttribute('aria-describedby','guide-status guide-keys')
  const announce = announcements(status,ctx.controls)
  const elem = <T extends HTMLElement = HTMLElement>(sel: string) => ui.querySelector<T>(sel)!
  const hint = elem('.guide-hint'), gate = elem('.guide-gate'), display = elem('.guide-display')
  const dialog = elem<HTMLDialogElement>('dialog')
  bindSource(dialog)
  // Don't move controls under a reader's finger if the tide returns while
  // Help is open. Mount the new section once, keeping the other controls.
  let chaptersShown = false
  function offerChapters() {
    if (chaptersShown || !checkpoints.unlocked || !ctx.story || dialog.open) return
    addChapters(dialog)
    keys.textContent = 'Use the arrow keys to move the moon. Press ? for controls and checkpoints.'
    chaptersShown = true
  }
  // A keyboard can join a touch session at the foot of the sheet.
  dialog.addEventListener('focusin', ({target}) => {
    if (target instanceof HTMLElement && target.matches(':is(.guide-settings button, summary, [data-file]):focus-visible'))
      target.scrollIntoView({block:'nearest'})
  })
  const intro = elem('#guide-intro'), openingText = intro.textContent
  const motion = elem('[data-do=motion]'), sound = elem('[data-do=mute]'), inspect = elem('[data-do=inspect]')
  const center = elem('[data-do=center]'), replay = elem('[data-do=reset]')
  const rate = elem('.guide-rate'), labels = display.querySelectorAll('b'), fills = display.querySelectorAll('i')
  const {controls,sim,keeper,camera} = ctx
  const currents = currentOverlay(ctx, ui)
  const profile = createProfile(ctx, display)
  const stone = labels[3].previousElementSibling!
  const prompts = ctx.story ? cues(ctx,ui,petKeyHeld) : null
  const arc = lunarGuide(ctx,elem('.guide-arc'))
  const mouse = matchMedia('(pointer:fine)')
  const vec = new Vector3()
  const format = (v: number, signed = false) => (v < -.005 ? '−' : signed && v>.005 ? '+' : '')+Math.abs(v).toFixed(2)
  const pct = (v: number) => Math.round(v * 100)+'%'
  let wait = 0, touched = false, returning = false, homeAt = -1
  let tried = false, departed = false, stalled = 0
  const hesitation = 3.4
  let lastTarget = sim.gateTarget, partialAt = -1
  function toggleHelp() {
    if (dialog.open) dialog.close()
    else {
      offerChapters()
      const knock = !!ctx.story && keeper.home && canKnockAtHome(ctx)
      intro.textContent = advice(ctx,openingText,returning,knock)
      // A shortcut can open the dialog before the first unhidden render.
      if (ui.hidden) ui.hidden = false
      if (viewAction(ctx)==='follow') intro.append(' Tap the crosshair or press F to follow the keeper.')
      prepareHelp(dialog,ctx.canvas.dataset.input==='touch')
      dialog.showModal()
      // WebKit can reopen at the last checkpoint, under the sticky title.
      dialog.scrollTop = 0
    }
  }
  function reset() {
    wait = stalled = 0
    lastTarget = sim.gateTarget
    partialAt = -1
    homeAt = -1
    arc(false,false)
    touched = returning = tried = departed = false
    prompts?.reset()
    profile.reset()
  }
  ui.addEventListener('click', event => {
    if (ctx.canvas.inert) return
    const button = (event.target as Element).closest('button')
    if (button?.dataset.do) {
      // Return Space to the crossing after a pointer click. For Help,
      // set the return focus before showModal remembers the opener.
      if (event.detail > 0 && !dialog.open) ctx.canvas.focus({preventScroll:true})
      act(button.dataset.do)
    }
    if (event.target === dialog) {
      const rect = dialog.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) toggleHelp()
    }
  })
  function update() {
    prompts?.update()
    if (sim.moon > .05) touched = true
    // A sideways pull in the wrong direction or a partial ebb can leave the
    // keeper at the threshold. Offer one short cue, then leave the view clear.
    if (keeper.z < -.2) departed = true
    if (!departed) {
      const held = ctx.canvas.dataset.dragging === 'moon'
      if (held || touched) tried = true
      if (tried && !held && keeper.speed < .01) stalled ||= sim.time
      else stalled = 0
    }
    if (keeper.waiting && sim.court>sim.sea+.08 && sim.gateTarget<.05) wait ||= sim.time
    else wait = 0
    // Only an upward adjustment can invite another lift. Start counting
    // idle time once the player lets go and the blade has caught up.
    const target = sim.gateTarget, held = ctx.canvas.dataset.dragging
    if (target !== lastTarget) {
      partialAt = target > lastTarget && target >= .05 && target <= .2 ? sim.time : -1
      lastTarget = target
    }
    if (partialAt >= 0) {
      const idle = sim.time - partialAt
      if (!keeper.waiting || controls.inspect || controls.hidden || dialog.open || idle >= 7 ||
          (held && (held !== 'gate' || idle >= hesitation))) partialAt = -1
      else if (held || sim.gate !== target || sim.gateVelocity !== 0) partialAt = sim.time
    }
    if(keeper.home && homeAt<0) homeAt=sim.time
    // A brief dip at the end of the sky arc is reversible. Wait for the
    // water to reach the landing and the answer to appear before retiring the cue.
    if (keeper.home && (ctx.story ? ctx.story.finish > .88 : sim.moon < .05 && sim.sea > 1.345)) returning = true
  }
  function render(space?: Stop) {
    if (!chaptersShown && checkpoints.unlocked) offerChapters()
    const {hidden,muted,reduced} = controls
    if (ui.hidden !== hidden) ui.hidden = hidden
    const reply = prompts?.windowReply()
    if (hidden) return announce('')
    const {input,dragging} = ctx.canvas.dataset
    const keyboard = input==='keyboard', fine = input==='mouse'||!input&&mouse.matches
    const spoken = prompts?.render(returning,keyboard,fine) ?? ''
    const view=viewAction(ctx)
    const label=view==='follow'?'Follow the keeper (F)':view==='shore'?'View from the shore (C)':'Restore the view (C)'
    if(center.title!==label){
      center.title=label
      center.setAttribute('aria-label',label)
      center.innerHTML=glyph(view==='shore'?'shore':'center')
    }
    const partial = partialAt >= 0 && sim.time-partialAt >= hesitation && sim.gateTarget === lastTarget &&
      !dragging && !controls.inspect && !dialog.open && keeper.waiting &&
      sim.flow > .005 && sim.court > sim.sea+.08 && sim.sample(2.65,-10).depth > .20
    const wantGate = partial || (!!wait && sim.time-wait>.7 && sim.gateTarget < .05)
    const teach = !touched && ctx.canvas.dataset.dragging!=='moon'
    const lift = !departed && stalled > 0 && sim.time-stalled > 4 && sim.time-stalled < 9
    const end = keeper.home && !returning && sim.moon >= .045 && !prompts?.atWindow()
    const showHint = (teach || lift || end) && dragging!=='moon' && !wantGate && !controls.inspect
    announce(wantGate ? partial ? 'Press G to lift the sluice further.' : 'Press G to lift the sluice.' :
      showHint ? end ? 'Press Home to return the moon.' : 'Press End to raise the moon.' : spoken, dialog.open, space, reply)
    if (hint.hidden === showHint) hint.hidden = !showHint
    if (gate.hidden === wantGate) gate.hidden = !wantGate
    const gateText = partial ? 'Lift further' : 'Lift the sluice'
    if (gate.textContent !== gateText) {
      gate.textContent = gateText
      gate.setAttribute('aria-label',gateText)
    }
    if(wantGate && !dragging && (keyboard || fine&&sim.time-wait>3.2)) {
      if(!gate.dataset.key)gate.dataset.key='G'
    } else if(gate.dataset.key) delete gate.dataset.key
    const key=showHint && keyboard ? end?'↓':'↑':''
    if(key && hint.dataset.key!==key)hint.dataset.key=key
    else if(!key && hint.dataset.key)delete hint.dataset.key
    let radius = 0
    if (showHint || wantGate) {
      vec.copy(wantGate ? ctx.gatePosition : ctx.moonPosition).applyMatrix4(camera.matrixWorldInverse)
      radius = -(wantGate ? .75 : ctx.moonRadius) * camera.projectionMatrix.elements[5] * innerHeight / (2*vec.z)
      vec.applyMatrix4(camera.projectionMatrix)
      if (showHint && (Math.abs(vec.x)>1 || Math.abs(vec.y)>1 || vec.z>1)) hint.hidden = true
    }
    // C or a reset after an orbit can pin the camera before the first tide.
    const centered = !touched && view!=='follow' && !adjustedView(controls)
    // A tap on the star is still a press on the sky. Leave the invitation
    // in place until the view actually turns or the player takes the moon.
    const opening = centered && !end && !dialog.open && !hint.hidden && (!dragging || dragging==='orbit')
    const waiting = end && !dragging && !hint.hidden && homeAt>=0 && sim.time-homeAt>1.8
    const starY = arc(dragging==='moon',waiting,opening)
    if (showHint || wantGate) {
      const w = innerWidth, h = innerHeight
      let x = (1+vec.x)*w/2
      let y = (1-vec.y)*h/2
      // Reserve the strip between moon and roofs on tall screens, and keep
      // the keeper and outlet visible on either side of the gate.
      if (wantGate) {
        const right = x + radius + 194 < w
        const gaugeAbove = controls.inspect && w <= 540
        const below = !gaugeAbove && y + radius + 180 < h
        const side = right ? 'right' : below ? 'below' : 'above'
        if (gate.dataset.side !== side) gate.dataset.side = side
        if (right) x += radius + 121
        else {
          y += (below ? 1 : -1) * (radius + 56)
          if (!below && ctx.story && w > h) x += 65
        }
      } else {
        const above = w < h && y > radius + 74
        y += above ? -radius - 34 : radius + (end ? 24 : 33)
        // On a phone the rising star can meet the last word or its ↑ key.
        if (above && starY !== undefined) y = Math.min(y,starY - 32)
      }
      // At 2.1vh the full label grows to ~6em. Allow half its width,
      // half the padding, borders and G key (34px), and an 8px gap.
      const rim = wantGate && !partial && gate.dataset.key
        ? MathUtils.clamp(Math.ceil(3 * .021 * h + 42),96,108) : 96
      x = Math.min(w-rim, Math.max(rim,x))
      y = Math.min(h-105, Math.max(starY === undefined ? 48 : 34,y))
      if (wantGate) {
        const stem = Math.round((1+vec.x)*w/2 - x)+'px'
        if (gate.style.getPropertyValue('--pin') !== stem) gate.style.setProperty('--pin', stem)
        const pos = 'translate3d('+Math.round(x)+'px, '+Math.round(y)+'px, 0px) translate(-50%, -50%)'
        if (gate.style.transform !== pos) gate.style.transform = pos
      } else {
        const cx = Math.round(x)+'px', cy = Math.round(y)+'px'
        if (hint.style.getPropertyValue('--hint-x') !== cx) hint.style.setProperty('--hint-x', cx)
        if (hint.style.getPropertyValue('--hint-y') !== cy) hint.style.setProperty('--hint-y', cy)
        const text = end ? 'Return the moon.' : lift ? 'Raise the moon.' : 'Drag the moon.'
        if (hint.textContent !== text) hint.textContent = text
      }
    }
    if (center.hidden !== centered) center.hidden = centered
    if (replay.hidden === touched) replay.hidden = !touched
    if (motion.getAttribute('aria-pressed') !== String(reduced)) motion.setAttribute('aria-pressed', String(reduced))
    if (sound.getAttribute('aria-pressed') !== String(muted)) {
      sound.setAttribute('aria-pressed',String(muted))
      sound.innerHTML = glyph(muted?'silent':'mute')
    }
    if (inspect.getAttribute('aria-pressed') !== String(controls.inspect)) inspect.setAttribute('aria-pressed',String(controls.inspect))
    if (display.hidden === controls.inspect) {
      // The road slider consumes arrows and Home/End. Give them back
      // before hiding the gauge, leaving any toolbar focus in place.
      if (!controls.inspect && display.contains(document.activeElement)) {
        if (keyboard) ctx.canvas.dataset.tabFocus = '1'
        ctx.canvas.focus({preventScroll:true})
      }
      display.hidden = !controls.inspect
      if (display.hidden) profile.reset()
    }
    if (!controls.inspect) return
    currents()
    const {name, wetness: wet} = profile.measure()
    if (stone.textContent !== name) stone.textContent = name
    const values = [format(sim.sea,true)+' m',format(sim.court,true)+' m',pct(sim.gate),pct(wet)+' wet']
    const heights = [(sim.sea+1)/2.5,(sim.court+1)/2.5,sim.gate,wet]
    for (let i = 0; i < 4; i++) {
      const width = pct(Math.max(0,Math.min(1,heights[i])))
      if (labels[i].textContent !== values[i]) labels[i].textContent = values[i]
      if (fills[i].style.width !== width) fills[i].style.width = width
    }
    // Compact gauges can break between direction and rate.
    const dir = sim.flow > .005 ? 'Pool\u00a0→\u00a0Harbor' : sim.flow < -.005 ? 'Harbor\u00a0→\u00a0Pool' : 'At rest'
    const text = dir+'   '+format(Math.abs(sim.flow))+'\u00a0m³/s'
    if (rate.textContent !== text) rate.textContent = text
  }
  return {update, render, toggleHelp, isHelpOpen:()=>dialog.open, cancelProfile:profile.cancelPointer,
    offeringGate:()=>!ui.hidden&&!gate.hidden, stationTried:prompts?.stationTried, reset,
    dispose(){
      ctx.canvas.removeAttribute('aria-describedby')
      ui.remove()
      status.remove()
    }}
}
