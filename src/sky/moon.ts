import {
  DataTexture, DefaultLoadingManager, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RGFormat, UnsignedByteType,
} from 'three'
import { readMap } from '../mapPacking'

// Orthographic lunar atlas. R stores basalt coverage, G relief + young ejecta,
// BA are independent noise fields for the rilled borders of the seas.
function impactAtlas() {
  const N = 512
  const bytes = new Uint8Array(N * N * 4)
  let seed = 77605
  function rand() {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
  for (let i = 0; i < bytes.length; i += 4) {
    bytes[i + 1] = 107
    bytes[i + 2] = 256 * rand()
    bytes[i + 3] = 256 * rand()
  }

  // Project circular features tangent to a sphere onto the visible hemisphere.
  // The long axis stays tangent to the limb as the short axis foreshortens.
  function stamp(x: number, y: number, radius: number, strength: number, sea = false) {
    const d = Math.hypot(x, y)
    const nx = x / (d || 1), ny = y / (d || 1)
    const slope = 1 / Math.sqrt(Math.max(.034, 1 - d*d))
    const r = radius * N / 2
    const cx = (x+1)*N/2 - .5, cy = (y+1)*N/2 - .5
    const extent = 1.35 * r
    const left = Math.max(0, Math.floor(cx - extent))
    const top = Math.max(0, Math.floor(cy - extent))
    const right = Math.min(N-1, cx + extent)
    const bottom = Math.min(N-1, cy + extent)
    for (let v = top; v <= bottom; v++) {
      for (let u = left; u <= right; u++) {
        const a = (u - cx) / r, b = (v - cy) / r
        const axis = (nx*a + ny*b) * slope
        const side = nx*b - ny*a
        const t = Math.sqrt(axis*axis + side*side)
        const at = (v*N + u) * 4
        if (sea) {
          const coast = Math.min(1, Math.max(0, (1.18-t)*4.23))
          bytes[at] = Math.max(bytes[at], strength*255*coast)
        } else if (t < 1.35) {
          const light = .5*a + .6*b
          const rim = Math.max(0, 1 - Math.abs(t-.83) * 3.4)
          const wall = Math.max(0, 1 - Math.abs(t-.52) * 3.6)
          const peak = Math.max(0, 1-t*5.5)
          const relief = rim*(.634+.86*light) + wall*(-.25-light) + peak*.18 + .045
          bytes[at+1] = Math.max(0, Math.min(255, bytes[at+1] + strength * relief * 127))
        }
      }
    }
  }
  // Hand-authored near side. Evokes the lunar geography without a raster source.
  const seas = [
    // Western basin and the north-south crescent of Oceanus Procellarum.
    [-.295,.401,.258,.91], [-.39,.44,.203,.88], [-.18,.36,.135,.80],
    [-.478,.287,.195,.81], [-.638,.356,.17,.75], [-.706,.199,.247,.74],
    [-.756,.036,.21,.65], [-.575,.128,.173,.84], [-.483,.048,.19,.72],
    [-.7,-.155,.175,.79], [-.56,-.15,.185,.72], [-.386,-.166,.136,.81],
    [-.23,-.20,.124,.82], [-.315,-.245,.105,.87], [-.25,-.315,.129,.76],
    [-.538,-.392,.13,.83], [-.62,-.363,.078,.85], [-.799,-.42,.121,.62],
    [-.061,.154,.143,.60], [.025,.084,.069,.52], [-.159,.044,.085,.61],
    // Eastern maria. Dark round plains of very different ages, with
    // irregular joined bays at the edges and gaps between mountain chains.
    [.213,.395,.192,.91], [.16,.322,.116,.93],
    [.426,.161,.194,.91], [.328,.11,.114,.95], [.55,.133,.114,.81],
    [.763,.281,.155,.99], [.443,-.153,.113,.88], [.583,.009,.068,.76],
    [.644,-.11,.146,.72], [.618,-.221,.102,.69], [.742,-.068,.083,.69],
    [.743,.525,.059,.58], [.866,.164,.079,.45], [.844,-.077,.1,.62],
    // Fractured narrow northern plain and pockets of older exposed crust.
    [-.49,.721,.084,.55],[-.34,.792,.056,.64],[-.41,.772,.092,.58],
    [-.225,.756,.067,.64],[-.157,.8,.093,.62],[-.104,.794,.068,.49],
    [-.05,.799,.09,.54],[.046,.802,.082,.46],[.146,.799,.079,.54],
    [.205,.769,.087,.48],[.255,.74,.056,.39],[.34,.746,.086,.48],
    [.485,.646,.045,.34],[-.081,.574,.043,.53],[-.162,.504,.049,.59],
    [-.692,-.645,.084,.45],[.64,-.608,.077,.48],[-.42,-.282,.058,.52],
  ]
  for (const [x, y, r, strength] of seas) {
    stamp(x,y,r,strength,true)
    for (let j=0; j<21; j++) {
      const theta = rand()*Math.PI*2, s = rand()*.97*r
      stamp(x+s*Math.cos(theta), y+s*Math.sin(theta), r*(.07+.43*rand()), strength*rand(), true)
    }
  }

  // Long, broken fans of ray material laid down along great circles.
  function rays(x: number, y: number, count: number, length: number) {
    const z = Math.sqrt(1-x*x-y*y)
    for (let i=0; i<count; i++) {
      const angle = rand()*Math.PI*2, end = length*(.16 + rand()*.84)
      const dx = Math.cos(angle), dy = Math.sin(angle)
      const tangent = (x*dx + y*dy)/(z+1)
      const sx = dx - x*tangent, sy = dy - y*tangent
      const spread = rand()*.044, gain = (22+rand()*43) * (.72 + .28*length)
      for (let t=0; t<end; t+=.0021) {
        const jitter = (rand()-.5)*(.004 + spread*t)
        const s = Math.sin(t), c = Math.cos(t)
        if (z*c - (x*dx+y*dy)*s < 0) break
        const flux = gain*(1-t/end)*rand()
        if (t < .026*length) continue
        const px = Math.floor((1+x*c+sx*s-jitter*dy)*N/2)
        const py = Math.floor((1+y*c+sy*s+jitter*dx)*N/2)
        if (px < 0 || py < 0 || px >= N || py >= N) continue
        const k = (py*N+px)*4+1
        bytes[k] = Math.min(255, bytes[k] + flux)
      }
    }
  }
  rays(.1,-.676, 66,1.93)
  rays(-.384,-.04, 45,.7)
  rays(-.73,.15, 36,.44)
  rays(.3,.28, 12,.28)
  for (let i=0; i<6875; i++) {
    const theta = rand()*Math.PI*2, z = rand()
    const d = Math.sqrt(1-z*z)
    const x = Math.cos(theta)*d, y = Math.sin(theta)*d
    const index = 4*(Math.floor((y+1)*N/2)*N + Math.floor((x+1)*N/2))
    if (rand() < bytes[index]/250) continue
    stamp(x, y, .003+.024*Math.pow(rand(),8), .15+.72*rand())
  }
  stamp(.10,-.676,.038,1.44)
  stamp(-.384,-.04,.032,1.29)
  stamp(-.73,.15,.022,1.25)
  stamp(.3,.28,.017,.64)
  stamp(-.087,.714,.033,.83)
  stamp(-.154,-.754,.052,.65)
  stamp(.272,-.346,.054,.76)
  stamp(.097,-.184,.042,.71)
  stamp(-.513,.396,.021,.74)
  stamp(.725,-.459,.033,.67)
  stamp(-.043,-.358,.033,.69)
  stamp(.77,.294,.016,.97)
  const map = new DataTexture(bytes,N,N,RGBAFormat,UnsignedByteType)
  map.name = 'Basalt, highlands and ejecta'
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

/** The caller projects each world ray onto the moon's east and north axes.
 * This pass returns scene-linear radiance. The sky handles coverage, atmospheric
 * scattering around the disc and cloud extinction in front of it. */
export function makeMoon(low: boolean) {
  // A stalled, truncated or unavailable survey still gets a complete moon.
  // Build that substitute only if an actual draw needs it. Shader warm-up
  // can proceed while the browser streams the survey with the other maps.
  const lunarAtlas: {value: DataTexture | null} = {value: null}
  const samples = {value: 0}
  const size = low ? 288 : 576
  const file = low ? 'lunar-low.bin' : 'lunar.bin'
  const url = import.meta.env.BASE_URL+'sky/'+file
  DefaultLoadingManager.itemStart(url)
  void readMap(url,'lunar',low).then(buffer => {
    if (buffer.byteLength!==size*size*2) return
    const survey = new DataTexture(buffer,size,size,RGFormat)
    survey.name = 'Lunar albedo and relief'
    survey.magFilter = LinearFilter
    survey.minFilter = LinearMipmapLinearFilter
    survey.generateMipmaps = true
    survey.needsUpdate = true
    lunarAtlas.value?.dispose()
    lunarAtlas.value = survey
    samples.value = size
  }).catch(()=>DefaultLoadingManager.itemError(url))
    .finally(()=>DefaultLoadingManager.itemEnd(url))
  const shader = /* glsl */ `
    uniform sampler2D lunarAtlas;
    uniform float lunarSamples;

    vec2 lunarGrain(vec2 q) {
      return textureLod(lunarAtlas, q / 512. + .5, 0.).ba - .5;
    }

    float approximate(vec2 uv, float mu) {
      // Keep small craters stable as the lens changes. Each derivative
      // is measured in atlas texels per screen pixel.
      float footprint = 256. * max(length(dFdx(uv)), length(dFdy(uv)));
      float lod = log2(max(1., footprint));
      float detail = 1. - .68 * smoothstep(1.85, 5., footprint);
      vec2 q = uv / (.79 + .21 * mu);
      vec2 s = lunarGrain(q*7.1) + .64*lunarGrain(q*17.7) + .47*lunarGrain(q*38.1);
      vec2 f = detail * (lunarGrain(q*85.3)${low ? '' : ' + .63*lunarGrain(q*165.)'});
      vec2 t = .5 + .5*uv;
      float basalt = textureLod(lunarAtlas, t + .028*s + .008*f, lod+.22).r;
      float relief = textureLod(lunarAtlas, t + .001*f, lod).g - .42;
      float lunar = .56 - .454*basalt + (.16*s.x + .17*s.y + .189*f.y) * (1.12-.43*basalt);
      lunar += 1.53*relief + .038*uv.y - .045*(1.-mu);
      return lunar;
    }

    vec3 lunarSurface(vec2 uv, float elevation) {
      float r2 = dot(uv, uv);
      float mu = sqrt(max(0., 1. - r2));
      vec3 normal = vec3(uv, mu);
      float lunar;
      if(lunarSamples>0.) {
        float footprint=.5*lunarSamples*max(length(dFdx(uv)),length(dFdy(uv)));
        float lod=max(0.,log2(max(.01,footprint))-.19);
        vec2 q=.5+.5*uv;
        vec2 survey=textureLod(lunarAtlas,q,lod).rg;
        float surround=textureLod(lunarAtlas,q,min(3.2,lod+1.76)).r;
        // Bright uplands lose much of their small relief in the
        // highlight roll-off. Resolve the survey's local slope there
        // while keeping the basalt plains comparatively smooth.
        float relief=.596+.141*(1.-mu)+.248*surround;
        lunar=.006+.803*survey.r+.634*(survey.r-surround)+relief*(survey.g-.5);
      } else lunar=approximate(uv,mu);
      vec3 rock = mix(vec3(.109,.085,.126), vec3(2.34,2.005,1.833),
                      pow(clamp(lunar,0.,1.),1.47));

      // Keep the near side facing us. A small change in phase over the
      // western arc moves the terminator without turning the survey.
      // Use the sky bearing, independent of the lens and the camera pan.
      vec2 phase = vec2(.241,.136) + moon.xy * vec2(.386,.31);
      float incidence = max(0., dot(normal, normalize(vec3(phase,1.))));
      float ls = 2.*incidence / (mu + incidence + .035);
      rock *= .261 + .41*ls + .546*incidence;
      rock *= 1. - .18*exp(-7.*mu);

      // A longer slant path favours amber at the low edge of the disc.
      // The finite horizon column models a shallow, curved atmosphere.
      float h = max(0.,elevation);
      float airMass = .052 * inversesqrt(.0036 + h*h);
      vec3 transmission = exp(-airMass * vec3(.112,.463,1.035));
      // The slant path changes immediately. Adaptation to the last
      // warm light uses the same slower tide response as the vault.
      float silver = dusk + .78 * borrowed * (1. - dusk);
      vec3 balance = mix(vec3(1.168,1.146,1.272), vec3(.929,1.136,1.675), silver);
      vec3 twilight = mix(vec3(.192,.049,.034), vec3(.058,.043,.084), silver);
      return rock * transmission * balance + twilight * airMass;
    }
  `
  return {
    uniforms: { lunarAtlas, lunarSamples:samples },
    shader,
    prepare() {
      lunarAtlas.value ??= impactAtlas()
    },
    dispose() {
      // Context restoration reuses this CPU data, including a late survey.
      lunarAtlas.value?.dispose()
    },
  }
}
