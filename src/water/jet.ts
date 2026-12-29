import {
  BufferGeometry, DoubleSide, Float32BufferAttribute, FrontSide, Group, MathUtils, Mesh, PlaneGeometry,
  Points, ShaderMaterial, Sphere, Vector2, Vector3, Vector4, type DataTexture,
} from 'three'
import { STEP, type Context, type System } from '../api'
import { visibleOutlet } from '../street/gatePose'
import { COURT } from '../layout'
import { getWeather } from '../sky/weather'
import { courtInlet } from './court'
import { receiver } from './receiver'
import type { GravityUniforms } from './gravity'
import { gravityLift } from './wake'
import { falling, freeSurface, packGrid } from './jet/torrent'
import { fan, jumping, sprayVertex, sprayFragment } from './jet/jump'

// The furthest possible drop from the raised blade to the outer sea is
// 1.92 m. Keep the trip over the stone apron and one extra tick for
// interpolation in addition to the longest possible free fall.
const apronTime=.1
const carry=.664
const ticks=2+Math.ceil((apronTime+Math.sqrt(1.92/4.905)+.066)/STEP)

const fields = /* glsl */ `
  uniform vec2 mouth;
  uniform vec4 head;
  uniform vec4 run;
  uniform float clock;
  uniform float drift;
  uniform float dusk;
  varying vec2 p;
  varying float edge;
  varying vec2 world;
`

