import type { PlaneGeometry } from 'three'
import { STEP } from '../../api'
import { carried } from '../court'

/** Pack the travel coordinate in the grid itself. On the jet, roll
 * each half of a row from the crown, around the lip and back under the
 * sill. The two ends meet on the underside. The fan stays flat. */
export function packGrid(geo:PlaneGeometry, jet:boolean) {
  const {position,uv}=geo.attributes
  for(let i=0;i<position.count;i++){
    position.setY(i,uv.getY(i))
    if(!jet)continue
    const x=position.getX(i), u=Math.abs(x)
    const shoulder=Math.max(0,(.6-u)/.16)
    const under=Math.max(0,(u-.83)/.17)
    const width=u<.44?u/.52:1-shoulder*shoulder*(.08/.52)-Math.min(1,under*under)
    const flank=Math.max(0,Math.min(1,(u-.42)/.51))
    position.setX(i,Math.sign(x)*width)
    position.setZ(i,flank*flank*(3-2*flank))
  }
  geo.deleteAttribute('normal')
  geo.deleteAttribute('uv')
}

const skin=/* glsl */ `
  varying vec4 sampleJet;
  varying vec4 crest;
  varying vec3 flight;
`

// Each ring follows the discharge recorded at launch. The vertical
// separation of its streamlines gives a thinner normal section as the
// water accelerates. Only the outside faces need to be rasterised.
export function freeSurface(ticks:number,apronTime:number,carry:number) {
  const lip=Math.round(apronTime/STEP)
  return skin+/* glsl */ `
  uniform vec4 flowLog[${ticks}];
  uniform float lag;
  uniform vec4 issuing;
  void main() {
    // Draw from the far end first. Reversing both grid axes retains
    // triangle diagonals. Account for negative flow in the winding.
    bool downstream=head.z*(cameraPosition.z-mouth.y)>0.;
    float t=mix(-5.,${ticks-2}.,downstream?1.-position.y:position.y);
    float age=t*${STEP};
    float bin=max(0.,t+clamp(lag,0.,1.));
    int i=min(int(bin),${ticks-2});
    vec4 tap=mix(flowLog[i],flowLog[i+1],bin-float(i));
    tap=mix(issuing,tap,smoothstep(.047,.10,age));
    float hatch=tap.x, speed=tap.y, load=tap.z, pressure=tap.w;
    float x=position.x*(downstream?head.z:-head.z);
    float depth=position.z;
    float side=smoothstep(.76,1.,abs(x));
    float freeAge=max(0.,age-${apronTime});
    float fall=4.905*freeAge*freeAge;
    float landing=clamp(fall/max(.09,hatch-head.y),0.,1.);
    float born=clock-age;
    // Release-time waves travel with a parcel. Keep their lateral
    // strain small so a rib cannot fold inside its neighbour.
    float lane=x*(1.+.79*depth);
    float surge=sin(6.2*lane+born*10.6+1.28*sin(3.7*lane-born*6.9));
    float wave=sin(14.7*lane-born*16.5+1.11*surge);
    float ripple=sin(28.2*lane+born*25.+.88*wave);
    float clear=smoothstep(.078,.19,age);
    float curl=smoothstep(.033,.338,freeAge)*(.42+.58*load);
    float chop=.57*surge+.29*wave+.14*ripple;
    float velocity=speed*${carry}*(1.018-.132*x*x-.046*side+.091*chop);
    // Clear the 29.5 cm stone apron before descending, then join
    // the same landing distance used to seed the lower pool.
    float travel=velocity*freeAge;
    float distance=.30*min(1.,age/${apronTime})+travel-.06*smoothstep(0.,.38,travel);
    float spread=smoothstep(.30,.74,distance);
    float width=.659-.083*clear+spread*(.057+.047*load);
    // Small alternating throws off each cheek. Keep the largest
    // possible excursion below ten centimetres at full discharge.
    float toss=sin(34.7*born+2.13*x+.79*surge);
    float lateral=x*width+curl*(x*(.044*toss+.022*surge)+.016*wave+.012*ripple);
    // In reverse the east cheek continues as the court wall.
    if(head.z<0.)lateral=min(lateral,.64);
    float thick=max(.0,hatch+.52);
    float lift=(1.-pressure)*.026*(1.-clear);
    // As the reservoir drains, an older parcel can sit above the
    // current waterline and fold the crown back across the apron.
    // Ease from the wet height there to its recorded launch height.
    float crown=mix(min(head.w,hatch),hatch,smoothstep(.078,.25,age));
    float crestHeight=crown+lift-thick*clear*(.036+.046*side);
    float rough=clear*(.016+.023*load)+curl*.077;
    crestHeight+=rough*chop;
    // The square section stays flush against the guides until it
    // clears the slot. Only then can the top corners curl over.
    float section=depth*mix(smoothstep(.16,.69,depth),1.,clear);
    float y=mix(crestHeight,-.52+.18*rough*wave,section)-fall;
    world=mouth+vec2(lateral,head.z*distance);
    sampleJet=vec4(age,load,pressure,landing);
    // When the trailing flow clears the apron, the unsupported tail
    // breaks up. A steady trickle still has its own continuous supply.
    float supply=mix(flowLog[${lip}].z,flowLog[${lip+1}].z,lag);
    float spent=smoothstep(.0,.12,freeAge)*smoothstep(.07,.42,load-supply)*
                (1.-smoothstep(.012,.73,supply));
    // Let the moving water meet the heel of the sheet. Do not raise
    // the sheet itself or change the lighting point on its surface.
    flight=vec3(9.81*freeAge/max(.5,velocity),spent,receivingLift(world));
    // Keep the fade short when the drop is shallow, particularly in
    // reverse. Use this parcel's own elevation before its free fall.
    float depthScale=mix(4.,1.,smoothstep(.08,.74,y-head.y+fall));
    crest=vec4(y-head.y,surge,wave,depthScale);
    edge=side;
    p=vec2(lane,depth);
    gl_Position=projectionMatrix*viewMatrix*vec4(world.x,y,world.y,1.);
  }
`
}

