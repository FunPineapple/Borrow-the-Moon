import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial, Vector4 } from 'three'
import type { Context } from '../api'
import { COURT, roadWidth, roadX, roadY } from '../layout'

// The road itself is the spillway. Both causeway crests are 1.14 m,
// but the submerged curb and the first two steps open at different
// levels. Trace their sloping approaches back to the low point on either
// side. The outside columns return beneath the paved surface.
function channels(low:boolean) {
  const xyz:number[]=[], course:number[]=[], indices:number[]=[]
  const x=[-1.278,-1.254,-1.16,-1.074,-1.052,-.91,-.72,-.53,-.34,-.15,.026,.096,.124,.31,.53,.56,.77,.976,1.022,1.061]
  if(!low)for(let i=x.length-1;i>0;i--){
    if(x[i]-x[i-1]>.125)x.splice(i,0,(x[i-1]+x[i])/2)
  }
  // At the foot of the two ramps opposing streams meet and turn over
  // the curbs. Fold the outside strips into the backing until then.
  x.push(1.17,1.25,1.278)
  for(const r of [1.319,1.365,1.43,1.53,1.67,1.84]){
    x.push(r)
    x.unshift(-r)
  }
  for(const lip of [COURT.near,COURT.far]){
    const normal=lip===COURT.near?1:-1
    const rows=low?19:31
    let previous=0,trimmed=0
    for(let j=-rows;j<=rows;j++){
      const f=j/rows
      const length=lip===COURT.near && j>0?2:3
      const z=lip+length*f*(.39+.61*Math.abs(f))
      const y=roadY(z),centre=roadX(z),ratio=roadWidth(z)/2.65
      // The turn begins 97 cm before the low point. Keep the first
      // closed row beyond it and omit the folded wings everywhere else.
      const trim=Math.abs(z+10)>1.27?6:0
      const row=xyz.length/3-trim,end=Math.max(trimmed,trim)
      for(let i=trim;i<x.length-trim;i++){
        const lane=x[i],k=row+i,b=previous+i
        const step=lane< -1.06?.068:lane<.1?0:lane<.55?.06875:lane<1?.20625:.34375
        xyz.push(centre+Math.min(1.278,Math.max(-1.278,lane))*ratio,y,z)
        course.push(lane,normal*(z-lip),1.14+step,normal)
        if(j!==-rows && i>end && i<x.length-end)indices.push(b-1,k-1,b,b,k-1,k)
      }
      previous=row
      trimmed=trim
    }
  }
  const geo=new BufferGeometry()
  geo.setAttribute('position',new Float32BufferAttribute(xyz,3))
  geo.setAttribute('course',new Float32BufferAttribute(course,4))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  geo.boundingSphere!.radius+=.55
  return geo
}

// At the far sill the water has already travelled 6 m along the
// 21 m near reach. Evaluate its cubic at that station, independently
// of the gate. Both signs are outward from the court.
function opening(stage:Vector4,court:number,sea:number){
  const up=Math.max(court,sea),down=Math.min(court,sea)
  // Below these heads even the shoulder of the approach is under
  // the 26 mm recessed mortar or entirely beneath the receiver.
  const sign=up>1.144 && Math.abs(court-sea)>.00075?Math.sign(court-sea):0
  stage.set(up,down,sign,Math.min(1,Math.abs(court-sea)/.14))
}

