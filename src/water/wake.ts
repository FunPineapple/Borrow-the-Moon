import {
  BufferAttribute, BufferGeometry, DataTexture, DynamicDrawUsage, InstancedBufferAttribute,
  InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, MathUtils, Mesh, PlaneGeometry,
  Matrix4, Points, Quaternion, RepeatWrapping,
  ShaderMaterial, Vector3, Vector4, type Group,
} from 'three'
import { STEP, type Context } from '../api'
import type { Dinghy } from '../boats/physics'
import { hullMotion } from '../boats/motion'
import { ride } from '../boats/ride'
import { painterContact } from '../boats/moorings'
import { gravityWave, type GravityUniforms } from './gravity'
import { transmission } from './transmission'

/** One tile supplies turbulent displacement, strands, and the fine air
 * pockets left between them. Build the mip chain once, never per wake. */
export function brine() {
  const n=128, data=new Uint8Array(n*n*4)
  let seed=534725
  const uniform=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const values=Float32Array.from({length:n*n},uniform)
  const at=(x:number,y:number)=>values[(x&127)+128*(y&127)]
  function noise(u:number,v:number,m:number){
    const a=u*m, b=v*m, x=Math.floor(a), y=Math.floor(b)
    const px=a-x, py=b-y, h=px*px*(3-2*px), k=py*py*(3-2*py)
    const i=x&(m-1), j=y&(m-1), l=(i+1)&(m-1), r=(j+1)&(m-1)
    return ((1-h)*at(i,j)+h*at(l,j))*(1-k)+((1-h)*at(i,r)+h*at(l,r))*k
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=i/n, v=j/n, p=4*(i+n*j)
    const a=noise(u,v,8), b=noise(v+.27,-u,8)
    const ex=u+.046*(a-.5), ey=v+.046*(b-.5)
    const grains=.6*noise(ex,ey,32)+.4*noise(ex,ey,64)
    const f=.27*a+.28*noise(ex,ey,16)+.32*grains+.13*at(i,j)
    data[p]=a*255
    data[p+1]=b*255
    data[p+2]=MathUtils.clamp(127.5+670*(f-.5),0,255)
    data[p+3]=MathUtils.clamp(255-1620*Math.abs(.54-grains),0,255)
  }
  const texture=new DataTexture(data,n,n)
  texture.name='Air cells'
  texture.wrapS=texture.wrapT=RepeatWrapping
  texture.generateMipmaps=true
  texture.magFilter=LinearFilter
  texture.minFilter=LinearMipmapLinearFilter
  texture.needsUpdate=true
  return texture
}

// Both the loose wash and the fitted hull panels follow the same pulse.
// Test the sill at each vertex, independently of the ambient chop.
export const gravityLift=/* glsl */`
  uniform vec4 bounds;
  uniform sampler2D floorMap;
  ${transmission}
  ${gravityWave}
  float pulseLift(vec2 p,float stage){
    if(surgeUp.w==.0)return .0;
    vec2 chart=shoreHeights(floorMap,p);
    return gravityAt(p,stage-chart.r).z*waveAccess(stage,chart.g);
  }
`

