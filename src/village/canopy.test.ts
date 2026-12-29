import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from './batch'
import { canopy } from './canopy'

for(const low of [false,true])test('No. 13 hood sheds onto the lower slates and clears the door / '+(low?'low':'high'),t=>{
  const b=new Batch(low)
  canopy(b,0x3f7780,0x3f4a61)
  const model=b.finish()
  try{
    const part=(name:string)=>{
      const mesh=model.group.getObjectByName('Headland · '+name)
      assert.ok(mesh instanceof Mesh)
      return mesh
    }
    const roof=part('roof'),frame=part('joinery')
    let triangles=0
    for(const mesh of [roof,frame]){
      const p=mesh.geometry.getAttribute('position'), ix=mesh.geometry.index!
      triangles+=ix.count/3
      const a=new Vector3(),u=new Vector3(),v=new Vector3()
      for(let i=0;i<p.count;i++){
        const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i)
        assert.ok(x<.656 && y<2.457 && z<.711,'lost the original silhouette')
        assert.ok(y>1.925 || x>.433,'brace fouls the open door')
      }
      for(let i=0;i<ix.count;i+=3){
        a.fromBufferAttribute(p,ix.getX(i))
        u.fromBufferAttribute(p,ix.getX(i+1)).sub(a)
        v.fromBufferAttribute(p,ix.getX(i+2)).sub(a)
        assert.ok(u.cross(v).lengthSq()>1e-16,'collapsed face at '+i)
      }
    }
    assert.ok(triangles<(low?340:600),'canopy triangles '+triangles)
    const top=(z:number)=>{
      const ray=new Raycaster(new Vector3(.034,2.6,z),new Vector3(0,-1,0))
      const hit=ray.intersectObject(roof,false)[0]
      assert.ok(hit,'missing slate at '+z)
      return hit.point.y
    }
    const fall=top(.38)-top(.423)
    assert.ok(fall>.027 && fall<.053 && top(.423)>top(.68)+.05,'missing lap or reversed pitch')
    t.diagnostic('triangles '+triangles+' / fall across lap '+fall.toFixed(4)+' m')
  }finally{model.dispose()}
})
