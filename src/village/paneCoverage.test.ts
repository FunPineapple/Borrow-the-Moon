import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3, type Intersection } from 'three'
import { Batch } from './batch'
import { sash } from './windows'

for(const low of [false,true])test('each close sash has one layer of glass across both halves, low='+low,()=>{
  // Narrow shop, transoms, a three-row sash and a two-row sash.
  const cases=[[13,.518,.932,true],[18,.77,1.04,true],[4,.77,1.04,false],
    [3,.77,1.04,false],[7,.77,1.04,true]] as const
  const b=new Batch(low), y=1.21
  let expected=0
  for(const [i,[seed,w,h,lit]] of cases.entries()){
    sash(b,{x:i-1,y,z:0,yaw:0,w,h,seed,lit,home:false,shutters:true})
    expected+=w*h*.914*.926
  }
  const model=b.finish()
  try{
    const glass=model.group.getObjectByName('Headland · pane')
    assert.ok(glass instanceof Mesh)
    const pos=glass.geometry.getAttribute('position'), index=glass.geometry.index!
    const a=new Vector3(),p=new Vector3(),q=new Vector3()
    let area=0
    for(let i=0;i<index.count;i+=3){
      a.fromBufferAttribute(pos,index.getX(i))
      p.fromBufferAttribute(pos,index.getX(i+1)).sub(a)
      q.fromBufferAttribute(pos,index.getX(i+2)).sub(a)
      const twiceArea=p.cross(q).z
      assert.ok(twiceArea>1e-7,'collapsed or reversed glass triangle '+i/3)
      area+=twiceArea*.5
    }
    assert.ok(Math.abs(area-expected)<2e-6,'incomplete glazing')
    const ray=new Raycaster()
    ray.ray.direction.set(0,0,-1)
    // Probe between glazing bars, away from each quad's diagonal.
    for(const [i,[seed,w,h]] of cases.entries())
      for(const u of [-.429,-.311,-.184,-.061,.071,.199,.28,.427])
        for(const v of [-.401,-.24,-.121,.02,.105,.198,.319,.431]){
          ray.ray.origin.set(i-1+u*w,y+v*h,1)
          const hits:Intersection[]=ray.intersectObject(glass,false)
          assert.equal(hits.length,1,'seed '+seed+' at '+u+', '+v)
          assert.ok(Math.abs(hits[0].point.z-.188)<1e-6)
        }
  }finally{model.dispose()}
})
