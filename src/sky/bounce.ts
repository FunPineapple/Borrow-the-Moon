import {
  Color, DataTexture, EquirectangularReflectionMapping, LinearFilter, RGBAFormat,
  UnsignedByteType,
} from 'three'

/**
 * Fixed, moon-free irradiance source. Three prefilters this small linear map
 * once. A broad horizon and the colder vault roll across rounded wet edges.
 */
export function duskBounce() {
  const w = 128, h = 64
  const pixels = new Uint8Array(w * h * 4)
  const c = new Color()
  const roof = new Color(.25, .34, .75)
  const sea = new Color(.046, .064, .11)
  const edge = new Color(1, .49, .43)
  for (let j = 0; j < h; j++) {
    const elevation = ((j + .5) / h - .5) * Math.PI
    const band = Math.exp(-Math.abs(elevation - .025) * 4.25)
    for (let i = 0; i < w; i++) {
      const azimuth = 2 * Math.PI * ((i + .5) / w - .5)
      const sky = .5 - Math.sin(azimuth) * .5
      c.copy(elevation >= 0 ? roof : sea).lerp(edge, band * (.48 + .52 * sky))
      const offset = (j * w + i) * 4
      pixels[offset] = Math.round(255 * c.r)
      pixels[offset+1] = Math.round(255 * c.g)
      pixels[offset+2] = Math.round(255 * c.b)
      pixels[offset+3] = 255
    }
  }
  const texture = new DataTexture(pixels, w, h, RGBAFormat, UnsignedByteType)
  texture.name = 'Dusk irradiance'
  texture.mapping = EquirectangularReflectionMapping
  texture.magFilter = texture.minFilter = LinearFilter
  texture.needsUpdate = true
  return texture
}
