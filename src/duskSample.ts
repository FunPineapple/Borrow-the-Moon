// The prefiltered sky and the fallback PMREM share the r180 CubeUV layout.
// Keep Three's roughness curve, level selection and texel filter unchanged.
export function duskSample(chunk:string) {
  const curve = chunk.indexOf('#define cubeUV_r0')
  const sample = chunk.indexOf('vec4 textureCubeUV(')
  if (curve < 0 || sample <= curve) return chunk
  return /* glsl */ `
#ifdef ENVMAP_TYPE_CUBE_UV
  ${chunk.slice(curve,sample)}

  vec3 readDusk(sampler2D atlas, vec2 pixel) {
    vec2 uv = pixel * vec2(CUBEUV_TEXEL_WIDTH, CUBEUV_TEXEL_HEIGHT);
    #ifdef texture2DGradEXT
      return texture2DGradEXT(atlas, uv, vec2(0.), vec2(0.)).rgb;
    #else
      return texture2D(atlas, uv).rgb;
    #endif
  }

  vec4 textureCubeUV(sampler2D atlas, vec3 ray, float roughness) {
    // Keep each projection's original divisor and sign. Y wins an axis
    // tie, followed by Z and then X, as in Three's CubeUV layout.
    vec3 a = abs(ray);
    vec2 face, uv;
    if (a.x > a.z && a.x > a.y) {
      face = vec2(0., ray.x > 0. ? 0. : 1.);
      uv = vec2(ray.x > 0. ? ray.z : -ray.z, ray.y) / a.x;
    } else if (a.z > a.y) {
      face = vec2(2., ray.z > 0. ? 0. : 1.);
      uv = vec2(ray.z > 0. ? -ray.x : ray.x, ray.y) / a.z;
    } else {
      face = vec2(1., ray.y > 0. ? 0. : 1.);
      uv = vec2(-ray.x, ray.y > 0. ? -ray.z : ray.z) / a.y;
    }
    vec2 local = .5 * (uv + 1.);

    // Levels -2 through 4 use the same 16px faces, one 48px tile apart.
    // Only level 5 is a 32px cube. Both have a one-pixel gutter.
    vec2 smallFace = local * 14. + 1. + face * 16.;
    smallFace.y += 64.;
    vec2 largeFace = local * 30. + 1. + face * 32.;
    float mip = clamp(roughnessToMip(roughness), cubeUV_m0, CUBEUV_MAX_MIP);
    float level = floor(mip), weight = fract(mip);
    vec2 lo = level == 5. ? largeFace : smallFace + vec2((4.-level)*48.,0.);
    vec3 color = readDusk(atlas,lo);
    if (weight == 0.) return vec4(color,1.);
    vec2 hi = level == 4. ? largeFace : smallFace + vec2((3.-level)*48.,0.);
    return vec4(mix(color,readDusk(atlas,hi),weight),1.);
  }
#endif
`
}