const vertexShader=(coupled:boolean)=>/* glsl */`${coupled?gravityLift:''}
  uniform float clock;
  attribute vec4 centre;
  attribute vec4 trim;
  attribute vec4 motion;
  attribute vec4 painter;
  varying vec4 line;
  varying vec2 range;
  varying vec2 water;
  varying vec4 run;
  varying vec4 body;
  void main() {
    // Local z points towards the prow. The towboat comes in stern first.
    range=vec2(position.x,-position.y)*vec2(1.77,.5*motion.w+.85);
    float c=cos(centre.w), s=sin(centre.w);
    water=centre.xz+mat2(c,-s,s,c)*range;
    float P=water.y*2.6+water.x*.88+sin(water.x*1.18+water.y*.25)*.68-clock*2.55;
    float Q=sin(water.y*1.84-water.x*.44-clock*1.9);
    float dY=(sin(P)+.55*Q+.29*sin(P*1.77+Q))*.028*trim.a;${coupled?'\n    dY+=pulseLift(water,centre.y);':''}
    body.xy=vec2(centre.y+dY-trim.x-dot(range,trim.yz),sin(P)+.34*Q);
    // The raised foam projects over the near strakes. Carry its
    // displacement from the water surface in the local hull frame.
    body.zw=mat2(c,s,-s,c)*(cameraPosition.xz-water)*(.016/max(.6,cameraPosition.y-centre.y-dY-.016));
    run=motion;
    // The wake lies 16 mm above the water mesh. Move the crease towards
    // the eye along the sightline to put it at the cut in the visible rope.
    vec3 view=cameraPosition-vec3(painter.x,centre.y,painter.y);
    line=vec4(painter.xy+view.xz*(.016/max(.6,view.y)),painter.zw);
    gl_Position=projectionMatrix*viewMatrix*vec4(water.x,centre.y+dY+.016,water.y,1.);
  }
`

