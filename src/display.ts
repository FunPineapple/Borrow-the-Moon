import {
  Color, Material, REVISION, ShaderChunk, type Camera, type MeshLambertMaterial,
  type MeshStandardMaterial, type Scene, type WebGLRenderer,
} from 'three'
import { duskSample } from './duskSample'

const dusk = duskSample(ShaderChunk.cube_uv_reflection_fragment)

// These distant surfaces still see the moon and sky. They never receive
// its local shadow map, so they can skip the coordinates and filter.
const unshadowed = new WeakSet<Material>()
export function skipMoonShadow(material: MeshLambertMaterial | MeshStandardMaterial) {
  unshadowed.add(material)
}

// The moon's moving orthographic shadow covers 28 × 18 metres around
// the traveller. Ease it out over the outer 2 m where it meets unshadowed
// ground. Keep the full PCF kernel in the centre, including on the shelf
// where the hull casts a wider penumbra. Point light depths are independent.
export const shadowSampling = ShaderChunk.shadowmap_pars_fragment.replace(
  'shadowCoord.z += shadowBias;',
  /* glsl */ `shadowCoord.z += shadowBias;
    vec2 border = min(shadowCoord.xy, 1.0 - shadowCoord.xy);
    vec2 coverage = smoothstep(vec2(0.0), vec2(.07143, .11111), border);
    shadowIntensity *= coverage.x * coverage.y;`,
)

// Render the main scene and its reflections with one program per surface.
// Each mesh keeps its own shading and its cache key. The only varying part
// is the output transform, selected once per pass for all fragments.
export function displayPass(scene: Scene, renderer: WebGLRenderer) {
  const display = { value: false }
  const seen = new Set<Material>()
  function install(material: Material, receiveShadow: boolean) {
    // One receiving owner anywhere in this or a later batch keeps the map.
    if (receiveShadow && unshadowed.delete(material)) material.needsUpdate = true
    if (seen.has(material)) return
    seen.add(material)
    const previous = material.onBeforeCompile
    // The default key depends on onBeforeCompile.toString(). Save it before wrapping.
    const key = material.customProgramCacheKey() + '/shared-' + material.toneMapped
    material.customProgramCacheKey = () => unshadowed.has(material) ? key + '/no-moon-map' : key
    material.onBeforeCompile = function (shader, renderer) {
      previous.call(this, shader, renderer)
      // r180 includes the CubeUV image height in its cache key. Only the
      // 336 × 128 dusk atlas and its matching PMREM use these face sizes.
      if (REVISION === '180' && this.type === 'MeshStandardMaterial' && shader.envMapCubeUVHeight === 128) {
        shader.fragmentShader = shader.fragmentShader.replace('#include <cube_uv_reflection_fragment>', dusk)
      }
      if (unshadowed.has(this)) {
        shader.vertexShader = '#undef USE_SHADOWMAP\n' + shader.vertexShader
        shader.fragmentShader = '#undef USE_SHADOWMAP\n' + shader.fragmentShader
      }
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <shadowmap_pars_fragment>', shadowSampling,
      )
      const tone = this.toneMapped && shader.fragmentShader.includes('#include <tonemapping_fragment>')
      const color = shader.fragmentShader.includes('#include <colorspace_fragment>')
      if (!tone && !color) return
      shader.uniforms.moonDisplay = display
      let fragment = shader.fragmentShader
      if (tone) fragment = '#include <tonemapping_pars_fragment>\n' + fragment.replaceAll(
        '#include <tonemapping_fragment>',
        'if (moonDisplay) gl_FragColor.rgb = ACESFilmicToneMapping(gl_FragColor.rgb);')
      shader.fragmentShader = 'uniform bool moonDisplay;\n' + fragment.replaceAll(
        '#include <colorspace_fragment>',
        'if (moonDisplay) gl_FragColor = sRGBTransferOETF(gl_FragColor);')
    }
  }
  const prepare = () => scene.traverse(object => {
    if (!('material' in object)) return
    const material = object.material
    if (Array.isArray(material)) material.forEach(m => install(m, object.receiveShadow))
    else if (material instanceof Material) install(material, object.receiveShadow)
  })
  // Three applies fog after its output transform. Match the ordinary
  // display fog and clear color while keeping reflection samples linear.
  const haze = new Color()
  const clear = new Color()
  const paint = (camera: Camera) => {
    const fog = scene.fog
    const sky = scene.background
    const saved = fog?.color
    if (fog && saved) fog.color = haze.copyLinearToSRGB(saved)
    if (sky instanceof Color) scene.background = clear.copyLinearToSRGB(sky)
    display.value = true
    try {
      renderer.render(scene, camera)
    } finally {
      display.value = false
      scene.background = sky
      if (fog && saved) fog.color = saved
    }
  }
  prepare()
  return Object.assign(paint, { prepare })
}
