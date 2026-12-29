import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'

/**
 * A seamless 3.2 m sample of broken shell, fine ridges and shingle.
 * R/G are the bed gradient, B is the loose mineral mix, A the raised stones.
 * Data defaults to linear. No image assets, GPU noise loops or alpha blending.
 */
export function shingleMap(): DataTexture {
  const n = 256, mask = n - 1
  let seed = 7341
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const field = new Float32Array(n * n)
  const stones = new Float32Array(n * n)
  const data = new Uint8Array(n * n * 4)
  const index = (x: number, y: number) => (x & mask) + (y & mask) * n
  for (let count = 4; count <= n; count *= 2) {
    const values = Float32Array.from({ length: count * count }, () => rand() - 0.5)
    const ampl = 0.68 * (count / 4) ** -0.35
    const value = (i: number, j: number) => values[(i % count) + (j % count) * count]
    for (let y = 0; y < n; y++) {
      const v = y * count / n, j = Math.floor(v), fy = v - j
      const sy = fy * fy * (3 - 2 * fy)
      for (let x = 0; x < n; x++) {
        const u = x * count / n, i = Math.floor(u), fx = u - i
        const sx = fx * fx * (3 - 2 * fx)
        const a = value(i,j) * (1-sx) + value(i+1,j) * sx
        const b = value(i,j+1) * (1-sx) + value(i+1,j+1) * sx
        field[index(x, y)] += ampl * (a * (1-sy) + b * sy)
      }
    }
  }
  // Small random ellipses with varied eccentricity and a thick, worn edge.
  for (let i = 0; i < 1550; i++) {
    const x = rand() * n, y = rand() * n, a = rand() * Math.PI
    const ca = Math.cos(a), sa = Math.sin(a)
    const r = 0.85 + 5.5 * rand() ** 4
    const s = r * (0.36 + 0.57 * rand())
    const height = 0.4 + 0.6 * rand()
    for (let v = Math.floor(y-r); v <= y+r; v++) for (let u = Math.floor(x-r); u <= x+r; u++) {
      const dx = u-x, dy = v-y
      const d = ((dx*ca + dy*sa)/r)**2 + ((dy*ca - dx*sa)/s)**2
      if (d < 1) {
        const p = index(u,v)
        stones[p] = Math.max(stones[p], height * Math.sqrt(1-d))
      }
    }
  }
  function elevation(x: number, y: number) {
    const i = index(x,y)
    return field[i] * 0.62 + stones[i] * 0.77
  }
  const encode = (f: number) => Math.max(0, Math.min(255, Math.round(255*f)))
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = index(x,y)
    data[i*4] = encode(0.5 + (elevation(x-1,y)-elevation(x+1,y))*0.51)
    data[i*4+1] = encode(0.5 + (elevation(x,y-1)-elevation(x,y+1))*0.51)
    data[i*4+2] = encode(0.5 + field[i])
    data[i*4+3] = encode(stones[i])
  }
  const map = new DataTexture(data, n, n)
  map.name = 'Storm beach | packed shingle'
  map.wrapS = map.wrapT = RepeatWrapping
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