const courseVertex=/* glsl */ `
attribute vec4 course;
uniform vec4 seaward, landward;
uniform float tideTime;
varying vec3 world;
varying vec4 runnel;
varying vec2 tumble;
varying float swift;
float rate(float up,float down,float sill){
  float h=max(.0,up-sill),b=max(.0,down-sill);
  float head=max(.0,h-b);
  return .68*sqrt(19.62*head)*(b+.666667*head);
}
void main(){
  vec4 level=course.w>.0?landward:seaward;
  float up=level.x,down=level.y;
  float side=course.x,dist=course.y*level.z;
  float sill=course.z;
  if(level.z==.0 || dist< -.26){
    world=position-vec3(.0,.055,.0);
    runnel=vec4(.0);
    tumble=vec2(.0);
    swift=.0;
    gl_Position=level.z==.0?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(world,1.);
    return;
  }
  // After clearing the steps the three branches exchange momentum
  // and spread across the causeway. At its low point they share one
  // pressure and turn outwards into the two halves of the court.
  float inward=step(level.z,-.5);
  float fan=smoothstep(.48,2.34,dist);
  float centre=inward*smoothstep(2.03,2.99,dist);
  float converge=step(max(landward.z,seaward.z),-.5);
  float gap=max(.0,min(landward.x,seaward.x)-1.14);
  float crossFlow=centre*converge*smoothstep(.025,.192,gap)*(1.-smoothstep(.27,.51,down));
  float meanUp=.5*(landward.x+seaward.x);
  float meeting=centre*converge;
  float grade=position.y;
  // Treads are level for the full 94 cm across the landing. The curb
  // follows the inclination of the road. Let the thinner streams run
  // off the last tread onto the slope behind it.
  if(side>.1)grade=mix(sill,grade,smoothstep(.395,.60,abs(dist)));
  if(side< -1.06)grade+=.068*(1.-fan);
  // Integrated discharge per metre of weir, before time compression.
  // Convert to Froude-critical depth, then exchange height for speed.
  float source=mix(up,meanUp,meeting);
  float h=max(.0,source-mix(sill,1.14,fan));
  float head=max(.0,h-max(.0,down-mix(sill,1.14,fan)));
  float core=rate(source,down,1.14);
  float q=mix(rate(source,down,sill),.75*core,fan);
  // Thin lateral fingers remain separate behind the thresholds.
  float bendZ=position.z+10.;
  float wiggle=sin(5.3*side+6.1*dist+3.8*tideTime+crossFlow*bendZ*8.4);
  float width=smoothstep(-1.278,-1.254,side)*(1.-smoothstep(.976,1.061,side));
  float bank=abs(side+.025*wiggle);
  width=mix(width,1.-smoothstep(1.04,1.21,bank),smoothstep(.48,1.02,dist));
  width=mix(width,1.,smoothstep(.05,.55,crossFlow));
  float critical=pow(q*q/9.81,.3333333);
  float fall=max(.0,mix(sill,1.14,fan)-grade);
  float velocity=sqrt(9.81*critical+19.62*fall);
  float water=q/max(.01,velocity);
  float activeFlow=smoothstep(.0,.017,h)*smoothstep(.0,.006,head);
  float travel=dist*(.37+.46/(1.+.92*abs(dist)));
  travel=mix(travel,1.46+.32*abs(side)+.22*bendZ,crossFlow);
  float phase=travel-tideTime;
  float detail=sin(17.*side+9.6*phase+1.4*sin(8.*side-6.*phase))+
               .45*sin(29.*side-16.3*phase);
  // A shallow backwater overlaps the donor sheet. The crest bends
  // toward the steeper stream, cutting into the receiver naturally.
  float bend=smoothstep(.0,.39+.20*h,dist);
  float charge=activeFlow*min(1.,sqrt(q*4.7));
  float root=up+(.002+.013*level.w)*activeFlow;
  float y=mix(root,grade+water,bend);
  y+=min(.021,.23*water)*detail*bend*charge;
  // Drain between the setts at the foot of the grade. Where the source
  // has not cleared a tread yet, the crown stays buried in that tread.
  float finish=course.w>.0 && course.y>.0?2.:3.;
  float approach=smoothstep(-.26,-.018,dist);
  float tail=1.-smoothstep(finish-.36,finish,dist);
  tail=mix(tail,1.,inward);
  // A short rolling jump rides the intersection with the receiving
  // level. A wave scatters the toe along the stone before it breaks.
  float wobble=.63*wiggle+.37*sin(11.*side+12.*phase);
  float meet=y-down+.036*wobble;
  float jump=(1.-smoothstep(.017,.25,abs(meet-.06)))*bend*charge;
  jump*=smoothstep(.035,.21,head);
  y+=jump*(.053+.021*wobble+.012*detail);
  float pressure=.155+.034*sin(5.2*side-11.*tideTime+8.3*bendZ)+.015*detail;
  y+=pressure*crossFlow*(1.-.34*smoothstep(.0,1.3,abs(side)));
  float edge=max(.0,abs(side)-1.278);
  float turn=smoothstep(.12,.68,crossFlow);
  float flight=max(.0,edge-.063)/(.83+.116*wiggle);
  y-=4.905*flight*flight;
  travel+=flight;
  y=mix(position.y-.055,y,width*approach*tail*activeFlow);
  world=vec3(position.x+sign(side)*edge*turn,y,position.z);
  float thickness=max(max(.0,y-grade),turn*water);
  float air=charge*(.38+.43*bend)+1.59*jump+1.51*crossFlow;
  runnel=vec4(side,travel,thickness,air);
  tumble=vec2(y-down,crossFlow);
  // Froude number rises over the crest as the stream thins. Leave
  // the approach, deep water and the opposing jump on their own films.
  float froude=velocity*inversesqrt(9.81*max(.003,water));
  swift=width*sqrt(charge)*smoothstep(.005,.034,water)*smoothstep(.0,.35,dist)
        *(.25+.75*smoothstep(.85,2.4,froude))*(1.-crossFlow);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
`

