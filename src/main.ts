import { assetsReady } from './assets'
import { deferRestore, revealHarbor } from './arrival'
import { type Object3D, PointLight, PerspectiveCamera, Scene, Vector3 } from 'three'
import { STEP, type Context, type Keeper, type Quality, type System } from './api'
import { FixedClock } from './clock'
import { useDetail, type Sampling } from './clarity'
import { createRenderer, defaultQuality, resizeRenderer } from './renderer'
import { displayPass } from './display'
import { makeFinish } from './finish'
import { depthCapture } from './occlusion/depth'
import { releaseGPU } from './releaseGPU'
import { trimMasonry } from './ranges'
import { createSim } from './sim'
import journey from './journey'
import camera from './camera'
import sky from './sky'
import { createSearchlight } from './story/searchlight'
import { advanceStory, opening, seek, type Chapter } from './story/state'
import { checkpoints } from './story/checkpoints'
import { tideSurface } from './water/surface'
import { prepareCharts } from './water/chart-request'

// Resolve the pose and evening light before constructing the coast.
const horizon = { journey, camera, sky }

const { query, bookmark } = checkpoints
const manual = query.has('manual')
const profile = query.has('profile')
const cpu: Record<string, number> = {}

// Only profile CPU submission on request, without blocking GPU readbacks.
function timed<A extends unknown[], R>(name: string, fn: (...args: A) => R) {
  if (!profile) return fn
  return (...args: A) => {
    const start = performance.now()
    const result = fn(...args)
    cpu[name] = (cpu[name] ?? 0) + performance.now() - start
    return result
  }
}

const canvas = document.querySelector<HTMLCanvasElement>('#world')!
const ui = document.getElementById('ui')!
const recovery = document.getElementById('recovery')!
const retry = recovery.querySelector('button')!
retry.onclick = () => location.reload()
// Focus can move here while a player is still holding a game key.
retry.addEventListener('keydown', event => {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
})
function suggestRecovery(message: string) {
  // A modal Help dialog sits above the page and would make Reload inert.
  ui.querySelector<HTMLDialogElement>('dialog[open]')?.close()
  ui.inert = canvas.inert = true
  recovery.querySelector('p')!.textContent = message
  recovery.hidden = false
  retry.focus()
}
function dismissRecovery() {
  recovery.hidden = true
  ui.inert = canvas.inert = deferRestore()
}
function keeperAtStart(lantern = new Vector3()): Keeper {
  return {
    x: 0, y: 1.72, z: 0, yaw: 0, speed: 0, stride: 0, raise: 0,
    waiting: false, home: false, lantern: lantern.set(0.42, 2.55, 0),
  }
}

