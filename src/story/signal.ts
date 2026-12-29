import {
  AdditiveBlending, BoxGeometry, Color, CustomBlending, CylinderGeometry, FrontSide, Group,
  LatheGeometry, MathUtils, Mesh, OneFactor, OneMinusDstColorFactor, SrcAlphaFactor,
  MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, SphereGeometry, TorusGeometry,
  Uint8BufferAttribute, Vector2, Vector3, type BufferGeometry,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Context, Story } from '../api'
import { registerShaft } from './searchlight'
import { roadY } from '../layout'
import { active, aperture, courses, direction, invitation, stationNumber, stations } from './state'
import { bronze, Casting, gold, highlight, iron, lead, paint, pitch } from './workshop'

const {smoothstep}=MathUtils
const tau=2*Math.PI
// Seat the dial below the swept front rim, with room for the back of
// the barrel between the sloping yoke arms at full elevation.
const drop=.052

function pedestal(i:number,low:boolean){
  const y=roadY(stations[i].z)-stations[i].y+drop
  const base=new Casting(low)
  base.pivot(0,0,0,[
    .295,y-.166,.295,y+.098,.296,y+.116,.282,y+.127,.258,y+.132,.252,y+.237,.191,y+.265,.176,y+.446,
    .114,y+.472,.11,-.697,.145,-.666,.161,-.522,.193,-.473,.212,-.47,.216,-.401,0,-.401,
  ],paint,.3)
  for(const [v,r,h] of [[-.43,.223,.027],[-.51,.178,.022],[-.615,.173,.028],
    [y+.445,.18,.04],[y+.236,.25,.022],[y+.1,.297,.034]]){
    base.band(v,r,h,bronze,low?14:32,.6)
  }
  // Brass rub rails and a dark packing ring sit proud of the casting.
  base.band(-.664,.154,.019,gold)
  base.band(-.674,.152,.008,pitch)
  base.band(-.455,.219,.014,pitch)
  base.band(y+.482,.127,.023,lead)
  if(!low){
    base.band(-.401,.217,.009,highlight,36)
    base.band(y+.405,.188,.014,gold)
    base.band(y+.232,.263,.012,pitch,36)
  }
  for(let k=0;k<8;k++){
    const a=k*tau/8, x=Math.cos(a), z=Math.sin(a)
    base.brace(.267*x,y+.121,.267*z,.267*x,y+.143,.267*z,.026,iron,.61,8)
    base.brace(.267*x,y+.141,.267*z,.267*x,y+.167,.267*z,.019,lead,.71,6)
    base.brace(.218*x,y+.24,.218*z,.132*x,y+.47,.132*z,.023,iron)
    if(!low)base.brace(.108*x,y+.44,.108*z,.108*x,-.656,.108*z,.014,paint)
  }
  // A fixed index reads the moving graduation above it. Raise the station
  // numbers I and II on a backing deep enough to seat against the column.
  base.box(0,-.393,.226,.018,.084,.017,gold,.83)
  base.box(0,-.569,.155,.172,.096,.052,bronze,.74)
  base.box(0,-.569,.182,.151,.076,.005,pitch,.3,.002)
  for(let j=0;j<=i;j++)base.box((j-i*.5)*.032,-.569,.186,.013,.051,.007,highlight,.6,.002)
  if(!low)for(const x of [-.062,.062]){
    base.brace(x,-.569,.183,x,-.569,.19,.007,gold,.76,8)
  }
  return base
}

