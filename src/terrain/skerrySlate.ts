import { CustomBlending, MeshLambertMaterial, OneFactor, type DataTexture } from 'three'
import type { Sim } from '../api'
import { skipMoonShadow } from '../display'
import { graniteUniform } from './quayhouse/surfaces'
import { shoreMemory, wetHistoryGLSL, wetMap } from './wetMap'

/** Outlying folds share the shelf's exposure map and the scene's sea haze. */
export function skerrySlate(sim?: Sim, grit?: DataTexture) {
  // Keep opaque depth and range trimming. Blend just the distant foot
  // over the rendered sky with source-over colour and full target alpha.
  const slate = new MeshLambertMaterial({ blending: CustomBlending, blendSrcAlpha: OneFactor })
  skipMoonShadow(slate)
  slate.color.setRGB(.096, .094, .119)
  const history = sim ? wetMap(sim) : null
  const reach = sim ? shoreMemory(sim).subarray(0,3) : new Float32Array(3)
  const granite = grit ? graniteUniform(grit) : { value: null }
  slate.onBeforeCompile = shader => {
    shader.uniforms.uWetHistory = { value: history }
    shader.uniforms.uReach = { value: reach }
    shader.uniforms.uGranite = granite
    const varying = 'varying vec4 vShore;\n'
    shader.vertexShader = 'attribute float slateTone;\n' + varying + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = vec4(position, 2. * slateTone);')
    shader.fragmentShader = varying + wetHistoryGLSL + /* glsl */ `
      uniform vec3 uReach;
      uniform sampler2D uGranite;
      float skerryGrain(vec2 p) {
        vec2 t = fract(p), f = t*t*(3.-2.*t);
        vec2 cell = floor(p);
        vec4 h = fract(vec4(cell.x+vec2(0.,1.),cell.x+vec2(0.,1.))*.1031
                     + vec4(cell.y,cell.y,cell.y+1.,cell.y+1.)*.1777);
        h *= h + 19.19;
        h = fract(h*(h+17.13));
        vec2 row = mix(h.xz,h.yw,f.x);
        return mix(row.x,row.y,f.y)-.5;
      }
    ` + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        // The larger folds interrupt the repeated sample of quay granite.
        vec3 p = vShore.xyz;
        float offshore = smoothstep(22500.,44100.,dot(vViewPosition,vViewPosition));
        float bed = dot(p,vec3(.21,1.,-.105));
        vec2 plane = vec2(dot(p,vec3(.72,.24,.64)),.91*bed+.46*p.z-.38*p.x);
        float fleck = skerryGrain(plane);
        vec2 footprint = fwidth(plane);
        float detail = 1.-smoothstep(.33,.97,max(footprint.x,footprint.y));
        float grain = fleck*detail;
        const vec3 chipX = vec3(.60,-.12,.78), chipY = vec3(-.37,.92,.12);
        vec2 tile = vec2(dot(p,chipX),dot(p,chipY))*.145 + vec2(.053,-.034)*fleck;
        vec4 stone = texture2D(uGranite,tile);
        // The sampler is black until the first upload. Retain neutral
        // slopes while the iron and quartz fields are unavailable.
        vec4 chip = (stone-vec4(.486,.486,.465,.292))*smoothstep(.0,.19,stone.r+stone.g+stone.b);
        float flake = 1.81*chip.b+.19*chip.a;
        vec3 slope = mat3(viewMatrix)*(chip.r*chipX + chip.g*chipY);
        vec3 face = normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)) + vec3(0.,0.,1.e-12));
        normal = normalize(mix(normal,face,.28));
        // Only the slope tangent to this facet should tilt the light.
        slope -= normal*dot(normal,slope);
        normal = normalize(normal+(1.87-.38*offshore)*slope);
        float ledge = smoothstep(.28,.95,dot(normal,viewMatrix[1].xyz));

        // One set of fractures dips with the granite at the quay, the
        // other crosses several beds. Interrupt both with mineral lenses.
        vec2 cut = vec2(.51*bed,dot(p,vec3(.31,-.24,.342))) +
                   vec2(.43,-.29)*fleck + vec2(.085,.063)*flake;
        vec2 pixel = fwidth(cut);
        vec2 gap = abs(fract(cut)-.5+.31*(fract(floor(cut)*.718)-.5));
        vec2 core = 1.-smoothstep(vec2(.014),vec2(.102,.074)+.54*pixel,gap);
        vec2 run = smoothstep(vec2(-.12,-.07),vec2(.27,.23),
                              vec2(grain,-grain)+vec2(.42,-.31)*chip.a+.38*flake);
        vec2 cracks = core*run*(1.-smoothstep(vec2(.04),vec2(.41),pixel));
        float split = detail*max(cracks.x,cracks.y);
        float dry = smoothstep(1.24,2.42,p.y+.78*grain+.35*flake);
        float heath = dry*ledge*smoothstep(.035,.34,chip.a+.57*grain-.32*flake);
        float iron = smoothstep(-.25,.27,grain+.63*chip.a-.34*flake);
        vec3 mineral = mix(vec3(.79,.91,1.06),vec3(1.26,1.09,.90),iron);
        mineral = mix(mineral,vec3(1.13,1.11,.71),heath);
        float tone = mix(vShore.w,.68,.32+.16*offshore);
        float value = clamp(1.+(.86*grain+1.23*flake)*(1.-.32*offshore),.36,1.82);
        diffuseColor.rgb *= mineral*tone*value*(1.-(.53-.16*offshore)*split);

        // Use the same three open-water reaches as the sea mesh. Fine
        // cracks wick water a little higher and stay dark as it drains.
        float level = mix(uReach.x,uReach.y,smoothstep(-55.,-28.,p.z));
        level = mix(level,uReach.z,smoothstep(-28.,-7.,p.z));
        float height = p.y-.086*split+.106*grain+.065*flake;
        float edge = height-level;
        vec2 trace = wetTrace(vec3(p.x,height,p.z),false);
        float film = clamp(trace.x,0.,1.)*(1.-smoothstep(1.4,1.55,height));
        float contact = 1.-smoothstep(.04,.41,edge);
        float fresh = film*(1.-smoothstep(.3,3.4,trace.y));
        diffuseColor.rgb *= (.79+.21*dry)*mix(vec3(1.),vec3(.52,.57,.63),max(contact,film));
        // Pockets of wash at the toe disappear before the horizon lifts.
        float wash = (1.-smoothstep(.036,.24,abs(edge-.035)))*smoothstep(.025,.29,grain+.76*flake);
        diffuseColor.rgb += (1.-offshore)*vec3(.065,.074,.092)*(wash+.13*fresh*ledge);
      `)
      .replace('#include <lights_fragment_end>', /* glsl */ `
        #include <lights_fragment_end>
        // The steep faces see open water to the horizon. Keep the sky
        // bounce in the dark side of the folds as the moon swings behind.
        reflectedLight.indirectDiffuse *= 2.08-.87*ledge;
        // The exposed quartz chips catch a little more of the direct key.
        float quartz = ledge*smoothstep(.16,.46,flake);
        reflectedLight.directDiffuse *= .81-.09*offshore+.19*quartz;
      `)
      .replace('#include <fog_fragment>', /* glsl */ `
        #include <fog_fragment>
        #ifdef USE_FOG
          // Salt spray stays low at the near reef. On the longer sightline
          // it softens the foot of the bluff more than the exposed crest.
          float above = edge+.62*grain;
          float foot = 1.-smoothstep(.05,1.25,above);
          float haze = .335-.21*smoothstep(.24,6.75,above);
          float spray = mix(.165*foot,haze,offshore)+.14*grain*foot;
          gl_FragColor.rgb = mix(gl_FragColor.rgb,fogColor,spray);

          // Feather only the lowest ledges of distant banks into the live sky.
          float mist = smoothstep(175.,234.,length(vViewPosition))
                     * (1.-smoothstep(-.08,1.31+.71*grain,p.y-level));
          gl_FragColor.a *= 1.-.85*mist;
        #endif
        // The grazing sea reads this image to recover the horizon. Keep
        // the entire trough but exclude the submerged skirt from that copy.
        // Use the true water level, independent of the textured wet edge.
        if (p.y < level-.08) discard;
      `)
  }
  return slate
}
