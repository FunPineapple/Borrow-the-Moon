import { addOctaves } from './octaves'
import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial,
  RepeatWrapping, Vector2, Vector3,
} from 'three'
import { ashlarFilm, ashlarLight, ashlarRelief } from './ashlarFilm'
import type { Context } from '../api'
import { wetHistoryGLSL, wetMap } from '../terrain/wetMap'

/** A repeating set of fields in linear space. R and G contain the slopes
 * of the exposed aggregate. B is the fine grain, A the slow erosion field.
 * Independent reframings make the same tile useful at very different scales. */
function weather() {
  const size = 256
  const values = new Float32Array(size * size)
  const data = new Uint8Array(size * size * 4)
  let seed = 77569
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296)
  const noise = new Float32Array(values.length)
  for (let i=0; i<noise.length; ++i) noise[i] = rand() - .5
  const at = (x: number, y: number) => (x & 255) + ((y & 255) << 8)
  const encode = (v: number) => Math.round(255 * Math.min(1, Math.max(0, .5 + v)))
  addOctaves(values, noise, side => .74 * (4 / side) ** .32)
  for (let i = 0; i < values.length; ++i) {
    const h = values[i], fleck = noise[(i+6139) & 65535]
    data[i*4+3] = encode(h)
    data[i*4+2] = encode(.77*fleck + .48*h)
    values[i] = h + .12*fleck - Math.max(.0, fleck - .38)*2.13
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = at(x,y)
    data[i*4] = encode(1.33 * (values[at(x-1,y)] - values[at(x+1,y)]))
    data[i*4+1] = encode(1.33 * (values[at(x,y-1)] - values[at(x,y+1)]))
  }
  const map = new DataTexture(data, size, size)
  map.name = 'Gatehouse | marine erosion and grain'
  map.wrapS = map.wrapT = RepeatWrapping
  map.minFilter = LinearMipmapLinearFilter
  map.magFilter = LinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

const base = /* glsl */ `
  // Work in rigid-part coordinates. Rust, grain and abrasion follow their
  // subjects when the pinion turns or the blade rises out of the water.
  vec3 p = vStock;
  vec2 uv = p.xy + p.z * vec2(.53, .82);
  vec4 grit = texture2D(uWeather, uv * 1.48);
  vec4 grain = texture2D(uWeather, mat2(3.2, -2.6, 2.6, 3.2) * uv);
  float wear = .57 * grain.a + .43 * grit.a;
  float speck = grit.b - .5;
  vec2 slope = (grit.rg + grain.rg - 1.);
  float relief = .28;
  float gloss = .51;
  float alloy = .03;
`