function mount(low:boolean) {
  const head=new Casting(low)
  const seat=-.357-drop
  head.band(seat-.039,.173,.043,lead,28,.42)
  head.band(seat-.005,.201,.039,bronze,32,.56)
  head.band(seat+.014,.169,.011,iron,32,.22)
  head.band(seat+.021,.108,.008,pitch,24,.18)
  // A longer index every fourth graduation marks the azimuth scale.
  for(let i=0;i<(low?12:32);i++) {
    const a=tau*i/(low?12:32),x=Math.cos(a),z=Math.sin(a)
    head.brace(.192*x,seat-.008,.192*z,.212*x,seat-.008,.212*z,.012,iron,.55,6)
    const start=i%4===0?.14:.17
    head.brace(start*x,seat+.016,start*z,.2*x,seat+.016,.2*z,i%4===0?.005:.003,highlight,.66,4)
  }
  for(const sign of [-1,1]){
    const x=.315*sign
    head.brace(x,0,0,x*.91,-.24,0,.04,bronze,.68)
    head.brace(x*.91,-.24,0,0,seat,0,.042,bronze,.66)
    head.brace(x*.91,-.239,-.044,x*.91,-.239,.044,.046,paint,.29,12)
    for(const side of [-1,1])head.brace(x*.91,-.239,side*.043,x*.91,-.239,side*.056,.024,gold,.68,6)
    head.brace(x*1.16,0,0,x*.76,0,0,.081,bronze,.67,low?14:24)
    head.hoop(x*1.13,0,0,.078,.016,highlight,0,Math.PI/2)
    head.brace(x*1.15,0,0,x*1.205,0,0,.059,iron,.51,low?10:20)
    head.brace(x*1.2,0,0,x*1.269,0,0,.043,gold,.68,6)
    head.brace(x*1.26,0,0,x*1.28,0,0,.024,lead,.73,low?8:16)
    if(!low) {
      head.brace(x*1.283,-.012,-.012,x*1.283,.012,.012,.003,pitch,.19,4)
      head.brace(x*.927,-.195,0,x*.931,-.183,0,.043,gold,.7,12)
      head.brace(x,.074,0,x,.103,0,.024,gold,.72,8)
      head.brace(x,.097,0,x,.127,0,.014,iron,.55,6)
      head.brace(x,.117,0,x,.133,0,.02,highlight,.79,8)
    }
  }
  return head
}