// Stream ribbons carry true width, travel time, local water thickness
// and entrainment. A falling film can turn through ninety degrees, so
// use the world-space tangent frame of the moving surface throughout.
export const chuteFragment=/* glsl */ `
varying vec3 world;
varying vec4 runnel;
varying vec2 tumble;
uniform sampler2D floorColor,brine,oceanSky;
uniform mat4 oceanUV;
#ifdef ROAD_LIPS
  uniform mat4 projectionMatrix;
  varying float swift;
#endif
uniform vec2 resolution;
uniform vec3 pearl;
uniform float tideTime,diskFlux,dusk,mirrorLevel;
void main(){
  float depth=runnel.z,charge=min(1.,runnel.w);
  float jump=smoothstep(.88,2.4,runnel.w);
  // Pressure over the joints steers water sideways. Two bands with
  // different travel times shear into one another as a roll breaks.
  vec2 p=vec2(runnel.x,runnel.y-tideTime);
  vec2 fold=world.xz*vec2(.43,.51)+.14*world.y;
  vec4 crossRipples=texture2D(brine,fold+vec2(.096,-.15)*tideTime);
  float contact=1.;
  float coverage=1.;
  #ifdef ROAD_LIPS
    // As a running layer lands, the surface normal returns to the
    // receiver. Carry flecks across the slope of the rolling jump.
    contact=smoothstep(.0,.148,tumble.x+.037*(crossRipples.b-.5));
    float bend=tumble.y;
    p.x+=bend*(world.z+10.)+.21*bend*crossRipples.b;
    p.y+=.25*bend*(crossRipples.r-.5);
    coverage=smoothstep(.0,.052,tumble.x);
  #else
    // The short aerated tail fans out across the receiving surface.
    // Cell breakup controls bubble coverage after the first impact.
    float spread=tumble.x+.14*(crossRipples.b-.5);
    coverage=smoothstep(.0,.36,tumble.y)*(1.-smoothstep(.033,.32,spread));
    p.x+=tumble.x*(crossRipples.g-.44);
  #endif
  p+=vec2(.106,.121)*(crossRipples.gr-.5);
  // Long accelerating streaks are broken by short ripples. Keep the
  // filter tied to the width of the stream before distorting the cells.
  vec2 dx=dFdx(p),dy=dFdy(p);
  vec2 a=vec2(.52,.83);
  vec4 wave=textureGrad(brine,p*a,dx*a,dy*a);
  vec2 b=vec2(1.19,1.79);
  vec4 foam=textureGrad(brine,p*b+.103*wave.rg+.09*crossRipples.gr,dx*b,dy*b);
  vec2 c=vec2(2.25,3.02);
  vec4 bead=textureGrad(brine,p*c+.127*foam.gr+.075*wave.rg,dx*c,dy*c);
  vec3 sx=dFdx(world), sy=dFdy(world);
  vec3 plane=normalize(cross(sx,sy));
  vec2 x=dFdx(runnel.xy),y=dFdy(runnel.xy);
  vec3 lateral=sx*y.y-sy*x.y;
  float hand=sign(x.x*y.y-x.y*y.x);
  lateral*=hand*inversesqrt(max(1.e-23,dot(lateral,lateral)));
  vec3 along=cross(plane,lateral);
  plane=normalize(mix(vec3(.0,1.,.0),plane,contact));
  vec2 slope=.45*(wave.rg-.5)+.28*(foam.gr-.5)+.14*(bead.rg-.5);
  vec3 E=normalize(cameraPosition-world);
  #ifdef ROAD_LIPS
    // The gradient of the thickness removes the moving faces from
    // the underlying grade. Recover a tangent pointing downhill on
    // either lip from the distance and travel-time coordinates.
    vec3 ground=world-vec3(.0,depth,.0);
    vec3 gradeNormal=cross(dFdx(ground),dFdy(ground));
    gradeNormal*=inversesqrt(max(1.e-22,dot(gradeNormal,gradeNormal)));
    vec3 forward=hand*(sy*x.x-sx*y.x);
    forward*=inversesqrt(max(1.e-22,dot(forward,forward)));
    float away=smoothstep(-.26,.81,-dot(E,forward));
    float moving=swift*contact*(1.-.72*jump)*smoothstep(.0,.056,depth);
    float rapid=moving*(.56+.44*away);
    plane=normalize(mix(plane,gradeNormal,.54*rapid*smoothstep(.56,.93,gradeNormal.y)));
    // Broad pressure folds travel with the current. A second band
    // runs across them where the uneven joints bend their fronts.
    vec2 drift=vec2(.42,.53);
    vec2 pathUV=vec2(runnel.x,runnel.y-tideTime)*drift;
    pathUV.x+=.069*(crossRipples.r-.5);
    pathUV.y+=.047*(wave.r-.5);
    vec4 roll=texture2D(brine,pathUV);
    float ridge=.65*roll.r+.35*roll.g;
    float crest=1.-smoothstep(.012,.143,abs(ridge-.54));
    float tiltFace=.75*(roll.g-.5)+.34*(roll.r-.5)+.21*(wave.g-.5);
    vec3 foldSlope=forward*tiltFace+lateral*(.31*(roll.r-.5)+.16*(foam.r-.5));
    plane=normalize(plane+rapid*.79*foldSlope);
    slope*=1.-.33*rapid;
  #endif
  float drop=1.-abs(plane.y);
  vec3 N=normalize(plane+(.37+.64*charge)*(lateral*slope.x+along*slope.y));
  float mu=clamp(dot(E,N),.0,1.);
  vec3 R=reflect(-E,N);
  vec3 L=normalize(pearl-cameraPosition);
  float rough=.36*wave.b+.24*foam.b+.22*bead.b+.18*crossRipples.b;
  float froth=smoothstep(.53,.85,rough+.14*drop+.13*jump)*(.48+.52*bead.a);
  float lace=1.-smoothstep(.007,.055,abs(.44*foam.r+.56*wave.r-.5));
  float air=charge*(.34*froth+.11*lace*foam.a+.053*bead.b*wave.b);
  air+=jump*(.043+.23*froth+.171*bead.a+.118*foam.b)*(.47+.68*crossRipples.b);
  air*=contact;
  // Read the actual wet stone through the running layer. Bend the
  // sample only a few texels at a shallow lip to retain its fine joints.
  vec2 s=gl_FragCoord.xy/resolution;
  vec2 tilt=(mat3(viewMatrix)*(N-plane)).xy;
  vec2 offset=tilt*(.007+.056*min(.35,depth))*smoothstep(.0,.029,depth);
  float path=depth*inversesqrt(.44+.56*mu*mu);
  #ifdef ROAD_LIPS
    // Through a sloping sheet the vertical thickness differs from the
    // optical path. Trace to the local stone plane before projecting the
    // receiver. Stay on the nearer joints at a curb or at the frame edge.
    vec3 ray=refract(-E,N,.7502);
    vec3 axis=normalize(mix(plane,gradeNormal,.71*smoothstep(.68,.92,gradeNormal.y)));
    float travel=depth*max(.35,axis.y)/max(.45,-dot(ray,axis));
    vec4 hit=projectionMatrix*viewMatrix*vec4(world+ray*min(.35,travel),1.);
    vec2 aim=.5+.5*hit.xy/max(.02,hit.w);
    vec2 frame=min(aim,1.-aim);
    float lane=(1.-smoothstep(.85,1.18,abs(runnel.x)))*contact*(1.-tumble.y);
    float refractWeight=lane*smoothstep(.0,.045,depth)*smoothstep(.003,.026,min(frame.x,frame.y));
    // Across a sharp stone or tread, unbounded lateral travel through
    // different paths can lay a displaced copy of a joint on itself.
    // Keep the projected tap inside a small smoothly limited footprint.
    vec2 delta=(s-aim-offset)*resolution;
    float reach=2.3+4.1*rapid;
    delta*=reach*inversesqrt(reach*reach+dot(delta,delta));
    offset+=refractWeight*delta/resolution;
    path=mix(path,travel,refractWeight);
    tilt+=.48*(mat3(viewMatrix)*(plane-vec3(.0,1.,.0))).xy*contact;
  #endif
  vec3 bed=texture2D(floorColor,s-offset).rgb;
  vec3 through=pow(max(vec3(0.),bed),vec3(2.2));
  vec3 tint=mix(vec3(.009,.081,.119),vec3(.005,.044,.086),dusk);
  through=mix(tint,through,exp(-vec3(1.73,.82,.62)*path));
  // The planar reflection remains most useful on the approach to
  // the brink. At the bend itself the slope exposes more of the sky.
  vec4 q=oceanUV*vec4(world.x,mirrorLevel,world.z,1.);
  vec2 uv=.5+.5*q.xy/max(.02,q.w)+tilt*vec2(.21,.43);
  vec2 edge=min(uv,1.-uv);
  float valid=smoothstep(.0,.055,min(edge.x,edge.y))*(1.-smoothstep(.04,.64,drop));
  vec3 silver=mix(vec3(.86,.85,.89),vec3(.63,.72,.85),dusk);
  vec3 sky=silver*(.034+.32*smoothstep(-.05,.62,R.y));
  vec3 image=mix(sky,textureLod(oceanSky,uv,1.1).rgb,valid);
  float glint=pow(max(.0,dot(R,L)),93.)*diskFlux;
  float fresnel=.0204+.9796*pow(1.-mu,5.);
  float reflected=fresnel+.061*charge+.053*drop;
  #ifdef ROAD_LIPS
    // A steeply inclined ribbon can see the next run of water in
    // its low facets and open sky in its high ones. Sample the angular
    // part of the same mirror, leaving the projected image at the flat.
    vec4 farView=oceanUV*vec4(R,.0);
    vec2 angular=.5+.5*farView.xy/max(.035,farView.w);
    vec2 margin=min(angular,1.-angular);
    float room=smoothstep(.0,.1,min(margin.x,margin.y))*smoothstep(.12,.4,farView.w);
    vec3 dome=textureLod(oceanSky,angular,2.64).rgb;
    vec3 blue=mix(vec3(.017,.076,.113),vec3(.011,.038,.074),dusk);
    vec3 upper=mix(vec3(.18,.23,.32),vec3(.084,.128,.23),dusk);
    float halo=pow(max(.0,dot(L,R)),9.)*diskFlux;
    upper+=mix(vec3(.34,.19,.089),vec3(.13,.156,.21),dusk)*halo;
    vec3 skyward=mix(upper,dome,.76*room);
    float rise=smoothstep(-.14,.19,R.y+.052*(rough-.5));
    vec3 panorama=mix(blue*(.78+.39*roll.r),skyward,rise);
    image=mix(image,panorama,rapid);
    // The choppy front has more facets across the reflected beam
    // than the glassy approach. Integrate the broad lobe, leaving a
    // scattering of short streaks where the teeth curl over.
    float face=1.-smoothstep(.23,.71,mu);
    reflected+=rapid*(.11+.24*face)*(1.-fresnel);
    float turn=smoothstep(.24,.82,.67*roll.b+.33*foam.r);
    float laceAir=crest*turn*(.15+.85*bead.a);
    air+=rapid*(.14*laceAir+.055*froth*roll.b);
    glint+=rapid*halo*(.073+.131*crest)*smoothstep(-.03,.27,R.y);
  #endif
  vec3 wet=mix(through,image,min(.9,reflected));
  wet+=silver*(.38*glint+.004*charge+.018*charge*lace*bead.a)*contact;
  wet=mix(wet,silver*(.51+.32*bead.b),min(.81,air)*smoothstep(.0,.032,depth));
  if(coverage<.003)discard;
  gl_FragColor=vec4(pow(max(wet,vec3(.0)),vec3(1./2.2)),coverage);
}
`

