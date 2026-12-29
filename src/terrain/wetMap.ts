import {
  DataTexture, LinearFilter, RGBAFormat, UnsignedByteType,
} from 'three'
import type { Sim } from '../api'
import { writeWetness } from '../sim'

const maps = new WeakMap<Sim, {
  tick: number; data: Uint8Array; map: DataTexture; crests: Float32Array; settled: Int16Array
}>()

/** One shared, centimetre-resolution exposure history for render materials.
 * The last row belongs to the trapped court. All others span the harbor. */
export function wetMap(sim: Sim, force = false): DataTexture {
  let state = maps.get(sim)
  if (!state) {
    const data = new Uint8Array(256 * 65 * 4)
    const map = new DataTexture(data, 256, 65, RGBAFormat, UnsignedByteType)
    map.name = 'Exposed stone | water history'
    map.minFilter = map.magFilter = LinearFilter
    state = { tick: -1, map, data, crests: new Float32Array(32), settled: new Int16Array(65).fill(-1) }
    maps.set(sim, state)
  }
  if (force || state.tick !== sim.tick) {
    if (force) state.settled.fill(-1)
    // Crest samples follow the tide clock even on a settled surface.
    if (writeWetness(sim, state.data, state.crests, state.settled)) state.map.needsUpdate = true
    state.tick = sim.tick
  }
  return state.map
}

export function shoreMemory(sim: Sim) {
  wetMap(sim)
  return maps.get(sim)!.crests
}

export const wetHistoryGLSL = /* glsl */ `
uniform sampler2D uWetHistory;
// x is remaining moisture, y seconds since ebb in [0,120]. Sample the
// last visit separately from the charge held in the pores of the stone.
vec2 wetTrace(vec3 p, bool court) {
  vec2 texel = vec2(clamp((p.y+1.)*100.,0.,255.), court ? 64. : clamp((p.z+55.)*1.3125,0.,63.));
  vec4 rg = texture2D(uWetHistory, (texel+.5) / vec2(256.,65.));
  return vec2(rg.r + (rg.g - 128./255.)/254., 128.*rg.b+.5*rg.a);
}
float wetHistory(vec3 p, bool court) {
  return wetTrace(p, court).x;
}
`
