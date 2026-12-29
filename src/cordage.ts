/** Rope coordinates are length in lays and turns around the section. The
 * three strands meet at a crease. Their finer yarns wind the other way.
 * Filter these scales separately so a distant cable keeps its colour.
 * Return diffuse gain, relief (in units of about 1.5 mm) and roughness
 * offset. Supply a filtered stain in [0,1], or .5 for clean hemp. */
export const laidHemp = /* glsl */ `
  vec3 hemp(vec2 layUV, float stain) {
    const float tau = 6.2831853;
    float grain = stain-.5;
    float turn = layUV.x-layUV.y;
    float seam = 3.*turn;
    float resolve = 1.-smoothstep(.12,.61,fwidth(seam));
    // The reduced strand depth on the polished crown leaves a thin,
    // rounded shadow between neighbouring bundles of yarn.
    float wave = cos(tau*(seam+.061*grain));
    float valley = .5-.5*wave;
    float groove = valley*valley;
    groove *= groove;
    float yarn = dot(layUV,vec2(6.,13.));
    float thread = cos(tau*(yarn+.17*wave+.31*grain))
      * (1.-smoothstep(.19,.62,fwidth(yarn)));
    float strand = cos(tau*turn+1.71)*(1.-smoothstep(.21,.72,fwidth(turn)));
    float wear = .095*strand+.37*grain;
    float crown = .10*wave-.44*groove+.093*thread;
    float value = (.86+resolve*(.12+crown))*(1.+wear);
    // Callers filter the normal after differentiating this raw height.
    float height = .39*wave-.29*groove+.22*grain;
    return vec3(value,height,resolve*(.082*groove-.032*wave)-.31*wear);
  }
`
