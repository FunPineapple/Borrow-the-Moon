import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from './batch'
import { sash } from './windows'

// Use the actual front and the story sash proportions. A bar in front
// of a hand, a pane gap or a proud pane all survive triangle counts.
for(const low of [false,true])test('the answering sash has clear sight lines between its stepped rails / '+(low?'low':'high'),()=>{
  const b=new Batch(low),x=-1.4762,y=3.2
  sash(b,{x,y,z:0,yaw:0,w:.77,h:1.04,seed:11,home:true,lit:false,shutters:true})
  const model=b.finish()
  try{
    const part=(name:string)=>model.group.getObjectByName('Headland · '+name) as Mesh
    const timber=part('joinery'),glass=part('pane'),stone=part('schist')
    const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1))
    const hit=(body:Mesh,u:number,v:number)=>{
      ray.ray.origin.set(x+u,y+v,1)
      return ray.intersectObject(body,false)[0]?.point.z
    }
    const depth=hit(glass,-.15,.2)
    assert.ok(Math.abs(depth+.143)<.0001,'upper glass is behind the masonry')
    for(const [u,v] of [[-.15,.2],[.153,.31],[.207,.19],[.181,-.33]]){
      assert.ok(hit(timber,u,v)===undefined&&hit(stone,u,v)===undefined,'wave and lantern clear the frame')
      const track=v<-.182?-.174:depth
      assert.ok(Math.abs(hit(glass,u,v)-track)<.0001,'continuous glass on both tracks')
    }
    const divider=hit(timber,0,.121),rail=hit(timber,.11,-.182)
    assert.ok(rail>divider&&divider>depth,'meeting rail stands above the glazing bars')
    assert.ok(hit(timber,.36,0)>hit(timber,.332,0),'sloping putty returns to glass')
    assert.ok(hit(stone,.1,-.56)>rail,'drip clears the opening')
    assert.ok(hit(stone,.1,.55)>depth,'lintel shades the head')
    for(const side of [-1,1])for(const v of [-.321,.312]){
      const cheek=hit(stone,side*.402,v)
      assert.ok(Math.abs(cheek-.215)<.0001,'stone bears the shutter iron')
      assert.ok(hit(timber,side*.394,v)>.28,'pin on the moving axis')
      // The tapered iron starts inside the stone and reaches the pin.
      ray.ray.direction.set(side,0,0)
      for(const z of [cheek-.002,.229,.249,.263]){
        ray.ray.origin.set(x,y+v,z)
        const hits=ray.intersectObject(timber,false)
        assert.ok(hits.some(h=>h.distance>.38&&h.distance<.41),'unsupported pintle')
      }
      ray.ray.direction.set(0,0,-1)
    }
  }finally{model.dispose()}
})

for(const low of [false,true])test('kitchen and attic lights sit in separate rebated sashes / '+(low?'low':'high'),()=>{
  const b=new Batch(low)
  sash(b,{x:1.4762,y:1.21,z:0,yaw:0,w:.77,h:1.04,seed:11,home:false,lit:false,shutters:true})
  sash(b,{x:0,y:.342,z:0,yaw:0,w:.5,h:.61,seed:11,home:true,lit:false,shutters:false})
  const model=b.finish()
  try{
    const glass=model.group.getObjectByName('Headland · pane') as Mesh
    const wood=model.group.getObjectByName('Headland · joinery') as Mesh
    const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1))
    for(const small of [false,true]){
      const x=small?0:1.4762,y=small?.342:1.21
      const depth=(mesh:Mesh,u:number,v:number)=>{
        ray.ray.origin.set(x+u,y+v,1)
        return ray.intersectObject(mesh,false)[0]?.point.z
      }
      const clear=small?.209:.326
      for(const upper of [false,true]){
        const v=upper?.141:-.14,track=small?(upper?-.078:-.095):(upper?-.143:-.174)
        for(const side of [-1,1]){
          assert.ok(Math.abs(depth(glass,side*.1,v)-track)<.0001,'seated glass')
          assert.ok(depth(wood,side*(clear-.004),v)===undefined,'clear to the inside edge')
          const putty=depth(wood,side*(clear+.004),v)
          assert.ok(putty>track&&putty<track+.013,'bedded putty touches glass')
        }
        assert.ok(depth(wood,0,v)>track,'bars stand proud on both tracks')
      }
    }
  }finally{model.dispose()}
})

test('the market transom curves below its stone arch and the net store takes single lights',()=>{
  const b=new Batch()
  sash(b,{x:0,y:0,z:0,yaw:0,w:.77,h:1.04,seed:18,home:false,lit:false,shutters:true})
  sash(b,{x:2,y:0,z:0,yaw:0,w:.518,h:.932,seed:13,home:false,lit:false,shutters:true})
  const model=b.finish()
  try{
    const timber=model.group.getObjectByName('Headland · joinery') as Mesh
    const covered=(x:number,y:number)=>new Raycaster(new Vector3(x,y,1),new Vector3(0,0,-1))
      .intersectObject(timber,false).length>0
    assert.ok(!covered(.11,.433)&&covered(.284,.433),'arched head')
    assert.ok(covered(0,.22)&&!covered(0,-.2),'paired upper panes and one clear lower pane')
    assert.ok(!covered(2,.23)&&!covered(2,-.2),'no bar across narrow glass')
    const p=new Vector3(),u=new Vector3(),v=new Vector3()
    for(const name of ['joinery','schist']){
      const g=(model.group.getObjectByName('Headland · '+name) as Mesh).geometry
      const positions=g.getAttribute('position'),ix=g.index!
      for(let i=0;i<ix.count;i+=3){
        p.fromBufferAttribute(positions,ix.getX(i))
        u.fromBufferAttribute(positions,ix.getX(i+1)).sub(p)
        v.fromBufferAttribute(positions,ix.getX(i+2)).sub(p)
        assert.ok(u.cross(v).lengthSq()>1e-13,'collapsed '+name+' at '+i)
      }
    }
  }finally{model.dispose()}
})
