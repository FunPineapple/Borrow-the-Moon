import type { Context, System } from '../api'
import { createCoast, listener } from './coast'
import { createFoley } from './foley'
import { createRescue } from './rescue'
import { createCall } from './call'
import { tidePull } from './tidePull'
import { requestFoley } from './layers'

/** Interactive play and the frame-accurate offline recorder share this mix. */
export function harbor(ctx: Context, ac: BaseAudioContext, baseline = -100, initialMoon = ctx.sim.moon) {
  // All noise is generated after the first gesture, separate from gameplay
  // randomness. The tide pull has a second, independent noise field.
  let state = 0x48617262
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const noise = ac.createBuffer(1, 3 * ac.sampleRate, ac.sampleRate)
  const samples = noise.getChannelData(0)
  // Keep the low 32 bits of random() in a local word. Convert to unsigned
  // for each sample and return the final seed to the shared sequence.
  let word = state
  for (let i = 0; i < samples.length; i++) {
    word = (Math.imul(word, 1664525) + 1013904223) | 0
    samples[i] = (word >>> 0) / 2147483648 - 1
  }
  state = word >>> 0

  const bus = ac.createGain(), master = ac.createGain()
  const hp = ac.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 47
  hp.Q.value = -.5
  master.gain.value = 0
  bus.connect(hp).connect(master).connect(ac.destination)

  // Two quiet, unequal returns from the stone threshold and harbor wall.
  // Leave the broad outdoor swell diffuse, reflecting only the local foley.
  const close = ac.createGain()
  close.connect(bus)
  for (const side of [-1, 1]) {
    const delay = ac.createDelay(.12), tone = ac.createBiquadFilter()
    const gain = ac.createGain(), pan = ac.createStereoPanner()
    delay.delayTime.value = side < 0 ? .031 : .077
    gain.gain.value = side < 0 ? .19 : .108
    tone.type = 'lowpass'
    tone.frequency.value = side < 0 ? 2300 : 1220
    pan.pan.value = side * .68
    close.connect(delay).connect(tone).connect(gain).connect(pan).connect(bus)
  }
  const spatial = listener(ctx)
  const surf = ac.createGain()
  surf.connect(bus)
  const coast = createCoast(ctx, ac, surf, noise, spatial, random)
  const foley = createFoley(ctx, ac, close, noise, spatial, random)
  const rescue = createRescue(ctx, ac, close, noise, spatial, random)
  const call = createCall(ctx, ac, close, noise, spatial, random, baseline)
  const tide = tidePull(ac, bus, surf)
  function quiet() { tide.reset(ac.currentTime, ctx.sim.moon, ctx.sim.sea) }
  function resync(moon = ctx.sim.moon) {
    tide.reset(ac.currentTime, moon, ctx.sim.sea)
    coast.interrupt()
    foley.reset()
    rescue.reset()
  }
  tide.reset(ac.currentTime, initialMoon, ctx.sim.sea)
  let audible: boolean | undefined
  function pull() {
    tide.update(ac.currentTime, ctx.sim.moon, ctx.sim.sea)
  }
  return {
    pull,
    render(delta: number, wakeFrom?: number) {
      const on = !ctx.controls.muted
      if (wakeFrom !== undefined) tide.reset(ac.currentTime, wakeFrom, ctx.sim.sea)
      if (on !== audible) {
        // A muted pointer can still travel between the last draw and M.
        if (audible === false && wakeFrom === undefined) quiet()
        if (!on) coast.interrupt()
        master.gain.setTargetAtTime(on ? .92 : 0, ac.currentTime, on ? .084 : .012)
        audible = on
      }
      if (on) {
        coast.update()
        pull()
      } else quiet()
      const dt = Math.min(delta, .15)
      foley.update(dt)
      rescue.update(dt)
      call?.update()
    },
    interrupt() { call?.interrupt(); foley.interrupt(); rescue.interrupt(); coast.interrupt(); quiet() },
    resync,
    reset() {
      call?.reset()
      resync()
      coast.reset()
    },
    dispose() {
      tide.dispose()
      call?.dispose()
      foley.dispose()
      rescue.dispose()
      coast.dispose()
      surf.disconnect()
      master.disconnect()
    },
  }
}

