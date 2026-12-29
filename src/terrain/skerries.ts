import {
  BufferAttribute, BufferGeometry, Float32BufferAttribute, Mesh, Uint16BufferAttribute, type DataTexture,
} from 'three'
import type { Sim } from '../api'
import { outlyingBeds } from './outlyingBeds'
import { skerrySlate } from './skerrySlate'

/**
 * Bearing follows the strike of the beds. Positive cross-sections face
 * the bay. Keep the folded western heads to one side of the moon path.
 */
const banks: [number, number, number, number, number, number, number[], number][] = [
  // centre x/z, bearing, half-length, half-width, height, crest profile, ribs
  [-127,-222, .34, 39, 11, 6.5, [
    0,.17,.43,.28,.49,.50,.86,.78,.99,.89,
    .76,.91,.62,.57,.28,.44,.46,.26,.17,0,
  ], 5],
  [-91,-191, -.07, 16, 6, 4.95, [
    0,.12,.36,.45,.73,.76,.89,.84,.97,.81,
    .68,.59,.62,.33,.37,.49,.31,.18,0,
  ], 7],
  [-37.55,-115, .30, 4.85, 2.35, 1.72, [
    0,.09,.22,.19,.48,.65,.68,.78,.65,.54,.47,.76,.97,.91,.72,.26,.14,0,
  ], 6],
  // East of the beacon. A dark cliff interrupts the long ridge. On the
  // nearer shelf, water still cuts the smaller spur off at the lowest ebb.
  [120,-151, .63, 27, 9, 5.3, [0,.12,.37,.31,.42,.56,.72,.94,.86,.34,.12,0], 6],
  [198,-100, .93, 45, 12, 8.4, [
    0,.09,.18,.32,.46,.41,.28,.24,.39,.52,.73,.81,
    .96,.91,.74,.61,.68,.51,.32,.18,.09,.21,.11,0,
  ], 7],
  [134,-52, 1.63, 12, 6, 3.5, [
    0,.04,.19,.12,.37,.53,.59,.88,.93,.80,.87,.56,
    .42,.39,.17,.08,-.25,.03,.41,.38,.22,.17,0,
  ], 8],
  [209,30, 1.48, 40, 9, 5.6, [0,.13,.19,.47,.43,.48,.92,.97,.86,.42,.38,.11,0], 6],
  [120,22, 1.91, 9, 4, 2.7, [0,.21,.66,.86,.92,.75,.42,.31,.15,0], 7],
  // Low shelves off the shoulder behind the quayhouse.
  [58,253, 3.05, 54, 12, 6.1, [0,.24,.51,.45,.23,.32,.75,.78,.94,.74,.34,.38,.23,0], 5],
  [-5,169, 2.73, 13, 5, 2.9, [0,.13,.23,.48,.51,.82,.98,.91,.44,.21,0], 6],
  [-119,149, 3.74, 44, 11, 8.5, [0,.26,.46,.32,.44,.77,.95,.97,.8,.79,.65,.22,.16,0], 6],
  [-130,91, 4.38, 19, 6, 4.7, [0,.14,.32,.41,.53,.51,.95,.86,.43,.23,0], 8],
  // The west side opens up at the skiff and again approaching the bell.
  [-168,34, 4.62, 33, 9, 6.3, [0,.29,.21,.46,.57,.52,.79,.92,.74,.34,.21,.29,0], 6],
  [-102,-8, 4.48, 9, 4, 2.7, [0,.11,.54,.86,.96,.68,.72,.27,.13,0], 6],
  [-219,-119, 5.61, 42, 9, 6.5, [0,.12,.55,.72,.86,.95,.73,.74,.57,.25,.31,.14,0], 5],
  [-143,-87, 5.37, 20, 6, 4.2, [
    0,.19,.21,.37,.28,.34,.28,.52,.68,.93,.71,.97,.58,.47,.21,.12,0,
  ], 7],
  [-93,-66, 5.23, 5, 2.4, 1.25, [0,.17,.51,.89,.69,.42,.47,0], 4],
]

export function skerries(sim?: Sim, grit?: DataTexture) {
  const {points, tones, faces, pivot} = outlyingBeds(banks)
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(points, 3))
  geo.setAttribute('slateTone', new Uint16BufferAttribute(tones, 1, true))
  // Start across the gap behind the quayhouse so the visible faces occupy
  // one contiguous draw range, including on the approach to the bell.
  const indices = new Uint16Array(faces.length)
  for (let i=0; i<faces.length; ++i) indices[i] = faces[(i+pivot)%faces.length]
  geo.setIndex(new BufferAttribute(indices, 1))
  geo.computeVertexNormals()
  // Keep world positions at full precision for the tidal intersections.
  // As on the backshore, only the smoothed normal needs packing.
  const smooth = geo.getAttribute('normal').array
  const normal = new Int8Array(smooth.length)
  for (let i=0; i<smooth.length; ++i) normal[i] = Math.round(127*smooth[i])
  geo.setAttribute('normal', new BufferAttribute(normal, 3, true))
  const islands = new Mesh(geo, skerrySlate(sim, grit))
  islands.name = 'The outer skerries'
  // The last opaque pass lays the shore over the sky (9000), before
  // any transparent mist or the water's capture of the horizon.
  islands.renderOrder = 9010
  return islands
}