const sheet=freeSurface(ticks,apronTime,carry)
export function makeJet(ctx: Context, parent: Group, cells:DataTexture, coupling?:GravityUniforms): System & {
  plunge:Vector4,receiverHistory:Float32Array,inlet:Vector3,inletHistory:Float32Array
  jetCover():number
} {
  const {sim}=ctx
  const intake=courtInlet()
  const wake=receiver()
  // Only the downstream sea carries the lunar swell. Keep the perched
  // pool, the hydraulic head and the flight of the stream independent.
  const contact=fields+(coupling?gravityLift+`
    float receivingLift(vec2 point){
      if(head.z<.0)return .0;
      return pulseLift(point,head.y);
    }
  `:'float receivingLift(vec2 point){return .0;}\n')
  const parameters={
    ...coupling,
    inlet:{value:intake.value},
    apronPhase:{value:0},
    mouth:{value:new Vector2(5.45,COURT.near)},
    head:{value:new Vector4()},
    run:{value:new Vector4()},
    clock:{value:0},
    drift:{value:0},
    lag:{value:0},
    issuing:{value:new Vector4()},
    flowLog:{value:new Float32Array(4*ticks)},
    cells:{value:cells},
    moon:{value:ctx.moonPosition},
    diskFlux:getWeather(ctx.scene)?.transmission??{value:1},
    afterImpact:{value:0},
    dusk:{value:0},
    viewport:{value:1},
  }
  // The shader constructs world-space geometry. Give Three the actual
  // footprint so it can cull the whole effect after the keeper moves on.
  const bounds=new Sphere(new Vector3(5.45,0,COURT.near),4.5)
  function piece(name:string, v:string, f:string, order:number) {
    const smooth=v===sheet&&ctx.quality!=='low'
    const geo=new PlaneGeometry(2,1,smooth?46:32,smooth?36:24)
    packGrid(geo,v===sheet)
    geo.boundingSphere=bounds
    const mat=new ShaderMaterial({
      uniforms:parameters, transparent:true, depthWrite:v===sheet, toneMapped:false,
      side:v===sheet?FrontSide:DoubleSide, vertexShader:contact+v, fragmentShader:fields+f,
    })
    mat.forceSinglePass=true
    const m=new Mesh(geo,mat)
    m.renderOrder=order
    m.name=name
    m.visible=false
    parent.add(m)
    return m
  }
  const apron=piece('Outfall',fan,jumping,4)
  const tongue=piece('Free jet',sheet,falling,5)
  const seeds=new Float32Array((ctx.quality==='low'?84:196)*3)
  let random=140
  for(let i=0;i<seeds.length;i++){
    random=(Math.imul(random,1664525)+1013904223)>>>0
    seeds[i]=random/4294967296
  }
  const drops=new Points(new BufferGeometry().setAttribute('position',new Float32BufferAttribute(seeds,3)),
    new ShaderMaterial({
      uniforms:parameters,transparent:true,depthWrite:false,toneMapped:false,
      vertexShader:contact+sprayVertex,fragmentShader:sprayFragment,
    }))
  drops.name='Sluice spray'
  drops.geometry.boundingSphere=bounds
  drops.renderOrder=6
  drops.visible=false
  parent.add(drops)
  // Each tap is (height at the slot, mean exit speed, drive, covered).
  // The colour pass has no power to advance or transfer basin volume.
  const history=parameters.flowLog.value
  const plunge=new Vector4()
  let sign=0,distance=0,hit=0,splash=0,drift=0,rate=0
  let flying=false, sprayAge=0
  const launch=parameters.issuing.value
  // Derive one launch sample from a discharge and aperture measured at
  // the same instant. Conversion from the accelerated hydraulic clock
  // back into metres per second is local to this stream.
  function opening(gate:number, q:number, up:number, down:number) {
    const roof=Math.min(up,gate*1.5-.52)
    const speed=q>.0?Math.min(4,q/(2.45*1.35*Math.max(.001,roof+.52))):history[1]
    const force=MathUtils.smoothstep(q,.008,.51)*Math.min(1,Math.sqrt(q/7))
    const exposed=MathUtils.smoothstep(roof-down,.005,.108)
    launch.set(roof,speed,force*exposed,MathUtils.smoothstep(up-roof,0,.17))
    return force-launch.z
  }
  function update(dt:number) {
    const q=Math.abs(sim.flow)
    const direction=q<.008 || sim.gate<=0?0:Math.sign(sim.flow)
    if(!direction && !sign){
      if(intake.active)intake.update(dt,0,sim.court+.57,0,0,0)
      wake.update(0,0,0)
      return
    }
    const down=Math.min(sim.court,sim.sea)
    const up=Math.max(sim.court,sim.sea)
    const boil=opening(sim.gate,direction?q:0,up,down)
    intake.update(dt,direction*q,sim.court+.57,launch.z,launch.w,boil)
    if(direction && direction!==sign){
      sign=direction
      sprayAge=hit=splash=distance=drift=0
      plunge.set(0,0,sign,0)
      for(let i=0;i<history.length;i+=4){
        history[i]=launch.x; history[i+1]=launch.y
        history[i+2]=history[i+3]=0
      }
    }
    history.copyWithin(4,0,-4)
    launch.toArray(history)
    // Where the lower pool rises over the slot only a surface boil
    // remains. Otherwise the fan is fed by the earlier crossing slice.
    let arriving=0,target=0,prior=0
    flying=false
    for(let i=0;i<ticks;i++) {
      const k=4*i
      const age=Math.max(0,i*STEP-apronTime)
      const gap=history[k]-down-4.905*age*age
      if(history[k+2]>.02 && history[k]-down>.005 && gap>-.11)flying=true
      // Sample the exit conditions between the two parcels spanning the
      // impact. Never re-use a slice that already fell through the surface.
      if(prior>0 && gap<=0){
        const f=prior/(prior-gap)
        const height=MathUtils.lerp(history[k-4],history[k],f)-down
        const energy=MathUtils.lerp(history[k-2],history[k+2],f)
        const power=energy*MathUtils.smoothstep(height,.005,.098)
        if(power>arriving){
          const speedAtLip=MathUtils.lerp(history[k-3],history[k+1],f)
          arriving=power
          target=.24+speedAtLip*Math.sqrt(height/4.905)*carry
        }
      }
      prior=gap
    }
    if(arriving>0)distance=hit<.015?target:MathUtils.lerp(distance,target,.44)
    hit=MathUtils.lerp(hit,arriving,arriving>hit?.55:.29)
    const peak=Math.max(hit,boil)
    splash=Math.max(splash*.886,peak)
    wake.update(sign,splash>.008?splash:0,arriving>boil?distance:boil>0?.31:0)
    if(!direction && !flying && splash<.008){
      sign=hit=splash=0
      parameters.run.value.set(0,0,0,0)
      plunge.set(0,0,0,0)
      return
    }
    sprayAge=hit>.11?sprayAge+dt:0
    rate=.41+.74*splash
    drift+=dt*rate
    parameters.run.value.set(MathUtils.lerp(.31,distance,MathUtils.smoothstep(hit,0,.15)),splash,splash,hit)
    parameters.head.value.set(launch.x,down,sign,up)
    // Landing distance, boil strength, receiving basin and time since
    // splashdown. A quiet water surface must wait for the jump too.
    plunge.set(parameters.run.value.x,splash,sign,splash>.008?plunge.w+dt:0)
  }
  function render(_delta=0,alpha=1) {
    wake.render(alpha)
    if(!sign){
      if(intake.active)intake.render(alpha,0,0,0,0)
      apron.visible=tongue.visible=drops.visible=false
      return
    }
    const {gate,flow}=visibleOutlet(ctx)
    const head=parameters.head.value
    const boil=opening(gate,Math.max(0,sign*flow),head.w,head.y)
    intake.render(alpha,sign>0?flow:0,launch.z,launch.w,boil)
    head.x=launch.x
    const offset=(alpha-1)*STEP
    parameters.clock.value=sim.time+offset
    // Retain the last mark when the blade shuts. The exposed pool's
    // inlet goes quiet immediately, but the tail is still on the sill.
    parameters.apronPhase.value=sign>0?intake.history[0]:.74*parameters.clock.value
    parameters.drift.value=drift+offset*rate
    parameters.lag.value=1-alpha
    parameters.afterImpact.value=sprayAge+offset
    parameters.dusk.value=getWeather(ctx.scene)?.dusk.value??ctx.story?.dusk??0
    parameters.viewport.value=ctx.canvas.height
    apron.visible=splash>.008
    tongue.visible=flying
    drops.visible=hit>.11
  }
  function jetCover(){
    // A previous parcel can still be flying while the mouth is closed
    // or the heads have reversed. Use the visible blade's launch after
    // render, leaving the rim intact until the new sheet has opacity.
    if(!tongue.visible || sign*(sim.court-sim.sea)<=0 || launch.x<=parameters.head.value.y)return 0
    return MathUtils.smoothstep(launch.z,.12,.32)
  }
  return {plunge,receiverHistory:wake.history,inlet:intake.value,inletHistory:intake.history,jetCover,update,render,reset(){
    intake.reset()
    wake.reset()
    sign=distance=hit=splash=drift=rate=sprayAge=0
    flying=false
    plunge.set(0,0,0,0)
    parameters.head.value.set(0,0,0,0)
    parameters.run.value.set(0,0,0,0)
    history.fill(0)
    launch.set(0,0,0,0)
    render()
  },dispose(){
    for(const m of [apron,tongue,drops]){
      m.removeFromParent()
      m.geometry.dispose()
      m.material.dispose()
    }
  }}
}