const finishes = {
  masonry: ashlarFilm,
  oak: /* glsl */ `
    vec2 fibre = vec2(p.x + .013 * grit.a + .0034 * grain.a, p.y + .88 * p.z);
    vec4 striae = texture2D(uWeather,fibre * vec2(6.72,.32));
    vec4 flake = texture2D(uWeather,vec2(p.x*3.95, p.y*.69));
    float edges = abs(fract(p.x/.171)-.5);
    float head = smoothstep(1.922,1.94,p.y);
    vec2 crosscut = vec2(fract(p.x/.171)*.171-.12,p.z+.053);
    float growth = length(crosscut)*550.+1.8*(striae.a-.5);
    float annual = sin(growth)*(1.-smoothstep(.8,3.1,fwidth(growth)));
    float split = smoothstep(.28,.53,edges);
    float paint = smoothstep(.684,.823,.39 * flake.a + .29 * striae.a +
       .19 * grit.b + .13 * grit.a + .065 * split + .09*(1. - smoothstep(.03,.48,p.y)));
    float strap = min(min(abs(p.y-.059),abs(p.y-.58)), min(abs(p.y-1.365),abs(p.y-1.875)));
    float ironBleed = (1.-smoothstep(.05,.21,strap)) * smoothstep(.23,.71,flake.a);
    vec3 oak = vec3(.201,.107,.045) * (.47 + striae.a);
    vec3 hull = mix(diffuseColor.rgb, oak, paint);
    hull *= .35 + .84*striae.a + .21*grain.a;
    hull *= 1.-.54*split;
    hull *= mix(vec3(1.),vec3(.63,.37,.21),ironBleed);
    hull *= mix(.61,1.1,smoothstep(.13,1.84,p.y));
    hull *= 1.-.42*(1.-smoothstep(.049,.103,strap));
    hull *= 1.-.39*(1.-smoothstep(.015,.092,abs(p.x+.248)))*smoothstep(.76,.917,p.y);
    vec3 endgrain = mix(hull,oak,.10+.63*striae.a) * (.87+.21*annual+.43*grit.b);
    diffuseColor.rgb = mix(hull,endgrain,head);
    slope = vec2((striae.r-.5)*1.4,.18*(striae.g-.5)) + .44*slope;
    gloss = clamp(.32 + .28*flake.a + .14*paint,.18,.79);
    relief = .44;
  `,
  iron: /* glsl */ `
    vec4 scale = texture2D(uWeather,uv*2.92);
    float pit = smoothstep(.47,.81, .48*scale.a + .24*grit.a + .28*grain.b);
    float chip = smoothstep(.80,.98,scale.b + .19*grain.a);
    vec3 steel = diffuseColor.rgb * (.61 + .83*grain.a);
    vec3 oxide = vec3(.153,.043,.011) * (.29 + 1.14*grit.a);
    diffuseColor.rgb = mix(steel, oxide, pit*.86) + vec3(.21,.13,.064)*chip;
    relief = .34 + .49*pit;
    gloss = .28 + .46*pit;
    alloy = .78 - .67*pit;
  `,
  bronze: /* glsl */ `
    // The turned rim has a round cross-section. Projection onto the
    // dominant planes keeps the patina from streaking at its silhouette.
    vec3 axes = abs(normalize(cross(dFdx(p),dFdy(p))));
    axes *= axes; axes *= axes;
    axes /= max(.0001,axes.x+axes.y+axes.z);
    grit = texture2D(uWeather,p.zy*1.48)*axes.x + texture2D(uWeather,p.xz*1.48)*axes.y +
      texture2D(uWeather,p.xy*1.48)*axes.z;
    grain = texture2D(uWeather,p.zy*3.97)*axes.x + texture2D(uWeather,p.xz*3.97)*axes.y +
      texture2D(uWeather,p.xy*3.97)*axes.z;
    slope = grit.rg+grain.rg-1.;
    speck = grit.b-.5;
    float rim = length(p.xy);
    float rubbed = smoothstep(.43,.50,rim) * smoothstep(-.02,.042,p.z);
    bloom = smoothstep(.52,.78,.49*grain.a + .28*grit.a + .23*grain.b - .14*rubbed);
    float dents = smoothstep(.65,.85,grit.b + .27*grain.a);
    vec3 verdigris = vec3(.029,.154,.102)*(.47+.96*grain.a);
    vec3 copper = diffuseColor.rgb * (.75+.59*grain.a+.18*grit.a+.35*speck);
    diffuseColor.rgb = mix(copper,verdigris,bloom*.89) * (1.-.50*dents);
    gloss = clamp(.28+.34*bloom+.16*dents+.17*speck-.103*rubbed,.16,.71);
    alloy = .69-.53*bloom;
    relief = .106 + .21*bloom;
    // The crank's turned hardwood sleeve lies between two brass ferrules.
    float grip = smoothstep(.34,.45,rim)*smoothstep(.097,.107,p.z)*(1.-smoothstep(.222,.237,p.z));
    float veins = texture2D(uWeather,vec2(6.8*(p.x+.39*p.y),.47*p.z+.02*grain.a)).a;
    vec3 handle = diffuseColor.rgb * vec3(.96,.69,.50) * (.48+veins);
    diffuseColor.rgb = mix(diffuseColor.rgb,handle,grip);
    gloss = mix(gloss,.39+.23*veins,grip);
    alloy *= 1.-.96*grip;
  `,
}