const fragmentShader=/* glsl */`
  uniform sampler2D cells;
  uniform float clock;
  varying vec4 line;
  varying vec2 range;
  varying vec2 water;
  varying vec4 run;
  varying vec4 body;
  float ridge(float d,float w){
    return 1.-smoothstep(.0,w+min(.047,fwidth(d)),abs(d));
  }
  void main(){
    float len=run.w;
    // Invert the timber section used to build the actual hull, allowing
    // for roll, pitch and local wave elevation as the skiff settles.
    float station=clamp(2.*range.y/len,-1.,1.);
    float f=station*station, pos=max(0.,station), neg=max(0.,-station);
    float keel=-.318+.075*f+.245*pos*pos*f*f+.048*neg*f;
    float freeboard=.409+.191*f+.067*station;
    float wet=(body.x*4.15/len-keel)/(freeboard-keel);
    float v=clamp((sqrt(.2304+2.08*max(.0,wet))-.48)/1.04,.0,1.);
    float rib=1.-f*(station<.0?.49:.67+.305*f);
    float flare=pow(sin(1.36*v)/.978,.83);
    float beam=.021+.186*len*rib*flare;
    vec2 extent=vec2(abs(range.x)-beam,abs(range.y)-len*.5);
    float d=length(max(vec2(.0),extent))+min(.0,max(extent.x,extent.y));
    float speed=abs(run.y);
    // A plank moving edge-on parts very little water. Differentiate the
    // half beam at this depth and turn the normal around the transom.
    float taper=.372*flare*station*(station<.0?.98:1.34+1.22*f);
    float endFace=smoothstep(-.10,.10,extent.y-extent.x);
    vec2 normal=mix(vec2(sign(range.x),taper),vec2(.0,sign(station)),endFace);
    float closing=dot(run.zy,normal)*inversesqrt(max(.01,dot(normal,normal)));
    vec2 uv=water*vec2(.51,.65)-clock*vec2(.05,.165);
    vec4 a=texture2D(cells,uv);
    vec4 b=texture2D(cells,uv*1.89+.16*a.rg+clock*vec2(.057,.153));
    // A little foam slides along the strakes, but only the loaded
    // shoulder carries a breaking crest. Leave the drifting wash behind.
    float skim=.095*speed*(.26+.74*a.b);
    float energy=clamp(.16+.27*body.y+skim+.57*max(.0,closing),.0,1.);
    float foam=smoothstep(.22,.82,.29*a.b+.41*b.b+.3*b.a);
    float rim=d+.093*(a.r-.5)+.069*(b.g-.5);
    float contact=ridge(rim-.039,.058+.073*energy)*(.24+.56*energy);
    float phase=clock*3.9-rim*16.+a.g*1.89+.87*body.y;
    float echo=smoothstep(.38,.995,sin(phase))*(1.-smoothstep(.06,.86,rim));
    float wash=.46*energy*echo*(.14+.86*foam);
    // The leading transom pushes a wedge. Its two breaking shoulders
    // travel aft and decay into the independently advected bubbles.
    float travel=.5*len-sign(run.y)*range.y;
    float bow=mix(.42,.1,step(.0,run.y));
    // The leading edge meets the water across the whole transom. Its
    // bow wave wraps around the corners into two diverging shoulders.
    // In a cross-current the shoulder on the lee side travels farther.
    float drive=smoothstep(.36,2.46,speed);
    float skew=clamp(run.z/max(.8,speed),-.62,.62);
    float side=abs(range.x+skew*clamp(travel,.0,2.)*.27)-bow;
    vec2 delta=vec2(side,-travel);
    float nose=length(max(delta,.0))+min(.0,max(delta.x,delta.y));
    float wedge=nose-.32*max(.0,travel);
    float wake=wedge+.17*(a.g-.5)+.083*(b.g-.5)+.029*body.y;
    // On the towed skiff the pressure crest starts against the actual
    // immersed section. Let the two shoulders peel away into the old
    // wedge, whether the transom or the narrower stem is leading.
    float shoulder=step(run.x,0.)*(1.-smoothstep(.19,1.26,travel));
    wake=mix(wake,mix(d,rim,.43)+.057,shoulder);
    float strength=drive*(1.-smoothstep(1.9,4.1,travel));
    float crest=ridge(wake-.103,.112+.062*b.r);
    float trough=ridge(wake+.106,.14);
    float trail=ridge(wake-.227,.077);
    float foamlet=smoothstep(.26,.77,.42*a.b+.32*b.b+.26*b.r);
    float seam=(.11+.47*foamlet+.26*b.a)*(.5+.73*foam);
    float feather=strength*(crest*(seam+shoulder*(.11+.18*b.b))+.17*trail*foam);
    float gleam=contact*(.24+.88*foam)+wash+feather*(1.-.56*contact);
    float occlusion=max((1.-smoothstep(-.04,.36,d))*.52,strength*trough*.39);
    float surf=clamp(gleam,.0,.89);
    vec3 tint=mix(vec3(.015,.053,.079),vec3(.82,.89,.92),smoothstep(.06,.65,surf));
    float alpha=max(occlusion,surf)*abs(run.x)*smoothstep(-.09,.16,wet);
    // Fade inside the projected waterline. The loaded shoulder still
    // carries a few millimetres of wash up the planking.
    float inset=clamp(dot(normal,body.zw),.0,.105);
    alpha*=smoothstep(-.021,.011,d-inset+.003*max(.0,closing));
    // A wet line parts the surface on one side, with broken glints on
    // the two shoulders. Reuse the local wave and the two brine samples.
    if(range.y>.5*len-.18 && dot(line.zw,line.zw)>.0001) {
      vec2 q=water-line.xy;
      float r2=dot(q,q);
      if(r2<.0324) {
        float r=sqrt(r2), load=length(line.zw);
        vec2 axis=line.zw/load;
        float along=dot(q,axis), across=dot(q,vec2(-axis.y,axis.x));
        float slip=.009*body.y+.025*(a.g-.5)+.018*(b.r-.5);
        float dent=1.-smoothstep(.016,.048,r+.29*slip);
        float slope=.28+.44*(a.r-.5);
        float edge=along-.041+3.8*across*across+slope*across+slip;
        float crease=along+.069-1.8*across*across-.42*across+.69*slip;
        float fleck=smoothstep(.26,.72,.46*a.b+.54*b.b);
        float glint=(1.-smoothstep(.001,.014,abs(edge)))*(.11+.46*fleck)
                    +(1.-smoothstep(.0,.017,abs(crease)))*(.08+.24*(1.-fleck));
        glint*=load*(1.-smoothstep(.058,.163,r))*(.79+.19*body.y);
        float mark=glint+.49*load*dent*(1.-glint);
        vec3 silver=mix(vec3(.009,.025,.042),vec3(.59,.74,.86),smoothstep(.018,.21,glint));
        alpha+=mark*(1.-alpha);
        tint=mix(tint,silver,mark/max(.001,alpha));
      }
    }
    alpha*=1.-smoothstep(1.51,1.77,abs(range.x));
    alpha*=1.-smoothstep(.52,.85,abs(range.y)-.5*len);
    gl_FragColor=vec4(tint,alpha);
  }
`

