import { Matrix4, Vector3, Vector4, type MeshStandardMaterial, type Texture } from 'three'
import { cloudLookup, getWeather } from '../sky/weather'

/** Two air/glass interfaces over the actual room. The eye sees the moving
 * stratus bank and a finite row of quay lights reflected in the bowed sheet.
 * Use the same weather atlas as the sky, including in the water pass. */
export function glazing(material: MeshStandardMaterial, reply:{value:number}, room?:Matrix4) {
  const target=new Vector4(0,0,0,-1)
  if(room)target.fromArray(room.elements,12).setW(.49)
  const sashFrame={value:room?.clone().invert()??new Matrix4()}
  const cloudTransfer={value:null as Texture|null}, drift={value:new Vector3()}, dusk={value:1}
  material.onBeforeRender=(_,scene)=>{
    const weather=getWeather(scene)
    cloudTransfer.value=weather?.cloudTransfer.value??null
    if(weather)drift.value.copy(weather.drift.value)
    dusk.value=weather?.dusk.value??1
  }
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{homeLight:reply,target:{value:target},sashFrame,cloudTransfer,drift,dusk})
    const varying='varying vec3 cottageGlass; varying vec2 cutGlass; flat varying vec3 sashCut;\n'
    const coating='uniform float homeLight; uniform vec4 target; uniform mat4 sashFrame;\n'
    shader.vertexShader=coating+varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      cottageGlass=position;
      cutGlass=uv*32.;
      // Only the answering lights lie within .70 m of the sash origin.
      vec3 d=position-target.xyz;
      float cold=step(dot(d,d),target.w)*(1.-homeLight);
      vColor.rgb*=1.+cold*vec3(.07426,.56213,.94815);
      // In the answering sash's frame the front pair straddles the
      // doorway. Exclude its moving fanlight, the gable and other houses.
      vec3 s=(sashFrame*vec4(position,1.)).xyz;
      s.x-=1.4762;
      sashCut=vec3(0.);
      if(target.w>0. && abs(s.x)>.8 && abs(s.x)<2. && abs(s.z)<.55 && s.y> -2.6 && s.y<2.3) {
        // Test inside the cut, so vertices on the common rail belong to
        // opposite lights. The left staircase has a lower meeting rail.
        bool loft=s.y>1.;
        float x=loft ? (s.x<0.? -1.1428:1.1858) : sign(s.x)*1.4762;
        float y=loft ? 1.79 : (s.y< -1.? -1.99:0.);
        vec2 inside=s.xy-vec2(x,y)-(cutGlass-.5)*(loft ? vec2(.229,.28) : vec2(.352,.50));
        sashCut=vec3(sign(inside),loft ? 1.:0.);
      }
    `)
    // Substitute radiance and transmission for the opaque BRDF. Retain
    // Three's clipping, fog and output transforms for both display modes.
    shader.fragmentShader=varying+cloudLookup+outlook+shader.fragmentShader.replace(
      /#include <normal_fragment_maps>[\s\S]*?#include <opaque_fragment>/,sheet)
  }
}

const outlook=/* glsl */ `
  uniform float dusk;
  vec3 glassSky(vec3 r,float footprint) {
    float h=max(0.,r.y);
    // The waviness changes direction quickly. Integrate over the larger
    // of the angular spread of the polish and a projected pixel. Use an
    // explicit mip footprint so neither the azimuth wrap nor adjacent
    // sheets introduce large texture derivatives.
    float span=float(textureSize(cloudTransfer,0).y)*(.0034+.198*footprint);
    vec3 bank=textureLod(cloudTransfer,cloudUV(r),log2(max(1.,span))).rgb;
    float air=humidity(h);
    float mist=1./(1.+18.*h);
    float west=max(0.,dot(r.xz,vec2(-.28,-.96)));
    vec3 vault=mix(vec3(.198,.266,.422),vec3(.107,.168,.359),dusk);
    vec3 pearl=mix(vec3(.512,.42,.51),vec3(.373,.46,.69),dusk);
    pearl+=vec3(.41,.092,.026)*west*west*(1.-.93*dusk);
    vec3 blue=mix(vault,pearl,mist);
    vec3 cloud=vec3(.018,.032,.086)+mist*vec3(.088,.067,.09);
    cloud+=vec3(.48,.57,.71)*bank.r*bank.r+vec3(.16,.19,.26)*bank.b*bank.b;
    return mix(blue,cloud,.91*air*bank.g);
  }

  // The paving almost meets the waterline from a first floor window.
  // Trace just the broad slabs. At a grazing angle the joints coalesce.
  vec3 marketGlass(vec3 at,vec3 r,float footprint){
    float depth=(at.y-4.06)/max(.025,-r.y);
    vec2 flag=at.xz+depth*r.xz;
    vec2 slab=fract((flag+vec2(6.,73.05))*vec2(1.48,2.68));
    vec2 edge=.5-abs(slab-.5);
    float joint=smoothstep(.01,.23,min(edge.x,edge.y));
    float clear=(1.-smoothstep(.015,.052,footprint))*(1.-smoothstep(2.,6.4,depth));
    float damp=1.+clear*(.35*joint-.18);
    float quay=smoothstep(-.01,.16,-r.y);
    // A shallow ray clears the terrace. Let the silver edge of the sea
    // meet the sky instead of continuing the flags into the distance.
    float sea=smoothstep(-65.7,-58.,flag.y);
    vec3 water=mix(vec3(.061,.104,.187),vec3(.217,.271,.407),sea);
    return mix(water,damp*vec3(.137,.157,.223),quay*(1.-sea));
  }

  // The quay lamps stand on the lip of the terrace, from x=-3 to +28.
  // Project onto that row, then refine the intersection at the nearest
  // pedestal. The obscuring cap and post share its reflection in the glass.
  vec2 lanternImage(vec3 at,vec3 r,float footprint) {
    if(r.z<.16 || at.z< -82.3 || at.y>6.8)return vec2(0.);
    vec2 slope=r.xy/r.z;
    float bay=at.x+(-64.2-at.z)*slope.x;
    vec2 lamp=bay<7.4?(bay<.4?vec2(-3.33,-63.96):vec2(4.14,-64.35)):
      bay<15.55?vec2(10.66,-64.21):bay<24.06?vec2(20.44,-64.23):vec2(27.68,-64.07);
    vec2 d=at.xy-vec2(lamp.x,5.97)+(lamp.y-at.z)*slope;
    float x=abs(d.x), y=d.y;
    float blur=.077+4.1*footprint;
    float hood=max(x-.205+.21*(y-.21),abs(y-.244)-.056);
    float stem=max(x-.052,abs(y+1.043)-.873);
    float shade=1.-smoothstep(-blur,blur,min(hood,stem));
    float radius=dot(d,d);
    float globe=1.-smoothstep(.135-blur,.18+blur,max(.95*x,abs(y)));
    float glow=exp(-3.15*radius);
    return vec2(shade,.74*globe+.36*glow);
  }