async function start() {
  // Request the rest of the scene while the renderer and sky initialize.
  // Observe rejection immediately, including when WebGL setup itself fails.
  const coast = import('./harbor').catch((cause:unknown) => new Error('Unable to load the coast.', {cause}))
  const display = defaultQuality()
  const fixed = (['low','high','capture'] as Quality[]).find(q => q === query.get('quality'))
  const quality = fixed ?? display.quality
  const renderer = timed('setup:renderer', createRenderer)(canvas, quality)
  document.getElementById('arrival')?.classList.add('etched')
  const charts = prepareCharts()
  renderer.info.autoReset = false
  const scene = new Scene()
  const camera = new PerspectiveCamera(44, 1, 0.075, 650)
  camera.position.set(0, 4.8, 10)
  camera.rotation.x = -11 * Math.PI / 180
  const sim = timed('setup:simulation', createSim)()
  const graded = query.has('grade') || (quality !== 'low' && !query.has('raw'))
  const depth = depthCapture(renderer)
  const contact = graded && depth.stencil && !query.has('noAO')
  const finish = graded ? makeFinish(renderer,camera) : null
  const grade = finish && timed('grade', finish.render)
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const controls = {
    pitch: 0, yaw: 0, zoom: 1, muted: query.has('mute'), reduced: reducedMotion.matches,
    hidden: query.has('hidden'), inspect: query.has('inspect'),
  }
  const ctx: Context = {
    scene, renderer, camera, canvas, sim, keeper: keeperAtStart(), controls, quality,
    story: query.has('classic') ? undefined : opening(),
    moonPosition: new Vector3(-32, 17, -140), moonRadius: 11,
    gatePosition: new Vector3(5.45, 1.92, -7), reset, restartAt,
  }

  const clock = new FixedClock()
  let lost = false
  let loading = true
  let rewarm = false
  let frames = 0
  let sampling: Sampling | null = null
  let detail: ReturnType<typeof useDetail> | undefined
  let density = 1
  function size() {
    density = window.devicePixelRatio || 1
    const w = canvas.clientWidth || 1
    const h = canvas.clientHeight || 1
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    resizeRenderer(renderer, w, h, ctx.quality, sampling)
  }
  function resizeView() {
    if (lost) return
    // A GPU measurement only describes the viewport it was taken in.
    detail?.dispose()
    sampling = null
    size()
    if (fixed || manual || profile) return
    detail = useDetail(renderer.getContext() as WebGL2RenderingContext, choice => {
      sampling = choice
      size()
    }, display)
  }
  resizeView()
  // A phone can turn while the worker starts. Resize immediately and defer
  // drawing until the first complete frame.
  function onResize() {
    resizeView()
    if (frames && (manual || document.hidden)) draw()
  }
  window.addEventListener('resize', onResize)
  // Avoid a synchronous driver query while programs are in the queue.
  const earlyShore = !renderer.extensions.has('KHR_parallel_shader_compile')
  const stageLinks = earlyShore && !document.hidden
  if (earlyShore || quality !== 'low') renderer.capabilities.getMaxAnisotropy()
  // Start the sea and sky while the CPU builds the coast. Reserve one
  // point light for the keeper's lantern until the full scene is ready.
  const paint = displayPass(scene, renderer)
  const preflight = timed('compile', () => {
    const gl = renderer.getContext()
    if (gl.isContextLost()) return
    paint.prepare()
    const lamp = new PointLight()
    scene.add(lamp)
    try {
      renderer.compile(scene, camera)
      gl.flush()
    } finally { lamp.removeFromParent() }
  })
  function discardGraphics() {
    // A restoration during assembly also needs its full warmup after
    // the pending lamp and sky decoders have finished.
    if (loading) rewarm = true
    // A loss during construction also invalidates the timer extension,
    // even if adaptive sampling has yet to issue its first query.
    detail?.lost()
    sampling = null
    releaseGPU(scene, renderer)
  }
  canvas.addEventListener('webglcontextlost', discardGraphics)
  const systems: System[] = []
  let sound: System | undefined
  function install(name: string, system: System) {
    if (name==='audio') sound=system
    if (profile && system.update) system.update = timed('update:' + name, system.update.bind(system))
    if (profile && system.render) system.render = timed('render:' + name, system.render.bind(system))
    systems.push(system)
  }
  for (const [name, init] of Object.entries(horizon)) {
    install(name, timed('setup:' + name, init)(ctx))
  }
  // Let image requests start. On serial compilers give the browser
  // its first turn before queueing the long water program, so it can
  // run alongside the terrain and village builders.
  if (earlyShore) await new Promise<void>(resolve=>setTimeout(resolve,0))
  else await Promise.resolve()
  if (finish && !renderer.getContext().isContextLost()) {
    timed('compile', finish.compile)(contact && depth.available)
  }
  const waterMesh = timed('setup:sea', tideSurface)(quality === 'low')
  scene.add(waterMesh)
  preflight()

  const loaded = await coast
  if (loaded instanceof Error) {
    console.error('Unable to start the harbor.', loaded)
    suggestRecovery('Part of the harbor could not load. Check your connection and try again.')
    window.removeEventListener('resize', onResize)
    canvas.removeEventListener('webglcontextlost', discardGraphics)
    void charts?.() // Bound the lifetime of a stalled worker.
    detail?.dispose()
    for (const sys of systems) sys.dispose?.()
    waterMesh.geometry.dispose()
    waterMesh.material.dispose()
    depth.dispose()
    finish?.dispose()
    renderer.dispose()
    return
  }
  const { harbor } = loaded
  for (const [name, init] of Object.entries(harbor)) {
    if (name === 'interaction' || name === 'audio') continue
    const fields = name === 'water' ? await charts?.() : undefined
    // A context can disappear during a startup yield. Mirrors must query
    // format support on a live context before choosing their color targets.
    if (name === 'water' && renderer.getContext().isContextLost()) {
      suggestRecovery('Graphics paused. Waiting for the browser to restore the 3D view.')
      await new Promise<void>(done => {
        canvas.addEventListener('webglcontextrestored', () => done(), { once: true })
      })
      dismissRecovery()
      size()
      canvas.focus({preventScroll: true})
    }
    const system = name === 'water'
      ? timed('setup:water',harbor.water)(ctx,fields,depth.captureOpaque,waterMesh)
      : timed('setup:' + name, init)(ctx)
    install(name, system)
    if (name === 'village') trimMasonry(scene)
    // Give the browser a turn to launch the worker and deliver its messages.
    if (charts && (name === 'terrain' || name === 'street')) {
      await new Promise<void>(resolve=>setTimeout(resolve,0))
    }
    if (earlyShore && !stageLinks && name === 'street') preflight()
  }
  canvas.removeEventListener('webglcontextlost', discardGraphics)
  renderer.info.autoReset = false
  paint.prepare()

  function reset() {
    clock.reset()
    detail?.pause() // A chapter replay can span several display frames.
    finish?.reset()
    sim.reset()
    if (ctx.story) Object.assign(ctx.story, opening(ctx.story))
    const keeper = ctx.keeper
    Object.assign(keeper, keeperAtStart(keeper.lantern))
    Object.assign(controls, { pitch: 0, yaw: 0, zoom: 1 })
    for (const sys of systems) sys.reset?.()
  }

  const advance = timed('simulation', () => sim.step(STEP))
  const beam = createSearchlight(ctx)
  const submit = timed('draw', () => paint(camera))
  function tick() {
    advance()
    if (ctx.story) {
      advanceStory(ctx, STEP)
      if (ctx.keeper.home) checkpoints.observe(ctx)
    }
    for (const sys of systems) sys.update?.(STEP)
  }
  function restartAt(chapter: Chapter) {
    if (!ctx.story || !checkpoints.allowed(chapter)) return
    reset()
    if(!seek(ctx,chapter,tick)){
      console.warn('Could not restore the crossing at',chapter)
      reset()
      return
    }
    sound?.reset?.()
    clock.pause()
    // Resolve the tracking camera without playing a fast pan or advancing
    // any physics. This also restores camera-relative reflection maps.
    draw(30)
  }
  function draw(delta = 0, alpha = 1, now?: number) {
    if (lost || loading) return
    // Moving between displays can change DPR without a CSS resize.
    // Manual captures check it on the next requested draw as well.
    if ((window.devicePixelRatio || 1) !== density) resizeView()
    if (now !== undefined) detail?.before(now, !!canvas.dataset.dragging)
    renderer.info.reset()
    const priming = renderer.shadowMap.needsUpdate
    for (const sys of systems) sys.render?.(delta, alpha)
    const projecting = beam?.prepare(depth.available)
    // The first sea reflection can already have rendered this frame's shadow.
    const primed = priming && !renderer.shadowMap.needsUpdate && renderer.shadowMap.autoUpdate
    if (primed) renderer.shadowMap.autoUpdate = false
    try {
      depth.beginFrame()
      submit()
    } finally {
      if (primed) renderer.shadowMap.autoUpdate = true
    }
    const view = projecting || contact ? depth.resolve() : null
    if (projecting) beam?.illuminate(view)
    const contactDepth = contact ? view : null
    grade?.(ctx,contactDepth,contactDepth && depth.takeColor(contactDepth),alpha,(sampling?.factor ?? 1) <= 1)
    if (now !== undefined) detail?.after()
    frames++
  }
  function frame(now: number) {
    if (lost || document.hidden) return
    const dt = clock.advance(now, tick)
    draw(dt, clock.alpha, now)
  }

  function pauseClock() { clock.pause(); detail?.pause(); finish?.reset() }
  document.addEventListener('visibilitychange', pauseClock)
  window.addEventListener('pageshow', pauseClock)
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    lost = true
    discardGraphics()
    suggestRecovery('Graphics paused. Waiting for the browser to restore the 3D view.')
  })
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    dismissRecovery()
    renderer.info.autoReset = false
    pauseClock()
    size()
    // A second compile during loading can block the last image
    // callbacks until after their timeout. Wait for them first.
    if (loading) rewarm = true
    else {
      warmup()
      draw()
    }
    canvas.focus({preventScroll: true})
  })
  window.addEventListener('pagehide', event => {
    if (event.persisted) return
    renderer.setAnimationLoop(null)
    detail?.dispose()
    for (const sys of systems) sys.dispose?.()
    beam?.dispose()
    depth.dispose()
    finish?.dispose()
    renderer.dispose()
  })

  function stats() {
    const { calls, triangles, points, lines } = renderer.info.render
    return {
      time: sim.time, tick: sim.tick, frames, dropped: clock.dropped, calls, triangles, points, lines,
      cpu: profile ? {...cpu} : undefined,
      ...renderer.info.memory, programs: renderer.info.programs?.length,
      width: canvas.width, height: canvas.height, quality: ctx.quality, sampling,
    }
  }
  // Display and reflection passes share one set of surface programs.
  const warmup = timed('compile', () => {
    beam?.compile(depth.available)
    renderer.compile(scene, camera)
  })
  if (!rewarm && !stageLinks) warmup()
  await assetsReady(canvas)
  // The sky and tide can compile while the charts and lighting load.
  // On serial drivers, let the browser handle input and paint between
  // smaller groups of links. Three caches each uniform lookup for drawing.
  const programs = renderer.info.programs
  if (stageLinks && programs) {
    let first = 0
    const stage = timed('compile', (part: Object3D) => {
      if (programs.length > first) programs[first].getUniforms()
      first = programs.length
      renderer.compile(part, camera, scene)
      return programs.length > first
    })
    for (const part of scene.children) {
      if (lost || rewarm || document.hidden || renderer.getContext().isContextLost()) break
      // Three gathers lights from both arguments. Leave a part with its
      // own light for the final compile to avoid counting it twice.
      if (part.getObjectByProperty('isLight', true)) continue
      if (stage(part)) await new Promise<void>(done => setTimeout(done, 0))
    }
  }
  // A restore can precede the last map, or a loss can still be queued.
  while (lost || renderer.getContext().isContextLost()) {
    await new Promise<void>(done => {
      canvas.addEventListener('webglcontextrestored', () => done(), { once: true })
    })
  }
  if (rewarm || stageLinks) warmup()
  // The loading page has no game controls. Register input and sound in
  // the same turn as the first draw, after texture and context recovery.
  for (const name of ['interaction','audio'] as const) {
    install(name, timed('setup:' + name, harbor[name])(ctx))
  }
  loading = false
  if (bookmark) restartAt(bookmark)
  draw()
  revealHarbor(manual || controls.hidden || controls.reduced)
  performance.mark('moon-ready')
  Object.assign(window, { __moon: Object.assign(ctx, {
    ready: true, stats, render: draw,
    step(ticks = 1) {
      if (!Number.isInteger(ticks) || ticks < 0 || ticks > 60 * 600) throw RangeError('Invalid tick count')
      for (let i = 0; i < ticks; i++) tick()
      draw(ticks * STEP)
    },
  }) })
  if (!manual) {
    // The compositor can stamp a queued callback before the first shader
    // compilation completes. Exclude that time from the live tide clock.
    const readyAt = performance.now()
    renderer.setAnimationLoop(now => { if (now >= readyAt) frame(now) })
  }
}

void start().catch(error => {
  console.error('Unable to start the harbor.', error)
  suggestRecovery('The harbor needs WebGL 2. Check that graphics acceleration is enabled, or try an up-to-date browser.')
})
