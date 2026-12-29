import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Ray, Vector3 } from 'three'
import { Batch } from './batch'
import { upperRoom } from './upperRoom'

for(const low of [false,true])test('The upstairs lights have separate deep rooms / '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  b.push(14.672,4.05,-80.68,0)
  b.scale(.9,.86,.88)
  b.push(0,0,0,-.11)
  const rooms=[true,false].map(west=>{
    b.push(west?-1.4762:1.4762,3.2,1.92,0)
    const first=b.count, inverse=b.localFrame().invert()
    upperRoom(b,west)
    b.pop()
    return {west,inverse,first,last:b.count}
  })
  b.pop();b.pop()
  assert.ok(b.count<=(low?390:830),'upper rooms exceeded budget '+b.count)
  const model=b.finish()
  try{
    const room=model.group.getObjectByName('Headland · home')
    assert.ok(room instanceof Mesh,'missing room batch')
    const mesh=room.geometry, pos=mesh.attributes.position, index=mesh.index!
    assert.equal(index.count,b.count*3,'an upstairs surface escaped the answering clock')
    for(const {west,inverse,first,last} of rooms){
      const faces:Vector3[][]=[]
      const u=new Vector3(),v=new Vector3(),hit=new Vector3(),ray=new Ray()
      const point=(i:number)=>new Vector3().fromBufferAttribute(pos,index.getX(i)).applyMatrix4(inverse)
      for(let i=first*3;i<last*3;i+=3){
        const a=point(i),c=point(i+1),d=point(i+2)
        assert.ok(u.subVectors(c,a).cross(v.subVectors(d,a)).lengthSq()>1e-13,'collapsed surface '+i)
        for(const p of [a,c,d]){
          const out=west?-p.x:p.x
          assert.ok(out>=-1.3601 && out<=.8001 && p.z<=-.1949 && p.z>=-1.9201 &&
            p.y>=-.4901 && p.y<=.8751,'surface outside room '+i)
        }
        faces.push([a,c,d])
      }
      function nearest(){
        let z=-Infinity
        for(const [a,c,d] of faces)if(ray.intersectTriangle(a,c,d,false,hit))z=Math.max(z,hit.z)
        return z
      }
      // The pitched ceiling, side returns and floor all close the room.
      // The answering hand must be in front of the rail on either sweep.
      for(const x of [-.29,0,.29])for(const y of [-.392,.15,.39])for(const side of [-.61,0,.61]){
        ray.origin.set(x,y,-.215)
        ray.direction.set(side,y*.37,-1).normalize()
        const z=nearest()
        assert.ok(Number.isFinite(z),'open sightline through the house')
        if(west && y>0)assert.ok(z<-.69,'blocked hand or head')
      }
      if(!west){
        // The clay rolls outward above a narrower body. Test both
        // edges inside the return-light band, and clear below the lip.
        ray.direction.set(0,0,-1)
        for(const x of [.08,.2]){
          ray.origin.set(x,-.345,-.215)
          assert.ok(nearest()>-.321,'missing rolled rim')
          ray.origin.y=-.39
          assert.ok(nearest()<-.425,'clay foot wider than the rim')
        }
      }
      // Trace the actual greeting views through the inside of the jambs.
      for(const eye of [new Vector3(16.17,6.525,-72.915),new Vector3(15.85,6.495,-73.415)]){
        ray.origin.copy(eye).applyMatrix4(inverse)
        const visible=(x:number,y:number,z:number,near:number,far:number,label:string)=>{
          ray.direction.set(x,y,z).sub(ray.origin).normalize()
          ray.at((-.210-ray.origin.z)/ray.direction.z,hit)
          assert.ok(Math.abs(hit.x)<.345&&Math.abs(hit.y)<.479,label+' outside aperture')
          const depth=-nearest()
          assert.ok(depth>near && depth<far,label+' obscured at '+depth.toFixed(3))
        }
        if(west){
          visible(-.465,-.04,-.765,.68,.83,'newel')
          visible(-.621,.181,-1.51,1.5,1.52,'tide book')
        }
        else {
          visible(.14,-.406,-.321,.24,.34,'pot')
          visible(.182,-.20,-.316,.23,.39,'leaf')
          visible(-.238,.055,-.637,.49,.65,'lamp')
          visible(-.177,-.298,-.443,.43,.454,'drawer pull')
          visible(.03,-.084,-.933,.89,.96,'linen')
          visible(-.06,.38,-1.89,1.86,1.91,'print')
        }
      }
      if(west){
        ray.origin.set(13.943057,6.772827,-72.479258).applyMatrix4(inverse)
        ray.direction.set(-.26,.072,-1.872).sub(ray.origin).normalize()
        ray.at((-.210-ray.origin.z)/ray.direction.z,hit)
        assert.ok(Math.abs(hit.x)<.345&&Math.abs(hit.y)<.479,'clock outside aperture')
        assert.ok(Math.abs(nearest()+1.872)<.002,'clock lost on the turn')
        // The spindle and raised brass rim both stand clear of the dial.
        ray.origin.set(-.26,.105,-.215)
        ray.direction.set(0,0,-1)
        assert.ok(nearest()>-1.866,'missing spindle')
        ray.origin.x+=.084
        assert.ok(nearest()>-1.866,'missing bezel')
      }
    }
  }finally{model.dispose()}
})
