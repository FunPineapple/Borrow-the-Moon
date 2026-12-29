import { Scene, type Group } from 'three'
import village from '../../../src/village/index'
import { receivers, geometryCode } from '../../../src/village/ambient/layout'
import type { Context } from '../../../src/api'

export function sceneSoup(low:boolean, skyBlockers=false) {
  const scene=new Scene()
  const model = village({scene,controls:{reduced:false},sim:{time:0,sea:1.46},keeper:{home:false},quality:low?'low':'high'} as Context, skyBlockers)
  const headland=scene.getObjectByName('Tern Head') as Group
  headland.updateMatrixWorld(true)
  const layers=receivers(headland)
  const channels=layers.map(o=>({name:o.name,code:geometryCode(o),count:o.geometry.getAttribute('position').count}))
  const count=channels.reduce((s,m)=>s+m.count,0)
  const ni=layers.reduce((s,m)=>s+m.geometry.index!.count,0)
  const vertices=new Float32Array(count*3), normals=new Float32Array(count*3), indices=new Uint32Array(ni)
  let offset=0, idx=0
  for(const mesh of layers){
    if(mesh.matrixWorld.elements.some((n:number,i:number)=>n!==(i%5===0?1:0)))
      throw new Error('Bake currently expects geometry in metres, already in world space')
    const g=mesh.geometry
    const p=g.getAttribute('position'),n=g.getAttribute('normal'), t=g.index!
    vertices.set(p.array,offset*3)
    for(let i=0;i<p.count;i++) {
      const a=(offset+i)*3
      normals[a]=n.getX(i); normals[a+1]=n.getY(i); normals[a+2]=n.getZ(i)
    }
    for(let i=0;i<t.count;i++) indices[idx++]=t.getX(i)+offset
    offset+=p.count
  }
  model.dispose?.()
  return {channels,count,vertices,normals,indices}
}
