import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Box3, Camera, DoubleSide, Group, Matrix4, Mesh, Raycaster, Scene, ShaderMaterial,
  Vector3, type Intersection, type WebGLRenderer
} from 'three'
import { Batch, type Point } from '../batch'
import { pierLight, tableLight } from './lamps'
import { installGlass } from './optics'
import { practicals } from './practicalMap'

// Model the furniture in its own frame, just as the stall, net rail and cart do.
type Placement={base:Point,height?:number,yaw?:number,upper?:boolean,frame?:[...Point,number]}
const lamps:Placement[]=[
  {base:[11.63,2.663,-68.426],height:1.64}, {base:[19.27,2.663,-68.426],height:1.64},
  ...[[-3.33,-63.96],[4.14,-64.35],[10.66,-64.21],[20.44,-64.23],[27.68,-64.07]]
    .map(([x,z]):Placement=>({base:[x,4.05,z],height:1.92})),
  {base:[32.64,6.61,-80.38],height:2.02}, {base:[38.22,8.45,-84.38],height:2.02,upper:true},
  {base:[11.715,3.03,-66.98]}, {base:[-1.796,4.052,-64.565]},
  {base:[1.281,.876,.311],frame:[22.54,4.045,-67.79,-.219]},
  {base:[-.968,.879,.241],frame:[8.12,4.051,-66.494,.286]},
  {base:[.733,1.115,.365],yaw:-.35,frame:[9.3,4.066,-74.65,-.32]}
]

function center({base,height,frame}:Placement){
  const p=new Vector3(...base)
  p.y+=height??.202
  if(frame)p.applyMatrix4(new Matrix4().makeRotationY(frame[3]).setPosition(frame[0],frame[1],frame[2]))
  return p
}

function glazing({height,frame,yaw=0}:Placement){
  return height ? {n:6,phase:.228,half:.173,base:.150,top:.202}
    : {n:8,phase:.41+yaw+(frame?.[3]??0),half:.122,base:.091,top:.096}
}

function build(b:Batch,lamp:Placement){
  const {base,frame,height,upper}=lamp
  if(frame)b.push(...frame)
  const lit=b.cursor('lit'),halo=b.cursor('halo')
  if(height)pierLight(b,...base,height,upper)
  else tableLight(b,...base,lamp.yaw)
  // Sample the spill on the paving or tabletop beside the foot.
  const stone=b.cursor('stone'),[x,y,z]=base
  b.tri([x+.32,y,z],[x+.32,y,z+.02],[x+.34,y,z],0x777777)
  if(frame)b.pop()
  return {lamp,lit,end:b.cursor('lit'),halo,haze:b.cursor('halo')-halo,stone}
}

for(const low of [false,true])test('Burners, halos and pools stay seated on '+(low?'low':'high'),()=>{
  const batch=new Batch(low),fixtures=lamps.map(lamp=>build(batch,lamp))
  const model=batch.finish()
  try{
    const layer=(key:string)=>model.group.getObjectByName('Headland · '+key) as Mesh
    const lit=layer('lit'),metal=layer('joinery'),p=lit.geometry.getAttribute('position')
    const haloGeometry=layer('halo').geometry
    const glow=haloGeometry.getAttribute('burner'),tint=haloGeometry.getAttribute('color')
    const spill=layer('stone').geometry.getAttribute('harborLamps')
    assert.equal(model.group.children.length,4)
    for(const {lamp,lit:first,end,halo,haze,stone} of fixtures){
      const post=!!lamp.height,origin=center(lamp),id=' at x='+origin.x.toFixed(3)
      const radius=post?.008:.005,height=post?.010:.007
      const foot=origin.clone()
      foot.y-=post?.086:.062
      const bounds=new Box3(),v=new Vector3()
      let reach=0
      for(let i=first;i<end;i++){
        v.fromBufferAttribute(p,i).sub(foot)
        bounds.expandByPoint(v)
        reach=Math.max(reach,Math.hypot(v.x,v.z))
      }
      bounds.getCenter(v)
      assert.ok(Math.hypot(v.x,v.z)<.001 && reach>=radius-.0002 && reach<=radius+.0002,'ember radius or axis'+id)
      assert.ok(Math.abs(bounds.min.y)<.003 && Math.abs(bounds.max.y-bounds.min.y-height)<.001,'ember height'+id)

      // The hot cap closes the jet. Probe out across that join from all sides.
      for(let j=0;j<8;j++){
        const a=.19+j*Math.PI/4
        for(const r of [.32,.72,1.12]){
          const above=new Vector3(r*radius*Math.sin(a),.014,r*radius*Math.cos(a)).add(foot)
          const ray=new Raycaster(above,new Vector3(0,-1,0),0,.035)
          const hot=ray.intersectObject(lit,false).length>0
          assert.ok(hot || (r>.5 && ray.intersectObject(metal,false).length>0),'open jet'+id)
        }
      }
      // The vertical bars meet every post corner and alternate portable corners.
      const {n,phase,base,top}=glazing(lamp)
      const mid=(base+top)*.5
      for(let j=0;j<n;j+=post?1:2){
        const a=phase+j*2*Math.PI/n
        const ray=new Raycaster(origin,new Vector3(Math.sin(a),0,Math.cos(a)),mid-.015,mid+.024)
        assert.ok(ray.intersectObject(metal,false).length>0,'unframed pane corner '+j+id)
      }
      assert.equal(haze,post?8:4,'halo count'+id)
      if(!post)origin.y+=.006
      for(let i=halo;i<halo+haze;i++){
        assert.ok(v.fromBufferAttribute(glow,i).distanceTo(origin)<.00002,'halo axis'+id)
        assert.ok(glow.getW(i)>.1 && glow.getW(i)<.23,'lens offset'+id)
        assert.ok(tint.getX(i)>tint.getZ(i),'warm halo'+id)
      }
      assert.ok(spill.getX(stone)>(post?.1:.24) && spill.getY(stone)===0,'steady pool'+id)
    }
  }finally{model.dispose()}
})

