import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from './batch'
import { housePipe, roundel } from './houseMetal'

for(const low of [true,false])test('the anchor clears the canopy and the shoe turns over a grate / '+(low?'low':'high'),()=>{
  const b=new Batch(low),pipe=2.303,centre=2.915
  roundel(b,0x3f7780)
  b.markMetal(()=>housePipe(b,pipe,3.9,.117))
  const model=b.finish()
  try{
    const mesh=model.group.getObjectByName('Headland · joinery') as Mesh
    const g=mesh.geometry,p=g.getAttribute('position'),ix=g.index!.array
    const metal=g.getAttribute('harborLamps')
    assert.ok(model.group.children.length===1)
    assert.ok(ix.length/3<=(low?720:1230),'hardware triangle budget')
    const a=new Vector3(),u=new Vector3(),v=new Vector3()
    for(let i=0;i<ix.length;i+=3){
      a.fromBufferAttribute(p,ix[i])
      u.fromBufferAttribute(p,ix[i+1]).sub(a)
      v.fromBufferAttribute(p,ix[i+2]).sub(a)
      assert.ok(u.cross(v).lengthSq()>1e-15,'collapsed fitting at '+i)
    }
    let lip=1
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      assert.ok(metal.getZ(i)>.99,'missing iron finish')
      if(x<1)assert.ok(y>2.53&&Math.hypot(x,y-centre)<.384&&z<.146,'badge envelope')
      // Include the back of the rolled lip. The six-sided mouth's
      // lowest vertex curls back to z≈.229 above the forward grate.
      else if(z>.205&&y>.055)lip=Math.min(lip,y)
    }
    const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1))
    function depth(x:number,y:number){
      ray.ray.origin.set(x,y,1)
      const at=ray.intersectObject(mesh,false)[0]
      assert.ok(at,'missing metal at '+[x,y])
      return at.point.z
    }
    const through=depth(0,centre+.192)
    assert.ok(through>.078&&through<.085,'open eye backed by enamel')
    assert.ok(depth(.041,centre+.192)>.106,'eye stands clear')
    assert.ok(depth(0,centre+.109)>depth(0,centre-.075),'stock crosses the shank')
    for(const side of [-1,1]){
      assert.ok(depth(side*.182,centre-.086)>.14,'raised fluke')
      assert.ok(depth(pipe+side*.084,.524)>.07,'mount enters the wall')
    }
    assert.ok(depth(pipe,.566)>depth(pipe,.625)+.009,'flared socket')
    ray.ray.direction.set(0,-1,0)
    function grate(z:number){
      ray.ray.origin.set(pipe,.2,z)
      return ray.intersectObject(mesh,false)[0].point.y
    }
    assert.ok(grate(.391)>grate(.367)+.01,'bar over a recessed channel')
    assert.ok(lip>grate(.391)+.015&&lip<.09,'shoe clears the grate')
  }finally{model.dispose()}
})