function drums(low:boolean,metal:MeshStandardMaterial) {
  const tube=new Casting(low)
  tube.pivot(0,0,0,[0,-.202,.157,-.211,.276,-.234,.294,-.27,.295,-.313,.312,-.317,.32,-.295,
    .32,-.253,.302,-.245,.263,-.119,.251,.154,.217,.229,.138,.283,.118,.299,.046,.3,0,.302],paint,.35,Math.PI/2)
  tube.pivot(0,0,0,[.021,-.172,.093,-.182,.205,-.213,.292,-.311,.3,-.31,.272,-.197,.02,-.15],highlight,.94,Math.PI/2)
  for(const [v,r,w] of [[-.313,.306,.019],[-.244,.308,.014],[-.108,.263,.009],[.142,.255,.014],[.247,.2,.013],[.293,.132,.018]]){
    if(low)tube.hoop(0,0,v,r,w,gold)
    else tube.part(new TorusGeometry(r,w,8,r>.24?36:32),gold,0,0,v,.86)
  }
  tube.hoop(0,0,.312,.086,.016,bronze)
  if(!low){
    tube.hoop(0,0,.314,.071,.006,highlight)
    tube.hoop(0,0,.224,.222,.009,iron)
    tube.hoop(0,0,-.226,.296,.007,iron)
  }
  for(let k=0;k<8;k++){
    const a=tau*k/8, x=Math.cos(a),y=Math.sin(a)
    tube.brace(x*.253,y*.253,.14,x*.27,y*.27,-.117,.011,bronze)
    tube.pin(x*.312,y*.312,-.271,.016,highlight)
    // The rear plate carries a circle of short, dark louvres.
    const count=low?1:4
    for(let j=0;j<count;j++){
      const h=a+(j+.5)*tau/(count*8),s=Math.sin(h),c=Math.cos(h)
      const r=.17, t=low?.031:.011
      tube.brace(c*r-s*t,s*r+c*t,.263,c*r+s*t,s*r-c*t,.263,.009,pitch,.16,5)
    }
    tube.brace(x*.107,y*.107,.294,x*.107,y*.107,.304,.009,lead,.51,6)
  }
  // Bow both steel guards over the lens crown, leaving 2 mm between
  // the outermost faces and an optional shutter at z = −.372.
  for(let j=-3;j<3;j++){
    const a=j*.1,b=(j+1)*.1
    const u=-.366+.038*(a/.3)**2,v=-.366+.038*(b/.3)**2
    tube.brace(a,0,u,b,0,v,.004,iron,.52,6)
    tube.brace(0,a,u,0,b,v,.004,iron,.52,6)
  }
  // The grip ends inside both sleeves. Roll its ridges into the wood
  // without a stack of solid end plates inside the handle.
  tube.part(new CylinderGeometry(.036,.036,.346,14,1,true).rotateZ(-tau/4),0x784b2d,0,-.216,.53,.16)
  if(!low){
    const ridge=[new Vector2(.0355,-.003),new Vector2(.038,0),new Vector2(.0355,.003)]
    for(let j=-6;j<=6;j++)
      tube.part(new LatheGeometry(ridge,14).rotateZ(-tau/4),0x473224,j*.024,-.216,.53,.14)
  }
  for(const k of [-1,1]){
    // Socket the handles through the rear flanges and into the drum.
    tube.brace(k*.176,.012,.23,k*.337,.012,.23,.035,iron,.49,low?8:12)
    tube.brace(k*.274,.012,.23,k*.339,.012,.23,.049,bronze,.66,low?8:16)
    tube.brace(k*.335,.012,.23,k*.355,.012,.23,.026,highlight,.76,6)
    tube.brace(k*.305,.012,.23,k*.305,-.204,.361,.031,iron)
    tube.brace(k*.305,-.204,.361,k*.305,-.216,.563,.035,bronze)
    tube.brace(k*.305,-.201,.336,k*.305,-.206,.391,.042,gold,.59,10)
    tube.brace(k*.155,-.216,.53,k*.198,-.216,.53,.043,bronze,.66,12)
    if(!low){
      tube.brace(k*.192,-.216,.53,k*.201,-.216,.53,.044,highlight,.78,14)
      tube.brace(k*.283,-.216,.53,k*.326,-.216,.53,.043,iron,.58,12)
    }
    tube.pin(k*.305,-.216,.564,.046,gold)
  }
  tube.brace(-.296,-.216,.53,.296,-.216,.53,.029,iron)
  // Keep the smaller bounds of the open lamp. Only the relay draws the
  // hinge and code plate appended to the same vertex and index data.
  const first=tube.mesh(metal,'Gimbal • brass search lantern')
  const shell=first.geometry
  shell.computeBoundingSphere()
  shell.setDrawRange(0,shell.index!.count)
  for(const side of [-1,1]){
    tube.brace(.086*side,.275,-.267,.086*side,.323,-.386,.021,bronze)
    tube.brace(.058*side,.323,-.386,.119*side,.323,-.386,.031,iron)
  }
  // Face the bend and level the plate against the relay's fixed pitch.
  // The upright feet run from inside the casing into the brass rim.
  const {down,up,v}=courses[1]
  const level=-MathUtils.lerp(down,up,v), ivory=0xfff4d2
  function plate(shape:BufferGeometry,color:number,x:number,z:number,metal:number){
    shape.translate(x,0,z).rotateY(.54).rotateX(level)
    tube.part(shape,color,0,.348,.045,metal)
  }
  for(const x of [-.142,.142])
    plate(new CylinderGeometry(.015,.024,.144,low?6:8,1,true).translate(0,-.138,0),bronze,x,0,.61)
  plate(new RoundedBoxGeometry(.548,.148,.036,1,.011),gold,0,0,.71)
  plate(new BoxGeometry(.516,.116,.008),pitch,0,.017,.14)
  // The long ivory insert is three times the diameter of a short one.
  for(const x of [-.183,-.072])
    plate(new CylinderGeometry(.036,.036,.006,low?8:12).rotateX(tau/4),ivory,x,.021,.15)
  plate(new BoxGeometry(.216,.072,.006),ivory,.111,.021,.15)
  const relay=tube.mesh(metal,first.name)
  shell.setIndex(relay.geometry.index)
  for(const [name,attr] of Object.entries(relay.geometry.attributes))shell.setAttribute(name,attr)
  return [first,relay]
}