export default function sound(ctx: Context): System {
  let ac: AudioContext | undefined
  let mix: ReturnType<typeof harbor> | undefined
  let baseline = ctx.story?.callAt
  // The first Home or End event can move the disc before the audio
  // context exists. Measure the gesture from the last displayed moon.
  const visibleMoon = () => ctx.controls.muted ? undefined : ctx.sim.moon
  let baselineMoon = visibleMoon()
  let graphicsPaused = false
  const events = new AbortController()
  const {signal} = events
  requestFoley(signal)
  let pausedAt: number | undefined
  // A touch may move the whole disc while the device waits for release.
  // Retain one recent displacement, never a queue on a frozen audio clock.
  let hand: number | undefined
  let pending: {low: number, high: number, at: number} | undefined
  function forgetPull() {
    pending = undefined
    baselineMoon = visibleMoon()
  }
  function cancelPull() {
    hand = undefined
    forgetPull()
  }
  function rememberPull() {
    const moon = visibleMoon(), at = ctx.sim.time
    if (moon === undefined || baselineMoon === undefined || pending && at - pending.at > .42) pending = undefined
    if (moon !== undefined && baselineMoon !== undefined && moon !== baselineMoon) {
      pending ??= {low: baselineMoon, high: baselineMoon, at}
      pending.low = Math.min(pending.low, moon)
      pending.high = Math.max(pending.high, moon)
      pending.at = at
    }
    // A finger resting against the end of the track is still in contact.
    if (pending && hand !== undefined) pending.at = at
    baselineMoon = moon
  }
  function wakeMoon() {
    const moon = ctx.sim.moon
    if (!pending) return moon
    // A round trip ends where it began. Sound just one leg on unlock.
    return moon - pending.low >= pending.high - moon ? pending.low : pending.high
  }
  function play(delta: number, gesture = false) {
    if (!ac || !mix) return
    const running = ac.state === 'running'
    if (!running || pausedAt !== undefined) rememberPull()
    // A fresh input can wake a stalled device. Rebase before the next
    // tick so its own strike, moon pull or whistle still comes through.
    if ((running || gesture) && pausedAt !== undefined && ctx.sim.time - pausedAt > .21) {
      mix.resync()
      pausedAt = ctx.sim.time
    }
    // A device interruption can leave the world running. Scheduling on
    // a frozen audio clock would play every missed stroke at once.
    if (!running) {
      pausedAt ??= ctx.sim.time
      return
    }
    const wakeFrom = pausedAt === undefined ? undefined : wakeMoon()
    pausedAt = undefined
    forgetPull()
    mix.render(delta, wakeFrom)
  }
  function resume() {
    if (!document.hidden && !graphicsPaused && ac && ac.state !== 'running') {
      // A later gesture may still be necessary after an OS interruption.
      void ac.resume().catch(() => {})
    }
  }
  // Input precedes sound on the canvas. Read the clamped result, including
  // the final position delivered by pointerup, before another move can
  // reverse it between paints. Never advance footsteps from a pointer.
  function drag(event: PointerEvent) {
    if (!ac || !mix || graphicsPaused || document.hidden) return
    if (event.type === 'pointerdown') {
      if (ctx.canvas.dataset.dragging === 'moon') hand ??= event.pointerId
      return
    }
    if (hand !== event.pointerId) return
    if (event.type === 'pointercancel' || event.type === 'lostpointercapture') return cancelPull()
    if (event.type === 'pointerup') {
      hand = undefined
      if (ac.state !== 'running') resume()
    }
    if (baselineMoon === visibleMoon()) return
    if (ac.state !== 'running' || pausedAt !== undefined) {
      pausedAt ??= ctx.sim.time
      rememberPull()
    } else {
      baselineMoon = visibleMoon()
      if (baselineMoon !== undefined) mix.pull()
    }
  }
  function unlock(event: Event) {
    if (document.hidden || graphicsPaused || !window.AudioContext) return
    if (!ac) {
      if (ctx.controls.muted) {
        baseline = ctx.story?.callAt
        baselineMoon = undefined
        return
      }
      // Let keyboard players reach Mute silently. A native button click
      // follows Enter, Space, a pen tip or a tap (including touchend).
      const key = event.type === 'keydown' ? (event as KeyboardEvent).key : ''
      if (key === 'Tab' || key === 'Shift') return
      if ((event.type === 'pointerdown' || event.type === 'touchend' || key === 'Enter' || key === ' ') &&
          event.isTrusted && !event.defaultPrevented && typeof Element !== 'undefined' &&
          event.target instanceof Element && event.target.closest('#ui .guide nav button[data-do=mute]')) {
        if (event.type !== 'pointerdown') return
        const p = event as PointerEvent
        if ((p.pointerType === 'mouse' || p.pointerType === 'touch' || p.pointerType === 'pen') &&
            p.isPrimary && p.button === 0 && p.buttons === 1 &&
            !p.altKey && !p.ctrlKey && !p.metaKey && !p.shiftKey) return
      }
      try {
        ac = new AudioContext({ latencyHint: 'interactive' })
        mix = harbor(ctx, ac, baseline, baselineMoon)
        // No visible baseline means the last gesture or draw was muted.
        // Drop its pending knock just as an already running mixer does.
        if (baselineMoon === undefined) mix.interrupt()
        // OS interruptions can stop the audio clock without hiding the tab.
        ac.addEventListener('statechange', () => {
          if (ac?.state !== 'running') {
            mix?.interrupt()
            if (pausedAt === undefined) forgetPull()
          } else if (pausedAt !== undefined && !document.hidden && !graphicsPaused) play(0)
        }, {signal})
      } catch {
        // An unavailable device must never break the playable scene.
        void ac?.close().catch(() => {})
        ac = undefined
        return
      }
    }
    resume()
    play(0, true)
  }
  function suspend() {
    baseline = ctx.story?.callAt
    cancelPull()
    mix?.interrupt()
    void ac?.suspend().catch(() => {})
  }
  // Station grabs stop pointerdown at the canvas, even on the first pull
  // after a direct chapter link. Capture it before then. Keys and clicks
  // follow the mute controls. Some browsers wait for touchend to unlock.
  for (const event of ['pointerdown', 'touchend', 'keydown', 'click']) {
    window.addEventListener(event, unlock, {signal, passive: true, capture: event === 'pointerdown'})
  }
  for (const event of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    ctx.canvas.addEventListener(event, drag, {signal, passive: true})
  }
  window.addEventListener('blur', cancelPull, {signal})
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : resume(), {signal})
  document.addEventListener('freeze', suspend, {signal})
  document.addEventListener('resume', resume, {signal})
  window.addEventListener('pagehide', suspend, {signal})
  window.addEventListener('pageshow', resume, {signal})
  ctx.canvas.addEventListener('webglcontextlost', () => { graphicsPaused = true; suspend() }, {signal})
  ctx.canvas.addEventListener('webglcontextrestored', () => { graphicsPaused = false; resume() }, {signal})
  return {
    render(delta) {
      if (!mix) baselineMoon = visibleMoon()
      if (!mix && ctx.controls.muted) baseline = ctx.story?.callAt
      play(delta)
    },
    reset() {
      pausedAt = undefined
      baseline = ctx.story?.callAt
      cancelPull()
      mix?.reset()
    },
    dispose() {
      events.abort()
      mix?.dispose()
      void ac?.close().catch(() => {})
      mix = ac = undefined
    },
  }
}
