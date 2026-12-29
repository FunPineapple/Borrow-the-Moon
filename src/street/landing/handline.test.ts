import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { Mesh, MeshStandardMaterial, Scene, Vector3 } from 'three'
import type { Context } from '../../api'
import { roadX, roadY } from '../../layout'
import { createSim } from '../../sim'
import { createRefuges } from '../refuges'
import { handline } from './handline'

for(const quality of ['high','low']) {
  test('the weighted handrails clear all three stairs and the projecting boards on '+quality,()=>{
    const scene=new Scene(), stone=new MeshStandardMaterial()
    const system=createRefuges({scene,quality,sim:createSim()} as unknown as Context,stone)
    try {
      const g=(scene.children[0] as Mesh).geometry
      const p=g.getAttribute('position'), type=g.getAttribute('alloy')
      for(const z of [-21,-41,-56]) {
        const y=roadY(z)
        let clearance=Infinity, count=0
        for(let i=0;i<type.count;i++) {
          if(type.getX(i)!==3||Math.abs(z-.295-p.getZ(i))>.14)continue
          const x=p.getX(i)-roadX(p.getZ(i))
          if(x<.15||x>2.65)continue
          const board=x<1.845?y+(1.69-y)*Math.max(0,(x-.1)/1.8):1.69
          clearance=Math.min(clearance,p.getY(i)-board)
          count++
        }
        assert.ok(count>500,'handline missing at '+z)
        assert.ok(clearance>.025,'clearance at '+z+' is '+clearance)
      }
    } finally {
      system.dispose?.()
      stone.dispose()
    }
  })

  test('each handrail has three joined strands, a shoe at both ends and gravitational sag on '+quality,()=>{
    const rig={positions:[] as number[],colors:[] as number[],uv:[] as number[],alloy:[] as number[],
      indices:[] as number[],seams:[] as number[]}
    const stations:[Vector3,Vector3][]=[
      [new Vector3(0,.3,0),new Vector3(0,.99,-.019)],
      [new Vector3(2.22,1.54,0),new Vector3(2.22,2.41,-.019)]]
    handline(quality==='low',-56,stations,()=>{},rig)
    const {positions:xyz,seams,uv}=rig
    const v=(i:number)=>new Vector3().fromArray(xyz,i*3)
    const points:Vector3[]=[]
    let lay=0
    for(let k=0;k<seams.length;k+=2){
      const a=seams[k], b=seams[k+1], sides=b-a
      assert.ok(v(a).distanceToSquared(v(b))<1e-14,'gap at yarn seam')
      assert.ok(Math.abs(uv[2*b]-uv[2*a]-.375)<1e-10,'nonperiodic yarn cut')
      assert.ok(uv[2*a+1]===uv[2*b+1],'yarn seam leapt forward')
      if(k===0||uv[2*a+1]===0)lay++
      // Two lashings, then the main span and its continuous drop.
      if(lay!==3)continue
      const centre=new Vector3()
      for(let j=a;j<b;j++)centre.add(v(j))
      centre.multiplyScalar(1/sides)
      if(centre.x>2.22+1e-4)continue
      points.push(centre)
      let grooves=0
      for(let j=0;j<sides;j++){
        const before=centre.distanceTo(v(a+(j+sides-1)%sides))
        const radius=centre.distanceTo(v(a+j))
        const after=centre.distanceTo(v(a+(j+1)%sides))
        if(radius<Math.min(before,after)*.93)grooves++
      }
      assert.ok(grooves===3,'missing three lay valleys at '+centre.x)
    }
    assert.ok(points.length>=70,'sparse span')
    const first=points[0],last=points[points.length-1]
    assert.ok(Math.abs(first.x)<1e-4&&Math.abs(last.x-2.22)<1e-4,'line misses a post')
    const mid=points[Math.floor(points.length/2)]
    const sag=first.y+(last.y-first.y)*mid.x/last.x-mid.y
    assert.ok(sag>.07&&sag<.17,'unexpected chain sag '+sag)
  })
}
