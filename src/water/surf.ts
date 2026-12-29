import {
  DataUtils, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry,
  MathUtils, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Vector4,
} from 'three'
import { STEP, type Context, type System } from '../api'
import { heelStrike } from '../keeper/stance'
import { COURT, inCourt, REFUGES, roadWidth, roadX, roadY, seabed } from '../layout'
import type { Dinghy } from '../boats/physics'
import { southOfView } from './bathymetry'
import { makeJet } from './jet'
import { pavingRunup } from './glsl'
import { apron } from './apron'
import { DZ, NX, NZ, Z0 } from './runlet'
import type { GravityUniforms } from './gravity'
import { boatWake, brine, gravityLift } from './wake'
import { lastWater, shoreSill, waveAccess, waveGain } from './transmission'

// The same phase drives the water and the scraps of froth it carries. Quads
// are horizontal, so tiny bubbles compress into a broken line at grazing angles.
const vertexShader = (coupled:boolean)=>/* glsl */ `${coupled?gravityLift:''}
  uniform float clock;
  uniform float separate;
  attribute vec4 origin;
  attribute vec4 span;
  attribute vec4 form;
  varying vec2 q;
  varying vec2 pos;
  varying vec4 v;
  varying vec2 ids;
  ${pavingRunup}
  void main(){
    q = vec2(position.x,-position.y);
    // Run the long axis of the tessellation across the first flooded row.
    if(form.x>4.5)q=vec2(q.y,-q.x);
    float c=cos(origin.w), s=sin(origin.w);
    pos=origin.xz+mat2(c,-s,s,c)*(span.xy*q);
    float phase=pos.y*2.6+pos.x*.88+sin(pos.x*1.18+pos.y*.25)*.68-clock*2.55;
    float gust=sin(pos.y*1.84-pos.x*.44-clock*1.9);
    float crest=sin(phase)+.34*gust;
    float chop=(sin(phase)+.55*gust+.29*sin(phase*1.77+gust))*.028;
    // The sign separates the court (+1) from the sea (0) and the
    // fraction of incoming swell lost at a sheltered footfall (-1..0).
    float pool=max(.0,form.w);
    float column=form.z, surge=.0;
    if(form.x>4.5){
      // The cross-road lip spans different depths on the opening grade.
      float deck=1.72-.81*smoothstep(.0,5.,-pos.y);
      column=mix(form.z,origin.y-deck,openingGrade(pos.y));
      surge=pavingRunup(pos.y,(pos.x-origin.x)/(span.x+.15),column,crest);
    }
    float y=origin.y+surge+chop*smoothstep(-.06,.59,column)*mix(1.,.09,pool*separate)
        *(1.-smoothstep(45.,108.,-pos.y));
    // Match the last shallow run-up in the water surface shader.
    float runup=(1.-pool)*(1.-smoothstep(-.66,-.12,origin.y))
        *smoothstep(-.39,-.026,form.z)*(1.-smoothstep(.01,.49,form.z));
    y+=runup*(sin(phase)+.38*gust)*.019;
    if(pos.x>7.){
      float bar=pos.x-9.+.35*pos.y-2.*sin(.19*pos.y);
      float u=clock*1.32-.085*pos.y+.21*sin(pos.y*.87);
      float rim=bar+.74*sin(u)+.12*sin(2.1*pos.y+u);
      float surf=(1.-smoothstep(.31,1.06,form.z))*smoothstep(.01,.15,form.z);
      float zone=smoothstep(-60.,-50.,pos.y)*(1.-smoothstep(-10.,-5.,pos.y));
      y+=.10*zone*surf*(.58+.42*cos(u))*exp(-5.*rim*rim);
    }
    if(form.x>1.5 && form.w<.0)y=mix(y,origin.y,-form.w);${coupled?'\n    y+=pulseLift(pos,origin.y);':''}
    y+=form.x>4.5 ? .005 : .008+smoothstep(.09,.7,form.z)*.012;
    if(form.x<1.5 && form.w<.0)y=mix(y,origin.y+.002,-form.w);
    gl_Position=projectionMatrix*viewMatrix*vec4(pos.x,y,pos.y,1.);
    ids=vec2(form.x,pool);
    v=vec4(span.z,span.w,form.y,crest);
  }
`
const fragmentShader = /* glsl */ `
  uniform float clock;
  uniform vec4 court;
  uniform sampler2D cells;
  varying vec2 q;
  varying vec2 pos;
  varying vec4 v;
  varying vec2 ids;
  float line(float x, float w) {
    return 1.-smoothstep(0.,w+min(.06,fwidth(x)),abs(x));
  }
  void main(){
    bool inside=pos.x>=court.x&&pos.x<=court.y&&pos.y>=court.z&&pos.y<=court.w;
    if(inside!=(ids.y>.5))discard;
    float age=v.y, seed=v.z;
    vec3 warm=vec3(.96,.85,.80);
    vec3 pearl=vec3(.82,.86,.98);
    vec3 deep=vec3(.036,.084,.135);
    float r=length(q);
    vec3 color=pearl;
    float a=0.;
    vec2 uv=pos*vec2(.73,.54)-clock*vec2(.078,.11);
    vec4 bubbles=texture2D(cells,uv);
    vec4 grain=texture2D(cells,1.77*uv+.085*bubbles.rg+clock*vec2(.049,.085));
    float air=.35*bubbles.b+.25*grain.a+.4*grain.b;
    if(ids.x<.5){
      // Short capillary crests collect loose flecks and then dissipate.
      float edge=q.y+.27*cos(q.x*4.+seed)+.39*(bubbles.g-.5)+.13*(grain.r-.5);
      float brine=line(edge,.32)*(.28+air)+line(edge-.39,.14)*grain.a;
      color=mix(pearl,warm,smoothstep(.5,1.2,v.w));
      a=brine*(1.-smoothstep(.37,.98,r))*smoothstep(.1,.67,air);
    }else if(ids.x<1.5){
      // Bladderwrack. A thin sunken stem and a pair of ragged blades.
      float f=q.x+.11*sin(q.y*5.+seed+clock*.7);
      float leaf=abs(f)-.21*abs(sin(q.y*4.+seed))*(1.-q.y*q.y);
      a=(1.-smoothstep(-.08,.08,leaf-.05))*(1.-smoothstep(.72,1.,r));
      color=mix(vec3(.105,.067,.049),vec3(.51,.345,.127),.55+.36*sin(17.*q.y+seed));
    }else if(ids.x<2.5){
      // A footfall has an expanding front, a dark trough and a weaker echo.
      float d=r-.11-.80*age+.012*sin(7.*q.y+seed);
      float glint=line(d,.041)+.46*line(d+.145,.024);
      float trough=line(d+.065,.043);
      a=glint+trough*.77;
      color=mix(deep,warm,glint);
    }else if(ids.x<3.5){
      // A remnant of the skiff's passage moves into the local current.
      float distanceFromCore=r+.36*(bubbles.g-.5)+.19*(grain.g-.5);
      float froth=smoothstep(.26,.85,air+.19*grain.a);
      a=froth*(1.-smoothstep(.15,.93,distanceFromCore));
      color=mix(vec3(.12,.29,.39),pearl,froth);
    }else if(ids.x<4.5){
      // The broken collar on the seaward side of a timber support.
      float d=r-.29+.08*(bubbles.g-.5)+.05*(grain.r-.5);
      float slip=sin(22.*d-4.4*clock+seed+1.8*bubbles.r);
      float glint=(line(d,.11)+.36*smoothstep(.21,.91,slip))*(.35+.82*air);
      float shade=.69*(1.-smoothstep(.0,.29,d));
      a=max(shade,glint)*(1.-smoothstep(.52,1.,r));
      color=mix(deep,pearl,smoothstep(.03,.66,glint));
    }else{
      // The wet course receives the crest first. Loose foam in its wake
      // survives for part of the backwash and drains towards deeper water.
      float flow=v.y;
      float phase=pos.y*2.6+pos.x*.88+sin(pos.x*1.18+pos.y*.25)*.68-clock*2.55;
      float crest=smoothstep(-.62,1.14,v.w+.34*(bubbles.g-.5));
      float spent=smoothstep(-.57,1.12,sin(phase+1.35)+.41*(bubbles.g-.5));
      float d=q.y-.14-.16*v.w-.072*flow+.31*(bubbles.r-.5)+.23*(grain.g-.5);
      float lace=smoothstep(.21,.73,air+.12*bubbles.a);
      float holes=smoothstep(.24,.67,.7*bubbles.g+.3*grain.b);
      float head=line(d,.155+.17*bubbles.b);
      float tail=line(d+.21+.19*spent,.25+.18*spent);
      float vein=line(bubbles.g-.54+.36*(grain.r-.5),.094);
      float foam=head*(.38+1.04*crest)+tail*(.12+.81*spent+.26*abs(flow));
      a=foam*(.21+.88*lace+.31*vein)*(.39+.61*holes);
      a*=1.-smoothstep(.81,1.,abs(q.x));
      a*=1.-smoothstep(.74,1.,abs(q.y));
      color=mix(vec3(.33,.54,.67),pearl,min(1.,lace+.23*vein));
    }
    gl_FragColor=vec4(color,clamp(a*v.x,0.,.88));
  }`

