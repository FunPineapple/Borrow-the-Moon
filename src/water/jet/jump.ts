// The boil starts at the earlier parcel's landing point. Keep the mesh
// on the wet side of the apron, the exposed bank and the court coping.
export const fan = /* glsl */ `
  uniform float afterImpact;
  void main(){
    float t=position.y;
    float reach=run.w*smoothstep(.59,1.02,run.x);
    float z=mix(max(.37,run.x-.64-.21*reach),run.x+.65+1.49*run.y,t);
    float downstream=z-run.x;
    float width=.76+min(.53,.32*max(.0,z-.35));
    float bank=.86+.41*smoothstep(-.94,-.75,head.y);
    float right=head.z<0.?.58:width+.157*reach*smoothstep(.38,.85,z);
    float x=position.x*(position.x<0.?min(bank,width):right);
    vec2 point=mouth+vec2(x,head.z*z);
    world=vec2(x,downstream);

    // Roll each shoulder back into the slower water. The two centres
    // travel different distances as momentum builds and decays.
    float wave=sin(6.1*x+4.8*z-6.7*drift);
    float eddy=sin(2.7*drift+3.2*x);
    vec2 arm=vec2(abs(x)-.61-.06*eddy,downstream-.35-.14*eddy);
    float turn=clamp(5.*x,-1.,1.)*(1.04+.32*eddy)*run.y*
               (1.-smoothstep(.0,.43,dot(arm,arm)));
    arm.x*=sign(x);
    vec2 curl=mat2(cos(turn)-1.,sin(turn),-sin(turn),cos(turn)-1.)*arm;
    vec2 slip=vec2(x,z)+curl;
    p=vec2(slip.x/(.92+.23*slip.y),slip.y*(.49+.085*slip.y)-.94*drift);

    // A submerged opening can feed a surface boil without any droplets.
    // Gate the travelling froth on actual splashdown of a free jet.
    float front=smoothstep(-.34,.25,2.46*afterImpact-downstream);
    float pressure=max(0.,run.z-run.w);
    float charge=run.w*front+.59*pressure;
    float rim=smoothstep(.0,.12,t)*(1.-smoothstep(.51,1.,t));
    edge=charge*rim*(1.-smoothstep(.72,1.,abs(position.x)));

    // Broad vertical motion only. A sharp travelling ridge would fold
    // this grid over itself when looking along the water from the bank.
    float phase=point.y*2.6+point.x*.88+sin(point.x*1.18+point.y*.25)*.68-clock*2.55;
    float swell=head.z>0.?.029+.019*sin(phase):.013;
    float offset=downstream+.29*x*x-.13+.056*wave;
    float crest=(1.-smoothstep(.0,.56,abs(offset)))*edge;
    float y=head.y+receivingLift(point)+swell+crest*(.096+.024*wave+.016*eddy);
    vec3 surface=vec3(point.x,y,point.y);
    edge*=1.-.31*abs(normalize(cameraPosition-surface).y);
    gl_Position=projectionMatrix*viewMatrix*vec4(surface,1.);
  }
`

export const jumping = /* glsl */ `
  uniform sampler2D cells;
  void main(){
    // Shear bends the long strands. Individual bubbles break away,
    // drifting across them without stretching into the same long folds.
    vec2 q=world+vec2(.069*drift,run.x-.96*drift);
    vec2 dx=dFdx(q), dy=dFdy(q);
    vec4 push=texture2D(cells,p*.72);
    vec4 knot=texture2D(cells,.78*q+.36*p+.113*push.rg);
    vec4 air=textureGrad(cells,1.86*q+.096*knot.gr+.051*push.rg,1.86*dx,1.86*dy);
    vec4 fine=textureGrad(cells,3.51*q+.034*air.gr+.055*knot.rg,3.51*dx,3.51*dy);

    // The slower edges of the jet strike first. Break the collar into
    // narrow strands so the lantern still reads through the spent foam.
    float flank=abs(world.x)+.19*(push.r-.5);
    float shoulder=run.w*smoothstep(.59,1.02,run.x)*smoothstep(.36,.71,flank);
    float landing=world.y+min(.24,.39*world.x*world.x)+.24*(push.g-.5)+.12*(knot.r-.5);
    float impact=(1.-smoothstep(.035,.59,abs(landing-.09)))*
                 (1.-smoothstep(.48,.92,flank-.173*shoulder));
    float line=.53*knot.g+.47*push.r+.14*(air.b-.5);
    float lace=1.-smoothstep(.008,.114,abs(line-.52));
    float airiness=.26*knot.b+.32*air.b+.24*fine.b+.18*air.a;
    float froth=smoothstep(.43,.79,airiness+(.17+.094*shoulder)*impact+.13*lace);
    float grain=.41*fine.b+.35*fine.a+.24*air.b;
    float fleck=smoothstep(.46,.78,.55*grain+.45*air.b);
    vec3 col=mix(vec3(.134,.251,.32),vec3(.674,.757,.826),froth);
    col+=.33*(grain-.33)+.18*fleck+.057*lace;
    col*=mix(vec3(1.),vec3(.69,.76,.86),dusk);
    float wash=smoothstep(-.47,.04,landing);
    float film=.29*lace*(.36+grain)+.43*froth+.25*fleck;
    float opacity=edge*(wash*film+impact*(.24+.22*run.w+.34*grain));
    gl_FragColor=vec4(col,min(.93,opacity));
  }
`

