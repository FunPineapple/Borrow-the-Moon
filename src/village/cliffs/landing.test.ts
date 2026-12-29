import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from '../batch'
import { flank, marketFront } from './flank'
import { quayDetail } from './quayDetail'
import { stair } from './stair'
import { tideWall } from './tideWall'

const pots=[
  [12.156,2.580,-69.899],
  [12.175,2.908,-70.559],
  [18.713,3.559,-71.945],
]

for (const low of [false,true]) {
  const quality=low?'low':'high'
  test('The weathered stair supports the landing, rails and planters on '+quality,()=>{
    const batch=new Batch(low)
    stair(batch)
    const model=batch.finish()
    const ray=new Raycaster()
    const down=new Vector3(0,-1,0)
    function tread(x:number,z:number,y:number) {
      ray.set(new Vector3(x,y+.05,z),down)
      const hit=ray.intersectObject(model.group,true)[0]
      assert.ok(hit && Math.abs(hit.point.y-y)<.026,'missing tread at '+x+', '+z)
    }
    try {
      for(let i=0;i<12;i++){
        const z=-69.21-.344*i, y=2.1+.1625*(i+1)
        for(const x of [13.5,14.7,15.5,16.8])tread(x,z,y)
        if(i%3===0||i===11)for(const x of [11.63,19.27])tread(x,z,y)
      }
      for(const [x,y,z] of pots)tread(x,z,y)
    } finally {model.dispose()}
  })

  test('The foot of each crock sits on stone and the belly clears the next riser on '+quality,()=>{
    const flight=new Batch(low),gear=new Batch(low)
    stair(flight)
    quayDetail(gear)
    const stones=flight.finish(),flowers=gear.finish()
    const ray=new Raycaster(),down=new Vector3(0,-1,0),back=new Vector3(0,0,-1)
    try{
      const mesh=flowers.group.getObjectByName('Headland · joinery') as Mesh
      const p=mesh.geometry.getAttribute('position')
      for(const [x,y,z] of pots) {
        const foot=new Map<number,Vector3>(),rear:Vector3[]=[]
        for(let i=0;i<p.count;i++){
          const u=p.getX(i)-x,v=p.getY(i)-y,w=p.getZ(i)-z
          if(Math.abs(u)>.21||Math.abs(w)>.24)continue
          if(v<-.0035&&v>-.021)foot.set(Math.atan2(u,w),new Vector3(x+u,y+v,z+w))
          if(v>.035&&v<.187&&Math.abs(u)<.048&&w<-.095)
            rear.push(new Vector3(x+u,y+v,z+w))
        }
        const rim=Array.from(foot.values())
        assert.equal(rim.length,low?14:26)
        assert.ok(rear.length>2)
        for(const [j,a] of rim.entries())for(const t of [0,.5]){
          const v=a.clone().lerp(rim[(j+1)%rim.length],t)
          ray.set(new Vector3(v.x,y+.04,v.z),down)
          const hit=ray.intersectObject(stones.group,true)[0]
          assert.ok(hit&&hit.point.y>=v.y&&hit.point.y-v.y<.023,'unsupported pot at '+x)
        }
        for(const v of rear){
          ray.set(new Vector3(v.x,v.y,z+.035),back)
          const hit=ray.intersectObject(stones.group,true)[0]
          assert.ok(hit&&v.z>hit.point.z+.001,'pot through stone at '+x)
        }
      }
    } finally {flowers.dispose();stones.dispose()}
  })

  test('The quay keeps its four recessed drains and the level landing lip on '+quality,()=>{
    const batch=new Batch(low)
    tideWall(batch)
    const model=batch.finish()
    const ray=new Raycaster()
    const inward=new Vector3(0,0,-1)
    const down=new Vector3(0,-1,0)
    try {
      for(const x of [2.68,12.33,20.95,30.6]){
        ray.set(new Vector3(x+.059,.77,-63),inward)
        const throat=ray.intersectObject(model.group,true)[0]
        ray.set(new Vector3(x,1.46,-63),inward)
        const key=ray.intersectObject(model.group,true)[0]
        assert.ok(throat && key && key.point.z-throat.point.z>.16,'blocked or incomplete drain at '+x)
      }
      for(const x of [12.173,14.52,16.77,18.46]){
        ray.set(new Vector3(x,3,-63.97),down)
        const lip=ray.intersectObject(model.group,true)[0]
        assert.ok(lip && Math.abs(lip.point.y-2.084)<.001,'landing lip at '+x)
      }
    } finally {model.dispose()}
  })

  test('The coping returns meet the market at both corners on '+quality,()=>{
    const batch=new Batch(low)
    flank(batch,true)
    flank(batch,false)
    const model=batch.finish()
    try {
      for(const x of [10.83,20.07]){
        const ray=new Raycaster(new Vector3(x,5,marketFront-.02),new Vector3(0,-1,0))
        const hit=ray.intersectObject(model.group,true)[0]
        assert.ok(hit && hit.point.y>4.05,'open corner at '+x)
      }
    } finally {model.dispose()}
  })
}