const glint = /* glsl */ `
  vec3 eye = normalize(vViewPosition);
  float edge = 1.-min(1.,abs(dot(normal,eye)));
  float grazed = edge*edge;
  // A dim glancing reflection of the dusk sky catches the polished
  // shoulders of the wheel. The waterward side picks up a colder blue.
  vec3 ray = reflect(-eye,normal)*mat3(viewMatrix);
  vec3 glimmer = mix(vec3(.061,.082,.16),vec3(.184,.129,.176),smoothstep(-.12,.11,ray.y));
  float horizon = 1.-smoothstep(.033,.51,abs(.075-ray.y));
  glimmer += horizon*vec3(.34,.213,.134);
  // The sweep locates the grip. The polished crown picks up the sharp
  // return from the horizon, the oxide and timber only its broad skirt.
  vec2 off = vStock.xy - uGlint.xy;
  float r2 = dot(off,off);
  float polish = alloy*(1.-.58*gloss);
  float catchLight = (.23+.64*polish)*exp(-46.*r2)
    + polish*(1.17+3.67*horizon+1.13*grazed)*exp(-420.*r2);
  totalEmissiveRadiance += vec3(1.,.71,.34) * uGlint.z * catchLight
    * smoothstep(.18,.80,diffuseColor.r) * (.39+.61*abs(normal.z));
  totalEmissiveRadiance += vec3(.19,.106,.041)*grazed*(.3+.7*grain.a)
    + glimmer*(.19+.81*grazed)*alloy*(1.-.47*bloom);
`

// The three gate fittings use the same stock coordinates and lighting.
// Select their finish once per draw. The stonework has its own vertex
// layout and keeps its separate ashlar program.
const fitting = { oak: 0, iron: 1, bronze: 2 } as const
const hardware = base + /* glsl */ `
  float bloom=0.;
  if(uPart==${fitting.oak}){${finishes.oak}}
  else if(uPart==${fitting.iron}){${finishes.iron}}
  else {${finishes.bronze}}
`

export function gateFinish(ctx: Context) {
  const noise = weather()
  const spark = new Vector3()
  const heads = new Vector2()
  function build(kind: keyof typeof finishes) {
    const material = new MeshStandardMaterial({ vertexColors:true })
    const stone = kind === 'masonry'
    material.name = 'Court • ' + kind
    if(stone)material.onBeforeRender=()=>{heads.set(ctx.sim.sea,ctx.sim.court)}
    material.customProgramCacheKey = () => stone ? 'gatehouse.masonry' : 'gatehouse.fittings'
    material.onBeforeCompile = shader => {
      if (stone) shader.uniforms.uWallHeads = {value:heads}
      else shader.uniforms.uPart = {value:fitting[kind]}
      shader.uniforms.uWeather = {value:noise}
      shader.uniforms.uGlint = {value:spark}
      shader.uniforms.uWetHistory = {value:wetMap(ctx.sim)}
      const varyings = stone ? 'varying vec3 vStock, vAshlar;\n' : 'varying vec3 vStock, vGrainU, vGrainV;\n'
      shader.vertexShader = (stone ? 'attribute vec3 ashlar;\n' : '') + varyings + shader.vertexShader.replace(
        '#include <begin_vertex>', stone ? '#include <begin_vertex>\nvStock=position; vAshlar=ashlar;' : `#include <begin_vertex>
        vStock=position;
        vGrainU=mat3(modelViewMatrix)*vec3(1.,0.,.53);
        vGrainV=mat3(modelViewMatrix)*vec3(0.,1.,.82);`)
      shader.fragmentShader = (stone ? 'uniform vec2 uWallHeads;\n' : 'uniform int uPart;\n') + varyings + `
        uniform vec3 uGlint;
        uniform sampler2D uWeather;
      ` + wetHistoryGLSL + shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + (stone ? finishes.masonry : hardware))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gloss;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=alloy;')
        .replace('#include <normal_fragment_maps>', stone ? ashlarRelief : `
          vec3 gritSlope = slope.x * vGrainU + slope.y * vGrainV;
          normal = normalize(normal + (gritSlope - normal * dot(normal,gritSlope)) * relief);
        `)
        .replace('#include <emissivemap_fragment>', stone ? '' : `if(uPart==${fitting.bronze}){${glint}}`)
      if(stone)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_end>',ashlarLight)
    }
    return material
  }
  const masonry = build('masonry'), steel = build('iron'), oak = build('oak'), brass = build('bronze')
  brass.emissive.setHex(0xdd6a16)
  return {
    masonry, steel, oak, brass, spark,
    dispose() {
      for (const mat of [masonry,steel,oak,brass]) mat.dispose()
      noise.dispose()
    },
  }
}