// Keep the launch schedule independent of head. The slower boil controls
// the throw while the incoming jet determines which arcs are visible.
export const sprayVertex = /* glsl */ `
  uniform float viewport;
  uniform float afterImpact;
  varying float mist;
  void main(){
    float period=.19+.38*position.z;
    float phase=clock/period+dot(position,vec3(11.73,5.61,9.48));
    float age=fract(phase)*period;
    float drive=smoothstep(.13,.59,run.y);
    float flight=period*(.72+.28*drive);
    float seed=fract(19.37*position.y+6.71*position.z+floor(phase)*.38197);
    // The striking shoulders throw some of the fine spray out sideways.
    float reach=head.z<0.?0.:drive;
    float side=position.x*2.-1.;
    float shoulder=side*(1.+.77*(1.-abs(side)));
    side=mix(side,shoulder,reach);
    float vx=((.66+.77*reach)*side+.87*(position.y-.5))*(.41+.59*drive);
    float vz=(.53+(1.39-.57*reach)*seed)*(.38+.62*drive);
    float launchX=(.63+.055*reach)*side+.093*(seed-.5);
    float x=launchX+age*vx;
    float start=run.x-(.20+.09*reach)*side*side+.18*(position.y+.08);
    float z=max(.39,start)+age*vz;
    // Lift the throw from the striking shoulder. A wave under the
    // outward end of the arc must not bend the path of a flying drop.
    float shoulderY=receivingLift(mouth+vec2(launchX,head.z*max(.39,start)));
    float y=head.y+shoulderY+.041+.096*drive+4.905*age*(flight-age);
    vec4 clip=projectionMatrix*viewMatrix*vec4(mouth.x+x,y,mouth.y+z*head.z,1.);
    gl_Position=clip;
    // The projected velocity sets the long axis of each glint. A drop
    // moving toward the lens sees little motion blur.
    vec2 v=(viewMatrix*vec4(vx,4.905*(flight-2.*age),head.z*vz,0.)).xy;
    p=v.yx*inversesqrt(.27+dot(v,v));
    float radius=.0038+.0039*reach+.0083*fract(7.61*seed+4.8*shoulder);
    gl_PointSize=clamp(viewport*projectionMatrix[1][1]*radius/clip.w,1.3+.56*reach,8.);
    float t=age/flight;
    float bank=head.z<0.?.57:1.32;
    float clear=(1.-smoothstep(bank-.09,bank,x))*smoothstep(-.848,-.76,x);
    // Let the longest arcs fade first as the final slug breaks apart.
    float live=run.w*smoothstep(.03,.41,run.w-.55*position.z);
    mist=clear*live*(1.-.27*dusk)*max(0.,4.*t*(1.-t))*(.49+.39*seed+.16*reach);
    if(age>afterImpact)mist=0.;
  }
`
export const sprayFragment = /* glsl */ `
  varying float mist;
  varying vec2 p;
  void main(){
    vec2 q=gl_PointCoord-.5;
    float across=dot(q,p);
    float glow=1.-smoothstep(.007,.24,dot(q,q)+1.77*across*across);
    gl_FragColor=vec4(.94,.97,1.,mist*glow);
  }
`
