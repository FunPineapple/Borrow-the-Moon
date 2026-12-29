import {
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping,
  type MeshStandardMaterial,
} from 'three'
import { laidHemp } from '../cordage'

/** One small linear texture for all the harbour joinery. R is growth rings,
 * G is pitting, B is rain/runoff and A stores a broad-scale erosion field.
 * Pack the channels independently, so bronze, timber and canvas can share it.
 * All octaves tile, including the grain where it bends around a knot. */
export function timberGrain() {
  const n = 256
  const out = new Uint8Array(n*n*4)
  let state = 41999
  const values = Float32Array.from({length: n*n}, () => {
    state = Math.imul(state,1664525) + 1013904223 | 0
    return (state >>> 0) / 4294967296 - .5
  })
  const noise = (u:number,v:number,w:number,h:number) => {
    const x = (u + 4) * w, y = (v + 4) * h
    const i = x | 0, j = y | 0, a = x-i, b = y-j
    const i0 = i%w, i1 = (i+1)%w, j0 = (j%h)*256, j1 = ((j+1)%h)*256
    return (values[i0+j0]*(1-a)+values[i1+j0]*a)*(1-b)
      + (values[i0+j1]*(1-a)+values[i1+j1]*a)*b
  }
  const pack = (s:number) => Math.min(255,Math.max(0,Math.round(255*(.5+s))))
  for (let j=0;j<n;j++) for (let i=0;i<n;i++) {
    const x = i/n, y = j/n, p = i+j*n, r = values[p]
    const patch = noise(x,y,6,8)*.62 + noise(x,y,14,18)*.36
    const pit = noise(x,y,38,46)*.71 + noise(x,y,104,97)*.63 + r*.41
    const scar = noise(x,y,87,5)*.54 + noise(x,y,45,7)*.56 + noise(x,y,22,4)*.23
    const dx=x-.35, dy=y-.66, distance = dx*dx*7+dy*dy*9
    const knot = Math.max(0,1-distance*7)**3
    const ring = Math.sin(133*distance)*knot
    const v = y + noise(x,y,5,6)*.038 + .094*Math.sin(dy*19)*knot
    const ray = noise(x,v,12,129)*.95+noise(x,v,4,38)*.62 + noise(x,v,47,244)*.42
    const crack = Math.max(0, noise(x,v,7,144)-.285)*2.8
    out[p*4] = pack(ray + .18*ring + r*.12 - .37*knot - crack)
    out[p*4+1] = pack(pit)
    out[p*4+2] = pack(scar + r*.14)
    out[p*4+3] = pack(patch+.32*pit+.1*scar)
  }
  const texture = new DataTexture(out,n,n)
  texture.name='Split oak / chipped paint / brine / erosion'
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.generateMipmaps = true
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

export const STENCIL=-1, OAK=0, ENAMEL=1, IRON=2, BRONZE=3, CORD=4, STONE=5, LEATHER=6, CANVAS=7, TOW=8

// Iron straps clamp the first and last pairs of frames and the frame ahead of
// the rowing seat. Let rain carry oxide down over several laps. Broad clouds
// of patina cross the board edges, while pinholes follow the local fibres.
// Coordinates are local to the hull and independent of roll and tide.
const paintRunoff = /* glsl */ `
  if (board>.5) {
    float section = (vClinker.z*uGunwale.w+.5)*uStations;
    float strap = min(abs(section-3.), abs(section-uStations+3.));
    strap = min(strap,abs(section-.5*uStations-1.));
    float pin = abs(fract(.5*section)-.5)*2.;
    vec4 wash = texture2D(map, vClinker.zy*vec2(.303,.639)+vec2(.08,sign(vClinker.x)*.17));
    float scale = uGunwale.y / uStations;
    float spray = wash.b-.5;
    float fouled = clamp(.78-wash.a+.46*spray+.4*(.5-stain),0.,1.);
    float width = min(.043,.5*fwidth(section)*scale);
    float run = 1.-smoothstep(.012,.053+width,abs(pin*scale+.032*spray));
    float clampMark = 1.-smoothstep(.022,.092+width,strap*scale);
    float oxide = (.18+.91*fouled)*(.51*run+.61*clampMark);
    float salt = 1.-smoothstep(.015,.31,vClinker.y-.091*spray);
    float fleck = smoothstep(.59,.77,fouled+.1*salt);
    diffuseColor.rgb *= .98 + .78*(wash.a-.5);
    diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.23,.129,.067),
      min(.86,.7*oxide+.4*fleck*salt));
    diffuseColor.rgb *= 1.-min(.53,(.61*pin+.35)*oxide+.29*fouled*salt);
    // The rolled upper edge stays shaded by the lap above. Only the
    // exposed lower arris catches a narrow, scuffed line in raking light.
    float hem = smoothstep(.57,.98,vFinish.y);
    float tip = smoothstep(.77,.99,-vFinish.y);
    diffuseColor.rgb *= 1.-.41*hem;
    diffuseColor.rgb += vec3(.055,.042,.026)*tip*(.38+.52*stain);
    height += .091*(tip-hem)-.17*fleck;
    abrasion += .13*oxide-.047*(1.-fouled);
  }
`

/** The same batch handles painted strakes, oiled thwarts, iron fastenings
 * and spliced rope. Coordinates follow the direction of each board. */
export function weather(material: MeshStandardMaterial, texture: DataTexture) {
  material.map = texture
  const wet = !!material.userData.hull
  const previous = material.onBeforeCompile
  material.onBeforeCompile = (s, renderer) => {
    previous.call(material,s,renderer)
    s.vertexShader = 'attribute vec2 stock; varying vec2 vFinish;\n' + s.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vFinish = stock;')
    if (wet) {
      s.uniforms.uStations = { value: material.userData.stations }
      // Apply the actual paint first. Bare wood exposed by a chip and oxide
      // streaks have their own colours, even on the darkest blue planks.
      s.fragmentShader = s.fragmentShader
        .replace('#include <color_fragment>', '')
        .replace('#include <map_fragment>', '#include <color_fragment>\n#include <map_fragment>')
    }
    s.fragmentShader = (wet ? 'uniform float uStations;\n' : '') + laidHemp + 'varying vec2 vFinish;\n' + s.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        // The first component identifies the material.
        // The other interpolant measures distance to a lap or bevel.
        float board = vFinish.x;
        // The painter runs through the cork sleeve. Its chipped paint
        // stays put on the sleeve as the strands slide through it.
        bool cord = board > 7.5 || (board > 3.5 && board < 4.5 && vFinish.y > .5);
        float paid = vMapUv.x*(vFinish.y < 0. ? .238 : .173);
        vec2 layUV = vMapUv;
        if (board > 7.5 && vFinish.y < 8.) layUV.x = paid/.204;
        vec2 stockUV = vec2(board > 8.02 ? (-vFinish.y-.4)*3.6 : vMapUv.x, vMapUv.y);
        // Fine grain follows the counter-twist of the yarn. A complete
        // turn returns to the same texel at the seam of the tube.
        if (cord && board <= 8.02)
          stockUV = vec2(.21*layUV.x-layUV.y, .46*layUV.x+layUV.y);
        vec4 surface = texture2D(map,stockUV);
        vec4 scab = texture2D(map,stockUV*(cord ? vec2(4.,3.) : vec2(3.73,2.87))+vec2(.17,.31));
        float endgrain = abs(vFinish.y);
        float nick = smoothstep(.72, .98, endgrain);
        float grainR = surface.r*.71 + scab.r*.29;
        float pock = surface.g*.58 + scab.g*.42;
        float stain = .76*surface.a + .24*scab.a;
        float height = pock-.5;
        float ironwork = 0.;
        float abrasion = 0.;
        if (board < 1.5) {
          // Registration and strakes share enamel. Oxide runoff belongs
          // to the hull behind the raised port stencil.
          float enamel = step(.5,abs(board));
          float streak = surface.b*.7+scab.b*.3;
          float gouge = .42*stain + .26*pock + .24*grainR + .08*streak;
          float worn = .102*nick + .05*(streak-.5);
          float missing = 1.-smoothstep(.282,.354,gouge-worn);
          float grime = smoothstep(.50,.765,stain+.18*(streak-.5));
          float pores = (grainR-.5)*.88 + (scab.g-.5)*.25;
          float light = 1.01 + pores*(1.24-.58*enamel) + (stain-.5)*.74;
          diffuseColor.rgb *= light * (1.-grime*.33);
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.146,.089,.066)*light,missing*enamel*.95);
          diffuseColor.rgb += vec3(.105,.079,.056)*smoothstep(.72,.92,grainR+.092*nick)*(.74-.31*enamel);
          diffuseColor.rgb *= 1.-.41*nick*step(.01,vFinish.y);
          diffuseColor.rgb *= 1.-.36*(1.-smoothstep(.12,.39,streak))*(.5+grime);
          height = (grainR-.5)*.75 + (pock-.5)*.35 - .38*missing;
          abrasion = .32*(grainR-.5) + .14*missing;
          ${wet ? paintRunoff : ''}
        } else if(board < 3.5) {
          float bronze = step(2.5,board);
          float corrosion = smoothstep(.31,.63,stain+.26*(pock-.5));
          vec3 oxide = mix(vec3(.157,.065,.018),vec3(.08,.147,.126),bronze);
          diffuseColor.rgb *= .78+.82*pock;
          diffuseColor.rgb = mix(diffuseColor.rgb,oxide*(.46+.8*scab.g),corrosion*.84);
          diffuseColor.rgb += vec3(.22,.17,.105)*smoothstep(.76,.92,pock+.087*nick);
          ironwork = .73 - .61*corrosion;
          abrasion = -.21 + .29*corrosion + .26*(pock-.5);
          height += .22*corrosion;
        } else if (cord && board <= 8.02) {
          vec3 fibre = hemp(layUV,stain);
          // Signed distance in metres survives interpolation through a
          // mark even when both station rings lie well outside the band.
          // Keep the winding phase continuous as it crosses the traveller.
          float bind = 0.;
          float plies = 0.;
          if (board > 7.5) {
            // The heavy line has about 3 mm of relief from crown to
            // groove. Let that slope turn the light across each strand.
            // Keep the fine grain shallow, including under the whipping.
            fibre.y += 1.16*(fibre.y-.22*(stain-.5));
            fibre.x = mix(.86,fibre.x,.79)*(.89+.22*surface.b);
            fibre.z = 1.37*fibre.z-.058;
            bool fixedEye = vFinish.y>=8.;
            float bearing = fixedEye ? vFinish.y-8. : paid;
            float edge = abs(abs(bearing)-.074)-.024;
            if (!fixedEye)
              edge = min(edge,min(abs(paid-1.25)-.017,abs(paid-3.8)-.020));
            float pitch = bearing*224.-vMapUv.y;
            float width = fwidth(bearing);
            float feather = min(.019,.0015+.46*width);
            bind = (1.-smoothstep(-feather,feather,edge))*(1.-smoothstep(.021,.081,width));
            plies = cos(pitch*6.2831853)*(1.-smoothstep(.15,.66,fwidth(pitch)));
            // Differentiate only the unfiltered relief in the normal pass.
            float wound = 1.-smoothstep(-.002,.002,edge);
            fibre.y = mix(fibre.y,.12+.064*cos(pitch*6.2831853),wound);
          }
          float grease = smoothstep(.58,.78,stain+.27*(pock-.5));
          float scuff = smoothstep(.61,.78,.57*grainR+.43*pock);
          diffuseColor.rgb *= mix(fibre.x,.33+.115*plies+.11*scuff,bind)
            * (.92+.41*(pock-.5)+.58*(grainR-.5));
          diffuseColor.rgb *= mix(vec3(1.),vec3(.57,.48,.38),grease);
          height = fibre.y+.29*(grainR-.5)-.12*scuff;
          abrasion = fibre.z-.14*grease-.075*bind+.08*scuff;
        } else if (board > 8.02) {
            // A brushed chalk band across the middle of an old red buoy.
            // Bare cork shows through on the shoulder. Tarred twine beds
            // against both bevels where the rope enters the bore.
            float along = abs(vFinish.y+.4);
            float rubbed = smoothstep(.076,.127,along+.018*(stain-.5));
            float collar = smoothstep(.124,.132,along);
            float band = 1.-smoothstep(.029,.034,along+.009*(stain-.5)+.003*(grainR-.5));
            vec3 shell = mix(vec3(.55,.077,.036),vec3(.91,.746,.506),band);
            float chip = 1.-smoothstep(.292,.402,.56*pock+.44*stain-.114*rubbed);
            float winding = cos(1390.*along+6.2831853*vMapUv.y);
            float detail = winding*(1.-smoothstep(.0008,.003,fwidth(along)));
            vec3 binding = vec3(.18,.102,.054)*(.94+.42*detail);
            vec3 paint = mix(shell,vec3(.35,.179,.081),chip);
            diffuseColor.rgb = mix(paint*(1.-.28*rubbed),binding,collar)
              * (.97+.68*(pock-.5)+.39*(stain-.5));
            height = .61*(pock-.5)-.34*chip+collar*.26*winding;
            abrasion = -.27+.24*chip+.25*collar-.14*(stain-.5);
        } else {
          float fibre = (grainR-.5)*.58;
          diffuseColor.rgb *= .96+.62*(stain-.5)+.58*(pock-.5)+fibre;
          abrasion = .082+.15*(pock-.5);
          height += fibre;
        }
      `)
      .replace('#include <metalnessmap_fragment>', /* glsl */ `
        #include <metalnessmap_fragment>
        metalnessFactor = max(metalnessFactor,ironwork);
        roughnessFactor = clamp(roughnessFactor+abrasion,.195,.94);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        // Surface gradient in view space. The derivative is attenuated
        // by projected size to avoid sparkling in the long opening view.
        vec3 sx = dFdx(-vViewPosition);
        vec3 sy = dFdy(-vViewPosition);
        vec3 rx = cross(sy,normal);
        vec3 ry = cross(normal,sx);
        float det = dot(sx,rx);
        vec3 grad = dFdx(height)*rx + dFdy(height)*ry;
        if (cord && board <= 8.02)
          grad *= 1.-smoothstep(.11,.64,3.*fwidth(layUV.x-layUV.y));
        if (board > 8.02)
          grad *= 1.-smoothstep(.001,.004,fwidth(vFinish.y));
        normal = normalize(normal - .00136*sign(det)*grad/max(abs(det),1.e-7));
      `)
  }
  // The hull wet-line variant has distinct uniforms and code.
  material.customProgramCacheKey = () => wet ? 'fishing-hull-v4' : 'harbour-fittings-v3'
}