export function boatWake(ctx:Context, parent: Group, cells:DataTexture, coupling?:GravityUniforms) {
  const droplets=flecks(ctx,parent)
  const geo=new InstancedBufferGeometry()
  const low=ctx.quality==='low'
  const shape=new PlaneGeometry(2,2,low?7:15,low?10:23)
  geo.setIndex(shape.index)
  geo.setAttribute('position',shape.attributes.position)
  function attribute(name:string){
    const a=new InstancedBufferAttribute(new Float32Array(12),4).setUsage(DynamicDrawUsage)
    geo.setAttribute(name,a)
    return a
  }
  const centre=attribute('centre'), trim=attribute('trim'), motion=attribute('motion')
  const painter=attribute('painter'), contact=new Vector4()
  const clock={value:0}
  const material=new ShaderMaterial({
    vertexShader:vertexShader(!!coupling),fragmentShader,uniforms:{...coupling,clock,cells:{value:cells}},
    name:'Clinker wake',transparent:true,depthWrite:false,toneMapped:false,
  })
  const mesh=new Mesh(geo,material)
  mesh.frustumCulled=false
  mesh.renderOrder=2
  mesh.name='Clinker wake'
  parent.add(mesh)
  const p=new Vector3(), q=new Quaternion(), fore=new Vector3(), starboard=new Vector3()
  const pose=new Matrix4()
  function render(time:number,alpha:number,cut=Infinity){
    droplets.render(alpha)
    clock.value=time
    let n=0
    const boats=ctx.scene.userData.boats as Dinghy[] | undefined
    if(boats) for(const b of boats){
      if(b.flotation<.018)continue
      p.lerpVectors(b.previous,b.position,alpha)
      q.slerpQuaternions(b.previousRotation,b.rotation,alpha)
      if(coupling?.uRide.value[b.index].lengthSq()){
        pose.copy(coupling.uHullFrame.value[b.index]).invert()
        p.setFromMatrixPosition(pose)
        q.setFromRotationMatrix(pose)
      }
      // Use the fitted pose. The wake's half-width plus half-length
      // bounds every heading, and the travelling pulse displaces Y only.
      if(p.z-(1.77+.5*b.origin.length+.85)>cut)continue
      const w=ctx.sim.sample(p.x,p.z)
      if(w.depth<.04)continue
      fore.set(0,0,1).applyQuaternion(q)
      starboard.set(1,0,0).applyQuaternion(q)
      const vx=(b.position.x-b.previous.x)/STEP-w.vx
      const vz=(b.position.z-b.previous.z)/STEP-w.vz
      const speed=MathUtils.clamp(vx*fore.x+vz*fore.z,-3.5,3.5)
      const cross=MathUtils.clamp(vx*starboard.x+vz*starboard.z,-2.,2.)
      centre.setXYZW(n,p.x,w.surface,p.z,Math.atan2(fore.x,fore.z))
      trim.setXYZW(n,p.y,starboard.y,fore.y,MathUtils.smoothstep(w.depth,-.06,.59))
      painterContact(b,ctx.sim,w.surface,time,contact)
      painter.setXYZW(n,contact.x,contact.y,contact.z,contact.w)
      // Only afloat hulls are packed. The sign tags the towed skiff
      // even when a grounded neighbour drops out of the instance list.
      motion.setXYZW(n++,b.towed?-b.flotation:b.flotation,speed,cross,b.origin.length)
    }
    geo.instanceCount=n
    mesh.visible=n>0
    centre.needsUpdate=trim.needsUpdate=motion.needsUpdate=painter.needsUpdate=true
  }
  return {render,update:droplets.update,reset(){
    geo.instanceCount=0
    mesh.visible=false
    droplets.reset()
  },dispose(){
    mesh.removeFromParent()
    geo.dispose()
    material.dispose()
    droplets.dispose()
  }}
}

