/** Worn pool walls. The ashlar attribute stores the stone's quarry key,
 * the convexity of the dressed arris and the mortar flag. All channels
 * reuse the gatehouse's mipmapped noise and the shared water history. */
export const ashlarFilm = /* glsl */ `
  vec3 p = vStock;
  float key = vAshlar.x, arris = vAshlar.y, mortar = vAshlar.z;
  vec3 upright = inverseTransformDirection(normalize(vNormal),viewMatrix);
  vec3 axes = upright*upright;
  axes *= axes;
  axes /= max(.0001,axes.x+axes.y+axes.z);
  float cap = axes.y*smoothstep(.985,1.26,p.y);
  vec3 q = p + key*vec3(1.735,2.64,-.873);
  vec3 bed = q*(.74+.16*key);
  vec4 sx = texture2D(uWeather,bed.zy);
  vec4 sy = texture2D(uWeather,bed.xz);
  vec4 sz = texture2D(uWeather,bed.xy);
  mat2 turn = mat2(.8,.6,-.6,.8);
  vec4 gx = texture2D(uWeather,turn*q.zy*2.86);
  vec4 gy = texture2D(uWeather,turn*q.xz*2.86);
  vec4 gz = texture2D(uWeather,turn*q.xy*2.86);
  vec4 grit = sx*axes.x+sy*axes.y+sz*axes.z;
  vec4 grain = gx*axes.x+gy*axes.y+gz*axes.z;
  float pit = 1.-smoothstep(.18,.59,.71*grit.a+.29*grain.a);
  float wear = smoothstep(.04,.74,arris+.31*grain.a-.15);
  // Pale, fine quartz lenses through the darker bed. The short cuts in
  // the dressed face survive most clearly where tools last took a corner.
  vec2 face = vec2(q.x+.69*q.z,q.y+.86*q.z-.34*q.x);
  vec4 chips = texture2D(uWeather,face*vec2(.92,4.2));
  vec2 part = textureLod(uWeather,face*.43,3.).ab;
  vec3 strike = vec3(.8-key*.96,.41,.62-1.28*step(.54,key));
  float t = dot(q,strike)*1.64+.089*part.x+.0071*grit.a+.0016*grain.a;
  float fault = fract(t)-.5;
  float width = .001 + fwidth(t);
  float seam = abs(fault);
  float crack = (1.-smoothstep(.00045,.0023+width*.49,seam));
  float fork = abs(fault+.19*(part.x-.43)-.008*grit.a+.076*(part.y-.49));
  float split = (1.-smoothstep(.0003,.0014+width*.37,fork))
    *smoothstep(.27,.48,part.x)*smoothstep(.59,.81,.7*chips.a+.46*grit.a+.17*part.y)
    *(1.-smoothstep(.018,.067,seam));
  float fissure = max(crack,split)*smoothstep(.17,.49,.7*chips.a+.18*grain.a)/(1.+width*27.);
  fissure *= .39+.61*smoothstep(.17,.51,fract(11.13*key)+.23*grit.a);
  float vein = (1.-smoothstep(.001,.009+width,abs(fault-.0044)))/(1.+width*37.)
    *smoothstep(.31,.67,part.y+.21*grain.a);
  // Short comb marks survive under the coping. Fade before they alias.
  float tooling = (q.y+(.68-.24*key)*q.x+(.48+.37*key)*q.z+.0029*grit.a)*(70.+key*16.);
  float cut = (1.-smoothstep(.05,.22,abs(fract(tooling)-.5)))
    *(1.-smoothstep(.25,.68,fwidth(tooling)))*smoothstep(.65,.9,grit.a+.16*chips.a)*wear;
  float opening = 1.-smoothstep(.11,.32,grit.b+.28*grain.b);
  float crust = smoothstep(.52,.76,grit.a+.26*grain.b-.16);
  // Mineral lenses cross several grains. The weather map's coarse
  // erosion field sets their extent and its fine grain breaks the edge.
  float mica = smoothstep(.635,.761,.53*part.x+.38*grit.a+.09*grain.a);
  float pick = smoothstep(.67,.86,chips.b+.16*grain.b)*wear;
  float hue = smoothstep(.27,.78,.57*chips.a+.47*grain.b+.32*key-.16);
  vec3 rock = diffuseColor.rgb;
  rock *= clamp(.65+.18*grit.a+.18*grain.a+.24*grit.b+.15*grain.b,.51,1.24);
  rock *= mix(vec3(.84,.88,.94),vec3(1.06,.975,.84),hue);
  rock *= (1.-.39*opening)*(1.-.1*pit);
  rock += vec3(.155,.144,.121)*(vein*1.33+.08*pick+.35*mica)*(1.-mortar);

  // A silty lime seam developed while the court held its water. Salt
  // breaks the line and gathers in the pockets of the tide-worn cap.
  float tideY = p.y+.121*(grit.a-.50)+.057*(grain.b-.5);
  float tide = 1.-smoothstep(.006,.105,abs(tideY-1.125));
  float wrack = (1.-smoothstep(.51,1.15,tideY))*smoothstep(.35,.74,grit.a+.19*grain.b);
  float leaf = smoothstep(.678,.79,.34*pit+.29*chips.a+.36*grain.a+.14*wear);
  leaf *= .24+.76*(1.-smoothstep(1.13,1.54,p.y));
  float lime = (.22+.78*mica)*(.81*tide+.49*crust*wear+.22*pick);
  rock = mix(rock,vec3(.052,.051,.017)*(.35+grain.a),wrack*.69);
  rock *= mix(vec3(1.),vec3(.65,.77,.49),leaf*.74);
  rock += vec3(.146,.132,.089)*lime*(1.-mortar);
  rock *= (1.-.82*fissure)*(1.-.24*cut);

  // The iron bleeds below each strap. Bolts, stapled rings and lifting
  // eyes touch the stone at measured positions on the gate and cheeks.
  float pierX = abs(p.x-5.45)-.90;
  float pier = abs(pierX);
  float cheek = (1.-smoothstep(.221,.26,pier))*(1.-smoothstep(.28,.336,abs(p.z+7.)));
  float band = min(min(abs(p.y+.32),abs(p.y-.44)),min(abs(p.y-1.18),abs(p.y-1.92)));
  float strap = (1.-smoothstep(.051,.125,band))*(1.-smoothstep(2.,2.102,p.y))*cheek;
  vec4 seep = texture2D(uWeather,vec2((p.x+.024*grain.a+.028*grit.a)*2.8,p.y*.43));
  float run = smoothstep(.49,.75,seep.a+.19*(grit.b-.5))*cheek*(1.-smoothstep(1.87,1.91,p.y));
  float bleed = (1.-smoothstep(.008,.047,abs(pier-.134)+.041*(seep.a-.5)))*run;
  float ledge = (1.-smoothstep(.0,.065,abs(2.087-p.y)))*cheek;
  vec2 eyeBolt = vec2(pier-.077,p.z+7.+sign(pierX)*.0255);
  float stain = (1.-smoothstep(.025,.12,length(eyeBolt)+.055*(grain.a-.5)))*smoothstep(2.28,2.35,p.y);
  float seat = 1.-smoothstep(.0,.037,max(max(pier-.222,abs(p.z+7.)-.285),abs(p.y-2.275)));
  float xWall = abs(p.x-3.3)-3.;
  float zWall = p.z+sign(p.x-3.3)*.15;
  vec2 ring = vec2(xWall,zWall+(zWall< -9.8 ? 11.43:8.15));
  float eye = abs(length(ring+vec2(.0,.089))-.093);
  float rust = (1.-smoothstep(.006,.074,min(eye,length(ring)*.48)+.041*(grit.a-.5)))*cap;
  float contact = clamp(.52*strap+.52*ledge+.66*stain+.49*rust+.54*seat,0.,.86);
  rock *= mix(vec3(1.),vec3(1.,.47,.18),clamp(run*.39+stain+rust+bleed*.79,0.,1.));
  rock *= 1.-contact;

  // The inner face can stay submerged while the seaward face dries.
  // Blend across the width of the top to avoid a seam at the basin edge.
  vec2 inset = vec2(3.)-abs(p.xz-vec2(3.3,-10.));
  float inside = smoothstep(-.16,.16,min(inset.x,inset.y));
  vec3 lip = p-vec3(0.,.003+.024*pit,0.);
  vec2 trace = mix(wetTrace(lip,false),wetTrace(lip,true),inside);
  float soak = smoothstep(.021,.35,trace.x*(.73+.42*pit));
  float hold = 2.9+3.7*cap+12.3*pit+3.6*grain.a-1.34*wear;
  float skin = 1.-smoothstep(.07,hold,trace.y);
  float puddle = skin*clamp(.17+.87*pit+.34*(grain.b-.5)-.26*wear,0.,1.);
  float gloss = clamp(.7-.16*soak-.32*puddle+.095*(grain.b-.5)+.15*wrack+.09*wear-.054*mica+.22*fissure,.21,.93);
  float alloy = .015;
  // Chalk returns first to raised, exposed patches as the film drains.
  rock += vec3(.088,.082,.069)*mica*(1.-skin)*(1.-soak)*(1.-mortar);
  rock *= mix(vec3(1.),vec3(.44,.46,.52),.77*soak+.23*trace.x);
  rock *= 1.-.16*cap-.068*skin-.46*mortar;
  diffuseColor.rgb = rock;
`

