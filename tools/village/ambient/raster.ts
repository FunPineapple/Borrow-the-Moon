/** Orthographic visibility from a sky sample. All coordinates are in metres
 * until the first two rows of the affine transform map them to texel centres.
 * The larger the depth, the closer the surface is to the sky. */
export function rasterize(
  vertices: Float32Array, indices: Uint32Array, sun: [number, number, number], size: number,
): { depth: Float32Array, basis: Float64Array } {
  if (!Number.isInteger(size) || size < 6) throw new RangeError('Expected at least 6 texels')
  if (vertices.length % 3 || indices.length % 3) throw new RangeError('Expected xyz and triangle triples')
  const length = Math.hypot(...sun)
  if (!Number.isFinite(length) || length === 0) throw new RangeError('Invalid sky direction')
  const dx = sun[0] / length, dy = sun[1] / length, dz = sun[2] / length
  const horizontal = Math.hypot(dx, dz)
  const ux = horizontal ? dz / horizontal : 1, uz = horizontal ? -dx / horizontal : 0
  const vx = dy * uz, vy = horizontal, vz = -dy * ux
  const basis = new Float64Array([ux, 0, uz, 0, vx, vy, vz, 0, dx, dy, dz, 0])
  const depth = new Float32Array(size * size).fill(-Infinity)
  if (!vertices.length && !indices.length) return { depth, basis }

  // Keep subpixel coordinates in double precision through rasterization so
  // duplicated vertices on a shared edge resolve to the same texel.
  const p = new Float64Array(vertices.length)
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i], y = vertices[i + 1], z = vertices[i + 2]
    const u = x * ux + z * uz, v = x * vx + y * vy + z * vz
    minU = Math.min(minU, u)
    maxU = Math.max(maxU, u)
    minV = Math.min(minV, v)
    maxV = Math.max(maxV, v)
    p[i] = u
    p[i + 1] = v
    p[i + 2] = x * dx + y * dy + z * dz
  }
  if (!Number.isFinite(minU + maxU + minV + maxV)) throw new RangeError('Invalid scene bounds')
  // Tight independent scales, with exactly two unused samples at each end.
  const su = maxU > minU ? (size - 5) / (maxU - minU) : 1
  const sv = maxV > minV ? (size - 5) / (maxV - minV) : 1
  const mid = (size - 1) * .5
  const tu = mid - (minU + maxU) * su * .5, tv = mid - (minV + maxV) * sv * .5
  basis[0] *= su
  basis[2] *= su
  basis[3] = tu
  basis[4] *= sv
  basis[5] *= sv
  basis[6] *= sv
  basis[7] = tv
  for (let i = 0; i < p.length; i += 3) {
    p[i] = p[i] * su + tu
    p[i + 1] = p[i + 1] * sv + tv
  }

  // Sort by y, then walk the long edge and the active short edge. The depth
  // slope is constant across every scanline. Both windings write the maximum
  // and inclusive endpoints seal joins between adjacent masonry faces.
  const epsilon = 1e-8
  for (let i = 0; i < indices.length; i += 3) {
    let a = 3 * indices[i], b = 3 * indices[i + 1], c = 3 * indices[i + 2]
    if (Math.max(a, b, c) >= p.length) throw new RangeError('Invalid triangle index')
    if (p[a + 1] > p[b + 1]) { const t = a; a = b; b = t }
    if (p[b + 1] > p[c + 1]) { const t = b; b = c; c = t }
    if (p[a + 1] > p[b + 1]) { const t = a; a = b; b = t }
    const y0 = p[a + 1], y1 = p[b + 1], y2 = p[c + 1]
    const begin = Math.ceil(y0 - epsilon), end = Math.floor(y2 + epsilon)
    if (begin > end || y0 === y2) continue
    const x0 = p[a], x1 = p[b], x2 = p[c]
    const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)
    if (Math.abs(area) < 1e-10) continue
    const z0 = p[a + 2], dz2 = p[c + 2] - z0
    const slope = ((p[b + 2] - z0) * (y2 - y0) - dz2 * (y1 - y0)) / area
    // An almost edge-on triangle can change metres in a tiny fraction of
    // a texel. Bound extrapolation at a shared edge to ten micrometres.
    const tolerance = Math.min(epsilon, 1e-5 / Math.abs(slope))
    const long = 1 / (y2 - y0)
    const early = y1 > y0 ? (x1 - x0) / (y1 - y0) : 0
    const late = y2 > y1 ? (x2 - x1) / (y2 - y1) : 0
    for (let y = begin; y <= end; y++) {
      const row = Math.max(y0, Math.min(y, y2))
      const frac = (row - y0) * long
      const x = x0 + (x2 - x0) * frac
      const edge = row <= y1 && y0 < y1 ? x0 + (row - y0) * early : x1 + (row - y1) * late
      const left = Math.ceil(Math.min(x, edge) - tolerance)
      const right = Math.floor(Math.max(x, edge) + tolerance)
      let z = z0 + dz2 * frac + (left - x) * slope
      const stop = y * size + right
      for (let k = y * size + left; k <= stop; k++, z += slope) {
        if (z > depth[k]) depth[k] = z
      }
    }
  }
  return { depth, basis }
}
