import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat, Vector2, type Scene } from 'three'
import type { Context } from '../api'
import { roadY } from '../layout'
import { surveyApron } from './apronSurvey'
import { DZ, NX, NZ, Runlet, Z0 } from './runlet'

function bindings() {
  return {
    uApron: { value: null as DataTexture | null },
    uApronHeads: { value: new Vector2() },
    uApronWeight: { value: 0 },
    uApronAgeWeight: { value: 0 },
  }
}

// The paving can be compiled before the water system is assembled.
// Both materials keep these same uniform objects through restoration.
const fronts = new WeakMap<Scene, ReturnType<typeof bindings>>()
export function apron(scene: Scene) {
  let uniforms = fronts.get(scene)
  if (!uniforms) fronts.set(scene, uniforms = bindings())
  return uniforms
}

const half = DataUtils.toHalfFloat
const cells = NX * NZ

// At the low joint the raised curb has already turned most of the
// incoming chop. Keep its phase and a small residual pressure at each
// mouth. This clock advances only with the hydraulic step.
function contactHead(sea: number, x: number, time: number) {
  const phase = -13 + .88 * x + .68 * Math.sin(1.18 * x - 1.25) - 2.55 * time
  const gust = Math.sin(-9.2 - .44 * x - 1.9 * time)
  return sea + .0065 * (Math.sin(phase) + .55 * gust + .29 * Math.sin(1.77 * phase + gust))
}

export function makeApron({ scene, sim }: Context) {
  const survey = surveyApron(scene)
  const sheet = new Runlet(survey)
  const { uApron, uApronHeads, uApronWeight, uApronAgeWeight } = apron(scene)
  const heads = uApronHeads.value
  const data = new Uint16Array(4 * cells)
  const map = new DataTexture(data, NX, NZ, RGBAFormat, HalfFloatType)
  map.name = 'First crossing | surface, current and exposure'
  map.minFilter = map.magFilter = LinearFilter
  uApron.value = map

  const dry = new Float32Array(NZ)
  for (let r = 0; r < NZ; r++) dry[r] = roadY(Z0 + DZ * r) - .038
  // Remember the time of contact in seconds. A low, inactive tide can
  // then skip the entire field without stopping the stone's drying clock.
  const washed = new Float64Array(cells)
  let time = 0, stamp = 0, conflict = -Infinity, memory = 0, dirty = true
  function reset() {
    time = stamp = 0
    conflict = -Infinity
    sheet.reset(sim.sea)
    heads.setScalar(sim.sea)
    for (let i = 0; i < cells; i++) washed[i] = sheet.depth[i] >= .001 ? 0 : -120
    dirty = true
    memory = uApronAgeWeight.value = uApronWeight.value = sheet.weight
  }
  function update(dt: number) {
    if (!(dt > 0) || !Number.isFinite(dt)) return
    const sea = sim.sea
    const active = sheet.active
    time += dt
    if (sea > .80 && sea < 1.18) {
      heads.set(contactHead(sea, -.644, time), contactHead(sea, 2.213, time))
    } else heads.setScalar(sea)
    sheet.step(dt, sea, heads.x, heads.y)
    // Above the active band the upper rows still emerge at different
    // elevations. Record them before a returning tide reaches the dish.
    if (sheet.active || sea > .9) {
      for (let i = 0; i < cells; i++) {
        if (sheet.depth[i] >= .001) washed[i] = time
        // The player can withdraw the tide before the tongues meet.
        // The harbor history then records a soak the middle never got.
        else if (sea > survey.bed[i] && time - washed[i] > .25) conflict = time
      }
      if (!sheet.active) conflict = -Infinity
    }
    // Keep the local age through the longest visible puddle lifetime
    // (40 s), then blend back to the porous stone below the dry front.
    const hold = Math.max(0, Math.min(1, (58 - (time - conflict)) / 18))
    memory = sea < .9 ? Math.max(sheet.weight, hold * hold * (3 - 2 * hold)) : sheet.weight
    // Only the age changes after runoff. Stamp its slower updates on
    // fixed steps so a chapter seek and a continuous take agree.
    if (sheet.active || active || (memory > 0 && time - stamp >= .125)) {
      dirty = true
      stamp = time
    }
  }
  function render(_alpha: number) {
    // Match the latest hydraulic levels used by both granite and water.
    // Seeking, extra mirror draws and paused draws cannot advance the front.
    uApronWeight.value = sheet.weight
    uApronAgeWeight.value = memory
    if (!dirty) return
    dirty = false
    for (let r = 0, i = 0; r < NZ; r++) {
      for (let c = 0; c < NX; c++, i++) {
        const d = sheet.depth[i]
        const t = Math.min(1, Math.max(0, d / .004))
        const h = dry[r] + (survey.bed[i] + d - dry[r]) * t * t * (3 - 2 * t)
        // A datum close to the gutter keeps submillimeter films in FP16.
        data[4*i] = half(h - 1)
        data[4*i + 1] = d > 0 ? half(sheet.vx[i]) : 0
        data[4*i + 2] = d > 0 ? half(sheet.vz[i]) : 0
        // Interpolate a faster response at the front. A fully dry
        // neighbor must not give a freshly wetted point a minute of age.
        const age = Math.min(120, Math.max(0, stamp - washed[i]))
        data[4*i + 3] = half(6 / (6 + age))
      }
    }
    map.needsUpdate = true
  }
  function dispose() {
    if (uApron.value === map) {
      uApron.value = null
      uApronAgeWeight.value = uApronWeight.value = 0
    }
    map.dispose()
  }
  reset()
  return { update, render, reset, dispose }
}
