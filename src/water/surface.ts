import { Mesh, ShaderMaterial } from 'three'
import { tideMesh } from './bathymetry'
import { vertex, fragment } from './glsl'

// This mesh can link as soon as sky lighting is present. Waiting for the
// shore charts and reflection targets would serialize the longest shader.
export function tideSurface(low:boolean){
  const material=new ShaderMaterial({
    name:'Tidal optics',vertexShader:vertex,fragmentShader:fragment,
    defines:low?{LOW_WATER:1}:{},
    transparent:true, depthWrite:true, toneMapped:false,
  })
  const mesh=new Mesh(tideMesh(low),material)
  mesh.name='Tide and perched water'
  mesh.renderOrder=-10
  mesh.frustumCulled=false
  return mesh
}