export function overfall(ctx:Context, levels:Vector4) {
  const parent=ctx.scene.getObjectByName('Tide and perched water')
  if(!(parent instanceof Mesh && parent.material instanceof ShaderMaterial))throw Error('Missing tide surface')
  const {floorColor,brine,oceanSky,oceanUV,resolution,pearl,diskFlux,dusk,mirrorLevel}=parent.material.uniforms
  const landward=new Vector4(),seaward=new Vector4(),clock={value:0}
  const material=new ShaderMaterial({
    name:'Over the causeway',
    vertexShader:courseVertex,fragmentShader:chuteFragment,
    defines:{ROAD_LIPS:1},
    transparent:true,depthWrite:true,toneMapped:false,
    uniforms:{floorColor,brine,oceanSky,oceanUV,resolution,pearl,diskFlux,dusk,mirrorLevel,
      landward:{value:landward},seaward:{value:seaward},tideTime:clock},
  })
  const mesh=new Mesh(channels(ctx.quality==='low'),material)
  mesh.name='Both road lips'
  mesh.renderOrder=parent.renderOrder+1
  mesh.visible=false
  // Share the parent visibility flag in both reflection passes.
  parent.add(mesh)
  return {
    render(time:number){
      clock.value=time
      opening(landward,levels.w,levels.z)
      opening(seaward,levels.w,levels.z+(levels.y-levels.z)*(68/343))
      mesh.visible=landward.z!==0 || seaward.z!==0
    },
    dispose(){
      mesh.removeFromParent()
      mesh.geometry.dispose()
      material.dispose()
    },
  }
}
