import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, MeshBasicMaterial, ShaderLib, Vector3, type WebGLRenderer } from 'three'
import { Batch, type Point } from './batch'
import { RoomMapping } from './roomMapping'
import { sash } from './windows'

// Keep the back grids shared, as required by RoomMapping. Expand each
// foreground sheet into its original separate four-corner panels.
class SeparatePanels extends Batch {
  private wall=false
  override roomGrid(...args:Parameters<Batch['roomGrid']>) {
    this.wall=true
    super.roomGrid(...args)
    this.wall=false
  }
  override roomPanels(...args:Parameters<Batch['roomPanels']>) {
    if(this.wall)return super.roomPanels(...args)
    const [nx,ny,color,mat,sample]=args,p=new Vector3()
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
      const gain:number[]=[]
      const corner=(u:number,v:number):Point=>{
        gain.push(sample(u,v,p))
        return [p.x,p.y,p.z]
      }
      this.panel(corner(i,j),corner(i+1,j),corner(i+1,j+1),corner(i,j+1),color,gain,mat)
    }
  }
}

function windows(b:Batch) {
  b.rooms=new RoomMapping(b.low)
  b.push(9.25,4.05,-79.86,.09)
  b.scale(.9,.86,.88)
  const add=(seed:number,x:number,y:number,z:number,w:number,h:number,west=false)=>
    sash(b,{seed,x,y,z,w,h,west,lit:true,home:false,yaw:0,shutters:h>.74})
  add(13,-.9248,1.21,1.585,.518,.932)
  add(13,.9248,1.21,1.585,.518,.932)
  add(3,-1.38165,1.21,1.56,.77,1.04)
  add(3,0,.342,0,.5,.61,true)
  add(7,1.5738,1.21,1.855,.77,1.04)
  b.pop()
  const scene=b.finish()
  const mesh=scene.group.getObjectByName('Headland · lit') as Mesh
  const material=mesh.material
  assert.ok(material instanceof MeshBasicMaterial)
  const shader={...ShaderLib.basic,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
  material.onBeforeCompile(shader,{} as WebGLRenderer)
  const [a,bound,c,d]=shader.uniforms.shopRange.value as number[]
  assert.ok(0<a && a<bound && bound<c && c<d)
  const light=(i:number)=>i>=a&&i<bound ? 1 : i>=c&&i<d ? 2 : 0
  return {g:mesh.geometry,light,dispose:scene.dispose}
}

for(const low of [false,true])test('shared folds keep ordered room corners and both light clocks, low='+low,()=>{
  const old=windows(new SeparatePanels(low)),shared=windows(new Batch(low))
  try{
    const a=old.g.index!,b=shared.g.index!
    assert.equal(a.count,b.count)
    const saved=old.g.attributes.position.count-shared.g.attributes.position.count
    assert.ok(saved>=(low?40:190),'expected shared curtain folds')
    for(let k=0;k<a.count;k++){
      const i=a.getX(k),j=b.getX(k)
      assert.equal(old.light(i),shared.light(j),'wrong shop light at corner '+k)
      for(const name of ['position','color','roomIndex']){
        const p=old.g.attributes[name],q=shared.g.attributes[name]
        for(let n=0;n<p.itemSize;n++)
          assert.equal(p.array[i*p.itemSize+n],q.array[j*q.itemSize+n],name+' at corner '+k)
      }
    }
  }finally{old.dispose();shared.dispose()}
})