/** A hinged light-tight lid and its side arm share a spindle. The short
 * arm falls alongside the barrel as the cover lifts clear of the lens. */
function shutter(low:boolean,metal:MeshStandardMaterial) {
  const b=new Casting(low)
  // Carry the lever outboard of the trunnion cap during its full throw.
  b.brace(-.342,0,0,.465,0,0,.025,bronze,.74,12)
  b.pin(.469,0,0,.046,highlight)
  b.pin(-.343,0,0,.033,gold)
  b.brace(0,-.323,-.015,0,-.323,.014,.314,0x19292b,.04,low?16:32)
  b.hoop(0,-.323,0,.312,.014,bronze)
  b.hoop(0,-.323,-.012,.234,.008,paint)
  for(const side of [-1,1]){
    b.brace(.136*side,0,0,.136*side,-.33,-.02,.021,gold)
    b.pin(.136*side,-.33,-.02,.027,bronze)
  }
  b.brace(.47,0,0,.47,.09,.416,.022,gold,.78,12)
  b.brace(.47,.09,.395,.47,.118,.524,.038,0x992e14,.29,12)
  b.pin(.47,.118,.524,.046,highlight)
  const mesh=b.mesh(metal,'Signal shutter • counterweighted lever')
  mesh.position.set(0,.323,-.386)
  return mesh
}

/** Bound the scattering calculation to the signal's reach.
 * Integrate through its taper so the beam reads when sighted end on, too. */
function shaft(length:number,relay:boolean) {
  const end=.271+length*.021
  const geometry=new CylinderGeometry(end,.192,length,20,1,false)
  geometry.translate(0,length*.5,0)
  geometry.rotateX(-Math.PI/2)
  geometry.deleteAttribute('normal')
  geometry.deleteAttribute('uv')
  const material=new ShaderMaterial({
    name:'Signal in sea mist',
    depthWrite:false, transparent:true, blending:AdditiveBlending,side:FrontSide,
    uniforms:{clock:{value:0},power:{value:1},distanceLimit:{value:length},relay:{value:relay}},
    vertexShader: /* glsl */ `
      varying vec3 local, ray, world;
      void main(){
        local=position;
        ray=position+modelViewMatrix[3].xyz*mat3(modelViewMatrix);
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 local, ray, world;
      uniform float clock, power, distanceLimit;
      uniform bool relay;
      void main(){
        // A linear change of radius turns a sightline through the frustum
        // into a chord of the unit disc in the coordinate u=t/r(t).
        vec3 d=normalize(ray);
        float spread=.021+.079/distanceLimit;
        float z=-local.z;
        float r=.192+spread*z;
        vec2 h=local.xy/r;
        vec2 slope=d.xy+h*(spread*d.z);
        float a=max(1e-8,dot(slope,slope)), b=dot(h,slope);
        float c=max(0.,1.-dot(h,h)), root=sqrt(b*b+a*c);
        float side=b>0. ? c/max(root+b,1e-8) : (root-b)/a;
        float cap=d.z<0.?distanceLimit:0.;
        float edge=abs(z-cap)/max(1e-7,abs(d.z)*(.192+spread*cap));
        float span=min(side,edge);
        float u=clamp(-b/a,0.,span);
        vec2 closest=h+slope*u;
        float dist=r*u/max(1e-5,1.+spread*d.z*u);
        float along=clamp((z-dist*d.z)/distanceLimit,0.,1.);
        float aperture=max(0.,1.-dot(closest,closest));
        float body=aperture*aperture;
        float core=body*body*body;
        // Sample the moving air at the luminous centre of the chord.
        // Sampling the cylinder skin would turn the mist with the lantern.
        vec3 p=world+normalize(world-cameraPosition)*dist;
        float sea=sin(dot(p,vec3(.401,.67,-.219))-clock*.225);
        float wind=sin(dot(p,vec3(-.77,.23,.33))+.74*sea+clock*.13);
        float humidity=.924+.052*sea+.042*wind;
        float response=(.68+.32*smoothstep(.0,1.8,span))*smoothstep(0.,.13,span);
        float shaft=smoothstep(0.,.023,along)*(1.-.30*along)*(1.-smoothstep(.91,1.,along));
        if(!relay){
          float path=along*distanceLimit;
          shaft=smoothstep(.29,.63,path)*(1.-smoothstep(31.,60.,path))/(1.+.0019*path*path);
        }
        float alpha=shaft*humidity*response*(.235*body+.282*core);
        gl_FragColor=vec4(vec3(2.35,.415,.065)+core*vec3(.21,.035,.043),alpha*power);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        if(relay){
          if(moonDisplay){
            // Scatter into the space left by each channel of the lamps
            // and windows. Keep the outer mist visible against the sky.
            vec3 mist=gl_FragColor.rgb*gl_FragColor.a;
            gl_FragColor.rgb=mist*(1.18-.16*mist);
          }else{
            // The sea reintegrates warm point sources over its ripples.
            // Give this extended, diffuse reflection less amber energy.
            gl_FragColor.rgb*=vec3(.44,.62,.82);
          }
        }
      }`,
  })
  if(relay){
    material.blending=CustomBlending
    material.blendDst=material.blendSrcAlpha=material.blendDstAlpha=OneFactor
    material.onBeforeRender=renderer=>{
      material.blendSrc=renderer.getRenderTarget() ? SrcAlphaFactor : OneMinusDstColorFactor
    }
  }
  const mesh=new Mesh(geometry,material)
  mesh.renderOrder=4
  mesh.name='Signal in sea mist'
  return mesh
}

