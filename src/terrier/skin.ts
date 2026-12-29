import {
  Bone, BufferAttribute, type Group, type MeshStandardMaterial, Mesh, Skeleton, SkinnedMesh,
  MeshDepthMaterial, RGBADepthPacking, ShaderChunk, Sphere, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Each vertex follows one joint. The other three weights are
// zero, so their bone matrices need no texture reads.
const rigidSkin=ShaderChunk.skinbase_vertex.replace(
  /getBoneMatrix\(\s*skinIndex\.[yzw]\s*\)/g,'mat4(0.0)')

// Both coats use the same skinned lighting program. The draw selects the
// atlas and its treatment. Only the body carries moisture from the water.
export function dressPelt(material:MeshStandardMaterial, moisture?:{value:number}) {
  material.customProgramCacheKey=()=> 'terrier-pelt-rigid'
  material.onBeforeCompile=shader=>{
    shader.uniforms.peltHead={value:!moisture}
    shader.uniforms.peltMoisture=moisture??{value:0}
    // Rest height travels with the skinned vertices. Longer hair near
    // the ankles keeps a film of water after the shoulders have dried.
    shader.vertexShader='varying float vAnkle;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvAnkle=1.-smoothstep(.015,.31,position.y);')
      .replace('#include <skinbase_vertex>',rigidSkin)
    shader.fragmentShader='uniform bool peltHead; uniform float peltMoisture; varying float vAnkle;\n'+
      // The cutout stores filament brightness in red and coverage in
      // green, the same channel Three samples in its depth pass.
      shader.fragmentShader.replace('#include <map_fragment>',
        'diffuseColor*=texture2D(alphaMap,vAlphaMapUv).rrrg;')
      .replace('#include <alphamap_fragment>','')
      .replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float fur=step(.032,vAlphaMapUv.y);
        if(peltHead){
          if(vAlphaMapUv.y<.03)roughnessFactor=mix(.26,roughnessFactor,smoothstep(.02,.095,diffuseColor.r));
        }else{
          float film=peltMoisture*(.24+.76*vAnkle)*fur;
          fur*=1.-step(.5,vAlphaMapUv.x);
          diffuseColor.rgb*=1.-film*vec3(.25,.29,.33);
          roughnessFactor-=fur*(.028+.042*vAlphaMapUv.y)+film*.16;
        }
      `)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        // A ribbon keeps the follicle normal even when seen from behind.
        // Soften grazing glints on the wool without dulling eyes or brass.
        float grazing=1.-saturate(dot(normal,geometryViewDir));
        float edge=fur*grazing*grazing;
        reflectedLight.directSpecular*=1.-.68*edge;
        if(!peltHead){
          reflectedLight.directDiffuse*=1.+edge*.21;
          reflectedLight.indirectDiffuse*=1.+edge*.16;
        }
      `)
  }
}

/** One palette of joints for all the articulated locks of fur. Keep the
 * glossy eyes and the rougher chest under their own material response. */
export function bindPelt(root:Group,tail:Group,bend:Bone,tip:Bone,plumeCore:number) {
  const sections = new Map<MeshStandardMaterial,Mesh[]>()
  const joints = new Map<number,Bone>()
  root.traverse(object => {
    if (!(object instanceof Mesh)) return
    const section=sections.get(object.material) ?? []
    section.push(object)
    sections.set(object.material,section)
  })
  const meshes: SkinnedMesh[]=[]
  for (const parts of sections.values()) {
    for(const part of parts){
      const parent=part.parent!
      if (!joints.has(parent.id)){
        const bone=new Bone()
        // The parent animates this joint. Its local matrix stays at identity.
        bone.matrixAutoUpdate=false
        bone.name=parent.name+' joint'
        parent.add(bone)
        joints.set(parent.id,bone)
      }
    }
  }
  root.updateMatrixWorld(true)
  const bendIndex=joints.size, tipIndex=bendIndex+1
  const bones=[...joints.values(),bend,tip]
  const skeleton=new Skeleton(bones)
  for(const [material,parts] of sections) {
    // Write each joint directly into its span of the merged mesh.
    const count=parts.reduce((n,part)=>n+part.geometry.getAttribute('position').count,0)
    const indices=new Uint8Array(count*4), weights=new Uint8Array(count*4)
    let offset=0
    const blocks=parts.map(part=>{
      const geometry=part.geometry
      const position=geometry.getAttribute('position')
      const joint=bones.indexOf(joints.get(part.parent!.id)!)
      for(let i=0;i<position.count;i++){
        indices[offset+4*i]=joint
        weights[offset+4*i]=255
      }
      // Bend the solid between rings, then carry each six-vertex lock
      // with its root pair so its tips cannot stretch across a joint.
      if(part.parent===tail){
        for(let i=0;i<position.count;){
          const n=i<plumeCore ? 1 : 6
          const y=n===1 ? position.getY(i) : (position.getY(i)+position.getY(i+1))*.5
          const index=y>=bend.position.y+tip.position.y ? tipIndex : y>=bend.position.y ? bendIndex : joint
          for(let j=0;j<n;j++)indices[offset+4*(i+j)]=index
          i+=n
        }
      }
      offset+=position.count*4
      return geometry.applyMatrix4(part.matrixWorld)
    })
    const merged=mergeGeometries(blocks)
    // Bind in full precision first. Every transformed direction is now
    // unit length, so signed shorts cover its full range without scaling
    // the positions, dye values or the fine taper of the guard hairs.
    const normals=merged.attributes.normal.array
    const packed=new Int16Array(normals.length)
    for(let i=0;i<packed.length;i++)packed[i]=Math.round(normals[i]*32767)
    merged.setAttribute('normal',new BufferAttribute(packed,3,true))
    merged.setAttribute('skinIndex',new BufferAttribute(indices,4))
    merged.setAttribute('skinWeight',new BufferAttribute(weights,4,true))
    const skin=new SkinnedMesh(merged,material)
    skin.name='Shaggy terrier • '+(material.name || 'pelt')
    skin.boundingSphere=new Sphere(new Vector3(0,.235,0),.72)
    skin.castShadow=skin.receiveShadow=true
    // The shadow renderer copies each coat's cutout and threshold. Keep
    // separate uniforms for the two maps but share one rigid depth program.
    const depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking})
    depth.onBeforeCompile=shader=>{
      shader.vertexShader=shader.vertexShader.replace('#include <skinbase_vertex>',rigidSkin)
    }
    skin.customDepthMaterial=depth
    // The standard material also receives dispose on context loss.
    material.addEventListener('dispose',()=>depth.dispose())
    root.add(skin)
    // Both meshes share the root's bind pose and the skeleton's existing inverses.
    skin.bind(skeleton,root.matrixWorld)
    meshes.push(skin)
    for(const part of parts){
      part.removeFromParent()
      part.geometry.dispose()
    }
    // The disposer keeps the material keys. Release the source geometry
    // arrays now that each skinned mesh owns a separate merged copy.
    parts.length=0
  }
  return () => {
    skeleton.dispose()
    for(const mesh of meshes)mesh.geometry.dispose()
    for(const mat of sections.keys()){
      mat.alphaMap?.dispose()
      mat.dispose()
    }
  }
}
