import {
  BufferGeometry, InstancedMesh, Light, Material, ShaderMaterial, SkinnedMesh, Texture,
  type Scene, type WebGLRenderer,
} from 'three'

/**
 * Three installs disposal listeners that reference the current GL handles.
 * On loss, release those bindings before the next renderer state is built.
 * Geometry arrays, maps and poses stay in memory for the restored frame.
 * Reflection and post targets are released separately by their owners.
 */
export function releaseGPU(scene: Scene, renderer: WebGLRenderer) {
  const geometry = new Set<BufferGeometry>()
  const materials = new Set<Material>()
  const textures = new Set<Texture>()
  function collect(value: unknown) {
    if (value instanceof Texture && !value.isRenderTargetTexture) textures.add(value)
  }
  scene.traverse(object => {
    if (object instanceof Light) object.shadow?.dispose()
    if (object instanceof InstancedMesh) object.dispose()
    if (object instanceof SkinnedMesh) collect(object.skeleton.boneTexture)
    if ('geometry' in object && object.geometry instanceof BufferGeometry) geometry.add(object.geometry)
    if (!('material' in object)) return
    const value = object.material
    if (Array.isArray(value)) value.forEach(m => materials.add(m))
    else if (value instanceof Material) materials.add(value)
  })
  collect(scene.environment)
  for (const material of materials) {
    Object.values(material).forEach(collect)
    // onBeforeCompile injects additional maps, such as the wet history,
    // which only appear in the renderer's compiled uniform dictionary.
    type Bindings = { uniforms?: Record<string, { value: unknown }> }
    const bindings = renderer.properties.get(material) as Bindings
    const uniforms = bindings.uniforms ?? (material instanceof ShaderMaterial ? material.uniforms : {})
    for (const entry of Object.values(uniforms)) collect(entry.value)
    material.dispose()
  }
  for (const buffer of geometry) buffer.dispose()
  for (const texture of textures) texture.dispose()
  // Three carries this flag into its restored state. The mirror samples
  // the key shadow before the next main pass has a chance to refresh it.
  renderer.shadowMap.needsUpdate = true
}
