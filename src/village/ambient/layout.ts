import { Mesh, type Group } from 'three'

/** The association with a vertex range is explicit, independent of material order.
 * Ignore every translucent part and every emissive interior. */
const receiving = [
  'Headland · stone','Headland · roof','Headland · lime',
  'Headland · joinery','Headland · schist','Tern Head · granite and gorse',
]

export function receivers(group:Group) {
  const meshes:Mesh[]=[]
  for(const name of receiving) {
    const object=group.getObjectByName(name)
    if(object instanceof Mesh && !Array.isArray(object.material)) meshes.push(object)
  }
  return meshes
}

/** A stale geometry channel should never shade unrelated vertices. Centimetre
 * precision tolerates the tiny trig differences between JS engines. */
export function geometryCode(mesh:Mesh) {
  const positions=mesh.geometry.getAttribute('position')
  let code=mesh.geometry.index?.count ?? 0
  const mix=(v:number)=>{code=Math.imul(code^v,16777619)>>>0}
  for(let i=0;i<mesh.name.length;i++)mix(mesh.name.charCodeAt(i))
  mix(positions.count)
  const stride=Math.max(1,Math.floor(positions.count/160))
  for(let i=0;i<positions.count;i+=stride) {
    mix(Math.round(positions.getX(i)*100))
    mix(Math.round(positions.getY(i)*100))
    mix(Math.round(positions.getZ(i)*100))
  }
  return code
}

export const signature=0x324f4142
