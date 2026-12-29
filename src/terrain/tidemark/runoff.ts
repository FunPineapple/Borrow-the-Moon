/** The exposed high-water lip is irregular. Capillarity lifts the edge by
 * millimetres on vertical grains and dries first on the outside corners.
 * Free water leaves the face before the porous material loses its colour. */
export const runoffGLSL = /* glsl */ `
vec4 runOff(vec3 p, float upright, float cracks, float groove) {
  // Vertical trickles break into connected pockets on a level course.
  groove=mix(cracks,groove,upright);
  float channel = smoothstep(.29,.77,.51*cracks + .63*groove);
  float wick = .004 + upright*(.004+.033*channel+.015*cracks);
  vec2 last = wetTrace(p-vec3(0.,wick,0.),false);
  float pores = clamp(.29*cracks + .81*channel,0.,1.);
  float soak = smoothstep(.019,.385, last.x*(.74+.5*pores));
  float damp = mix(soak,last.x,.35);
  // A fast sheet collects into persistent narrow trails. Low-facing
  // hollows hold on to droplets while the steeper surfaces shed the wash.
  float hold = mix(6.2,2.6,upright) + 12.5*pores;
  float skin = 1.-smoothstep(.03,hold,last.y);
  float beads = smoothstep(.42,.85,channel)*soak;
  // Successive beads follow a downhill groove, occasionally hesitating
  // where the grain gets coarse. The tiny heads go still with the sheet.
  float gravity=p.y*2.64+last.y*.316+.28*groove+.069*cracks;
  float bead=1.-smoothstep(.02,.13,abs(fract(gravity)-.5));
  bead*=smoothstep(.6,.966,channel)*upright*skin*(1.-smoothstep(.04,.35,fwidth(gravity)));
  return vec4(damp,skin,beads,bead);
}

// Glints belong to the wet channels. A front-lit wall can be nearly black
// when wet even though the bevels reflect a bright band of the sky.
vec3 seepLight(vec3 n, vec3 eye, vec4 run) {
  float graze=1.-clamp(dot(n,eye),0.,1.);
  vec3 ray=reflect(-eye,n);
  float line=1.-smoothstep(.0,.32,abs(ray.y-.076));
  float film=(.71*run.y+.29*run.z)*(.21+.79*run.z);
  vec3 air=mix(vec3(.016,.023,.037),vec3(.081,.116,.205),smoothstep(-.37,.85,ray.y));
  air+=vec3(.17,.095,.063)*line;
  return air*(film*(.19+1.03*graze*graze)+run.w*(.47+.65*graze));
}
`