`

const sheet=/* glsl */ `
  vec3 eye=normalize(cameraPosition-cottageGlass);
  vec3 front=normalize(vNormal*mat3(viewMatrix));
  vec3 tangent=vec3(front.z,0.,-front.x);
  vec2 local=vec2(dot(tangent,cottageGlass),cottageGlass.y);
  vec2 frame=cutGlass-.5;
  vec2 pixel=fwidth(local);
  float footprint=length(pixel);
  float nearPane=1.-smoothstep(.026,.079,footprint);
  float fine=1.-smoothstep(.011,.038,footprint);
  vec2 extent=pixel/max(fwidth(cutGlass),vec2(.00001));
  vec2 centre=local-frame*extent;
  vec2 p=frame*extent;
  // A broad cylindrical bow with a slight skew from hanging the sheet.
  // The edge rolls towards the rebate and flattens in the putty bed.
  vec2 phase=sin(mat2(6.71,9.13,-3.82,5.31)*centre);
  float swell=sin(p.x*14.-p.y*4.4+3.1*phase.x);
  float roll=sin(27.*p.x+4.1*p.y+1.22*swell+phase.y);
  float stria=sin(43.*p.y+7.8*p.x+2.47*phase.x+roll*.44);
  vec2 warp=phase*vec2(.010,.005)+frame*vec2(.029,.014)*(1.+.38*phase.x);
  warp+=vec2(.011*swell,.0028*roll)+fine*vec2(.004*roll,.0021*stria);
  vec3 bent=normalize(front+nearPane*(tangent*warp.x+vec3(0.,warp.y,0.)));
  vec3 ray=reflect(-eye,bent);
  float cosine=min(1.,abs(dot(bent,eye)));
  float g=1.-cosine;
  float fresnel=.041+.959*g*g*g*g*g;
  float bounce=2.*fresnel/(1.+fresnel);

  // A reflected ray can strike the back of a glazing bar before reaching
  // the sky. Model 25 mm of projecting timber at a real distance from
  // the front face. A small bevel at the foot picks up the lighter vault.
  vec2 toEdge=.5*extent-abs(p);
  vec2 path=.025*vec2(dot(tangent,ray),ray.y)/max(.12,cosine);
  vec2 clearance=.5*extent-abs(p+path);
  float lower=1.-smoothstep(.018,.048,toEdge.y);
  float sill=lower*max(0.,-2.*frame.y);
  float rebate=1.-smoothstep(.007,.034,min(clearance.x,clearance.y));
  float salt=1.-smoothstep(.01,.071,min(toEdge.x,toEdge.y));
  float film=salt*(.74+.17*swell+.086*roll*fine);
  float cool=smoothstep(.018,.128,diffuseColor.b-diffuseColor.r);
  // A downward ray never reaches the sky transfer texture. Only the
  // narrow band that straddles the horizon needs both contributions.
  vec3 image=vec3(0.);
  if(ray.y>-.031)image=glassSky(ray,footprint);
  if(ray.y<.019)image=mix(marketGlass(cottageGlass,ray,footprint),image,smoothstep(-.031,.019,ray.y));
  vec2 lamp=vec2(0.);
  if(nearPane>0.)lamp=lanternImage(cottageGlass,ray,footprint)*nearPane;
  image*=1.-.79*lamp.x;
  image+=lamp.y*vec3(1.53,.638,.208);
  // In a dark room the broad sky reflection survives when the finer
  // waves and the reflected lamps have become smaller than a pixel.
  float light=mix(.22+.28*cool,1.,nearPane);
  vec3 backing=vec3(.033,.043,.076)+diffuseColor.rgb*.158;
  vec3 outgoingLight=mix(backing,image,light*(1.-.82*rebate*nearPane));
  outgoingLight+=nearPane*(.085*film+.12*sill)*vec3(.53,.64,.88);
  float scatter=.099+.043*cool+nearPane*(.076*cool+.139*film+.052*rebate+.052*phase.y);
  scatter+=lamp.y*.22;
  diffuseColor.a=mix(scatter,1.,bounce);
  if(sashCut.x!=0. && nearPane>0.) {
    // Trace to the projecting putty, mullion and meeting rail. Each
    // rail stands farther forward of the recessed lower sash. Convert
    // the joinery dimensions into the same metres as the pane extent.
    float loft=sashCut.z;
    vec2 outerInset=mix(vec2(.02589,.02152),vec2(.0195,.01843),loft);
    vec2 barInset=mix(vec2(.017,.024),vec2(.013,.016),loft);
    vec2 rail=mix(vec2(.036,.067),vec2(.024,.041),loft);
    vec2 barDepth=vec2(barInset.x-.002*loft,sashCut.y>0.?rail.x:rail.y);
    vec2 toward=p*sashCut.xy;
    vec2 outerGap=.5*extent-toward-outerInset*vec2(.90,.86);
    vec2 barGap=.5*extent+toward-barInset*vec2(.90,.86);
    vec2 slope=.88*sashCut.xy*vec2(dot(tangent,ray),ray.y)/max(.12,dot(front,ray));
    vec2 clearGap=min(outerGap-slope*mix(.025,.016,loft),barGap+slope*barDepth);
    vec2 aa=max(.8*pixel,vec2(.002));
    vec2 visible=smoothstep(-aa,.006+aa,clearGap);
    float openGlass=visible.x*visible.y;
    // Clear central glass transmits the room. A narrow film scatters
    // the sky at the perimeter where salt gathers against the putty.
    vec2 nearest=min(outerGap,barGap);
    float deposit=1.-smoothstep(.001,.028,min(nearest.x,nearest.y));
    float haze=.066+.057*cool+.137*deposit*(.82+.18*swell);
    float fogged=(1.-bounce)*haze;
    float opacity=bounce+fogged;
    vec3 reflected=mix(backing,image,openGlass);
    vec3 scattered=mix(backing,reflected,.55)+vec3(.53,.64,.88)*(.12*deposit+.18*sill);
    // Straight alpha. Keep the small, bright lamp cores at their
    // original exposure where the reflected path clears the joinery.
    float weight=nearPane*(1.-openGlass*smoothstep(.015,.18,lamp.y));
    outgoingLight=mix(outgoingLight,(bounce*reflected+fogged*scattered)/opacity,weight);
    diffuseColor.a=mix(diffuseColor.a,opacity,weight);
  }
  #include <opaque_fragment>
`