test('A single glass draw encloses every burner, including the rotated work lights',()=>{
  const group=new Group(),dispose=installGlass(group)
  try{
    assert.equal(group.children.length,1)
    const mesh=group.children[0]
    assert.ok(mesh instanceof Mesh && mesh.material instanceof ShaderMaterial)
    const mat=mesh.material,origin=mesh.geometry.getAttribute('origin')
    assert.ok(mat.transparent && !mat.depthWrite && (mat.side!==DoubleSide || mat.forceSinglePass))
    for(const [x,y,z] of practicals)
      assert.ok(lamps.some(l=>center(l).distanceTo(new Vector3(x,y,z))<.00001),'orphan practical at '+x)
    for(const lamp of lamps){
      const p=center(lamp),{n,phase,half,base,top}=glazing(lamp)
      // Opposite corners exercise both triangles, taper and the joints at the bars.
      for(let i=0;i<n;i++)for(const t of [.025,.975]){
        const offset=(1-2*t)*Math.PI/n,a=phase+(2*i+1)*Math.PI/n+offset
        const dir=new Vector3(Math.sin(a),0,Math.cos(a))
        const eye=p.clone().addScaledVector(dir,.28)
        eye.y+=(2*t-1)*half
        const hits:Intersection[]=new Raycaster(eye,dir.negate(),0,.28).intersectObject(mesh,false)
        const id=' at x='+p.x.toFixed(3)+' pane '+i
        assert.equal(hits.length,1,'pane coverage'+id)
        const r=base+(top-base)*t
        const depth=r*Math.cos(Math.PI/n)/Math.cos(offset)
        assert.ok(Math.abs(.28-hits[0].distance-depth)<.00002,'pane fit'+id)
        const {a:u,b:v,c:w}=hits[0].face!
        for(const j of [u,v,w]){
          assert.ok(new Vector3().fromBufferAttribute(origin,j).distanceTo(p)<.00002,'optical axis'+id)
          assert.ok(Math.abs(origin.getW(j)-half)<.00002,'optical scale'+id)
        }
      }
    }
  }finally{dispose()}
  assert.equal(group.children.length,0)
})

test('The glass clock holds in reduced motion and resumes on the same mesh',()=>{
  const group=new Group(),sim={time:0},controls={reduced:false}
  const dispose=installGlass(group,sim,controls)
  try{
    const mesh=group.children[0]
    assert.ok(mesh instanceof Mesh && mesh.material instanceof ShaderMaterial)
    const mat=mesh.material,scene=new Scene(),camera=new Camera()
    const draw=(time:number)=>{
      sim.time=time
      mesh.onBeforeRender({} as WebGLRenderer,scene,camera,mesh.geometry,mat,group)
      const value=mat.uniforms.clock.value
      assert.ok(Number.isFinite(value))
      return value
    }
    assert.notEqual(draw(1),draw(2))
    controls.reduced=true
    const held=draw(3)
    assert.equal(draw(4),held)
    controls.reduced=false
    assert.notEqual(draw(5),held)
  }finally{dispose()}
})
