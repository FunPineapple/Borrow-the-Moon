// Discontinuous banks of sea fog in the channels behind the outer skerries.
// Centre (x,z), span, height above the tide, peak optical depth, wind phase.
// Depth testing cuts their silhouettes against the rocks and the headland.
export const banks = [
  [-134, -254, 120, 11.6, .204, .38],
  [ -78, -162,  60,  5.8, .163, .73],
  [ -36, -184,  58,  8.5, .206, .07],
  [  89, -160,  77,  9.3, .183, .22],
  [ 126, -179,  86, 12.8, .206, .81],
  [ 178,  -76,  90,  7.6, .145, .62],
  [ 242,   33, 120,  8.8, .155, .10],
  [  47,  288, 142, 10.6, .155, .88],
  [-110,  189,  88,  8.8, .170, .15],
  [-202,   32, 123,  9.5, .135, .34],
  [-235, -151, 107, 11.4, .165, .67],
  // Short tongue in front of the cleft reef off the western headland.
  [ -34.5,-106, 24,  2.5, .144, .47],
]

export const bankColor = /* glsl */ `
    vec4 saltMist(vec2 uv, vec2 bank, float light) {
        // The surface sheet rises a little downwind. Keep its lower
        // taper on the tide and at least a pixel wide in small mirrors.
        float sheet = uv.y - .11*(uv.x-.5)*(1.-smoothstep(.06,.66,uv.y));
        float surface = smoothstep(0.,max(.083,1.3*fwidth(uv.y)),uv.y);
        vec2 p = vec2(uv.x*.78,sheet*.36) + vec2(bank.y-drift,bank.y);
        vec3 body = texture2D(turbulence,p).rgb-.5;
        vec2 threads = texture2D(turbulence,p*vec2(3.3,2.4)+.09*body.gb-vec2(.85*drift,0.)).rg-.5;
        float crest = sheet + .31*body.g + .13*threads.y;
        float depth = 1.-smoothstep(.06,.87,crest);
        float edge = 1.-smoothstep(.24,.5,abs(uv.x-.5));
        float cloud = smoothstep(-.16,.17,body.r+.31*body.b+.54*threads.x-.16*uv.y);
        // A shallow sheet hugs the tide even where the lifted mist parts.
        float low = (1.-smoothstep(.07,.50,crest))*(.46+.62*body.b+.28*threads.y);
        float density = mix(low,1.,depth*cloud);
        float alpha = bank.x*edge*density*surface*(1.-smoothstep(.72,1.,uv.y));
        vec3 cold = mix(vec3(.287,.304,.468),vec3(.12,.16,.266),dusk);
        float lit = light*(.57+.87*uv.y+.33*threads.x);
        vec3 salt = cold + lit*mix(vec3(.342,.18,.129),vec3(.119,.133,.198),dusk);
        return vec4(salt,alpha);
    }`
