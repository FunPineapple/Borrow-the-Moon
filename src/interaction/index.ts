import type { Context, System } from '../api'
import { gestures, nudge } from './gestures'
import { lunarKeys } from './lunarKeys'
import { viewAction } from './view'
import { handwheels } from '../street/gatePose'
import { createHud } from './guide'
import { stationInput } from './tasks'
import { checkpoints } from '../story/checkpoints'
import { answerKnock, knockNearby } from './knock'
import { callPip } from './whistle'

const actionKeys = new Map([
  ['Home','lower'], ['End','raise'], ['g','gate'], ['r','reset'],
  ['m','mute'], ['i','inspect'], ['h','hide'], ['c','center'],
  ['f','follow'], ['p','whistle'], ['k','knock'],
  ['?','help'], ['/', 'help'],
])
const keyName = (e: KeyboardEvent) => e.key.length === 1 ? e.key.toLowerCase() : e.key

export default function interaction(ctx: Context): System {
  const {canvas, sim, controls} = ctx
  const listeners = new AbortController()
  const {signal} = listeners
  const held = new Map<string, {key: string, delay: number}>()
  const moon = lunarKeys(ctx)
  const stopGesture = gestures(ctx, signal, act)
  const hud = createHud(ctx, act, stopGesture.keyHeld)
  const stations = ctx.story ? stationInput(ctx,signal,hud.isHelpOpen,stopGesture.adopt,stopGesture.takeOrbit,hud.stationTried) : null
  function cancel() {
    stations?.cancel()
    stopGesture()
    hud.cancelProfile()
    held.clear()
  }
  function act(name: string, code?: string) {
    if (name === 'hide' || name === 'inspect') stopGesture.releasePet()
    if (name.startsWith('chapter-')) {
      const chapter=name.substring(8)
      if (ctx.story && checkpoints.allowed(chapter)) {
        cancel()
        if(hud.isHelpOpen())hud.toggleHelp()
        ctx.restartAt?.(chapter)
        canvas.focus({preventScroll:true})
      }
      return
    }
    switch (name) {
      case 'knock':
        if (!stopGesture.keyHeld()) knockNearby(ctx)
        break
      case 'whistle':
        if (code === undefined) callPip(ctx)
        else stopGesture.pressP(code)
        break
      case 'lower': case 'raise':
        moon.aim(name === 'lower' ? 0 : 1)
        stopGesture.rebaseMoon()
        break
      case 'gate':
        if (!handwheels.get(ctx)?.held) {
          sim.gateByHand = false
          sim.gateTarget = sim.gateTarget >= .5 ? 0 : 1
        }
        break
      case 'reset':
        if(hud.isHelpOpen())hud.toggleHelp()
        ctx.reset()
        canvas.focus({preventScroll:true})
        break
      case 'follow': case 'center': {
        const follow = name==='follow' ? !!ctx.story : viewAction(ctx)==='follow'
        cancel()
        controls.yaw = controls.pitch = 0
        controls.zoom = 1
        canvas.dispatchEvent(new Event(follow ? 'follow-view' : 'center-view'))
        break
      }
      case 'mute': controls.muted = !controls.muted; break
      case 'motion':
        controls.reduced = !controls.reduced
        if (controls.reduced) moon.finish()
        break
      case 'hide':
        if (hud.isHelpOpen()) hud.toggleHelp()
        controls.hidden = !controls.hidden
        if (controls.hidden) {
          hud.cancelProfile()
          canvas.focus({preventScroll: true})
        }
        break
      case 'inspect':
        controls.inspect = !controls.inspect
        controls.hidden = false
        break
      case 'help':
        cancel()
        controls.hidden = false
        hud.toggleHelp()
        break
    }
    hud.render(stations?.space)
  }

  window.addEventListener('keydown', e => {
    // Window shortcuts see events from the recovery button too. Leave its native keys alone.
    if (canvas.inert || e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
    canvas.dataset.input = 'keyboard'
    if (e.key === 'Tab' && !controls.hidden) canvas.dataset.tabFocus = '1'
    else delete canvas.dataset.tabFocus
    if ((e.target as Element)?.closest?.('input,textarea,select,[contenteditable="true"]')) return
    const key = keyName(e)
    if (key === 'Escape') {
      e.preventDefault()
      // A held Escape dismisses one layer, even when focus moves below it.
      if (e.repeat) return
      cancel()
      if (hud.isHelpOpen()) act('help')
      else if (controls.hidden) act('hide')
      else if (controls.inspect) act('inspect')
      return
    }
    const action = actionKeys.get(key)
    if (hud.isHelpOpen() && action !== 'help') return
    if ((key === 'Enter' || key === ' ') && hud.offeringGate() && !canvas.dataset.dragging &&
        (e.target === canvas || e.target === document.body)) {
      e.preventDefault()
      if (!e.repeat) act('gate')
    } else if (action) {
      e.preventDefault()
      if (!e.repeat) act(action, e.code)
    } else if (held.has(e.code) || (!e.repeat && !canvas.dataset.dragging && nudge(ctx, key, .10))) {
      e.preventDefault()
      // Keep quick key presses at exactly one increment, independent of how
      // many frames happen between keydown and keyup.
      if (!e.repeat) held.set(e.code, {key, delay: .17})
    }
  }, {signal})
  window.addEventListener('keyup', e => {
    held.delete(e.code)
    stopGesture.releaseP(e.code)
  }, {signal})
  window.addEventListener('pointerdown', e => {
    stopGesture.releaseP()
    delete canvas.dataset.tabFocus
    canvas.dataset.input = e.pointerType
  }, {signal,capture:true})
  window.addEventListener('blur', cancel, {signal})
  window.addEventListener('resize', cancel, {signal})
  window.addEventListener('pagehide', cancel, {signal})
  document.addEventListener('visibilitychange', cancel, {signal})
  canvas.addEventListener('webglcontextlost', cancel, {signal})

  return {
    update(dt) {
      moon.step(dt)
      stations?.update(dt)
      if (ctx.keeper.home) {
        stopGesture.linger()
        answerKnock(ctx)
      }
      hud.update()
      if (held.size && !canvas.dataset.dragging) {
        for (const input of held.values()) {
          if (input.delay > 0) input.delay -= dt
          else nudge(ctx, input.key, dt * .65)
        }
      }
    },
    render() { hud.render(stations?.space) },
    reset() {
      moon.finish()
      cancel()
      hud.reset()
    },
    dispose() {
      moon.finish()
      cancel()
      listeners.abort()
      hud.dispose()
    },
  }
}