// The transom moves first on the haul. Droplets leave its two corners and
// return under gravity, even if the line is paid out again in the meantime.
function flecks(ctx: Context, parent: Group){
  const low=ctx.quality==='low'
  const capacity=low?44:100
  const drops=Array.from({length:capacity},()=>({
    x:0,y:0,z:0,vx:0,vy:0,vz:0,t:0,lifetime:0,radius:0,
  }))
  const geo=new BufferGeometry()
  const xyz=new BufferAttribute(new Float32Array(capacity*3),3).setUsage(DynamicDrawUsage)
  const sizes=new BufferAttribute(new Float32Array(capacity*2),2).setUsage(DynamicDrawUsage)
  geo.setAttribute('position',xyz)
  geo.setAttribute('sizes',sizes)
  const height={value:1}
  const mat=new ShaderMaterial({
    name:'Stern wash',transparent:true,toneMapped:false,depthWrite:false,uniforms:{height},
    vertexShader:/* glsl */`
      uniform float height;
      attribute vec2 sizes;
      varying float strength;
      void main(){
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
        gl_PointSize=clamp(height*projectionMatrix[1][1]*sizes.x/gl_Position.w,.9,4.8);
        strength=sizes.y;
      }`,
    fragmentShader:/* glsl */`
      varying float strength;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float a=(1.-smoothstep(.015,.24,dot(d,d)))*strength;
        gl_FragColor=vec4(.94,.91,.96,a);
      }`,
  })
  const mist=new Points(geo,mat)
  mist.renderOrder=4
  mist.name='Stern spray'
  mist.visible=mist.frustumCulled=false
  parent.add(mist)
  let start=0,seed=78,active=0
  const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const heading=new Vector3(), last=new Vector3(), abeam=new Vector3()
  const pivot=new Vector3(), attitude=new Quaternion(), lift=new Vector3()
  // Launch at the fixed tick. The last rendered frame may be several
  // steps behind, so never read its hull matrices or passenger offset.
  function sprayPose(b:Dinghy){
    const tide=hullMotion.get(ctx.sim)
    tide?.render(1)
    if(!tide?.rise.w)return
    const pet=!ctx.story?.rescued && ctx.scene.userData.terrier
    const scale=pet?(pet.a.jump || pet.b.jump?0:1-pet.b.crouch):1
    ride(b,pivot.copy(b.position),attitude.copy(b.rotation),tide.wave,lift,scale)
    heading.set(0,0,1).applyQuaternion(attitude)
    abeam.set(1,0,0).applyQuaternion(attitude)
    return tide
  }
  function update(dt:number){
    const b=ctx.scene.userData.boats?.[2] as Dinghy|undefined
    if(!b)return
    const p=b.position
    const ux=(p.x-b.previous.x)/dt, uz=(p.z-b.previous.z)/dt
    const speed=Math.hypot(ux,uz)
    if(!active && speed<1.04)return
    if(active)for(const f of drops)if(f.t<f.lifetime){
      f.t+=dt
      if(f.t>=f.lifetime)active--
    }
    if(speed<1.04 || b.flotation<.79 || b.grounded)return
    const kick=MathUtils.smoothstep(speed,.69,2.86)
    heading.set(0,0,1).applyQuaternion(b.rotation)
    last.set(0,0,1).applyQuaternion(b.previousRotation)
    abeam.set(1,0,0).applyQuaternion(b.rotation)
    const turn=(heading.x*last.z-heading.z*last.x)/dt
    const tide=sprayPose(b)
    const stern=ux*heading.x+uz*heading.z<0
    const len=b.origin.length
    for(let i=0;i<(low?2:4);i++){
      const s=i&1?1:-1
      const along=(stern?-1:1)*(.5*len-(stern?.025:.18)-rand()*.46)
      // Sample the same displaced crest as the wake, close to the shoulder.
      // One estimate of the width is enough for the pitch and heel correction.
      const guess=s*(stern?.33:.17)
      const x=p.x+heading.x*along+abeam.x*guess, z=p.z+heading.z*along+abeam.z*guess
      const w=ctx.sim.sample(x,z)
      if(w.depth<.11)continue
      const t=ctx.sim.time
      const phase=z*2.6+x*.88+Math.sin(x*1.18+z*.25)*.68-t*2.55
      const gust=Math.sin(z*1.84-x*.44-t*1.9)
      const wave=Math.sin(phase)+.55*gust+.29*Math.sin(phase*1.77+gust)
      // Within the shoulder, gravityAt retains one tenth of the free
      // wave and follows the depth-limited hull plane for the rest.
      const fit=tide ? .9*MathUtils.smoothstep(w.depth,.014,.16) : 0
      const swell=tide ? fit*(lift.y+lift.z*along+lift.x*guess)
        +.1*tide.wave(x,z)*MathUtils.smoothstep(w.depth,.014,.79) : 0
      const water=w.surface+.028*wave*MathUtils.smoothstep(w.depth,-.06,.59)+swell
      const station=2*along/len, square=station*station
      const keel=-.318+.075*square+(stern?-.048*station*square:.245*square**3)
      const sheer=.409+.191*square+.067*station
      const local=(water-(tide?pivot.y:p.y)-heading.y*along-abeam.y*guess)*4.15/len
      if(local<=keel)continue
      const v=(Math.sqrt(.2304+2.08*(local-keel)/(sheer-keel))-.48)/1.04
      const rib=1-square*(stern?.49:.67+.305*square)
      const beam=.021+.186*len*rib*(Math.sin(1.36*v)/.978)**.83
      const across=s*(beam+.035+.026*rand())
      // Keep a drop on the loaded side ahead of the flaring planks as
      // they sweep sideways. After release it follows its own parabola.
      const drift=ux*heading.z-uz*heading.x+turn*along
      const lateral=.8*turn*along+s*(.75+.77*rand()+.2*Math.max(0,s*drift))
      const f=drops[start]
      if(f.t>=f.lifetime)active++
      start=(start+1)%capacity
      f.x=p.x+heading.x*along+abeam.x*across
      f.z=p.z+heading.z*along+abeam.z*across
      f.y=water+.022+fit*lift.x*(across-guess)
      f.vx=ux*.8+heading.z*lateral
      f.vz=uz*.8-heading.x*lateral
      f.vy=(.55+rand()*.92)*kick
      f.lifetime=2*f.vy/9.81
      f.radius=(.005+.014*rand())*(.48+.52*kick)
      f.t=0
    }
  }
  function render(alpha:number){
    let n=0
    if(active)for(const f of drops){
      if(f.t>=f.lifetime)continue
      const t=Math.max(0,f.t+STEP*(alpha-1))
      xyz.setXYZ(n,f.x+t*f.vx,f.y+t*(f.vy-4.905*t),f.z+t*f.vz)
      sizes.setXY(n++,f.radius,.71*Math.sin(Math.PI*t/f.lifetime))
    }
    height.value=ctx.canvas.height
    geo.setDrawRange(0,n)
    mist.visible=n>0
    if(n)xyz.needsUpdate=sizes.needsUpdate=true
  }
  return {update,render,reset(){
    start=active=0;seed=78
    for(const f of drops)f.lifetime=0
    geo.setDrawRange(0,0)
    mist.visible=false
  },dispose(){
    mist.removeFromParent();geo.dispose();mat.dispose()
  }}
}
