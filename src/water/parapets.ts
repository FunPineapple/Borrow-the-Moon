import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, ShaderMaterial, type Vector4 } from 'three'
import type { Context } from '../api'
import { COURT, roadWidth, roadX } from '../layout'
import { courtCaps } from '../street/courtCaps'
import { chuteFragment } from './overfall'
import { tidalExchange, wavePhase } from './shoreline'

// Each profile follows the real worn stones. Cross the joint on the
// shoulder of both blocks, so a lower corner spills before its neighbour.
// u runs in metres along the wall. v advances from donor to receiver.
function coping(ctx:Context){
  const low=ctx.quality==='low'
  const xyz:number[]=[],survey:number[]=[],drift:number[]=[],index:number[]=[]
  const knots=low?[-1,-.63,-.27,0,.21,.47,.73,.91,1,1.18,1.46]:[-1,-.72,-.51,-.29,-.12,0,.067,.155,.25,.37,.50,.63,.74,.85,.95,1,1.08,1.23,1.46]
  let first=true
  function station(x:number,y:number,z:number,nx:number,nz:number,width:number,edge:number,blade=0){
    for(let j=0;j<knots.length;j++){
      const i=xyz.length/3,b=i-knots.length
      xyz.push(x,y,z)
      survey.push(nx,nz,width,edge)
      drift.push(knots[j],blade)
      if(!first&&j)index.push(b-1,i-1,b,b,i-1,i)
    }
    first=false
  }
  const profiles=courtCaps.get(ctx)??[]
  for(const side of [-1,1]){
    first=true
    for(const cap of profiles){
      if((cap.x>3)!==(side>0))continue
      const k=low?3:6
      for(let i=-k;i<=k;i++){
        const f=i/k
        const z=cap.z+f*(cap.halfLength-.01)
        const f1=Math.min(1,Math.abs(f)*(cap.halfLength-.01)/Math.max(.001,cap.halfLength-.04))
        const top=cap.y+((f<0?cap.farY:cap.nearY)-cap.y)*f1
        const end=side<0?COURT.near:COURT.near-.2
        station(cap.x,top,z,-side,0,cap.halfWidth,Math.min(z-COURT.far,end-z))
      }
    }
  }
  // The two short returns end at the moving gate and at the stair.
  // Their exposed edges are lower than the third step. Only a seated
  // or nearly seated blade can carry water over its timber top.
  function strip(l:number,r:number,z:number,top:number,n:number,w:number,blade=0){
    if(r<=l)return
    first=true
    const count=Math.ceil((r-l)/(low?.14:.073))
    for(let i=0;i<=count;i++){
      const x=l+(r-l)*i/count
      station(x,top,z,0,n,w,Math.min(x-l,r-x),blade)
    }
  }
  strip(COURT.left+.18,roadX(COURT.far)-roadWidth(COURT.far)*.5,COURT.far,1.355,1,.25)
  strip(roadX(COURT.near)+2.65,4.77,COURT.near,1.355,-1,.25)
  strip(4.786,6.114,COURT.near,1.42,-1,.0865,1)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(xyz,3))
  g.setAttribute('survey',new Float32BufferAttribute(survey,4))
  g.setAttribute('drift',new Float32BufferAttribute(drift,2))
  g.setIndex(index)
  g.computeBoundingSphere()
  g.boundingSphere!.radius+=2.2
  return g
}