export const falling=skin+carried+/* glsl */ `
  uniform sampler2D cells;
  uniform float apronPhase;
  uniform vec3 moon;
  uniform float diskFlux;
  void main() {
    float age=sampleJet.x, load=sampleJet.y, pressure=sampleJet.z, landing=sampleJet.w;
    float born=clock-age;
    float root=smoothstep(.037,.19,age);
    float roll=smoothstep(.068,.49,age);
    float flank=smoothstep(.0,.43,p.y);
    float glass=(1.-smoothstep(.037,.44,landing))*(1.-.73*edge)*(.95-.22*pressure);
    // Two eddy sizes bend the longer streamlines and carry smaller
    // entrained bubbles. Use the undistorted footprint for filtering
    // so the tips don't lose their texture as the folds tighten.
    vec2 q=vec2(.87*p.x,-2.08*born+.13*p.y+.14*landing);
    vec2 dx=dFdx(q), dy=dFdy(q);
    vec2 bend=vec2(.038*crest.y+.021*crest.z,.033*crest.z);
    vec4 eddy=textureGrad(cells,.63*q+bend,.63*dx,.63*dy);
    vec2 driftUV=q+.123*(eddy.rg-.5)+.85*bend;
    vec2 bias=vec2(1.87,.404);
    vec4 channel=textureGrad(cells,bias*driftUV,dx*bias,dy*bias);
    vec2 knotted=vec2(1.47,1.93);
    vec4 knot=textureGrad(cells,knotted*driftUV+.097*channel.gr,knotted*dx,knotted*dy);
    vec2 shear=vec2(3.14,.73);
    vec4 thread=textureGrad(cells,shear*driftUV+.109*knot.gr,dx*shear,dy*shear);
    // Air entrained at the margins tumbles more slowly than the core.
    // Give it its own coordinates so a distorted streamline can't
    // stretch the fine spray into another ribbon.
    vec2 fizz=vec2(1.63*p.x,-3.82*born+.57*landing+.77*p.y);
    // As the gate closes, successive rings fold back over the tail.
    // Project those bubbles across the fold in outlet space so they
    // can break up the crest even when its streamlines bunch together.
    vec2 local=(world-mouth)*vec2(1.,head.z);
    vec2 runoff=vec2(2.36*local.x+.19*local.y,.92*local.y-.93*crest.x+1.34-3.82*clock);
    fizz=mix(fizz,runoff,flight.y);
    vec2 fx=dFdx(fizz), fy=dFdy(fizz);
    vec4 air=textureGrad(cells,fizz+.18*knot.rg+.09*eddy.gr,fx,fy);
    vec4 bead=textureGrad(cells,1.87*fizz+.106*air.gr,1.87*fx,1.87*fy);
    // The same folds and capillaries cross the slot as on the pool.
    // A tenth of a second of mesh age covers the 30 cm stone apron.
    float footprint=length(dFdx(world))+length(dFdy(world));
    // The lane spans two units between the posts. Account for the
    // finer texture's 2.4 repeats per lane unit on narrow projections.
    float across=length(vec2(dFdx(p.x),dFdy(p.x)));
    float skin=(1.-smoothstep(.082,.209,age))*(1.-smoothstep(.02,.24,p.y));
    vec3 feed=vec3(.0);
    vec4 ribbon=vec4(.0);
    if(skin>.0){
      vec2 path=vec2(p.x,apronPhase-3.*age);
      // A curl grows as each streak leaves the horizontal surface.
      float level=log2(max(1.,29.*footprint));
      path+=smoothstep(.0,.114,age)*bend*vec2(1.52,2.3);
      feed=runnels(cells,path,level);
      // Fine ridges are entrained by the folds and take their phase.
      float fine=max(level+.61,log2(max(1.,64.*2.4*across)));
      ribbon=textureLod(cells,vec2(2.4,-.43)*path+1.26*feed.yx,fine);
      feed.z*=1.-smoothstep(.9,1.,abs(p.x));
    }
    // A dense, smooth core at the opening. Shear first entrains air
    // down the two cheeks, then breaks across the accelerating stream.
    float ridge=.32*eddy.r+.31*channel.g+.37*knot.r;
    float rough=.23*thread.b+.29*knot.b+.31*air.b+.17*bead.b;
    float churn=.38*roll+.18*landing+.16*edge+.12*pressure+.094*load;
    float gas=.19*ridge+.36*rough+.18*knot.g+.13*air.r+.14*bead.b;
    float froth=smoothstep(.566,.88,gas+.407*churn)*(.24+.76*root)*(1.-.61*glass);
    float bubbles=.33*bead.b+.24*air.a+.26*bead.a+.17*thread.a;
    float lace=smoothstep(.31,.72,bubbles+.21*(rough-.5));
    float film=smoothstep(.29,.77,ridge+.056*crest.z+.096*(thread.g-.5));
    vec3 body=mix(vec3(.048,.119,.175),vec3(.218,.385,.461),film);
    body+=.27*(rough-.5)*(1.-.48*glass)+.105*(thread.g-.5);
    body*=1.-.26*flank;
    vec3 white=vec3(.65,.742,.82)+.44*(bubbles-.41);
    vec3 col=mix(body,white,.91*froth);
    // Normals turn over the shoulders and lean into the ballistic arc.
    // Shadow the moon under the blade, with the same cloud attenuation
    // as the open water above it.
    vec3 point=vec3(world.x,head.y+crest.x,world.y);
    vec3 E=normalize(cameraPosition-point);
    vec3 L=normalize(moon-cameraPosition);
    float wall=(mouth.y-world.y)/min(-.02,L.z);
    float clear=1.;
    if(wall>0.) {
      vec2 slot=point.xy+wall*L.xy;
      clear=(1.-smoothstep(.49,.73,abs(slot.x-mouth.x)))*
             (1.-smoothstep(-.07,.11,slot.y-head.x));
    }
    float axial=flight.x+.55*(eddy.g-.5)+.52*(knot.r-.5)+.14*crest.z;
    float side=.87*(channel.r-.5)+.56*(thread.g-.5)+.63*(knot.b-.5);
    float slope=1.14*max(inlet.y,load);
    axial=mix(axial,flight.x+slope*feed.x,skin);
    side=mix(side,slope*feed.y,skin);
    vec3 N=normalize(vec3(side+(.11+.51*edge+1.2*flank)*p.x,1.-1.9*p.y,head.z*axial*(1.-flank)));
    float rim=1.-abs(dot(E,N));
    vec3 R=reflect(-E,N);
    float facet=clamp(dot(R,L),0.,1.);
    float polish=pow(facet,18.)*.26+pow(facet,86.)*.77;
    float pearl=(.33+.67*diskFlux)*clear*polish;
    float sky=smoothstep(-.12,.21,R.y);
    float band=1.-smoothstep(.014,.097,abs(.56*thread.r+.25*channel.g+.19*air.b-.57));
    float shine=smoothstep(.42,.78,.43*channel.b+.29*knot.b+.28*thread.g);
    float trace=1.-smoothstep(.019,.143,abs(channel.g+.22*(thread.g-.5)-.57));
    float silver=band*band*(.17+.51*shine)+mix(.51*lace*churn,.31*trace*trace,glass);
    float glimmer=.17*rim*rim+.59*pearl+.14*sky+.62*silver;
    col+=vec3(.87,.94,1.)*glimmer*(.47+.82*mix(air.b,channel.b,glass))*(1.-.54*froth);
    float grain=.43*(ribbon.g-.5)+.57*(ribbon.b-.5);
    float comb=feed.x+.14*feed.y+.15*grain-.012;
    float spread=min(.037,.36*fwidth(comb));
    if(skin>.0){
      // Integrate narrow glints over the visible footprint. Keep their
      // energy as they broaden, so a silver rib cannot turn into dots.
      float width=length(vec2(.024,spread));
      float glint=1.-smoothstep(.003,.003+width,abs(comb));
      float curl=smoothstep(-.116,.133,feed.x+.56*feed.y+.157*(ribbon.r-.5));
      vec3 filmColor=mix(vec3(.047,.14,.184),vec3(.236,.395,.469),curl)+.216*grain;
      vec3 day=vec3(.87,.94,1.);
      filmColor+=day*(.17*rim*rim+.59*pearl+.14*sky+.291*glint*glint*(.024/width))*(.83+1.35*feed.y);
      filmColor=mix(filmColor,vec3(.65,.742,.82),inlet.z*feed.z);
      float cascade=smoothstep(-.021,.118,age+.028*crest.y);
      col=mix(col,filmColor,skin*(.89-.20*cascade));
    }
    col=mix(col,white,.82*flight.y);
    col*=mix(.73+.13*(1.-pressure),1.,root)*(.98+.079*crest.y);
    col*=mix(vec3(1.),vec3(.68,.73,.89),dusk);
    // The root overlaps the upper surface. At the heel, let irregular
    // air pockets break through to the rolling water below.
    float fringe=.24*rough+.19*knot.g+.32*air.b+.25*bead.b-.5;
    float outlet=smoothstep(-.073,.002,age+.04*fringe);
    float heel=smoothstep(-.012,.262,(crest.x-flight.z)*crest.w+.79*fringe);
    float tear=roll*edge*smoothstep(.0,.36,.12+.23*rim-fringe)*(.53+.41*landing+.18*rim);
    float opacity=outlet*heel*smoothstep(.02,.32,load)*(1.-tear);
    opacity*=min(1.,.935+.12*rough-.089*landing);
    // Aerated run-off after closure. Break the entire last cross
    // section into spray without moving water already in flight.
    float scraps=.32*air.b+.29*bead.b+.26*bead.a+.13*knot.b;
    float spray=smoothstep(.244,.703,scraps-.086*edge-.081*rim);
    opacity*=mix(1.,.91*spray,flight.y);
    // Report the stream's depth to the contact-shadow pass. Otherwise
    // joints in the hidden wall cast dark stripes on the water.
    if(opacity<.05)discard;
    gl_FragColor=vec4(col,opacity);
  }
`
