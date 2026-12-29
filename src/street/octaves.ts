// The paving and gate use different seeds and spectra on the same 256²
// grid. Compute the interpolation weights once per axis at each scale.
// Keep the blend in doubles and round once per octave in the output field.
export function addOctaves(field: Float32Array, noise: Float32Array, amplitude: (side: number) => number) {
  const size = 256
  const left = new Uint8Array(size), right = new Uint8Array(size)
  const blend = new Float64Array(size)
  for (let side = 4; side <= size; side *= 2) {
    const gain = amplitude(side)
    for (let i = 0; i < size; i++) {
      const p = i * side / size, cell = p | 0, t = p - cell
      left[i] = cell
      right[i] = (cell + 1) & (side - 1)
      blend[i] = t * t * (3 - 2 * t)
    }
    for (let y = 0; y < size; y++) {
      const a = left[y] * size, b = right[y] * size, v = blend[y]
      for (let x = 0; x < size; x++) {
        const i = left[x], j = right[x], u = blend[x]
        const lo = (1-u) * noise[a+i] + u * noise[a+j]
        const hi = (1-u) * noise[b+i] + u * noise[b+j]
        field[y*size+x] += gain * ((1-v)*lo + v*hi)
      }
    }
  }
}