const cascade=/* glsl */ `
attribute vec4 survey;
attribute vec2 drift;
uniform vec4 reaches;
uniform float tideTime, bladeFoot;
varying vec3 world;
varying vec4 runnel;
varying vec2 tumble;
${tidalExchange}
${wavePhase}
void main(){
  vec2 direction=survey.xy;
  float u=dot(position.xz,vec2(-direction.y,direction.x));
  float sea=mix(reaches.y,reaches.z,smoothstep(-28.,-7.,position.z));
  float up=max(sea,reaches.w), down=min(sea,reaches.w);
  float sill=position.y+drift.y*(bladeFoot+.52);
  float span=survey.z;
  float edge=smoothstep(.0,.099,survey.w);
  // Phase a broken comb of ripples at the measured crown. A ripple
  // cannot supply a jet of its own when the mean shore has drawn back.
  float head=abs(sea-reaches.w);
  float charge=smoothstep(.003,.067,head);
  float phase=5.2*u+.83*sin(3.6*u)-3.1*tideTime;
  float ridge=.53*sin(phase)+.22*sin(2.75*phase+3.1*u)+.25*sin(31.*u+6.1*tideTime);
  float h=max(.0,up-sill+.013*ridge*smoothstep(.0,.021,up-sill));
  float toe=max(.0,down-sill);
  float fall=max(.0,h-toe);
  float q=.68*sqrt(19.62*fall)*(toe+.666667*fall);
  float activeFlow=edge*charge*smoothstep(.001,.018,h);
  float critical=pow(q*q/9.81,.3333333);
  // The crossing starts on the donor's flat surface. Exchange pressure
  // for speed above the coping. Gravity accelerates the descending film,
  // whose thickness shrinks in proportion to velocity.
  float v=drift.x;
  float v0=sqrt(9.81*critical);
  float lip=sill+max(toe,critical);
  float flight=sqrt(max(.0,lip-down)/4.905);
  float elapsed=clamp(v,.0,1.)*flight;
  float w=length(vec2(v0,9.81*elapsed));
  float thickness=q/max(.045,w);
  float fallTime=elapsed+min(v,.0)*(.28+span)/max(.27,v0);
  float streak=sin(37.*u+5.1*ridge+11.*(fallTime-tideTime));
  float overhang=(span-.008)+min(v,.0)*(span+.155);
  float speed=v0*(.69+.059*ridge+.042*streak);
  float across=overhang+elapsed*speed;
  float y=mix(up+.004,lip,smoothstep(-.61,.0,v))-4.905*elapsed*elapsed;
  y+=min(.016,.29*thickness)*(.76*ridge+.53*streak);
  // Read the incoming chop at the upstream face. A travelling fold
  // takes the time of its crossing, then the ballistic flight time.
  // Leave the direction and discharge under the two mean heads.
  if(activeFlow>.0 && drift.y==.0){
    vec2 donor=position.xz-direction*(sign(sea-reaches.w)*span);
    float delay=elapsed+clamp(overhang+span,.0,2.*span)/max(.52,v0);
    vec2 arrival=waveImage(donor).xy+delay*vec2(2.55,1.9);
    float breeze=sin(arrival.y);
    float pulse=sin(arrival.x)+.55*breeze+.29*sin(arrival.x*1.77+breeze);
    float strength=sea>reaches.w?1.:mix(.09,1.,tidalExchange());
    float carry=1.-smoothstep(-.62,1.,v);
    y+=pulse*min(.028,.20*max(.0,up-sill))*strength*carry;
  }
  // Splash at the receiver on the down-current side. The short roll
  // recedes into the actual pool instead of terminating above the floor.
  float foot=smoothstep(.83,1.,v)*(1.-smoothstep(1.,1.43,v));
  float power=smoothstep(.06,.64,lip-down)*min(1.,sqrt(q*29.));
  float crossRun=max(.0,v-1.);
  across+=crossRun*(.69+.11*ridge+.051*streak);
  y+=foot*power*(.041+.012*streak+.009*ridge);
  y+=.018*smoothstep(.95,1.12,v)-.051*smoothstep(1.27,1.46,v);
  float root=smoothstep(-1.,-.64,v);
  float gain=activeFlow*root;
  vec2 point=position.xz+direction*sign(sea-reaches.w)*across;
  float backing=mix(sill-.044,min(sill-.052,down-.04),smoothstep(-.19,.06,v));
  world=vec3(point.x,mix(backing,y,gain),point.y);
  float air=(.33+.50*smoothstep(.0,.26,v))*sqrt(min(1.,q*26.));
  runnel=vec4(u,fallTime+crossRun*.53,max(.0,thickness+foot*.026*power),gain*(air+1.29*foot*power));
  tumble=vec2(crossRun,gain);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
`

export function capFlow(ctx:Context,levels:Vector4){
  const parent=ctx.scene.getObjectByName('Tide and perched water')
  if(!(parent instanceof Mesh && parent.material instanceof ShaderMaterial))throw Error('Missing tide surface')
  const {floorColor,brine,oceanSky,oceanUV,resolution,pearl,diskFlux,dusk,mirrorLevel,bladeFoot,tideTime}=parent.material.uniforms
  const m=new ShaderMaterial({
    name:'Over the coping',vertexShader:cascade,fragmentShader:chuteFragment,
    transparent:true,side:DoubleSide,depthWrite:true,toneMapped:false,forceSinglePass:true,
    uniforms:{floorColor,brine,oceanSky,oceanUV,resolution,pearl,diskFlux,dusk,mirrorLevel,
      bladeFoot,tideTime,reaches:{value:levels}},
  })
  const mesh=new Mesh(coping(ctx),m)
  mesh.name='Spill over the walls'
  mesh.renderOrder=parent.renderOrder+2
  mesh.visible=false
  parent.add(mesh)
  return {
    render(){
      const far=levels.z+(levels.y-levels.z)*(68/343)
      mesh.visible=Math.max(far,levels.w,levels.z)>1.325 &&
         Math.max(Math.abs(levels.w-levels.z),Math.abs(levels.w-far))>.003
    },
    dispose(){
      mesh.removeFromParent()
      mesh.geometry.dispose()
      m.dispose()
    }
  }
}
