import {
  AddEquation, CustomBlending, DepthTexture, DoubleSide, Matrix4, Mesh, MeshDepthMaterial, OneFactor,
  OneMinusDstColorFactor, PerspectiveCamera, RedFormat, ShaderMaterial, Vector2, Vector3, Vector4,
  WebGLRenderTarget, type BufferGeometry, type Object3D, type Scene,
} from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Context } from '../api'
import { direction, stations } from './state'
import { shaftFragment } from './scatter'
import { signalBounds } from './signalBounds'

/** A fixed vantage at the first light's centre of rotation covers its
 * entire sweep. Draw dry shore, piers, refuges, lamps and houses once.
 * The beam and tide move independently through the resulting depth map. */
function surveyedShore({renderer,scene,quality}:Context,emitter:Object3D|null){
  const width=quality==='low'?640:1280
  const map=new WebGLRenderTarget(width,width>>1,{
    format:RedFormat,depthTexture:new DepthTexture(width,width>>1),
  })
  const layer=27
  const lens=new PerspectiveCamera(65,2,.43,66)
  lens.position.copy(stations[0])
  lens.rotation.set(.1,-.245,0,'YXZ')
  lens.updateMatrixWorld()
  lens.layers.set(layer)
  const projection=new Matrix4().multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse)
  const cover=new MeshDepthMaterial({colorWrite:false,side:DoubleSide})
  const touched:Object3D[]=[]
  let ready=false
  function include(obj:Object3D){
    // The emitting drum and its glass move with the beam. Its rim can
    // cross the near plane and leave a fixed shadow at the startup angle.
    if(obj===emitter||obj.parent===emitter)return
    if(!(obj instanceof Mesh) || Array.isArray(obj.material) || obj.material.transparent ||
        !obj.material.depthWrite || obj.layers.isEnabled(layer))return
    obj.layers.enable(layer)
    touched.push(obj)
  }
  function prepare(){
    if(ready)return
    for(const part of scene.children){
      if(part.name==='Tidal shore'||part.name==='Tern Head'||part.name==='Keeper’s instruments'||
        part.name==='Quay causeway'||part.name==='Harbor setts'||part.name.startsWith('Storm refuges'))
        part.traverse(include)
    }
    const old=scene.overrideMaterial, target=renderer.getRenderTarget()
    const {autoUpdate,needsUpdate}=renderer.shadowMap
    scene.overrideMaterial=cover
    renderer.shadowMap.autoUpdate=renderer.shadowMap.needsUpdate=false
    try{
      renderer.setRenderTarget(map)
      renderer.render(scene,lens)
      ready=true
    }finally{
      renderer.setRenderTarget(target)
      scene.overrideMaterial=old
      for(const obj of touched)obj.layers.disable(layer)
      touched.length=0
      renderer.shadowMap.autoUpdate=autoUpdate
      renderer.shadowMap.needsUpdate=needsUpdate
    }
  }
  return {
    projection, depth:map.depthTexture!, prepare,
    release(){map.dispose();cover.dispose();ready=false},
  }
}

function receiver(){
  return {
    signalOrigin:{value:stations[0]},signalAxis:{value:new Vector4(0,0,0,0)},
    sweepDepth:{value:null as DepthTexture|null},sweepMatrix:{value:new Matrix4()},
  }
}

const waterSignal=new WeakMap<Scene,ReturnType<typeof receiver>>()
export function wetLens(scene:Scene){
  let state=waterSignal.get(scene)
  if(!state)waterSignal.set(scene,state=receiver())
  return state
}
const instruments=new WeakMap<Scene,Mesh<BufferGeometry,ShaderMaterial>>()
export function registerShaft(scene:Scene,mesh:Mesh<BufferGeometry,ShaderMaterial>){
  instruments.set(scene,mesh)
}

/** The direct view integrates the light only through visible air. The
 * regular mesh stays in offscreen reflections and is the backup on devices
 * that cannot resolve their native depth format. */