const { sin, cos, min, max, abs, PI } = Math
const { smoothstep } = MathUtils
const FOAM=0, KELP=1, BOOT=2, TRAIL=3, PILE=4, LIP=5

// Sample the published surface at the same texel centres as apronAt.
// Read only during packing, after the latest hydraulic step is visible.
function sheetLevel(data:Uint16Array,u:number,z:number){
  const x=MathUtils.clamp(u*NX-.5,0,NX-1), y=MathUtils.clamp((z-Z0)/DZ,0,NZ-1)
  const i=min(NX-2,Math.floor(x)), j=min(NZ-2,Math.floor(y))
  const a=4*(j*NX+i), b=a+4*NX
  const {fromHalfFloat:h}=DataUtils, {lerp}=MathUtils
  return 1+lerp(lerp(h(data[a]),h(data[a+4]),x-i),lerp(h(data[b]),h(data[b+4]),x-i),y-j)
}

const piles=REFUGES.filter(z=>z<=-21&&z!==-46).map(z=>{
  const x=roadX(z)+2.28
  return {x,z,bed:seabed(x,z)}
})

function fleck() {
  return { x: 0, z: 0, vx: 0, vz: 0, spin: 0, seed: 0, angle: 0, size: 0, life: 0, age: 0, kind: FOAM, dryBed:-Infinity }
}

