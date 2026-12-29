import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Matrix4, Mesh, Raycaster, Vector3 } from 'three'
import { Batch } from './batch'
import { streetWall } from './facade'
import { cottage } from './shed'
import { threshold } from './threshold'

// Test the submitted triangles, including the same culling and scale as
// the quay. Check either face so an inward-facing partition cannot hide.
function doorway(low:boolean,mode:'solid'|'cut'|'cottage') {
  const b=new Batch(low)
  b.push(14*.973+1.05,4.05,-80.68,0)
  b.scale(.9,.86,.88)
  const frame=b.localFrame().multiply(new Matrix4().makeRotationY(-.11))
    .multiply(new Matrix4().makeTranslation(0,0,1.92))
  if(mode==='cottage')cottage(b,-.11,4.84,3.84,4.11,11,true,true)
  else{
    b.push(0,0,0,-.11)
    const open=mode==='cut'
    if(open)streetWall(b,4.84,3.84,-.4,4.11,0xb5a191,'stone')
    else b.box(0,1.855,0,4.84,4.51,3.84,0xb5a191)
    b.facade(4.84,4.11,3.84,0xb5a191,'stone',11,false,open)
    if(open)streetWall(b,4.948,3.954,-.0195,.3375,0x62595a,'stone')
    else b.box(0,.159,0,4.948,.357,3.954,0x62595a)
    // Witness at the hall's rear datum. A deep solid jamb would catch
    // the oblique rays before they reached the ends of this plane.
    b.quad([-2.35,0,-1.66],[2.35,0,-1.66],[2.35,4,-1.66],[-2.35,4,-1.66],0x777777)
    b.pop()
  }
  b.pop()
  const model=b.finish()
  if(mode==='cottage')threshold(b,model.group)(1)
  const walls=model.group.children.filter((m):m is Mesh=>m instanceof Mesh&&
    / · (stone|lime|roof|schist|joinery)$/.test(m.name))
  for(const wall of walls) {
    assert(!Array.isArray(wall.material))
    wall.material.side=DoubleSide
  }
  const inverse=frame.clone().invert()
  const ray=new Raycaster(),end=new Vector3()
  return {
    hit(x:number,y:number,toX=x,toY=y,checkWinding=false){
      ray.ray.origin.set(x,y,.119).applyMatrix4(frame)
      end.set(toX,toY,-3.58).applyMatrix4(frame)
      ray.ray.direction.copy(end).sub(ray.ray.origin).normalize()
      const first=ray.intersectObjects(walls,false)[0]
      if(checkWinding)assert.ok(first?.face&&first.face.normal.dot(ray.ray.direction)<0,'reversed reveal')
      return first?first.point.applyMatrix4(inverse).z:-Infinity
    },
    dispose:model.dispose
  }
}

for(const low of [false,true]) {
  test('A real opening preserves the front and exposes the full hall on '+(low?'low':'high'),()=>{
    const before=doorway(low,'solid'),after=doorway(low,'cut')
    try{
      assert(Math.abs(before.hit(0,1.1))<.00002,'missing control wall')
      assert(Math.abs(before.hit(0,.28)-.057)<.00002,'missing control plinth')
      for(const x of [-.355,-.20,0,.20,.355])for(const y of [.242,.26,.334,.36,.87,1.49,1.909]){
        assert(Math.abs(after.hit(x,y)+3.58)<.00002,'wall across opening at '+[x,y])
      }
      for(const x of [-2.2,.92])for(const y of [.252,2.62]){
        assert(Math.abs(after.hit(0,1.05,x,y)+3.58)<.00002,'deep partition')
      }
      for(const x of [-1.93,-.49,.53,1.93])for(const y of [.19,1.07,2.42,3.87]){
        assert(Math.abs(before.hit(x,y)-after.hit(x,y))<.00002,'shifted surrounding facade')
      }
      for(const x of [-.357,.357])assert(Math.abs(after.hit(x,1.18)-.014)<.00002,'missing jamb skin')
      assert(Math.abs(after.hit(0,1.911)-.014)<.00002,'missing crest')
      assert(Math.abs(after.hit(0,.239)-.057)<.00002,'missing plinth')
    }finally{before.dispose();after.dispose()}
  })
  test('All four sashes pierce both wall layers and have continuous returns on '+(low?'low':'high'),()=>{
    const shell=doorway(low,'cut')
    try{
      for(const x of [-1.4762,1.4762])for(const y of [1.21,3.20]){
        for(const u of [-.405,0,.405])for(const v of [-.541,0,.541]){
          assert.ok(Math.abs(shell.hit(x+u,y+v)+3.58)<.00002,'blocked sash at '+[x+u,y+v])
        }
        for(const [u,v] of [[-.406,0],[.406,0],[0,-.542],[0,.542]]){
          const dx=Math.sign(u), dy=Math.sign(v)
          const rim=shell.hit(x+u+.001*dx,y+v+.001*dy)
          assert.ok(Math.abs(rim-.014)<.00002,'missing window rim at '+[x+u,y+v])
          // Aim from 65 mm inside the opening through a point on the
          // return, then extend that ray to the helper's rear plane.
          const a=x+u-.065*dx, b=y+v-.065*dy
          for(const depth of [.012,-.002,-.095,-.208]){
            const step=.065*(.119+3.58)/(.119-depth)
            const hit=shell.hit(a,b,a+step*dx,b+step*dy,true)
            assert.ok(Math.abs(hit-depth)<.00004,'broken return at '+[x+u,y+v,depth,hit])
          }
        }
      }
    }finally{shell.dispose()}
  })
  test('The assembled house has no blocking shell behind the open leaf on '+(low?'low':'high'),()=>{
    const house=doorway(low,'cottage')
    try{
      for(const x of [-.31,0,.31])for(const y of [.27,.326,.39,.9,1.52,1.87]){
        const depth=house.hit(x,y)
        assert(depth<-.07,'opaque face across entrance at '+[x,y,depth])
      }
    }finally{house.dispose()}
  })
}