export function createSearchlight(ctx:Context){
  const {scene,story,renderer,canvas,camera,sim}=ctx
  const cone=instruments.get(scene)
  if(!story || !cone || new URLSearchParams(location.search).has('no-projector'))return
  const survey=surveyedShore(ctx,cone.parent)
  const tide=wetLens(scene)
  const u={
    eyePose:{value:camera.matrixWorld},viewLens:{value:new Vector4()},
    lamp:{value:stations[0]},axis:{value:new Vector3()},
    sweepDepth:{value:survey.depth},sweepMatrix:{value:survey.projection},
    visibleDepth:{value:null as DepthTexture|null},heights:{value:new Vector2()},
    flux:cone.material.uniforms.power,clock:cone.material.uniforms.clock,
  }
  const material=new ShaderMaterial({
    name:'Signal in the channel',uniforms:u,toneMapped:false,
    depthWrite:false,depthTest:false,transparent:true,
    blending:CustomBlending,blendSrc:OneMinusDstColorFactor,blendDst:OneFactor,blendEquation:AddEquation,
    defines:{SAMPLES:ctx.quality==='low'?5:8},
    vertexShader:`varying vec2 at;
      void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:shaftFragment,
  })
  const quad=new FullScreenQuad(material)
  const viewport=new Vector4(), bounds=new Vector4(), saved=new Vector4()
  function release(){
    u.visibleDepth.value=null
    tide.sweepDepth.value=null
    tide.signalAxis.value.w=0
    survey.release()
    material.dispose()
    quad.dispose()
  }
  canvas.addEventListener('webglcontextlost',release)
  return {
    compile(hasViewDepth:boolean){
      // Link in parallel with the other materials, before their first use.
      // The mesh never draws. It has the same material and program inputs
      // as the private mesh used by FullScreenQuad.
      if(hasViewDepth)renderer.compile(new Mesh(undefined,material),camera)
    },
    prepare(hasViewDepth:boolean){
      tide.signalAxis.value.w=0
      // Poses and transforms are valid after the first world update. Make
      // the static depth map then so the first aim is as cheap as the last.
      survey.prepare()
      if(!cone.visible)return false
      tide.sweepDepth.value=survey.depth
      tide.sweepMatrix.value.copy(survey.projection)
      const dir=direction(story,0,u.axis.value)
      tide.signalAxis.value.set(dir.x,dir.y,dir.z,u.flux.value)
      // Reflections and the water surface still need the live light on
      // devices where we use the older volume for the direct view.
      if(!hasViewDepth)return false
      cone.visible=false
      return true
    },
    illuminate(depth:DepthTexture|null){
      cone.visible=true
      if(!depth){
        // The first blit can reveal a driver restriction. Draw the
        // fallback over this very frame, then let the scene draw it.
        const clear=renderer.autoClear
        renderer.autoClear=false
        try{renderer.render(cone,camera)}finally{renderer.autoClear=clear}
        return
      }
      // Keep the full-screen triangle and depth derivatives unchanged.
      // Use the actual viewport after resolution scaling. An inherited
      // scissor or a different render target keeps the original draw.
      let clip=false
      if(!renderer.getRenderTarget() && !renderer.getScissorTest()){
        renderer.getCurrentViewport(viewport)
        signalBounds(camera,u.lamp.value,u.axis.value,viewport,bounds)
        if(!bounds.z||!bounds.w)return
        clip=bounds.z*bounds.w<.95*viewport.z*viewport.w
        // depth.resolve restored the canvas with setRenderTarget(null).
        // Three floors its logical scissor to pixels on that path.
        if(clip)renderer.getScissor(saved).multiplyScalar(renderer.getPixelRatio()).floor()
      }
      const e=camera.projectionMatrix.elements
      u.viewLens.value.set(1/e[0],1/e[5],camera.near,camera.near/camera.far)
      u.heights.value.set(sim.sample(-9,-55).surface,sim.sample(-9,-28).surface)
      u.visibleDepth.value=depth
      const clear=renderer.autoClear, state=renderer.state
      renderer.autoClear=false
      try{
        if(clip){state.scissor(bounds);state.setScissorTest(true)}
        quad.render(renderer)
      }finally{
        renderer.autoClear=clear
        if(clip){state.setScissorTest(false);state.scissor(saved)}
      }
    },
    dispose(){
      canvas.removeEventListener('webglcontextlost',release)
      release()
    },
  }
}
