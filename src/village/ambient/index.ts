import { BufferAttribute, DefaultLoadingManager, type Group, type Material } from 'three'
import { readMap } from '../../mapPacking'
import { geometryCode, receivers, signature } from './layout'

function readRanges(bytes:Uint8Array) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(bytes.length<8||view.getUint32(0,true)!==signature) throw Error('Invalid sky transfer')
  const count=view.getUint32(4,true)
  const header=8+count*8
  if(count>16||header>bytes.length) throw Error('Invalid sky channels')
  let start=header*2
  const ranges=new Map<number,{start:number,count:number}>()
  for(let j=0;j<count;j++){
    const code=view.getUint32(8+j*8,true), n=view.getUint32(12+j*8,true)
    ranges.set(code,{start,count:n})
    start+=n
  }
  if(Math.ceil(start/2)!==bytes.length) throw Error('Invalid sky coverage')
  return ranges
}

/** Warm light from the windows and moving ground reflections stay separate.
 * This attenuates mostly sky bounce, with a small reduction of hard specular
 * energy when deeply recessed. The actual directional light remains dynamic. */
function shade(material:Material) {
  const previous=material.onBeforeCompile
  const previousKey=material.customProgramCacheKey
  const base=previousKey.call(material)
  material.customProgramCacheKey=()=>base+'/tern-head-ambient-2'
  material.onBeforeCompile=function(shader,renderer) {
    previous.call(this,shader,renderer)
    shader.vertexShader='attribute float skyCover; varying float skyBlocked;\n'+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        skyBlocked=skyCover;
      `)
    shader.fragmentShader='varying float skyBlocked;\n'+
      shader.fragmentShader.replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        float occlusion=skyBlocked*(.72+.28*skyBlocked);
        reflectedLight.indirectDiffuse*=1.-occlusion*vec3(.86,.82,.74);
        reflectedLight.indirectSpecular*=1.-occlusion*.84;
        reflectedLight.directDiffuse*=1.-occlusion*.28;
        reflectedLight.directSpecular*=1.-occlusion*.63;
      `)
  }
  return ()=>{
    material.onBeforeCompile=previous
    material.customProgramCacheKey=previousKey
  }
}

/** No draws, texture samplers or blocking reads. Missing or stale bakes
 * simply leave the affected mesh at the original unobstructed lighting. */
export function addVillageAmbient(group:Group,low:boolean):()=>void {
  if(typeof document==='undefined') return ()=>{}
  if(new URLSearchParams(location.search).has('no-village-ao')) {
    group.userData.ambient='disabled'
    return ()=>{}
  }
  const abort=new AbortController()
  const meshes=receivers(group)
  // A slow sky transfer can arrive after the leaf has swung out.
  // Keep its rest-pose code only for the same position buffer.
  const rest=meshes.map(mesh=>mesh.geometry.userData.swing ?
    {position:mesh.geometry.getAttribute('position'),code:geometryCode(mesh)} : undefined)
  const restore=meshes.map(mesh=>{
    const a=new BufferAttribute(new Uint8Array(mesh.geometry.getAttribute('position').count),1,true)
    mesh.geometry.setAttribute('skyCover',a)
    return shade(mesh.material as Material)
  })
  group.userData.ambient='loading'
  const url=import.meta.env.BASE_URL+'village/ambient/'+(low?'low':'high')+'.bin'
  DefaultLoadingManager.itemStart(url)
  void readMap(url,'ambient',low,abort.signal).then(buffer=>{
    if(abort.signal.aborted) return
    const ranges=readRanges(buffer)
    let applied=0
    for(const [i,mesh] of meshes.entries()) {
      const attr=mesh.geometry.getAttribute('skyCover')
      const closed=rest[i]
      const range=ranges.get(closed && closed.position===mesh.geometry.getAttribute('position') ?
        closed.code : geometryCode(mesh))
      if(!range||range.count!==attr.count) continue
      const values=attr.array
      // Low roofs have long unbroken spans. Their few samples sit under
      // ridge caps or beside chimneys, exaggerating shade across the slate.
      const gain=low&&mesh.name==='Headland · roof'?12:17
      for(let i=0,j=range.start;i<range.count;i++,j++)
        values[i]=((buffer[j>>1]>>((j&1)*4))&15)*gain
      attr.needsUpdate=true
      applied++
    }
    group.userData.ambient=applied===meshes.length?'ready':'stale'
  }).catch(()=>{
    if(!abort.signal.aborted) group.userData.ambient='unavailable'
  }).finally(()=>DefaultLoadingManager.itemEnd(url))
  return ()=>{
    abort.abort()
    for(const reset of restore) reset()
    group.userData.ambient='disposed'
  }
}
