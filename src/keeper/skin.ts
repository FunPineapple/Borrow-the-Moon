import {
  Bone, BufferAttribute, BufferGeometry, Float32BufferAttribute, Group,
  MathUtils, Mesh, Skeleton, SkinnedMesh, Sphere, Vector3,
} from 'three'

/** Author each articulated part in its natural local space. At load time
 * bind the colored cloth, leather, buttons and boots to one GPU skin.
 * The four hem controls allow the fabric to part over either advancing knee. */
export function bindOilskin(root: Group, coat: Group) {
  const parts: Mesh[] = []
  root.traverse(o=>{ if (o instanceof Mesh) parts.push(o) })
  // Bones at a joint's origin inherit its world motion. Only the folds
  // change their own local transform after binding.
  const controls = parts.map(part=>{
    const bone = new Bone()
    bone.name = part.parent!.name
    bone.matrixAutoUpdate = false
    part.parent!.add(bone)
    return bone
  })
  const addBone=(parent:Group,name:string,localMotion=true)=>{
    const bone=new Bone()
    bone.name=name
    bone.matrixAutoUpdate=localMotion
    parent.add(bone)
    return controls.push(bone)-1
  }
  // Each sleeve crosses two joints. A halfway rotation at each bend
  // preserves the round volume of the outside fold when the arm closes.
  const chest=parts.findIndex(part=>part.parent?.name==='Reefer')
  const sleeves=parts.flatMap((part,index)=>{
    const upper=part.parent as Group
    if(upper.name!=='Shoulder')return []
    const lower=upper.getObjectByName('Elbow') as Group
    const shoulder=addBone(upper.parent as Group,'Shoulder fold')
    const elbow=addBone(upper,'Elbow fold')
    const forearm=addBone(lower,'Forearm',false)
    controls[shoulder].position.copy(upper.position)
    controls[elbow].position.copy(lower.position)
    return [{index,upper,lower,shoulder,elbow,forearm,side:Math.sign(upper.position.x)}]
  })
  const fingertips = parts.map(part=>{
    const curl=part.parent!.children.find(child=>child.name==='Curl')
    return curl ? addBone(curl as Group,'Fingertip bend',false) : -1
  })
  const folds = Array.from({length:4},()=>{
    const bone = new Bone()
    coat.add(bone)
    return bone
  })
  root.updateMatrixWorld(true)

  // Each cut part has three float triplets and a local triangle list.
  // Write the weights straight into the combined mesh in the same order.
  const vertices=parts.reduce((sum,part)=>sum+part.geometry.attributes.position.count,0)
  const elements=parts.reduce((sum,part)=>sum+part.geometry.index!.count,0)
  const triangles=vertices<=65535 ? new Uint16Array(elements) : new Uint32Array(elements)
  const index=new Uint8Array(4*vertices), weight=new Uint8Array(4*vertices)
  const merged=new BufferGeometry()
  const channels=['position','normal','color']
  for(const name of channels)merged.setAttribute(name,new Float32BufferAttribute(vertices*3,3))
  let offset=0, cursor=0
  parts.forEach((part,i)=>{
    const g = part.geometry
    const p = g.getAttribute('position')
    const sleeve=sleeves.find(item=>item.index===i)
    const fingertip=fingertips[i]
    const ankle=part.parent?.name==='Ankle'
    const legParent=ankle||part.parent?.name==='Shin'
      ? parts.findIndex(other=>other.parent===part.parent?.parent) : -1
    function bend(base:number,half:number,other:number,fraction:number){
      // Quadratic blend across the two half-angles keeps a continuous
      // tangent at the elbow even when the fingers reach the mouth.
      const mid=2*fraction*(1-fraction)
      index[base+1]=half
      index[base+2]=other
      weight[base+1]=Math.round(mid*255)
      weight[base+2]=Math.round((fraction-.5*mid)*255)
      weight[base]=255-weight[base+1]-weight[base+2]
    }
    for(let j=0;j<p.count;j++){
      const base=4*(offset+j)
      index[base]=i
      weight[base]=255
      if(fingertip>=0){
        const share=Math.round(255*MathUtils.smoothstep(-p.getY(j),.021,.043))
        index[base+1]=fingertip
        weight[base]=255-share
        weight[base+1]=share
        continue
      }
      if(legParent>=0){
        // The sole follows the ankle rigidly. The shaft blends onto
        // the shin, and the trouser knee carries the bend into the thigh.
        const share=Math.round(255*(ankle ? MathUtils.smoothstep(p.getY(j),-.018,.116)
          : MathUtils.smoothstep(p.getY(j),-.074,.079)))
        index[base+1]=legParent
        weight[base]=255-share
        weight[base+1]=share
        continue
      }
      if(part.parent!==coat && !sleeve && i!==chest)continue
      const x=p.getX(j), y=p.getY(j), z=p.getZ(j)
      if(sleeve){
        if(y<-.2){
          bend(base,sleeve.elbow,sleeve.forearm,MathUtils.smoothstep(-y,.21,.41))
        }else{
          const inset=sleeve.side*x
          bend(base,sleeve.shoulder,chest,MathUtils.smoothstep(y-.32*inset,-.072,.056))
        }
        continue
      }
      if(i===chest){
        const edge=MathUtils.smoothstep(Math.abs(x),.181,.222)*MathUtils.smoothstep(y,.36,.43)
        if(edge>0){
          const sleeve=sleeves.find(item=>item.side*x>0)!
          bend(base,sleeve.shoulder,sleeve.index,.23*edge)
        }
        continue
      }
      const amount=MathUtils.smoothstep(-y,0,.23)*MathUtils.smoothstep(Math.abs(z),.006,.086)
      const left=1-MathUtils.smoothstep(x,-.093,.093)
      const start=controls.length+(z<0 ? 0 : 2)
      const total=Math.round(amount*255)
      index[base+1]=start
      index[base+2]=start+1
      weight[base]=255-total
      weight[base+1]=Math.round(total*left)
      weight[base+2]=total-weight[base+1]
    }
    g.applyMatrix4(part.matrixWorld)
    for(const name of channels)merged.attributes[name].array.set(g.attributes[name].array,3*offset)
    const src=g.index!.array
    for(let j=0;j<src.length;j++)triangles[cursor++]=src[j]+offset
    offset+=p.count
  })
  merged.setIndex(new BufferAttribute(triangles,1))
  merged.setAttribute('skinIndex',new BufferAttribute(index,4))
  merged.setAttribute('skinWeight',new BufferAttribute(weight,4,true))
  const skin = new SkinnedMesh(merged,parts[0].material)
  skin.name='Oilskin, satchel and boots'
  skin.castShadow=skin.receiveShadow=true
  skin.boundingSphere=new Sphere(new Vector3(0,.87,0),1.32)
  const skeleton = new Skeleton([...controls,...folds])
  root.add(skin)
  skin.bind(skeleton)
  for(const part of parts){
    part.removeFromParent()
    part.geometry.dispose()
  }
  // The pose callbacks can keep this list alive. The merged skin now
  // owns its arrays, so release the individual meshes and their copies.
  parts.length=0

  function flex(left: number,right: number,trail=0,sway=0) {
    for(const {upper,lower,shoulder,elbow} of sleeves){
      controls[shoulder].quaternion.identity().slerp(upper.quaternion,.5)
      controls[elbow].quaternion.identity().slerp(lower.quaternion,.5)
      // The cuff shortens a little when he bends to pat the terrier.
      controls[elbow].position.copy(lower.position)
    }
    folds[0].rotation.x=.99*Math.max(0,left-.08)
    folds[1].rotation.x=.99*Math.max(0,right-.08)
    // The split tails drag slightly behind the hip and reach out on
    // alternate footfalls. The front panels remain ruled by the knees.
    folds[2].rotation.set(.62*Math.min(0,left+.025)-.024*trail,.022*sway,.032*sway)
    folds[3].rotation.set(.62*Math.min(0,right+.025)+.024*trail,.022*sway,.032*sway)
  }
  return {flex,dispose:()=>skeleton.dispose()}
}
