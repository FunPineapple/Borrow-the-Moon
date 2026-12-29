import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh, MeshStandardMaterial, Ray, Scene, SkinnedMesh, Vector3} from 'three'
import {type Context, STEP} from '../api'
import journey from '../journey'
import {createSim} from '../sim'
import {advanceStory,opening,seek} from '../story/state'
import {createPosts} from '../street/posts'
import {createRefuges} from '../street/refuges'
import {createPavers} from '../street/pavers'
import keeper from './index'

// Cull to the near tread and the paving around the two resting feet.
// Test real triangles, since the continuous ramp in bed() has no nosing.
function nearby(mesh: Mesh,x:number,y:number,z:number){
  const g=mesh.geometry, positions=g.getAttribute('position'), index=g.index!
  const faces:[Vector3,Vector3,Vector3][]=[]
  const point=(i:number)=>new Vector3().fromBufferAttribute(positions,index.getX(i))
    .applyMatrix4(mesh.matrixWorld)
  for(let i=0;i<index.count;i+=3){
    const az=positions.getZ(index.getX(i)), bz=positions.getZ(index.getX(i+1)), cz=positions.getZ(index.getX(i+2))
    if(Math.min(az,bz,cz)>z+.45 || Math.max(az,bz,cz)<z-.45)continue
    const a=point(i), b=point(i+1), c=point(i+2)
    if(Math.min(a.y,b.y,c.y)>y+.22 || Math.max(a.y,b.y,c.y)<y-.12)continue
    if(Math.min(a.x,b.x,c.x)>x+.45 || Math.max(a.x,b.x,c.x)<x-.45)continue
    faces.push([a,b,c])
  }
  return faces
}

test('boots clear the steps at four stops and lift over the beacon cleats in both directions',()=>{
  const scene=new Scene(),sim=createSim(),story=opening()
  const k={x:0,y:0,z:0,yaw:0,speed:0,stride:0,raise:0,waiting:false,home:false,lantern:new Vector3()}
  const ctx={scene,sim,story,keeper:k,quality:'high',controls:{reduced:false}} as unknown as Context
  const stone=new MeshStandardMaterial()
  const path=journey(ctx), model=keeper(ctx)
  function tick(){
    sim.step(STEP)
    advanceStory(ctx,STEP)
    path.update!(STEP)
    model.update!(STEP)
  }
  const surfaces=[createRefuges(ctx,stone),createPosts(ctx,stone),createPavers(ctx,stone)]
  const failures:string[]=[]
  try{
    const skin=scene.getObjectByName('Oilskin, satchel and boots')
    assert.ok(skin instanceof SkinnedMesh)
    const {position,skinIndex,skinWeight}=skin.geometry.attributes
    const ankles=skin.skeleton.bones.flatMap((bone,i)=>bone.name==='Ankle'?[i]:[])
    assert.equal(ankles.length,2)
    const soles=ankles.map(()=>[] as number[])
    for(let i=0;i<position.count;i++){
      const side=ankles.indexOf(skinIndex.getX(i))
      if(side>=0 && skinWeight.getX(i)===1)soles[side].push(i)
    }
    assert.ok(soles.every(indices=>indices.length>100))
    const steps=scene.children.filter(o=>o instanceof Mesh && o.name.startsWith('Storm refuges')) as Mesh[]
    const road=scene.getObjectByName('Quay causeway')
    assert.ok(road instanceof Mesh && steps.length===2)
    const v=new Vector3(), hit=new Vector3(), ray=new Ray(new Vector3(),new Vector3(0,-1,0))
    // Keep the actual stride phase from walking to each bookmark.
    // Only advance the pet's arrival and cord latch outside the scene.
    for(const name of ['skiff','signal','cord','beacon'] as const){
      assert.ok(seek(ctx,name,tick),name)
      if(name==='skiff'){
        // As the dog steps ashore he turns side on and bends down.
        story.secured=story.rescued=true
        for(let i=0;i<50;i++)tick()
      }
      assert.equal(k.speed,0)
      const {z}=k
      model.render!(0,1)
      scene.updateMatrixWorld(true)
      const risers=steps.flatMap(s=>nearby(s,k.x,k.y,z)),ground=nearby(road,k.x,k.y,z)
      assert.ok(risers.length>0&&ground.length>0)
      for(const [side,indices] of soles.entries()){
        let overlap=-Infinity, contact=-Infinity
        for(const i of indices){
          skin.getVertexPosition(i,v).applyMatrix4(skin.matrixWorld)
          ray.origin.set(v.x,k.y+.22,v.z)
          for(const [a,b,c] of risers)
            if(ray.intersectTriangle(a,b,c,false,hit))overlap=Math.max(overlap,hit.y-v.y)
          for(const [a,b,c] of ground)
            if(ray.intersectTriangle(a,b,c,false,hit))contact=Math.max(contact,hit.y-v.y)
        }
        // The pavers have an uneven crown. Measure the point of deepest
        // contact so raising a boot above the entire road cannot pass.
        if(overlap>.003)failures.push(`${name} boot ${side} in step by ${(1000*overlap).toFixed(1)} mm`)
        if(contact<-.012||contact>.020)failures.push(`${name} boot ${side} paving contact ${(1000*contact).toFixed(1)} mm`)
      }
      if(name==='cord')story.pipLine=1
    }
    // The beacon is the most skewed of the cleated gangboards. Sample
    // both boots against its triangles on the way up and on the return.
    const timber=steps.find(o=>o.name.endsWith('side stairs'))!
    const traverse=(moon:number)=>{
      sim.moon=moon
      let frames=0, bearing=0, swing=0
      for(let i=0;i<510;i++){
        tick()
        if(k.speed<.1 || k.y<.6 || k.y>1.48)continue
        frames++
        if(frames%3!==0)continue
        model.render!(0,1)
        scene.updateMatrixWorld(true)
        for(const [j,indices] of soles.entries()){
          const {x,z}=skin.skeleton.bones[ankles[j]].getWorldPosition(v)
          const y=sim.sample(x,z).bed
          const boards=nearby(timber,x,y,z)
          let contact=-Infinity
          for(const vertex of indices){
            skin.getVertexPosition(vertex,v).applyMatrix4(skin.matrixWorld)
            ray.origin.set(v.x,y+.23,v.z)
            for(const [a,b,c] of boards)
              if(ray.intersectTriangle(a,b,c,false,hit))contact=Math.max(contact,hit.y-v.y)
          }
          assert.ok(Number.isFinite(contact) && contact<.035,`moon ${moon} overlap ${contact}`)
          if(Math.abs(contact)<.018)bearing++
          if(contact<-.035)swing++
        }
      }
      assert.ok(frames>=22 && bearing>=6 && swing>=2,JSON.stringify({moon,frames,bearing,swing}))
    }
    traverse(0)
    assert.equal(k.speed,0)
    assert.ok(Math.abs(k.y-1.69)<.001)
    model.render!(0,1)
    scene.updateMatrixWorld(true)
    for(const indices of soles){
      let heel=Infinity
      for(const i of indices){
        skin.getVertexPosition(i,v).applyMatrix4(skin.matrixWorld)
        heel=Math.min(heel,v.y)
      }
      assert.ok(heel>k.y-.003 && heel<k.y+.012)
    }
    traverse(1)
    assert.deepEqual(failures,[])
  }finally{
    model.dispose?.()
    for(const s of surfaces)s.dispose?.()
    stone.dispose()
  }
})