export function makeSurf(ctx: Context, chart:Uint8Array, coupling?:GravityUniforms, levels?:Readonly<Vector4>): System & {
  group:Group,plunge:Vector4,receiverHistory:Float32Array,inlet:Vector3,inletHistory:Float32Array,cells:ReturnType<typeof brine>
  jetCover():number
} {
  const { sim, keeper, scene } = ctx
  const {uApron,uApronHeads,uApronWeight}=apron(scene)
  const group=new Group()
  group.name='Wash and drift'
  scene.add(group)
  const cells=brine()
  const jet=makeJet(ctx,group,cells,coupling)
  const wakes=boatWake(ctx,group,cells,coupling)
  const low=ctx.quality==='low'
  const count=low ? 106 : 203
  const pieces=Array.from({length:count},fleck)
  const heels=Array.from({length:5},fleck)
  const trail=Array.from({length:low?24:48},fleck)
  const loose=pieces.concat(heels,trail), visible=loose.slice()
  const capacity=count+heels.length+trail.length+piles.length+1
  let foamIndex=0, travel=0
  let toe=0, stride=0, seed=0
  const next=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const geo=new InstancedBufferGeometry()
  const tile=new PlaneGeometry(2,2,2,6)
  geo.setAttribute('position',tile.attributes.position)
  geo.setIndex(tile.index)
  function channel(name: string) {
    const a=new InstancedBufferAttribute(new Float32Array(capacity*4),4)
    geo.setAttribute(name,a.setUsage(DynamicDrawUsage))
    return a
  }
  const origin=channel('origin'), span=channel('span'), form=channel('form')
  const mat=new ShaderMaterial({
    name:'Brine and wrack', transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:vertexShader(!!coupling), fragmentShader,
    uniforms:{
      ...coupling,
      clock:{value:0},
      cells:{value:cells},
      separate:{value:0},
      court:{value:[COURT.left,COURT.right,COURT.far,COURT.near]},
    },
  })
  const mesh=new Mesh(geo,mat)
  mesh.name='Wash'
  mesh.renderOrder=3
  mesh.frustumCulled=false
  group.add(mesh)
  const bow=new Vector3()

  // The sea interpolates between the three reaches. Once a dry fleck
  // stops, its bed stays fixed. Resume sampling on the first possible
  // wet step, even between velocity refreshes. The court is independent.
  function highSea(){
    return levels ? max(levels.x,levels.y,levels.z)+.00001 : Infinity
  }

  function birth(i:number, fresh:boolean) {
    const f=pieces[i]
    f.dryBed=-Infinity
    f.seed=next()*46
    f.vx=f.vz=f.spin=0
    f.kind=i%10===0 ? KELP : FOAM
    if (i%4===1) {
      // Populate the step and the first shallow on the outside of the bend.
      f.z= -1.1-next()*5.9
      f.x=roadX(f.z)+(next()-.5)*4.5
    } else if(i%14===3) {
      f.z=COURT.near-.35-5.3*next()
      f.x=COURT.left+.25+5.5*next()
    } else if(i%5===2){
      f.z=-20-next()*12
      f.x=-2+next()*14
    } else if(i%7===6){
      f.z=-30-next()*30
      f.x=roadX(f.z)+(next()-.5)*16
    } else {
      f.z=3-next()*23
      f.x=-9+next()*20
    }
    f.angle=f.kind===KELP ? 2*PI*next() : (next()-.5)*1.1
    f.size=f.kind===KELP ? .045+next()*.11 : .11+next()*.32
    f.life=f.kind===KELP ? 12+next()*14 : 1.48+next()*3.2
    f.age=fresh ? next()*f.life : 0
  }
  // Only the display eye sees this group. Keep the northernmost edge
  // of the omitted quads so a turn between ticks can reveal them at once.
  let packedTo=-Infinity
  function beyond(edge:number,cut:number){
    if(!(edge>cut))return false
    packedTo=min(packedTo,edge)
    return true
  }
  function reset() {
    packedTo=-Infinity
    seed=39197
    for(let i=0;i<count;i++) birth(i,true)
    for(const f of heels) f.life=0
    for(const f of trail) f.life=0
    toe=stride=travel=foamIndex=0
    wakes.reset()
    jet.reset?.()
  }
  reset()

  function track(dt:number) {
    const b=scene.userData.boats?.[2] as Dinghy | undefined
    if(!b || b.flotation<.45)return
    const dx=b.position.x-b.previous.x, dz=b.position.z-b.previous.z
    const pace=Math.hypot(dx,dz)
    if(pace<dt*.29)return
    travel+=pace
    const spacing=low?.32:.17
    if(travel<spacing)return
    travel%=spacing
    bow.set(0,0,1).applyQuaternion(b.rotation)
    const ahead=dx*bow.x+dz*bow.z>0 ? 1 : -1
    const aft=-ahead*b.origin.length*.24
    for(let side=-1;side<=1;side+=2) {
      const f=trail[foamIndex]
      foamIndex=(foamIndex+1)%trail.length
      f.kind=TRAIL
      const width=(.46+next()*.15)*side
      f.x=b.position.x+aft*bow.x+width*bow.z
      f.z=b.position.z+aft*bow.z-width*bow.x
      f.angle=Math.atan2(bow.x,bow.z)-side*ahead*.28
      f.size=.22+min(.18,pace/dt*.05)
      f.age=0
      f.seed=next()*9
      f.life=1.23+.63*next()
      const drift=.28+next()*.33
      f.vx=side*drift*bow.z
      f.vz=-side*drift*bow.x
    }
  }
  const strike=new Vector3()
  function update(dt:number) {
    packedTo=-Infinity
    jet.update?.(dt)
    wakes.update(dt)
    track(dt)
    for(const f of trail) if(f.age<f.life){
      const w=sim.sample(f.x,f.z)
      f.age+=dt
      f.x+=(w.vx*.71+f.vx)*dt
      f.z+=(w.vz*.71+f.vz)*dt
    }
    const heel=Math.floor(keeper.stride/PI)
    if(keeper.speed>.25 && stride!==heel) {
      const {x,z}=heelStrike(keeper,heel,strike)
      const water=sim.sample(x,z)
      if(water.depth>.004 && water.depth<.26) {
        const f=heels[toe]
        toe=(toe+1)%heels.length
        f.x=x; f.z=z; f.age=0; f.life=.78; f.kind=BOOT; f.seed=heel
        f.size=.26+min(.31,water.depth*1.8+.06*keeper.speed)
      }
    }
    stride=heel
    const high=highSea()
    for(let i=0;i<count;i++){
      const f=pieces[i]
      if((f.age+=dt)>=f.life) birth(i,false)
      if(f.dryBed>high)continue
      // Integrate at the fixed simulation step, refreshing velocities in
      // staggered batches so a burst of wash never stalls a frame.
      if((sim.tick+i)%4===0){
        const w=sim.sample(f.x,f.z)
        if(w.depth<=0){
          f.vx=f.vz=f.spin=0
          f.dryBed=w.basin==='sea'?w.bed:-Infinity
          continue
        }
        f.dryBed=-Infinity
        const phase=f.z*2.6+f.x*.88+sin(f.x*1.18+f.z*.25)*.68-sim.time*2.55
        const pool=w.basin==='court'
        const access=pool?1:waveAccess(chart,f.x,f.z,w.surface)
        const wave=pool ? 0 : sin(phase)*.145
        f.vx=access*(w.vx*.84+wave*.33)
        f.vz=access*(w.vz*.84+wave)
        f.spin=access*(w.vx*.53+wave*.46+sin(f.seed+sim.time)*.073)
      }
      const x=f.x+dt*f.vx, z=f.z+dt*f.vz
      if(inCourt(x,z)!==inCourt(f.x,f.z)) {
        f.age=max(f.age,f.life-.22)
      }else{
        f.x=x; f.z=z
      }
      f.angle+=dt*f.spin
    }
    for(const f of heels) if(f.age<f.life) f.age+=dt
  }
  function render(dt:number, alpha:number) {
    jet.render?.(dt,alpha)
    const time=max(0,sim.time+(alpha-1)*STEP)
    const south=ctx.camera ? ctx.camera.matrixWorld.elements[14]+.5 : Infinity
    const cut=south<3 && southOfView(ctx.camera,south) ? south : Infinity
    wakes.render(time,alpha,cut)
    mat.uniforms.clock.value=time
    // The loose wash follows the fixed step. Between steps only the
    // shader clock, jet and interpolated hull wakes need a fresh pose.
    if(packedTo>=cut)return
    packedTo=Infinity
    // Match tidalExchange in the surface shader. Equal heads below
    // either sill still leave a sheltered pool.
    if(levels){
      const near=levels.z,court=levels.w,far=near+(levels.y-near)*(68/343)
      const level=min(court,near,far),head=max(abs(court-near),abs(court-far))
      mat.uniforms.separate.value=1-smoothstep(level,1.14,1.30)*(1-smoothstep(head,.004,.095))
    }else mat.uniforms.separate.value=smoothstep(abs(sim.sea-sim.court),0,.12)
    let n=0
    // Resolve the nearest wet paving row as the water runs up or recedes.
    // The lip is unrotated, z >= -5 - .19 - .55.
    if(sim.sea>.91 && !beyond(-6,cut)){
      let lo=-5,hi=0
      for(let i=0;i<10;++i){
        const z=(lo+hi)*.5
        if(roadY(z)<sim.sea)lo=z
        else hi=z
      }
      const z=lo-.19
      const w=sim.sample(roadX(z),z)
      const flow=sim.sample(roadX(z-.38),z-.38).vz
      // Yield the transverse lip until the side currents have joined
      // the open sea and the wash climbs the full width of the grade.
      const strength=smoothstep(w.depth,.0,.027)*(.82+.14*min(1,abs(flow)))
        *(1-uApronWeight.value)
      origin.setXYZW(n,roadX(z),w.surface,z,0)
      span.setXYZW(n,roadWidth(z)*.5-.15,.55,strength,flow)
      form.setXYZW(n++,LIP,0,w.depth,0)
    }
    for(const p of piles) {
      // Half-diagonal <= .93 * hypot(1,1.32).
      if(beyond(p.z-1.6,cut))continue
      const w=sim.sample(p.x+.58,p.z)
      const h=w.surface-p.bed
      if(h<.025)continue
      const size=p.z===-31?.93:.73
      origin.setXYZW(n,p.x,w.surface,p.z,0)
      const access=waveAccess(chart,p.x+.58,p.z,w.surface)
      span.setXYZW(n,size,size*1.32,smoothstep(h,0,.23)*(.43+.24*min(1,abs(w.vz)))*access,0)
      form.setXYZW(n++,PILE,p.z,h,0)
    }
    const high=highSea()
    // Retain the complete ordered list for an open view. Rotation preserves
    // the half-diagonal. Only trails can reach (1.67,1.6) times their size.
    let list=loose, length=loose.length
    if(cut<Infinity){
      list=visible
      length=0
      for(const f of loose)if(!beyond(f.z-f.size*(f.kind===TRAIL?2.4:1.5),cut))list[length++]=f
    }
    for(let i=0;i<length;i++) {
      const f=list[i]
      if(f.age>=f.life || f.dryBed>high) continue
      const w=sim.sample(f.x,f.z)
      if(w.depth<=0) continue
      const age=f.age/f.life, pool=w.basin==='court'
      let level=w.surface, shelter=pool?1:0, depth=w.depth
      let strength=1, size=f.size
      if(!pool && f.kind<=KELP && uApronWeight.value>0 && uApron.value && f.z> -6.6875 && f.z< -2.3125){
        const dx=f.x-roadX(f.z), road=roadWidth(f.z), inset=road*.5-abs(dx)
        if(inset>.045){
          const weight=uApronWeight.value*smoothstep(inset,.045,.235)
            *smoothstep(f.z,-6.6875,-6.375)*(1-smoothstep(f.z,-3.125,-2.3125))
          let local=sheetLevel(uApron.value.image.data as Uint16Array,.5+dx/(road-.53),f.z)
          if(inset<.35){
            const head=dx<0?uApronHeads.value.x:uApronHeads.value.y
            const edge=.048+.196*smoothstep(head-local,-.009,.009)
            local=MathUtils.lerp(head,local,smoothstep(inset,edge,edge+.079))
          }
          level=MathUtils.lerp(level,local,weight)
          depth=level-w.bed
          if(depth<=0)continue
          // Contract broad strands on the advancing edge of a thin sheet.
          size*=1-.68*weight*(1-smoothstep(depth,.008,.071))
          shelter=-weight
        }
      }
      let width=size
      if(f.kind===TRAIL) {
        size*=.67+age
        width*=1.6
        strength=.51*(1.-age)
      }else if(f.kind===FOAM) {
        width*=.45
        const phase=f.z*2.6+f.x*.88+sin(f.x*1.18+f.z*.25)*.68-sim.time*2.55
        const crest=smoothstep(sin(phase),.1,1)
        const shallows=1-smoothstep(depth,.04,.45)
        const rush=min(1,abs(w.vz)*.72)
        strength=pool ? .57*rush : .36*crest+.50*shallows+.27*rush
      }else if(f.kind===KELP){
        strength=.80
      }else{
        strength=.89*(1-age)
      }
      if(f.kind!==BOOT) strength*=smoothstep(age,0,.17)*(1-smoothstep(age,.61,1))
      if(!pool && (f.kind===FOAM || f.kind===KELP))strength*=waveAccess(chart,f.x,f.z,w.surface)
      strength*=smoothstep(depth,0,.034)
      if(strength<.015) continue
      if(f.kind===BOOT && !pool && level<-.11){
        const sill=shoreSill(chart,f.x,f.z)
        shelter=waveGain(level,sill)-1
        level=lastWater(level,sill,f.x,f.z)
      }
      origin.setXYZW(n,f.x,level,f.z,f.angle)
      span.setXYZW(n,size,width,strength,age)
      form.setXYZW(n++,f.kind,f.seed,level-w.bed,shelter)
    }
    geo.instanceCount=n
    mesh.visible=n>0
    origin.needsUpdate=span.needsUpdate=form.needsUpdate=true
  }
  return { group,plunge:jet.plunge,receiverHistory:jet.receiverHistory,inlet:jet.inlet,inletHistory:jet.inletHistory,
    jetCover:jet.jetCover,cells,render,update,reset,dispose(){
    jet.dispose?.()
    wakes.dispose()
    cells.dispose()
    scene.remove(group)
    tile.dispose(); geo.dispose(); mat.dispose()
  }}
}