// The two stations share their castings and glass geometry. The front
// lens and rear jewel always turn and change brightness together.
function stationParts(low:boolean,metal:MeshStandardMaterial){
  const front=new SphereGeometry(.295,low?14:28,10).scale(1,1,.23).translate(0,0,-.289)
  // Seat the dome a little way into the rear plate. The amber glass
  // absorbs more light near the rim, leaving a clear core on the axis.
  const rear=new SphereGeometry(.076,low?14:18,6,0,tau,0,1.67).rotateX(tau/4).translate(0,0,.301)
  for(const pane of [front,rear])pane.deleteAttribute('normal').deleteAttribute('uv')
  const lens=mergeGeometries([front,rear])
  const p=lens.getAttribute('position')
  const tint=new Uint8BufferAttribute(new Uint8Array(3*p.count).fill(255),3,true)
  for(let i=front.getAttribute('position').count;i<p.count;i++){
    const t=smoothstep(p.getZ(i),.327,.37)
    tint.setXYZ(i,.16+.84*t,.052+.948*t*t,.024+.976*t*t*t)
  }
  lens.setAttribute('color',tint)
  front.dispose()
  rear.dispose()
  const halo=new SphereGeometry(.595,16,10).deleteAttribute('uv')
  return {fork:mount(low).mesh(metal,'Elevation yoke'),drums:drums(low,metal),lens,halo}
}
const pairs=new WeakMap<Group,ReturnType<typeof stationParts>>()

