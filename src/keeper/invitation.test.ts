import assert from 'node:assert/strict'
import test from 'node:test'
import { Raycaster, Scene, SkinnedMesh, Vector3 } from 'three'
import type { Context } from '../api'
import keeper from './index'
import { roadX, roadY } from '../layout'
import { createSim } from '../sim'
import { opening } from '../story/state'
import { Batch } from '../village/batch'
import { stair } from '../village/cliffs/stair'

for(const quality of ['high','low'] as const)
test(`the left boot clears the kitchen stair and seats both pads (${quality})`,()=>{
  const scene=new Scene(), z=-68.7
  // At .77 of a turn the left boot retains its widest lateral offset at rest.
  const k={x:roadX(z),y:roadY(z),z,yaw:0,speed:0,stride:Math.PI*1.54,raise:.45,
    home:true,waiting:false,lantern:new Vector3()}
  const ctx={scene,sim:createSim(),keeper:k,story:opening(),quality,controls:{reduced:false}} as unknown as Context
  const actor=keeper(ctx),batch=new Batch(quality==='low')
  stair(batch)
  const stone=batch.finish()
  const cue=scene.userData.entrance={previousKeeperStep:0,keeperStep:1}
  const pose=(p:number)=>{actor.render!(0,p);scene.updateMatrixWorld(true)}
  try{
    pose(0)
    const skin=scene.getObjectByName('Oilskin, satchel and boots')
    assert.ok(skin instanceof SkinnedMesh)
    const {bones,boneInverses}=skin.skeleton
    const rest=bones.map(b=>b.matrixWorld.clone())
    const [left,right]=bones.map((b,i)=>b.name==='Ankle'?i:-1).filter(i=>i>=0)
    const {position,skinIndex}=skin.geometry.attributes
    const pads:{i:number,z:number}[]=[],v=new Vector3()
    for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===left){
      v.fromBufferAttribute(position,i).applyMatrix4(skin.bindMatrix).applyMatrix4(boneInverses[left])
      if(v.y<-.067)pads.push({i,z:v.z})
    }
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    stone.group.updateMatrixWorld(true)
    let heel=Infinity,toe=Infinity
    for(const p of [.28,.34,.38,.42,.46,.54,.68,.78,.88,1]){
      pose(p)
      assert.ok(bones[right].matrixWorld.elements.every((x,i)=>Math.abs(x-rest[right].elements[i])<1e-9))
      for(const pad of pads){
        skin.getVertexPosition(pad.i,v).applyMatrix4(skin.matrixWorld)
        ray.ray.origin.set(v.x,2.55,v.z)
        const hit=ray.intersectObject(stone.group,true)[0]
        if(!hit){assert.ok(p<1,'unsupported sole');continue}
        const gap=v.y-hit.point.y
        assert.ok(gap>-.003,`sole caught the stone at ${p}, gap ${gap} m`)
        if(p===1){
          if(pad.z>0)heel=Math.min(heel,gap)
          if(pad.z<-.10)toe=Math.min(toe,gap)
        }
      }
    }
    assert.ok(heel<.011 && toe<.007,`heel ${heel} m, toe ${toe} m`)
    cue.previousKeeperStep=1
    cue.keeperStep=0
    pose(1)
    assert.ok(bones.every((b,i)=>b.matrixWorld.equals(rest[i])),'pose did not recover')
  }finally{stone.dispose();actor.dispose!()}
})
