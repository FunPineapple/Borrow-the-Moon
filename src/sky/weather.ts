import { TextureLoader, RepeatWrapping, Vector2, Vector3, type Scene } from 'three'
import type { Quality } from '../api'

/** RGB are square-root direct flux, opacity and square-root sky bounce.
 * Keep this texture linear. No image data in the atlas is a scene color. */
export function loadWeather(quality: Quality) {
  const mobile = quality === 'low'
  const name = mobile ? 'stratus-low.webp' : 'stratus.webp'
  const texture = new TextureLoader().load(import.meta.env.BASE_URL + 'sky/' + name)
  texture.name = 'Shell integration • stratus'
  texture.wrapS = RepeatWrapping
  return {
    cloudTransfer: { value: texture },
    drift: { value: new Vector3() },
    dusk: { value: 0 },
    transmission: { value: 1 },
    centroid: { value: new Vector2() },
  }
}

export type Weather = ReturnType<typeof loadWeather>

// Direct light and reflected glints must see exactly the same moving bank.
const fields = new WeakMap<Scene,Weather>()
export function getWeather(scene: Scene) {
  return fields.get(scene)
}
export function shareWeather(scene: Scene, weather: Weather) {
  fields.set(scene,weather)
  return () => { if (fields.get(scene) === weather) fields.delete(scene) }
}

export const cloudLookup = /* glsl */ `
  uniform sampler2D cloudTransfer;
  uniform vec3 drift;
  // Invert the quadratic elevation sampling used in the offline integration.
  vec2 cloudUV(vec3 v) {
    float h=max(0.,v.y);
    float y=(2.*h)/(.392+sqrt(.153664+1.232*h));
    float x=.5 + atan(v.x,-v.z)*.159154943;
    // Wind carries the bank around the earth. Bounded shear keeps layers
    // from winding into threads during long sessions.
    x -= drift.x + y*drift.y;
    y += drift.z * (.55+v.x*.35)*smoothstep(0.,.16,h);
    return vec2(x,y);
  }
  vec3 cloudAt(vec2 uv) {
    // Across the wrapped meridian the angular coordinate jumps one whole
    // turn. Give the sampler only its local derivatives to avoid a mip seam.
    vec2 dx=dFdx(uv), dy=dFdy(uv);
    dx.x-=round(dx.x);
    dy.x-=round(dy.x);
    vec3 q = textureGrad(cloudTransfer, uv, dx, dy).rgb;
    return min(vec3(q.r*q.r, q.g, q.b*q.b),vec3(q.g));
  }
  float humidity(float h) {
    return smoothstep(.003,.053,h)*(1.-smoothstep(.42,.675,h));
  }
`
