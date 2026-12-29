import assert from 'node:assert/strict'
import test from 'node:test'
import {
  BufferGeometry, Camera, Group, Matrix4, Mesh, MeshStandardMaterial,
  Scene, ShaderLib, Texture, Vector2, Vector3, type WebGLRenderer,
} from 'three'
import { shareWeather } from '../sky/weather'
import { Batch } from './batch'
import { sash } from './windows'
import { sashFragment, sashVertex } from './roomLights'
import { kitchen, LATCH_END, LEFT_SASH_DELAY } from './kitchen'
import { glazing } from './pane'

test('the glass follows the sky through movement, a changed scene and recompilation',()=>{
  const scene=new Scene(), camera=new Camera(), renderer={} as WebGLRenderer
  const material=new MeshStandardMaterial({vertexColors:true})
  const g=new BufferGeometry(), mesh=new Mesh(g,material), group=new Group()
  const weather={
    cloudTransfer:{value:new Texture()},drift:{value:new Vector3()},dusk:{value:.91},
    transmission:{value:.6},centroid:{value:new Vector2()},
  }
  const release=shareWeather(scene,weather)
  glazing(material,{value:.13},new Matrix4())
  const compile=()=>{
    const shader={...ShaderLib.standard,uniforms:{}} as Parameters<typeof material.onBeforeCompile>[0]
    material.onBeforeCompile(shader,renderer)
    assert.ok(shader.fragmentShader.includes('textureLod(cloudTransfer'))
    assert.ok(shader.fragmentShader.includes('#include <tonemapping_fragment>'))
    assert.ok(shader.fragmentShader.includes('#include <fog_fragment>'))
    assert.ok(!shader.fragmentShader.includes('#include <lights_fragment_begin>'))
    return shader.uniforms
  }
  try {
    const uniforms=compile()
    const draw=(s:Scene)=>material.onBeforeRender(renderer,s,camera,g,mesh,group)
    draw(scene)
    assert.ok(uniforms.cloudTransfer.value===weather.cloudTransfer.value)
    weather.drift.value.set(.07,-.03,.05)
    weather.dusk.value=.74
    draw(scene)
    assert.ok(uniforms.drift.value.equals(weather.drift.value))
    assert.equal(uniforms.dusk.value,.74)
    draw(new Scene())
    assert.ok(uniforms.cloudTransfer.value===null)
    const restored=compile()
    draw(scene)
    assert.ok(restored.cloudTransfer.value===weather.cloudTransfer.value)
    assert.ok(restored.drift.value.equals(weather.drift.value))
  } finally {release();weather.cloudTransfer.value.dispose();material.dispose();g.dispose()}
})

test('only the latch and two pools of haze remain, behind real glass and in front of the bulbs',()=>{
  const p:number[]=[],c:number[]=[],uv:number[]=[],i:number[]=[]
  kitchen(new Matrix4(),{p,c,uv,i})
  assert.equal(c.length,p.length)
  assert.equal(uv.length*3,p.length*2)
  assert.ok(i.length===76*3,'the latch and two 4 by 4 halos share one draw')
  const a=new Vector3(),u=new Vector3(),v=new Vector3()
  for(let j=0;j<i.length;j+=3){
    a.fromArray(p,i[j]*3)
    u.fromArray(p,i[j+1]*3).sub(a)
    v.fromArray(p,i[j+2]*3).sub(a)
    assert.ok(u.cross(v).z>1e-7,'folded or collapsed light cell')
  }
  let west=0,east=0
  for(let j=0;j<p.length/3;j++){
    const delay=-uv[2*j], energy=uv[2*j+1]
    assert.ok(energy>=0&&energy<2)
    if(delay<LATCH_END)continue
    const x=p[3*j],y=p[3*j+1]+1.99,z=p[3*j+2]
    const left=delay>LEFT_SASH_DELAY
    const dx=x-(left?.2892:2.9524+.1248),dy=y-(left?.42:.057)
    assert.ok(z<-.174 && z>(left?-.9:-.458))
    assert.ok(Math.abs(dx)<=.286 && Math.abs(dy)<=.286)
    if(Math.abs(dx)+Math.abs(dy)<1e-5)assert.ok(energy>.082)
    if(Math.max(Math.abs(dx),Math.abs(dy))>.28)assert.equal(energy,0)
    if(left)west++
    else east++
  }
  assert.equal(west,25)
  assert.equal(east,25)
})

test('real sashes keep the stair light, landing and two kitchen clocks independent',()=>{
  const b=new Batch(true)
  for(const home of [true,false])for(const sign of [-1,1]){
    sash(b,{x:sign*1.4762,y:home?3.2:1.21,z:1.92,yaw:0,w:.77,h:1.04,
      seed:11,home,lit:false,shutters:true})
  }
  const model=b.finish()
  try {
    const house=model.group.getObjectByName('Headland · home') as Mesh
    const {position,homeBand}=house.geometry.attributes
    const counts=new Map<number,number>()
    const at=new Vector3()
    for(let i=0;i<position.count;i++){
      const room=homeBand.getX(i)
      at.fromBufferAttribute(position,i).applyMatrix4(model.aperture.intoKitchen.value)
      // Every room is behind its glass. At least one physical surface
      // in each room must be beyond the reach of the greeting hand.
      assert.ok(at.z<-.174)
      if(at.z<-.7)counts.set(room,(counts.get(room)??0)+1)
    }
    for(const id of [4,5,6,7])assert.ok((counts.get(id)??0)>=4)
    const mat=house.material
    assert.ok(!Array.isArray(mat))
    const s={...ShaderLib.basic,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0]
    mat.onBeforeCompile(s,{} as WebGLRenderer)
    assert.ok(s.fragmentShader.includes(sashFragment))
    assert.ok(s.vertexShader.includes(sashVertex))
    assert.ok(s.uniforms.sashFlame===model.aperture.sashFlame)
    model.setReply(1,6,31,-1,0,0,0,2.94)
    assert.equal(s.uniforms.answerTime.value,6)
    assert.equal(s.uniforms.welcomeTime.value,2.94)
    assert.equal(s.uniforms.roomArrival.value,-1)
    model.setReply(1,9,34,4.14,.7,0,0,-1)
    assert.equal(s.uniforms.roomArrival.value,4.14)
    assert.equal(s.uniforms.welcomeTime.value,-1)
    model.setReply(0)
    assert.equal(s.uniforms.homeLight.value,0)
    assert.equal(s.uniforms.roomArrival.value,-1)
  } finally {model.dispose()}
})
