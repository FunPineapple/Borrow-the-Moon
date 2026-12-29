import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Mesh, Raycaster, Scene, ShaderLib, Vector3, type Material, type WebGLRenderer } from 'three'
import type { Context } from '../api'
import { callPip } from '../interaction/whistle'
import { opening } from '../story/state'
import { answer } from './answer'
import { Batch, type Point } from './batch'
import { furnishing, landingEnd, landingShade, landingStart, lining } from './interior'
import { sash } from './windows'

for(const low of [false,true]) {
  const tier=low?'low':'high'
  test('room variants preserve the culling range and fit behind the cloth / '+tier,()=>{
    const b=new Batch(low)
    const p=(u:number,v:number,d:number):Point=>[u,v,d]
    for(const lamp of [-.22,.22]){
      for(const variant of ['pendant','pantry','print','books','ewer','cup'] as const) {
        const start=b.count
        lining(b,p,false,false,lamp,.66,true)
        furnishing(b,p,low,false,lamp,.66,variant)
        const wallCells=low?9:25
        assert.equal(b.count-start+2*wallCells,low?32:72,variant)
      }
    }
    const model=b.finish()
    try {
      const g=(model.group.getObjectByName('Headland · lit') as Mesh).geometry
      const pos=g.getAttribute('position'), index=g.index!
      const a=new Vector3(),u=new Vector3(),v=new Vector3()
      for(let i=0;i<pos.count;i++){
        assert.ok(Math.abs(pos.getX(i))<.5 && Math.abs(pos.getY(i))<.5)
        assert.ok(pos.getZ(i)>.029 && pos.getZ(i)<.095)
      }
      for(let i=0;i<index.count;i+=3) {
        a.fromBufferAttribute(pos,index.getX(i))
        u.fromBufferAttribute(pos,index.getX(i+1)).sub(a)
        v.fromBufferAttribute(pos,index.getX(i+2)).sub(a)
        assert.ok(u.cross(v).lengthSq()>1e-12,'collapsed furnishing')
      }
    } finally {model.dispose()}
  })

  test('the answering light leads its neighbour and both waves have space / '+tier,()=>{
    const b=new Batch(low), dx=1.4762
    for(const x of [-dx,dx])for(const home of [true,false]){
      sash(b,{x,y:home?3.2:1.21,z:0,yaw:0,w:.77,h:1.04,
        seed:11,home,lit:false,shutters:true})
    }
    const model=b.finish()
    try {
      const part=(name:string)=>(model.group.getObjectByName('Headland · '+name) as Mesh).geometry
      const halo=part('reply').getAttribute('color')
      assert.ok(halo.getX(0)>1.3*halo.getX(4),'lamp next to the watcher dominates')
      const air=model.group.getObjectByName('Headland · home') as Mesh
      const p=air.geometry.getAttribute('position')
      const band=air.geometry.getAttribute('homeBand')
      // The cutting is planted in the front 40 cm of the eastern sill.
      // Both stories leave the foreground of the western light clear.
      let plant=0
      const back=new Set<number>()
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i),id=band.getX(i)
        if(id===7&&x>dx&&y<3.08&&y>2.72&&z>-.4&&z<-.26)plant++
        if(z< -1.29)back.add(id)
        assert.ok(z<-.19,'room projects through the shutter')
      }
      assert.ok(plant>24,'cutting missing from the sill')
      assert.deepEqual([...back].sort(),[4,5,6,7],'all four rooms continue beyond the lamps')
      const ray=new Raycaster(new Vector3(),new Vector3(0,0,-1))
      for(const y of [1.21,3.2])for(const x of [-.23,-.09,.09,.22]){
        for(const v of [-.265,.065,.29]){
          ray.ray.origin.set(x-dx,y+v,0)
          const first=ray.intersectObject(air,false)[0]
          assert.ok(first&&first.distance>.57,'gesture clipped by a foreground object')
          const owner=band.getX(first.face!.a)
          assert.equal(owner,y===1.21?4:6,'a neighbouring room shows through')
        }
      }
      // The left-hand pleats catch the shadow, between the rear arris
      // at -.21 and the nearest possible point of the watcher.
      for(const y of [1.21,3.2])for(const v of [y===1.21?-.397:-.416,-.31,y===1.21?-.083:.051,.08,.24,.39]){
        ray.ray.origin.set(-.295-dx,y+v,0)
        const cloth=ray.intersectObject(air,false)[0]
        assert.ok(cloth&&cloth.distance>.212&&cloth.distance<.245,'missing west linen at '+y+' / '+v)
        assert.equal(band.getX(cloth.face!.a),y===1.21?4:6)
      }
    } finally {model.dispose()}
  })
}

test('the landing shadow follows one trip downstairs, even across reset and reduced motion',()=>{
  const b=new Batch()
  b.push(14*.973+1.05,4.05,-80.68,-.11)
  for(const x of [-1.4762,1.4762])sash(b,{x,y:3.2,z:1.92,yaw:0,w:.77,h:1.04,
    seed:11,home:true,lit:false,shutters:true})
  b.pop()
  const model=b.finish()
  const ctx={scene:new Scene(),controls:{reduced:false},keeper:{home:true},quality:'high',sim:{time:5}} as Context
  const watcher=answer(ctx,b.answeringSash!)
  try {
    const mesh=model.group.getObjectByName('Headland · home') as Mesh
    const shader={...ShaderLib.basic,uniforms:{}} as Parameters<Material['onBeforeCompile']>[0]
    assert.ok(!Array.isArray(mesh.material))
    mesh.material.onBeforeCompile(shader,{} as WebGLRenderer)
    assert.ok(shader.fragmentShader.includes(landingShade))
    const into=shader.uniforms.intoKitchen.value
    assert.ok(into instanceof Matrix4)
    const p=mesh.geometry.getAttribute('position'),band=mesh.geometry.getAttribute('homeBand')
    let wall=0,fore=0
    const v=new Vector3()
    for(let i=0;i<p.count;i++)if(band.getX(i)===7){
      v.fromBufferAttribute(p,i).applyMatrix4(into)
      assert.ok(v.x>1.57 && v.x<3.79)
      if(v.z<-.88)wall++
      if(v.z>-.88)fore++
    }
    assert.ok(wall>30&&fore>30)
    const pass=(time:number,age=10)=>{
      ctx.sim.time=time
      model.setReply(age?1:0,age,time,watcher.render(age))
      const elapsed=shader.uniforms.welcomeTime.value
      return elapsed>landingStart&&elapsed<landingEnd
    }
    assert.equal(pass(5),false)
    ctx.story=opening()
    assert.ok(callPip(ctx))
    assert.equal(pass(7.2),false)
    assert.equal(pass(7.96),true)
    assert.equal(pass(7.2),false)
    assert.equal(pass(9),false)
    assert.ok(callPip(ctx))
    assert.equal(pass(11.96),false)
    ctx.story=opening(ctx.story)
    assert.equal(pass(0,0),false)
    pass(5)
    assert.ok(callPip(ctx))
    assert.equal(pass(7.96),true)
    ctx.controls.reduced=true
    assert.equal(pass(7.96),false)
    ctx.controls.reduced=false
    assert.equal(pass(8),false)
  } finally {watcher.dispose();model.dispose()}
})
