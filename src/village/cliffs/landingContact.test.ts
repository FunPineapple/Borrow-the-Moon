import assert from 'node:assert/strict'
import test from 'node:test'
import {Camera,Group,Mesh,MeshLambertMaterial,Scene,ShaderLib,type Vector3,type WebGLRenderer} from 'three'
import {Batch} from '../batch'
import {dressQuay} from './quayLight'

test('paws and boots cross onto the flags independently, including when the flight is culled',()=>{
  for(const low of [false,true]){
    const scene=new Scene(), camera=new Camera(), b=new Batch(low)
    const keeper=new Group(), pip=new Group()
    keeper.name='The keeper'
    pip.name='The terrier'
    for(const side of [-1,1]){
      const ankle=new Group()
      ankle.name='Ankle'
      ankle.position.set(.1*side,.08,0)
      keeper.add(ankle)
    }
    for(let i=0;i<4;i++){
      const paw=new Group()
      paw.name='Paw '+i
      paw.position.set(i%2?.066:-.066,.034,i<2?-.14:.14)
      pip.add(paw)
    }
    for(const part of ['stone','lime','schist'] as const)b.box(14,4,-73,1,.01,1,0x868686,0,0,0,part)
    const model=b.finish(), group=model.group
    scene.add(group,keeper,pip)
    const release=dressQuay(group,{value:1.46},low)
    try{
      const render={frame:1}, renderer={info:{render}} as WebGLRenderer
      const receiver=(name:string)=>{
        const mesh=group.getObjectByName('Headland · '+name)
        assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshLambertMaterial)
        const mat=mesh.material as MeshLambertMaterial
        const shader={...ShaderLib.lambert,uniforms:{}} as Parameters<typeof mat.onBeforeCompile>[0]
        mat.onBeforeCompile(shader,renderer)
        assert.ok(shader.fragmentShader.includes('float contactWeight=tideSteps;'))
        assert.ok(shader.fragmentShader.includes('furthestFoot=min(landingFoot[4].z,min(landingFoot[0].z,landingFoot[2].z))'))
        assert.ok(shader.fragmentShader.includes('if(furthestFoot< -72.'))
        assert.ok(shader.fragmentShader.includes('shadow)*contactWeight*level'))
        const points=shader.uniforms.landingFoot.value as Vector3[]
        const draw=()=>mat.onBeforeRender(renderer,scene,camera,mesh.geometry,mesh,group)
        return {points,draw}
      }
      const lime=receiver('lime'), schist=receiver('schist'), bed=receiver('stone')
      const p=lime.points
      assert.ok(p===schist.points && p===bed.points)
      keeper.position.set(15,2.74,-70.24)
      pip.position.set(14.45,4.04,-72.98)
      scene.updateMatrixWorld()
      lime.draw()
      assert.ok(Math.abs(p[4].y-4.04)<1e-6 && Math.abs(p[4].z+73.137)<1e-6)
      pip.position.set(14.55,4.062,-78.002)
      scene.updateMatrixWorld()
      bed.draw()
      assert.ok(Math.abs(p[4].z+73.137)<1e-6,'all materials use one pose per render pass')
      render.frame++
      schist.draw()
      assert.ok(Math.abs(p[4].z+78.159)<1e-6 && Math.abs(p[7].y-4.062)<1e-6)
      assert.ok(Math.abs(p[0].z+70.225)<1e-6,'Pip reaches the door first')
      keeper.position.set(15.42,4.062,-77.28)
      keeper.rotation.y=.88
      pip.position.set(14.02,2.74,-70.187)
      scene.updateMatrixWorld()
      render.frame++
      schist.draw()
      assert.ok(p[4].z> -72,'Pip has descended')
      for(const [i,ankle] of keeper.children.entries()){
        const heel=p[2*i],toe=p[2*i+1]
        assert.ok(heel.z< -77 && Math.abs(heel.y-4.062)<1e-6)
        assert.ok(heel.distanceTo(ankle.localToWorld(heel.clone().set(0,-.08,.015)))<1e-6)
        assert.ok(toe.distanceTo(ankle.localToWorld(toe.clone().set(0,-.08,-.126)))<1e-6)
      }
      keeper.rotation.y=Math.PI
      keeper.position.set(15.58,4.04,-72.929)
      scene.updateMatrixWorld()
      render.frame++
      lime.draw()
      assert.ok(Math.abs(p[2].z+72.944)<1e-6 && Math.abs(p[3].z+72.803)<1e-6,'returning toe faces down the flight')
      keeper.position.z=0
      scene.updateMatrixWorld()
      render.frame++
      bed.draw()
      assert.ok(p[0].y<0,'clear the contact when the crossing resets')
    }finally{release();model.dispose()}
  }
})
