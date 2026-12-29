// Sparse pinpoints in the same sky pass. An equal-area polar projection
// fixes each direction on the celestial sphere without an azimuth seam.
// The four noise bytes select position, spectrum and apparent magnitude.
export const starField = /* glsl */ `
  uniform float meteorAge;

  // A straight atmospheric flight projects to a great circle. Start at
  // azimuth -21.5°, elevation 19° and descend towards -7°, 14.9°. Each
  // ray has a fixed ignition time. The luminous gas stays where it formed.
  vec3 meteor(vec3 v, float width2, float cloud, float veil, float remote) {
    const vec3 start = vec3(.34653372,.32556815,-.87972709);
    const vec3 flight = vec3(-.87238380,-.23283390,-.42980796);
    const vec3 pole = vec3(-.34476207,.91640262,.20333559);
    float across = dot(v,pole);
    float ignition = dot(v,flight)*3.164445; // .79 s / sin(14.46°)
    float elapsed = meteorAge-ignition;
    if(dot(v,start)<.96 || abs(across)>.018 || ignition<=0. || ignition>=.79 ||
       elapsed<-.025 || elapsed>.33) return vec3(0.);

    // Rapid ablation near the end, then the last luminous grains go out.
    float burn = smoothstep(0.,.135,ignition)*(1.-smoothstep(.674,.79,ignition));
    float flare = (ignition-.598)*15.;
    burn *= .63+.33*ignition+.51*exp(-flare*flare);
    // A short shutter interval and a subpixel angular floor keep the
    // bright thread continuous. The far fainter train spreads as it cools.
    float sigma2 = .00000028+.125*width2;
    float offset = max(0.,.316*abs(elapsed-.007)-.0022);
    float r2 = (across*across+offset*offset)/sigma2;
    float head = 1.09*exp(-.5*r2)+.065*exp(-.036*r2);
    float age = max(0.,elapsed);
    float train = smoothstep(0.,.008,age)*exp(-age*23.-.55*across*across/(sigma2+age*.000011));
    // Use the actual stratus and high ice in front of this ray. A bright
    // meteor still penetrates a thin veil after pinprick stars are lost.
    float gap = max(0.,1.-cloud);
    float pass = gap*gap*exp(-.38*veil-2.5*remote);
    return burn*pass*(vec3(.92,.975,1.)*head+vec3(.46,.415,.345)*train);
  }

  vec3 starlight(vec3 v, float h, float nearMoon, float path, float opacity, float veil, float remote) {
    float night = smoothstep(.161,.81,dusk);
    if (showDisc==0. || night==0.) return vec3(0.);
    // Keep derivatives above the first branch whose result varies by ray.
    vec3 dx = dFdx(v), dy = dFdy(v);
    float width2 = dot(dx,dx) + dot(dy,dy);
    float fall = smoothstep(.062,.204,h)*smoothstep(1.28,4.1,nearMoon/tangent);
    float vapor = min(1.,1.68*path*opacity+.65*veil+2.7*remote);
    vec3 streak = vec3(0.);
    if (meteorAge>=0.) streak = meteor(v,width2,path*opacity,veil,remote);
    if (fall==0. || vapor==1.) return streak;
    vec2 cell = v.xz * inversesqrt(1. + h) * 41.;
    vec4 mark = texelFetch(skyNoise,ivec2(floor(cell))+ivec2(128),0);
    if (mark.b < .774) return streak;
    // Invert the projection at each source. A modest angular floor
    // keeps the light visible after supersampling and downscaling.
    vec2 q = (floor(cell)+.19+.62*mark.rg)/41.;
    float y = 1.-dot(q,q);
    vec3 source = vec3(q.x, 0., q.y)*sqrt(1.+y);
    source.y = y;
    vec3 offset = source - v;
    // Let the faintest stars fall away first. Bright stars scatter a
    // fraction of their light into the wings of the same optical spot.
    float flux = (mark.b-.774)*4.425;
    flux *= flux;
    float radius = dot(offset,offset)/(.000000185+.000000105*flux+.154*width2);
    float wing = exp(-.137*radius);
    float core = wing*wing*wing*wing+(.012+.055*flux)*wing;
    float clear = (1.-vapor)*(1.-vapor);
    float haze = exp(-.13/(h+.05));
    float strength = night*(.45+.55*borrowed)*fall*clear*haze;
    vec3 tint = mix(vec3(.58,.775,1.),vec3(1.,.9,.734),mark.a*mark.a);
    return streak+tint*(.045+.566*flux*flux)*core*strength;
  }
`
