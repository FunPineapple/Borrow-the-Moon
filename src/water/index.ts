import {
  Quaternion, Vector2, Vector3, Vector4,
  type DepthTexture, type Texture, type WebGLRenderTarget,
} from 'three'
import { STEP, type Context, type System } from '../api'
import { fallbackColor } from '../fallbackColor'
import { COURT } from '../layout'
import { visibleOutlet } from '../street/gatePose'
import { hullFrames } from '../boats/footprint'
import { returnLine } from '../boats/moorings'
import { lineContact } from './lineContact'
import { mirror } from './mirror'
import { pane } from './pane'
import type { Charts } from './chart-request'
import { capillaries, shoreMap, trimTide } from './bathymetry'
import { tideSurface } from './surface'
import { makeSurf } from './surf'
import { apron, makeApron } from './apron'
import { overfall } from './overfall'
import { capFlow } from './parapets'
import { seatCoping } from './coping'
import { aftertide } from './plankton'
import { rockResponse } from './obstacles'
import { coupleGravity, releaseGravity } from './gravity'
import { optic } from '../village/lighthouse/phase'
import { wetLens } from '../story/searchlight'
import { getWeather } from '../sky/weather'

export { tideSurface }

export default function water(ctx: Context, charts?: Charts, captureOpaque?:()=>WebGLRenderTarget|null, early?:ReturnType<typeof tideSurface>):System {
  const {renderer,scene,sim,camera}=ctx
  const sea=mirror(ctx,false), court=mirror(ctx,true)
  const paneGlass=pane(scene)
  paneGlass.uFlatUV.value=sea.matrix
  function unbindGlass(){
    paneGlass.uFlatLevel.value=-99
    paneGlass.uFlatSky.value=null
    paneGlass.uFlatDepth.value=null
  }
  const low=ctx.quality==='low'
  const coast=shoreMap(charts?.coast), waves=capillaries(charts?.waves)
  const rocks=rockResponse(scene)
  paneGlass.uShoreChart.value=coast
  if(!low)waves.anisotropy=Math.min(2,renderer.capabilities.getMaxAnisotropy())
  const size=new Vector2()
  const levels=new Vector4()
  const line=returnLine(scene), crossings=new Float32Array(6), bend=new Float32Array(12)
  const sky=getWeather(scene)
  const frames=hullFrames(scene)
  const tide=coupleGravity(sim,frames)
  const crossing=makeApron(ctx)
  const coupling={
    surgeUp:{value:tide.rise}, surgeDown:{value:tide.fall},
    surgeLead:{value:tide.lead}, surgeTail:{value:tide.tail},
    surgeCross:{value:tide.cross},uRide:{value:tide.rides},
    uHullFrame:{value:frames},floorMap:{value:coast},
    bounds:{value:new Vector4(COURT.left,COURT.right,COURT.far,COURT.near)},
  }
  const uniforms={
    resolution:{value:size}, reaches:{value:levels},
    lineCrossings:{value:crossings}, lineBend:{value:bend},
    ...apron(scene),
    ...coupling,
    ...wetLens(scene),
    headland:optic(scene),
    diskFlux:sky?.transmission??{value:1},diskShift:sky?.centroid??{value:new Vector2()},
    drift:sky?.drift??{value:new Vector3()},cloudTransfer:sky?.cloudTransfer??{value:null},
    tideTime:{value:0}, flow:{value:0}, aperture:{value:new Vector2(5.45,-7)}, dusk:{value:0},
    bladeFoot:{value:-.52}, jetCover:{value:0},
    pearl:{value:ctx.moonPosition},oilLight:{value:ctx.keeper.lantern},discAngle:{value:.078},
    rocks:{value:rocks},
    waves:{value:waves},floorColor:{value:null as Texture|null},
    uShelfGrit:paneGlass.uShelfGrit,
    floorDepth:{value:null as DepthTexture|null},hasFloorDepth:{value:false},
    oceanSky:{value:sea.image.texture},oceanUV:{value:sea.matrix},
    horizonDepth:{value:sea.image.depthTexture},mirrorLevel:{value:sim.sea},
    courtSky:{value:court.image.texture},courtUV:{value:court.matrix},ownMirror:{value:0},
  }
  const mesh=early??tideSurface(low), material=mesh.material
  // Three retains this dictionary when linking the material early.
  Object.assign(material.uniforms,uniforms)
  seatCoping(ctx,mesh.geometry)
  const wake=aftertide(ctx,mesh.geometry)
  material.uniforms.surge={value:wake.load}
  const fallback=fallbackColor(renderer)
  mesh.onBeforeRender=()=>{
    renderer.getDrawingBufferSize(size)
    if(size.x<1||size.y<1)return
    const sceneCopy=captureOpaque?.()
    uniforms.floorDepth.value=sceneCopy?.depthTexture??null
    uniforms.hasFloorDepth.value=!!sceneCopy?.depthTexture
    if(sceneCopy){
      fallback.release()
      uniforms.floorColor.value=sceneCopy.texture
      return
    }
    // A canvas without a compatible packed depth buffer still supplies
    // color for the bathymetric estimate.
    const copy=fallback.get(size.x,size.y)
    renderer.copyFramebufferToTexture(copy)
    uniforms.floorColor.value=copy
  }
  trimTide(mesh,camera)
  scene.add(mesh)
  const surf=makeSurf(ctx,coast.image.data as Uint8Array,coupling,tide.level)
  material.uniforms.plunge={value:surf.plunge}
  material.uniforms.receiverHistory={value:surf.receiverHistory}
  material.uniforms.inlet={value:surf.inlet}
  material.uniforms.inletHistory={value:surf.inletHistory}
  material.uniforms.brine={value:surf.cells}
  const lips=overfall(ctx,levels)
  const caps=capFlow(ctx,levels)
  let frame=0, previousSplit=false
  function dropBuffers(){
    frame=0
    unbindGlass()
    sea.release()
    court.release()
    fallback.release()
    uniforms.floorColor.value=uniforms.floorDepth.value=null
    uniforms.hasFloorDepth.value=false
  }
  // Release Three's target caches before it replaces its GL state. Both
  // mirrors and the refraction copy must be fresh on the first resumed draw.
  function onLoss(){
    dropBuffers()
  }
  ctx.canvas.addEventListener('webglcontextlost',onLoss)
  const lastPosition=new Vector3(), lastHeading=new Quaternion()
  let lastWidth=0, lastHeight=0
  const noMirror=new URLSearchParams(location.search).has('noMirror')
  function render(delta:number,alpha:number) {
    tide.render(alpha)
    crossing.render(alpha)
    levels.copy(tide.level)
    lineContact(line?.visible ? line.points : undefined,levels,crossings,tide.rise.w?tide.towHeight:undefined,bend)
    const outlet=visibleOutlet(ctx)
    uniforms.flow.value=outlet.flow
    uniforms.bladeFoot.value=-.52+1.5*outlet.gate
    uniforms.dusk.value=sky?.dusk.value ?? ctx.story?.dusk ?? 0
    uniforms.tideTime.value=Math.max(0,sim.time+(alpha-1)*STEP)
    lips.render(uniforms.tideTime.value)
    caps.render()
    uniforms.discAngle.value=ctx.moonRadius/Math.max(1,ctx.moonPosition.distanceTo(camera.position))
    surf?.render?.(delta,alpha)
    uniforms.jetCover.value=surf.jetCover()
    camera.updateMatrixWorld()
    const split=sim.court>-.55 && Math.abs(sim.court-sim.sea)>.055
    const target=renderer.getRenderTarget()
    const shadow=renderer.shadowMap.autoUpdate
    mesh.visible=surf.group.visible=false
    // The source subtends a large solid angle. Integrate its radiance
    // analytically below the horizon instead of reflecting a second card.
    renderer.shadowMap.autoUpdate=false
    try{
      // On mobile a motionless camera can reuse every other reflection.
      // Refresh immediately on large time steps, fast pans, chapter seeks
      // and orientation changes so a stale frustum cannot cross the eye.
      const projection=camera.projectionMatrix.elements
      const moved=lastPosition.distanceToSquared(camera.position)>.015
        || Math.abs(lastHeading.dot(camera.quaternion))<.99997
        || Math.abs(lastWidth-projection[0])>.012 || Math.abs(lastHeight-projection[5])>.012
      // Both mirrors still update at half rate when the camera is steady.
      // Offset them by one frame to spread the work of the two passes.
      const both=!low || frame===0 || !sea.valid || moved || delta>.2
      const ocean=both || !(frame%2)
      const basin=split && (both || !!(frame%2) || !previousSplit || !court.valid)
      if(!noMirror && (ocean || basin)){
        unbindGlass()
        if(ocean){
          const z=Math.max(-55,Math.min(-7,camera.position.z-9))
          const stage=sim.sample(-9,z).surface
          uniforms.mirrorLevel.value=stage
          sea.capture(stage,paneGlass.uFlatWorld.value)
        }
        if(basin) court.capture(sim.court)
        lastPosition.copy(camera.position)
        lastHeading.copy(camera.quaternion)
        lastWidth=projection[0]
        lastHeight=projection[5]
      }
      previousSplit=split
    }finally{
      renderer.setRenderTarget(target)
      mesh.visible=surf.group.visible=true
      renderer.shadowMap.autoUpdate=shadow
    }
    if(sea.valid){
      paneGlass.uFlatLevel.value=uniforms.mirrorLevel.value
      paneGlass.uFlatSky.value=sea.image.texture
      paneGlass.uFlatDepth.value=sea.image.depthTexture
    }
    ++frame
    uniforms.ownMirror.value=split&&court.valid?1:0
  }
  return {
    render,
    update(dt){tide.update(dt,ctx.controls.reduced);crossing.update(dt);wake.update(dt);surf?.update?.(dt)},
    reset(){frame=0;tide.reset();crossing.reset();wake.reset();surf?.reset?.()},
    dispose(){
      releaseGravity(sim)
      crossing.dispose()
      ctx.canvas.removeEventListener('webglcontextlost',onLoss)
      dropBuffers()
      lips.dispose()
      caps.dispose()
      mesh.geometry.dispose();material.dispose()
      paneGlass.uShoreChart.value=null
      paneGlass.uShelfGrit.value=null
      coast.dispose();waves.dispose();rocks.dispose();surf?.dispose?.()
    },
  }
}
