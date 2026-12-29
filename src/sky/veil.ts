// All layers come from the sky pass. The cloud field crosses the lunar limb
// without a second projection, a screen-space cutout or a second draw.
export const lunarVeil = /* glsl */ `
  // At a grazing angle, temper the diffuse light on the shaded underside
  // of the wet bank. Retain the edge that still catches direct light.
  float dampStratus(float h, vec3 cloud, float path, float remote) {
    float mass = path * (cloud.g - .56 * cloud.r) + 1.65 * remote;
    return clamp(mass, 0., 1.) * (1. - smoothstep(.038,.09,h));
  }

  vec3 throughCloud(vec3 sky, vec3 clearAir, vec3 pearl, float r, float edge, vec3 cloud,
                    float path, float cirrus, float remote, float opening, float bankShade) {
    float locality = 1. - smoothstep(2.25, 3.4, r);
    float stratus = clamp(path * cloud.g, 0., 1.);
    float haze = clamp(.122 * cirrus + .34 * remote, 0., .48);
    // Thin ice acts as a diffuser. Within the lower bank the path through
    // liquid droplets becomes optically thick, extinguishing surface detail.
    // With the moon higher, the column through the maritime deck shortens.
    float column = mix(.946, .693, smoothstep(.138, .244, moon.y));
    float vapor = 1. - (1. - haze) * (1. - column * stratus);
    float pass = (1. - vapor) * (1. - .37 * vapor);
    float silver = dusk + .78 * borrowed * (1. - dusk);
    vec3 light = mix(vec3(1., .745, .611), vec3(.661, .812, 1.), silver);
    float wisps = vapor * (1. - vapor);
    float gap = clamp(opening, 0., 1.);
    float columnLight = (.14 + .86 * pass) * (1. + .8 * haze);
    // The cloud attenuates the forward halo independently of the
    // aperture. Its lining recovers as the western afterglow recedes.
    float spread = locality * (1. - .77 * bankShade);
    // Reflections need the scattered light but no trace of a sharp
    // lunar rim. The water evaluates its own specular footprint.
    if (showDisc < .5) {
      float diffuse = .056 * columnLight + (.023 + .27 * gap) * wisps;
      return sky + light * (diffuse * exp(-.62*r*r) * spread);
    }
    // The source has angular extent. Roll the two lobes off together
    // across the limb so its outline never gets printed onto the bank.
    float offset = max(0., r - .68);
    float tail = exp(-1.52 * offset * offset);
    float shoulder = tail * tail;
    float scatter = (.058 + .13 * shoulder * shoulder) * shoulder * columnLight;
    // Thin ice glows through the gaps. The lower deck catches more
    // light on the folds with an open path towards the disc.
    float lining = (.057 + .69 * gap) * wisps + .177 * path * cloud.r * gap
                 + .26 * haze * (1. - stratus);
    // The atlas stores direct light and a height-weighted sky bounce.
    // A high exposed fold can catch the light even when its opacity is
    // close to one. Keep the sheltered belly in cool, indirect light.
    float exposed = smoothstep(.28, .55, cloud.b + .5 * cloud.r
                           + .26 * (1. - stratus) + .14 * gap);
    float shelter = stratus * (1. - exposed);
    vec3 air = light * ((scatter + lining * tail) * spread * (1. - .78 * shelter));
    // A thick bank diffuses the surviving light over a wider angle.
    // Centre the shoulder at unit squared radius to preserve apparent
    // area through a uniform sheet. Leave clear rays tack sharp.
    float soften = smoothstep(.39, .95, stratus);
    float broad = 1. - smoothstep(.35, 1.65, r * r);
    float coverage = mix(edge, broad, soften);
    vec3 direct = sky;
    if (coverage > 0.) {
      vec3 crest = mix(vec3(.71,.55,.572), vec3(.498,.58,.719), silver);
      vec3 mean = mix(vec3(.097,.088,.24), crest, exposed);
      vec3 flux = mix(edge * pearl, broad * mean, soften);
      // Remove the clear background without erasing the foreground
      // cloud. Subtract in luminance to preserve the colour in shadow.
      vec3 luma = vec3(.25,.625,.125);
      float background = pow(clamp(dot(clearAir,luma), 0., 1.), 2.2);
      float occluded = min(1., pass * max(1., background / max(.004, dot(sky,luma))));
      occluded = mix(occluded, pass, .72 * shelter);
      direct = sky * (1. - coverage * occluded) + pass * flux;
    }
    // Leave the exposed survey visible through thin ice. A linear
    // shoulder preserves fine contrast on the brighter crater walls.
    float peak = max(direct.r, max(direct.g, direct.b));
    float glow = .055 + .53 * smoothstep(.63,1.18,r);
    return direct + air * (mix(1., glow, coverage * (1. - .76 * stratus)) * (1. - peak));
  }
`