export const ashlarRelief = /* glsl */ `
  // Rotate each pair of slopes back onto the stone plane it came from.
  vec2 ax = sx.rg-.5+.53*(gx.rg-.5)*turn;
  vec2 ay = sy.rg-.5+.53*(gy.rg-.5)*turn;
  vec2 az = sz.rg-.5+.53*(gz.rg-.5)*turn;
  vec3 offset = axes.x*vec3(0.,ax.y,ax.x)+axes.y*vec3(ay.x,0.,ay.y)+axes.z*vec3(az,0.);
  offset += .43*strike*sign(fault)*fissure;
  vec3 gritSlope = mat3(viewMatrix)*offset;
  // Keep a chipped face rough, but limit light from the finest
  // slopes when a grain projects to less than a pixel.
  float footprint = length(fwidth(p));
  float relief = (.58+.13*wear+.17*opening)*(1.-.55*puddle)
    * (1.-.25*smoothstep(.003,.009,footprint));
  normal = normalize(normal+(gritSlope-normal*dot(normal,gritSlope))*relief);
`

export const ashlarLight = /* glsl */ `
  #include <lights_fragment_end>
  // The water film catches the reflected sky in hollows and in the bead
  // that breaks up as the stone dries. Preserve the dark bed of each joint.
  float slick = (.81*puddle+.64*skin*(1.-skin)+.16*mica)*(1.-contact)*(1.-mortar);
  reflectedLight.indirectSpecular *= 1.+2.84*slick;
  // Keep broader caps in range while retaining pinpoint reflections.
  reflectedLight.directSpecular /= 1. + cap * (3.5-2.96*puddle) * reflectedLight.directSpecular;
  // Stone against water reflects about a tenth as strongly as stone in
  // air. The water shader supplies the moving sky above a covered cap.
  float cover = smoothstep(0.,.06,mix(uWallHeads.x,uWallHeads.y,inside)-p.y);
  reflectedLight.indirectSpecular *= 1.-.9*cover;
  reflectedLight.directSpecular *= 1.-.9*cover;
`
