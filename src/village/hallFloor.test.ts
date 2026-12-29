import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from './batch'
import { hallFloor } from './hallFloor'

for(const low of [false,true])test('sill, floorboards and inner saddle share a continuous bearing / '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  b.behindDoor(()=>hallFloor(b))
  const model=b.finish()
  try{
    const mesh=model.group.getObjectByName('Headland · home') as Mesh
    const g=mesh.geometry,p=g.getAttribute('position'),band=g.getAttribute('homeBand')
    const ix=g.index!.array
    assert.ok(model.group.children.length===1&&g.drawRange.count===0)
    assert.ok(ix.length/3<=(low?325:500),'floor triangle budget')
    const a=new Vector3(),u=new Vector3(),v=new Vector3()
    for(let i=0;i<ix.length;i+=3){
      a.fromBufferAttribute(p,ix[i])
      u.fromBufferAttribute(p,ix[i+1]).sub(a)
      v.fromBufferAttribute(p,ix[i+2]).sub(a)
      assert.ok(u.cross(v).lengthSq()>1e-15,'collapsed threshold triangle '+i)
    }
    for(let i=0;i<p.count;i++){
      assert.ok(band.getX(i)===3&&p.getZ(i)<=.12101&&p.getZ(i)>=-3.58001)
      assert.ok(p.getY(i)>=.24099&&p.getY(i)<=.25001,'outside the floor level')
      if(p.getZ(i)> -1.401)assert.ok(p.getX(i)>=-.94601,'floor through the west partition')
    }
    model.setReply(1,14,19,-1,0,1)
    const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0))
    function height(x:number,z:number){
      ray.ray.origin.set(x,.4,z)
      const p=ray.intersectObject(mesh,false)[0]?.point
      assert.ok(p,'floor gap at '+[x,z])
      return p.y
    }
    assert.ok(height(0,.1209)<.2412&&height(0,.093)>.2499,'roll above the quay step')
    assert.ok(height(-.402,-.066)>.2499,'stone must cover the splayed reveal')
    for(const z of [-.071,-.21,-.735,-1.399]){
      assert.ok(height(-.9459,z)>.2483&&height(-.924,z)>.2499,'open edge beneath the skirting')
    }
    if(!low)assert.ok(height(-.47,-.576)<.2485,'preserve the stagger of the earlier joint')
    for(const h of [height(-.09,-.943),height(-1.16,-2.305),height(.013,-.32)]){
      assert.ok(h>.2483&&h<.2485,'tongue must remain just below the board')
    }
    const lip=height(.018,-.32)
    assert.ok(lip>.2487&&lip<.2494&&height(.037,-.32)>.2499,'rubbed edge')
    for(const x of [-.815,-.624,-.34,.235])assert.ok(height(x,-1.46)>.2486,'saddle bearing')
    assert.ok(height(-.34,-1.46)<height(.235,-1.46)-.0005,'worn path across saddle')
    for(const x of [-1.87,-1.25,-.77])assert.ok(height(x,-3.23)>.2483,'dresser bearing')
    // Follow the path a boot takes under the first lamp to the rear room.
    for(let i=0;i<68;i++){
      const z=.083-.049*i
      assert.ok(height(.29*z,z)>.2483,'unseated board at '+z)
    }
    model.setReply(0)
    assert.ok(g.drawRange.count===0,'floor must leave the closed draw')
  }finally{model.dispose()}
})
