import assert from 'node:assert/strict'
import test from 'node:test'
import {
  AdditiveBlending, CustomBlending, Group, Mesh, MeshBasicMaterial, OneFactor, OneMinusDstColorFactor,
  PerspectiveCamera, Scene, ShaderMaterial, SrcAlphaFactor, type WebGLRenderer,
} from 'three'
import type { Context } from '../api'
import { displayPass } from '../display'
import { signal } from './signal'
import { advanceStory, opening, stations, train } from './state'
import { finish } from './workshop'

test('both signal shafts share their program and keep distinct display and mirror blends', () => {
  const scene=new Scene(), story=opening(), roots=[new Group(),new Group()]
  const camera=new PerspectiveCamera(),metal=finish()
  const ctx={scene,story,camera,quality:'low'} as unknown as Context
  let reflected=false
  const renderer={getRenderTarget:()=>reflected?{}:null} as unknown as WebGLRenderer
  const paint=displayPass(scene,renderer)
  scene.add(...roots)
  const shafts=roots.map((group,i)=>{
    signal(ctx,story,group,metal,i)
    const mesh=group.getObjectByName('Signal in sea mist')
    assert(mesh instanceof Mesh && mesh.material instanceof ShaderMaterial)
    return {mesh,mat:mesh.material as ShaderMaterial}
  })
  try {
    for(let cycle=0;cycle<2;cycle++){
      paint.prepare()
      const [near,far]=shafts
      assert.equal(near.mat.blending,AdditiveBlending)
      assert.equal(far.mat.blending,CustomBlending)
      assert.equal(near.mat.customProgramCacheKey(),far.mat.customProgramCacheKey())
      const programs=shafts.map(({mat},i)=>{
        const shader={fragmentShader:mat.fragmentShader,vertexShader:mat.vertexShader,
          uniforms:{...mat.uniforms}} as Parameters<ShaderMaterial['onBeforeCompile']>[0]
        mat.onBeforeCompile(shader,renderer)
        assert.equal(shader.uniforms.relay.value,i===1)
        return shader
      })
      assert(programs[0].fragmentShader===programs[1].fragmentShader)
      assert(programs[0].uniforms.moonDisplay===programs[1].uniforms.moonDisplay)
      for(const mirror of [true,false,true,false]){
        reflected=mirror
        far.mat.onBeforeRender(renderer,scene,camera,far.mesh.geometry,far.mesh,roots[1])
        assert.equal(far.mat.blendSrc,mirror?SrcAlphaFactor:OneMinusDstColorFactor)
        assert.equal(far.mat.blendDst,OneFactor)
      }
      for(const {mat} of shafts)mat.dispose()
    }
  }finally{
    scene.traverse(o=>{
      if(!(o instanceof Mesh))return
      o.geometry.dispose()
      if(!Array.isArray(o.material))o.material.dispose()
    })
  }
})

test('the relay jewel catches the first beam without opening the shutter',()=>{
  for(const reduced of [false,true]){
    const story=opening(),scene=new Scene(),root=new Group()
    const ctx={scene,story,quality:'low',sim:{time:2},keeper:{z:-36},controls:{reduced}} as unknown as Context
    const metal=finish()
    scene.add(root)
    const relay=signal(ctx,story,root,metal,1)
    const shaft=root.getObjectByName('Signal in sea mist')
    const lid=root.getObjectByName('Signal shutter • counterweighted lever')
    assert.ok(shaft instanceof Mesh&&shaft.material instanceof ShaderMaterial&&lid)
    const glass=shaft.parent!.children.find(m=>m instanceof Mesh&&m.material instanceof MeshBasicMaterial)
    assert.ok(glass instanceof Mesh&&glass.material instanceof MeshBasicMaterial)
    const red=()=>{
      relay.render()
      assert.equal(shaft.visible,false)
      assert.equal(shaft.material.uniforms.power.value,0)
      assert.equal(lid.rotation.x,0)
      return glass.material.color.r as number
    }
    try{
      story.stop='signal'
      const cool=red()
      story.charge=.6
      assert.equal(red(),cool)
      train(story,0,stations[1])
      const warm=red()
      assert.ok(warm>cool)
      story.aim[0]+=.2
      assert.equal(red(),cool)
      story.charge=0
      train(story,0,stations[1])
      for(let i=0;i<16;i++)advanceStory(ctx,1/60)
      assert.equal(story.lit[0],true)
      assert.ok(red()>warm)
      assert.equal(story.shutter.ordered,0)
      story.stop=null
      story.dusk=.61
      assert.equal(red(),cool)
    }finally{
      scene.traverse(o=>{
        if(!(o instanceof Mesh))return
        o.geometry.dispose()
        if(!Array.isArray(o.material))o.material.dispose()
      })
    }
  }
})