export function signal(ctx:Context, s:Story,root:Group,metal:MeshStandardMaterial,i:number){
  const low=ctx.quality==='low'
  const origin=new Group()
  root.add(origin)
  origin.name=i?'The outer relay':'The keeper’s light'
  origin.position.copy(stations[i])
  const base=pedestal(i,low).mesh(metal,'Enamel pedestal')
  base.position.y=-drop
  origin.add(base)
  let parts=pairs.get(root)
  if(!parts)pairs.set(root,parts=stationParts(low,metal))
  const fork=parts.fork.clone(false)
  const tube=parts.drums[i].clone(false)
  origin.add(fork)
  fork.add(tube)
  const lid=i===1?shutter(low,metal):null
  if(lid)tube.add(lid)
  const lensMat=new MeshBasicMaterial({color:0x605440,vertexColors:true})
  tube.add(new Mesh(parts.lens,lensMat))
  const cone=shaft(i ? courses[1].span : 60,i===1)
  if(!i)registerShaft(ctx.scene,cone)
  tube.add(cone)
  const ray=new Vector3()
  const amber=new Color(0xffc273), cool=new Color(0x746a52)
  // The back jewel catches the first shaft as the glass comes into
  // register. Its own shutter and the lamps along the road stay dark.
  function received(){
    if(s.dusk>=.596)return 0
    const beam=1-smoothstep(s.dusk,.422,.596)
    if(s.lit[0])return .52*beam
    if(s.stop!=='signal'||!s.charge)return 0
    const hit=direction(s,0,ray).multiplyScalar(courses[0].span).add(stations[0])
    const gap=hit.distanceToSquared(stations[1])
    return (.14+.38*s.charge)*(1-smoothstep(gap,.15*.15,.76*.76))*beam
  }
  const halo=new Mesh(
    parts.halo,
    new ShaderMaterial({
      transparent:true,depthWrite:false, blending:AdditiveBlending,
      uniforms:{power:{value:0}},
      vertexShader:`
        varying vec3 N,V;
        void main(){
          N=normalMatrix*normal;
          vec4 p=modelViewMatrix*vec4(position,1.);
          V=-p.xyz;
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        uniform float power;
        varying vec3 N,V;
        void main(){
          float f=clamp(dot(normalize(N),normalize(V)),0.,1.);
          gl_FragColor=vec4(1.,.545,.19,pow(f,5.)*power);
        }`,
    })
  )
  halo.renderOrder=5
  tube.add(halo)
  return {
    render(){
      const t=ctx.controls.reduced?0:ctx.sim.time
      direction(s,i,ray)
      fork.rotation.y=Math.atan2(-ray.x,-ray.z)
      tube.rotation.x=Math.asin(ray.y)
      const live=(active(s) && stationNumber(s)===i)
      // The first drum transfers its light to the receiver. Fade as the
      // keeper leaves its beam, before we look back down the lit shaft.
      // Dusk records the furthest crossing so a retreat cannot reignite it.
      const fade=i?smoothstep(-ctx.keeper.z,57,63):smoothstep(s.dusk,.422,.596)
      // Keep the charged filament bright through the detent. Let the first
      // settle as we leave and the second as the headland warms up.
      const spill=1-(i?smoothstep(s.beacon,0,.38):smoothstep(stations[i].z-ctx.keeper.z,0,1))
      const primed=i===1&&(live||s.lit[0]&&!s.lit[1]&&s.pipLine===1)
      const open=primed?aperture(s):0
      const peak=ctx.controls.reduced ? .88 : 1.34
      const flash=open*peak
      if(lid)lid.rotation.x=1.82*open
      const glow=primed ? invitation(ctx,.79,.19,.045)+s.charge*.24+flash : i===1&&s.lit[1] ? .35*(1-fade) :
        live?1+s.charge*.46:s.lit[i]?1+.46*spill-.71*fade:i?received():0
      // The pilot glass brightens as the arm moves. The main beam only
      // escapes as the lid passes its core. Fit the radial light profile
      // to the projected opening over the 1.82 radian swing.
      const power=(i===1?peak*MathUtils.smootherstep(open,.399,.759):glow)*(1-fade)
      cone.visible=power>.001
      cone.material.uniforms.clock.value=t
      cone.material.uniforms.power.value=power
      halo.visible=glow>.001
      halo.material.uniforms.power.value=.39*glow*(1+.069*Math.sin(t*4.2))
      lensMat.color.copy(cool).lerp(amber,Math.min(glow*1.6,1)).multiplyScalar(1+glow*3.3)
    },
  }
}
