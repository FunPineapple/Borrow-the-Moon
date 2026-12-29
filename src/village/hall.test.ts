import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { near } from '../camera/track'
import { Batch } from './batch'
import { entrance } from './domestic'
import { threshold } from './threshold'

for(const low of [false,true])test('the open hall has a clear passage and the closed door hides it / '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  b.push(14.672,4.05,-80.68,0)
  b.scale(.9,.86,.88)
  b.push(0,0,0,-.11)
  const frame=b.localFrame().multiply(new Matrix4().makeTranslation(0,0,1.92))
  const inverse=frame.clone().invert()
  entrance(b,3.84,11,0x3f7780,0x3f4a61,true,true)
  b.pop()
  b.pop()
  const model=b.finish()
  try{
    const mesh=model.group.getObjectByName('Headland · home') as Mesh
    const g=mesh.geometry,ix=g.index!,p=g.getAttribute('position'),bands=g.getAttribute('homeBand')
    const closed=g.drawRange.count,stop=ix.count-18
    assert.ok(stop>closed && (stop-closed)/3<=(low?1300:2200),'entrance budget')
    const move=threshold(b,model.group),v=new Vector3()
    const original=p.array.slice()
    for(const angle of [0,.01,.25,.5,.75,1,.41,0,1]){
      move(angle)
      model.setReply(1,14,19,-1,0,angle)
      assert.ok(angle ? g.drawRange.count>=ix.count : g.drawRange.count===closed)
      for(let i=closed;i<stop;i++){
        const k=ix.getX(i)
        v.fromBufferAttribute(p,k)
        assert.ok(v.equals(new Vector3().fromArray(original,3*k)),'fixed wall moved with the door')
        assert.equal(bands.getX(k),3)
        v.applyMatrix4(inverse)
        assert.ok(v.z>=-3.581&&v.z<=.1211&&v.y>=.239&&v.y<=2.681&&v.x>=-2.241&&v.x<=.941,
          'hall outside the cottage at '+v.toArray())
        if(v.z> -1.401)assert.ok(v.x>=-.9461,'vestibule entered the west window bay')
      }
      // The inner panes and rail occupy the end of the same draw. No
      // vertex of the leaf may cross the hall lighting boundary.
      for(let i=stop;i<ix.count;i++){
        v.fromBufferAttribute(p,ix.getX(i)).applyMatrix4(inverse)
        assert.ok(v.z>.1215,'moving leaf entered the hall light at '+v.toArray())
      }
    }
    const ray=new Raycaster()
    function cast(from:Vector3,x:number,y:number,z:number){
      ray.set(from,new Vector3(x,y,z).applyMatrix4(frame).sub(from).normalize())
      const hits=ray.intersectObject(mesh,false)
      assert.ok(hits.length,'unsealed hall')
      if(z===-3.58){
        const last=hits[hits.length-1].point.clone().applyMatrix4(inverse)
        assert.ok(Math.abs(last.z-z)<.001,'missing back wall at '+last.toArray())
      }
      return hits[0].point.applyMatrix4(inverse)
    }
    // Check both heights of opening. The narrower original outside
    // stone is lower than the 1.935 m inner lintel.
    for(const x of [-.28,0,.12])for(const y of [.47,1.18,1.50,1.88]){
      const at=cast(new Vector3(x,y,.119).applyMatrix4(frame),x,y,-3.58)
      assert.ok(at.z< -3.57,'obstruction through both doorways at '+at.toArray())
    }
    // At the peg centre the hanging towel may precede the back wall.
    const cloth=cast(new Vector3(-.127,1.18,.119).applyMatrix4(frame),-.127,1.18,-3.58)
    assert.ok(cloth.z< -3.40,'obstruction in front of towel at '+cloth.toArray())
    // The lining and its skirting close the hall beside the reveal,
    // both glazed leaves and the back of the west case.
    for(const z of [-.071,-.13,-.143,-.174,-.21,-.62,-1.24]){
      for(const y of [.251,.39,.416,1.334,2.42,2.679]){
        const at=cast(new Vector3(-.62,y,z).applyMatrix4(frame),-1.055,y,z)
        assert.ok(Math.abs(at.x+(y<.391?.924:.946))<.0001,'gap in the west lining at '+[y,z])
      }
    }
    for(const eye of [new Vector3(16.17,6.525,-72.915),new Vector3(15.85,6.495,-73.415)]){
      const peg=cast(eye,-.844,1.559,-1.296)
      assert.ok(peg.z> -1.30&&peg.z< -1.27,'lead peg hidden by the partition')
    }
    for(const x of [-.61,-.26,.09])for(const y of [.47,1.65,2.463]){
      const at=cast(new Vector3(x,y,-.10).applyMatrix4(frame),x,y,-3.58)
      assert.ok(at.z< -3.57,'passage too narrow or too low at '+at.toArray())
    }
    // A ray from the phone's pullback just clears the worn saddle and
    // must hit the jamb. Also check the quieter hollow at the right.
    const phone=new Vector3(2.48235247,3.05183072,7.62722520).applyMatrix4(frame)
    const foot=cast(phone,-.82,.24997,-1.41247)
    assert.ok(Math.abs(foot.x+.82)<.002&&Math.abs(foot.z+1.41247)<.002,'under left jamb')
    for(const x of [-.82,.24]){
      const from=new Vector3(x+(x<0?.06:-.06),.249992,-1.416).applyMatrix4(frame)
      const base=cast(from,x,.249992,-1.416)
      assert.ok(Math.abs(base.x-x)<.0001,'saddle not seated at '+x)
    }
    const views=[new Vector3(16.17,6.58,-72.915),new Vector3(15.85,6.55,-73.30)]
    for(const aspect of [390/844,.75,1.27,16/9]){
      for(const run of [0,.35,.65,.85,1]){
        const {x,y,z}=near(aspect,run)
        const eye=new Vector3(x,y,z)
        const at=cast(eye,0,1.09,.121)
        assert.ok(at.z< -1.52,'centre view stopped in the passage at '+at.toArray())
        // The raised 5:4 camera passes the sconce before the final step.
        if(run===(aspect===1.27?.85:1))views.push(eye)
      }
    }
    for(const eye of views){
      const at=cast(eye,-1.10,1.39,-2.60)
      assert.ok(at.distanceTo(new Vector3(-1.10,1.43,-2.60))<.09,'sconce hidden at '+at.toArray())
    }
  }finally{model.dispose()}
})
