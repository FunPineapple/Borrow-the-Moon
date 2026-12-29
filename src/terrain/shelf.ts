import { getWeather } from '../sky/weather'
import {
  BufferAttribute, BufferGeometry, InstancedMesh, Mesh, MeshStandardMaterial, Vector4,
  type DataTexture,
} from 'three'
import type { Context } from '../api'
import { BOATS, COURT, roadWidth, roadX, seabed } from '../layout'
import { wetHistoryGLSL, wetMap, shoreMemory } from './wetMap'
import { graniteUniform } from './quayhouse/surfaces'
import { pane } from '../water/pane'
import { transmission } from '../water/transmission'
import { hullFrames, hullProjection, shelfHull, skiffFootprint } from '../boats/footprint'
import { pressureField, pressureGLSL } from '../boats/pressure'

function axis(start: number, segments: [number, number][]) {
  const values = [start]
  for (const [end, step] of segments) {
    const count = Math.ceil((end-start)/step)
    for (let i=1; i<=count; ++i) values.push(start + i/count * (end-start))
    start = end
  }
  return values
}

/** One unbroken grid. Spend the vertices around the nearest boat, causeway
 * and sluice, then progressively spread the rows under deeper open water. */
export function shelfAxes(low: boolean) {
  const spacing = low ? 0.32 : 0.20
  // Resolve the submerged crest through x=31 and descend before the
  // chart ends at x=34. Keep the same thirteen intervals beyond x=23.
  const xs = axis(-56, [[-17, 4], [-8, .63], [10, spacing], [23, low?.64:.35],
    [31, .8], [34, 3], [60, 13]])
  const zs = axis(-96, [[-61, 3], [-36, low?.86:.52], [-13, low?.5:.275], [-7, spacing], [7, spacing], [21, 2]])
  // The tide can leave just a few millimetres in the nearest berth.
  // Preserve the original survey lines and concentrate extra samples
  // across its rim. The shingle pass shares this exact triangulation.
  function lip(axis: number[], lowEdge: number, highEdge: number) {
    for (let i = axis.length-2; i >= 0; --i) {
      const a = axis[i], b = axis[i+1], centre = (a+b)*.5
      if (centre >= lowEdge && centre <= highEdge) {
        axis.splice(i+1, 0, (2*a+b)/3, (a+2*b)/3)
      }
    }
  }
  lip(xs, -3.4, -2.2)
  lip(zs, -5, -3)
  return {xs,zs}
}

// Sample both banks of each runnel. The nearest berth has a much
// finer grid than the outer rocks, so measure the spans in metres.
// Concave channels collect a skin of water after the ebb. Convex
// ridges expose resistant rock and broken shell.
function bankProfile(xs:number[],zs:number[],p:Float32Array,field:Uint8Array) {
  function ends(axis:number[],span:number) {
    const lo=new Uint16Array(axis.length), hi=new Uint16Array(axis.length)
    for(let i=0,j=0,k=0;i<axis.length;++i){
      while(j+1<i&&axis[i]-axis[j+1]>span)++j
      while(k+1<axis.length&&axis[k]-axis[i]<span)++k
      lo[i]=j; hi[i]=k
    }
    return {lo,hi}
  }
  const stride=3*xs.length
  for(let pass=0;pass<2;pass++){
    const span=pass===0?.56:1.34
    const x=ends(xs,span), z=ends(zs,span)
    for(let j=1;j<zs.length-1;++j){
      const a=z.lo[j], b=z.hi[j]
      const s=span/(zs[j]-zs[a]), t=span/(zs[b]-zs[j])
      for(let i=1;i<xs.length-1;++i){
        const v=j*stride+i*3
        const y=p[v+1]
        if(y< -1.09||y>.40)continue
        const l=x.lo[i], r=x.hi[i]
        const w=(p[j*stride+l*3+1]-y)*span/(xs[i]-xs[l])
        const e=(p[j*stride+r*3+1]-y)*span/(xs[r]-xs[i])
        const n=(p[a*stride+i*3+1]-y)*s, f=(p[b*stride+i*3+1]-y)*t
        const depth=.43*(w+e+n+f)+.14*Math.max(Math.min(w,e),Math.min(n,f))
        field[v+1+pass]=128+Math.round(127*Math.max(-1,Math.min(1,depth*(pass===0?9:4.2))))
      }
    }
  }
}

// Seaward edges of the three beds below the market, in metres east
// and out from the quay. Simplified from 5 cm vertical cuts through
// the granite above the shelf on both tiers. The outfall and tide
// ladder cut back into the bed at x=3.1 and x=7.8.
const marketToe = [
  -6.9,.6, -6.5,3.25, -5.9,3.9, -5.1,4.95, -4.5,4.22, -3.7,4.63,
  -2.9,4.95, -2.3,4.46, -1.3,4.54, -.3,5.08, .56,4.51, .94,3.86,
  1.49,3.79, 1.73,3.27, 2.07,3.43, 2.89,2.98, 3.1,1.41,
  3.32,3.62, 4.09,4.53, 4.87,4.84, 5.34,4.53, 6.19,4.39, 7.26,3.65,
  7.81,2.7, 8.53,3.44, 9.14,3.55, 9.85,3.24, 10.66,2.16, 10.72,.6,
]

function marketShade(x:number,z:number) {
  // Use distance to the nearest segment so the shade wraps around
  // the projecting plates and falls away into the two narrow cuts.
  let r2=12
  for (let i=2; i<marketToe.length; i+=2) {
    const u=x-marketToe[i-2], v=z-marketToe[i-1]
    const dx=marketToe[i]-marketToe[i-2], dz=marketToe[i+1]-marketToe[i-1]
    if (u>=0 && u<=dx && v*dx<=u*dz) { r2=0; break }
    const t=Math.min(1,Math.max(0,(u*dx+v*dz)/(dx*dx+dz*dz)))
    r2=Math.min(r2,(u-t*dx)**2+(v-t*dz)**2)
  }
  return 1-.71*Math.exp(-.59*(r2+Math.max(0,.6-z)**2))
}

export function shelfGeometry(low: boolean, slabs: InstancedMesh[] = []) {
  const {xs,zs}=shelfAxes(low)
  // Pre-size the surveyed grid. Its AO and both bank spans share
  // three normalized bytes, leaving all survey positions in metres.
  const count=xs.length*zs.length
  const xyz=new Float32Array(count*3), moorings=new Float32Array(count)
  const Index=count>65535?Uint32Array:Uint16Array
  const indices=new Index(6*(xs.length-1)*(zs.length-1))
  const shadow=new Uint8Array(count*3).fill(128)
  let kIndex=0
  // Only the first two moorings stay put. Bake these broad ambient shadows,
  // then carry the third one with the skiff as the line comes in.
  const hulls = BOATS.slice(0,2).map(b => ({...b, c: Math.cos(b.yaw), s: Math.sin(b.yaw)}))
  for (let j=0; j<zs.length; ++j) {
    const z = zs[j], mid = roadX(z), half = roadWidth(z) * .5
    for (let i=0; i<xs.length; ++i) {
      const x = xs[i], y = seabed(x,z)
      const at=j*xs.length+i
      xyz[at*3]=x; xyz[at*3+1]=y; xyz[at*3+2]=z
      const verge = Math.max(0, Math.abs(x-mid)-half)
      const wall = Math.abs(Math.max(
        COURT.left-x, x-COURT.right, COURT.far-z, z-COURT.near,
      ))
      // Diffuse occlusion below the curbstones and along the court wall.
      let k = 1 - 0.62 * Math.exp(-3 * Math.min(verge, wall))
      // The high quay and both its returns close a half hemisphere of
      // skylight at the toe. The darkest band sits under the projecting
      // ashlar. Let the shelf grid carry the falloff to the outer row.
      if (z < -61 && z > -76.3 && x > -9 && x < 35) {
        const dx = Math.max(0, Math.abs(x - 13) - 19)
        const dz = Math.max(0, Math.abs(z + 68.65) - 4.65)
        const d2 = dx*dx + dz*dz
        k *= 1 - .74 * Math.exp(-.64*d2)
      }
      // The apron of split granite under the jetty extends beyond the
      // straight wall. Approximate its footprint on the shaded sand.
      if (z > -66.4 && z < -56 && x > 18 && x < 33) {
        const dx = Math.max(0, 21.6-x, x-29.6)
        const lip = -61.68 + 2.2*Math.exp(-.215*(x-27.1)**2)
        const dz = Math.max(0, z-lip, -63.4-z)
        k *= 1 - .67 * Math.exp(-.72*(dx*dx+dz*dz))
      }
      if (z > -66.4 && z < -55 && x > -11 && x < 14) k *= marketShade(x,z+64)
      shadow[3*at] = Math.round(255*k)
      let ao = 0
      for (const b of hulls) {
        const dx = x-b.x, dz = z-b.z
        if (Math.abs(dx)>4 || Math.abs(dz)>4) continue
        const cross = (dx*b.c - dz*b.s)/1.05
        const along = (dx*b.s + dz*b.c)/(b.length*.57)
        ao = Math.max(ao, Math.exp(-2.8*(cross*cross+along*along)))
      }
      moorings[at]=ao
      if (i && j) {
        const a=at-xs.length-1
        indices[kIndex++]=a; indices[kIndex++]=at-1; indices[kIndex++]=a+1
        indices[kIndex++]=a+1; indices[kIndex++]=at-1; indices[kIndex++]=at
      }
    }
  }
  // Bake soft contact darkening below the larger exposed rock feet. The
  // instanced geometry itself supplies each center, orientation and width.
  function first(axis:number[],edge:number) {
    let lo=0, hi=axis.length
    while(lo<hi){
      const k=(lo+hi)>>1
      if(axis[k]<edge)lo=k+1
      else hi=k
    }
    return lo
  }
  for (const batch of slabs) {
    const m = batch.instanceMatrix.array
    for (let i=0; i<batch.count*16; i+=16) {
      const rx = Math.hypot(m[i],m[i+2])
      if (rx<.20) continue
      const rz = Math.hypot(m[i+8],m[i+10]), c = m[i]/rx, s = -m[i+2]/rx
      const x=m[i+12], z=m[i+14], radius=rx*1.45
      const start=first(xs,x-radius)
      for (let j=first(zs,z-radius); j<zs.length&&zs[j]<=z+radius; j++) {
        const dz=zs[j]-z
        for (let k=start; k<xs.length&&xs[k]<=x+radius; k++) {
          const dx=xs[k]-x
          const u = (dx*c-dz*s)/(rx+.12), v = (dx*s+dz*c)/(rz+.12)
          const p = (j*xs.length+k)*3
          shadow[p] = Math.min(shadow[p],Math.round(255*(1-.88*Math.exp(-1.7*(u*u+v*v)))))
        }
      }
    }
  }
  bankProfile(xs,zs,xyz,shadow)
  const geo = new BufferGeometry()
  geo.setAttribute('position', new BufferAttribute(xyz, 3))
  geo.setAttribute('color', new BufferAttribute(shadow,3,true))
  geo.setAttribute('mooring', new BufferAttribute(moorings, 1))
  geo.setIndex(new BufferAttribute(indices,1))
  geo.computeVertexNormals()
  return geo
}

/** A small packed texture appears at three scales. The exposed mud, shell
 * and pockets of film all respond to the same reach and time since retreat. */
export function makeShelf(ctx: Context, grit: DataTexture, slabs: InstancedMesh[] = []) {
  const material = new MeshStandardMaterial({vertexColors:true, roughness:0.8})
  const levels = new Vector4()
  const bounds = new Vector4(COURT.left, COURT.right, COURT.far, COURT.near)
  const history = wetMap(ctx.sim)
  const glass=pane(ctx.scene), blueHour={value:0}
  const aperture=new Vector4(0,0,.075,1)
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      uSlates:graniteUniform(grit), uPreviousSea: {value:shoreMemory(ctx.sim)}, uShingle: {value:grit}, uWetHistory: {value:history}, uBounds: {value:bounds},
      uReaches: {value:levels}, uPearl: {value:ctx.moonPosition},
      uHullFrame: {value:hullFrames(ctx.scene)},
      uPressure: {value:pressureField(ctx.scene)},
      uSkiff: {value:skiffFootprint(ctx.scene)}, uTideDusk:blueHour, uShoreSource:{value:aperture},...glass,
    })
    shader.vertexShader = 'varying vec3 vShelf; varying float vHull; attribute float mooring; varying float vSpread; uniform mat4 uHullFrame[3]; uniform vec4 uSkiff;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        vShelf = position;
        vHull = mooring;
        vec2 delta = position.xz - uSkiff.xy;
        vSpread=0.;
        if (dot(delta,delta)<16.) {
          #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
            // The opposite of the orthographic depth gradient points
            // to the source, including the shift from passing cloud.
            mat4 m=directionalShadowMatrix[0];
            vec3 moonRay=-normalize(vec3(m[0].z,m[1].z,m[2].z));
            vec3 key=mat3(uHullFrame[2])*moonRay;
            vec3 p=(uHullFrame[2]*vec4(position,1.)).xyz;
            float reach=max(0.,-dot(p.xy,key.xy)/max(.04,dot(key.xy,key.xy)));
            vec3 hit=p+key*reach;
            float edge=max(length(hit.xy),abs(hit.z)-1.74);
            vSpread=smoothstep(.979,1.665,abs(p.x))*(1.-smoothstep(.52,1.39,edge))
                  *(1.-smoothstep(10.,15.5,dot(delta,delta)));
          #endif
          vec2 frame = vec2(dot(delta,vec2(uSkiff.w,-uSkiff.z)), dot(delta,uSkiff.zw));
          frame /= vec2(1.05, ${(BOATS[2].length*.57).toFixed(4)});
          vHull = max(vHull, exp(-2.8*dot(frame, frame)));
        }
      `)
    shader.fragmentShader = wetHistoryGLSL + /* glsl */ `
      varying vec3 vShelf;
      varying float vHull;
      uniform sampler2D uShingle, uSlates;
      uniform vec4 uReaches, uBounds;
      uniform vec3 uPearl;
      uniform sampler2D uFlatSky, uFlatDepth;
      uniform sampler2D uShoreChart;
      ${transmission}
      uniform vec4 uShoreSource;
      uniform mat4 uFlatUV;
      uniform float uFlatLevel,uTideDusk;
      ${hullProjection}
      ${shelfHull}
      uniform vec4 uPreviousSea[8];

      // Repeat the run-up of water/glsl.ts at the local elevation of the
      // exposed sand. Use the levels of each reach at the time of contact,
      // even on a reversal. This thin skin never alters hydraulic depth.
      float spentSurge(vec3 p, float edge, float sill) {
        float outer=1.-smoothstep(-55.,-28.,p.z);
        float nearSea=smoothstep(-28.,-7.,p.z);
        vec3 fall=vec3(outer,1.-outer-nearSea,nearSea);
        float swell=p.z*2.6+p.x*.88+sin(p.x*1.18+p.z*.25)*.68;
        float crossSea=p.z*1.84-p.x*.44;
        float gain=0.;
        for (int i=0; i<8; ++i) {
          vec4 visit=uPreviousSea[i];
          float level=dot(visit.xyz,fall);
          float d=lastWater(level,sill,p.xz)-p.y;
          float q=sin(swell-2.55*visit.w)+.38*sin(crossSea-1.9*visit.w);
          float shoal=(1.-smoothstep(-.66,-.12,level))*smoothstep(-.39,-.026,d);
          float rise=.019*shoal*q*waveAccess(level,sill);
          float contact=smoothstep(-edge,edge,d+rise);
          gain=max(gain,contact*(1.-smoothstep(0.,2.,uPreviousSea[0].w-visit.w)));
        }
        return gain;
      }

      varying float vSpread;
      ${pressureGLSL}
      // Broad shade under the hull and a tighter contact lobe
      // where a rolled bilge or the keel itself nearly touches the bar.
      // Use the same run, rocker and transom section as boats/hulls.ts.
      float hullShade(vec3 p, vec3 light, float span) {
        vec4 cut = hullSection(p.z,span);
        float t = cut.x, t2 = t*t;
        float width = cut.y, bottom = cut.z;
        float rise = max(0., bottom-p.y);
        float x = abs(p.x);
        float end = max(0., abs(p.z)-.5*span);
        // The moon-facing side gets a stronger strip of diffuse skylight.
        float exposed = smoothstep(-.65,.59, p.x*light.x+.33*t*t2*light.z);
        float d = length(vec2(max(0.,x-.45*width),end));
        float broad = 1.-smoothstep(0.,.26+.82*width+.47*rise,d);
        broad *= (.667-.16*exposed)/(1.+3.2*rise*rise);
        float side = min(x/max(.16,width),1.);
        float gap = max(0.,bottom+.335*side*side-p.y-.036);
        float lobe = length(vec3(max(0.,x-.72*width),end,gap));
        float tight = 1.-smoothstep(.016,.215,lobe);
        return broad + (.886-broad)*tight;
      }
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `
        diffuseColor.rgb *= vColor.r;
        bool trapped = vShelf.x > uBounds.x && vShelf.x < uBounds.y &&
                       vShelf.z > uBounds.z && vShelf.z < uBounds.w;
        float surface = mix(uReaches.x, uReaches.y, smoothstep(-55.,-28.,vShelf.z));
        surface = mix(surface, uReaches.z, smoothstep(-28.,-7.,vShelf.z));
        float sill=-4., calm=0.;
        if (trapped) surface = uReaches.w;
        else if (surface<-.11 && vShelf.y<-.065) {
          sill=shoreHeights(uShoreChart,vShelf.xz).g;
          calm=1.-waveAccess(surface,sill);
          if(calm==1.)surface=lastWater(surface,sill,vShelf.xz);
        }
        vec2 trace = wetTrace(vShelf, trapped);
        float wet = trace.x;
        float air = smoothstep(-.04,.04,vShelf.y - surface);
        vec2 st = vShelf.xz;
        vec4 low = texture2D(uShingle, st / 13.9);
        vec4 shell = texture2D(uShingle, (st + low.rg*.18) / 3.2);
        vec4 sand = texture2D(uShingle, mat2(.8,-.6,.6,.8)*st*1.13);
        float basin=(dot(vColor.gb,vec2(.62,.38))*255.-128.)/127.;
        float grade=length(inverseTransformDirection(vNormal,viewMatrix).xz);
        float bed=smoothstep(.075,.54,grade);
        float bars = low.b*.57 + shell.b*.28 + sand.b*.15;
        float rock = smoothstep(.27,.68,shell.a) * smoothstep(.25,.60,low.b);
        // Fine ripple marks sit between the larger drainage channels. The
        // down-current side traps dark organic fines. Vary spacing over the
        // whole bar, use a filtered packed gradient at the scale of a boot.
        vec2 streak = mat2(.82,-.572,.572,.82)*st;
        vec4 ripple = texture2D(uShingle, (streak+low.b*.147)*vec2(.235,1.015));
        float rippleMix = smoothstep(.16,.75,low.b+.17*shell.b);
        float fines = mix(shell.b, ripple.b, .61*rippleMix);
        float shellBank = smoothstep(.42,.73,low.b + .19*(ripple.b-.56));
        rock = max(rock, shellBank*smoothstep(.21,.52,sand.a));
        // Shallow crescent ripples cut across the bar. Pin the phase to
        // the bed and roll it out before it can alias in the distance.
        float phase = 32.*streak.y + 2.24*sin(streak.x*2.62+streak.y*1.8)
          + 4.25*sin(streak.x*1.31 - streak.y*.73) + 5.02*(low.b-.5);
        // Crests on firmer banks taper away into smoother sand.
        float narrow=clamp(.56+.58*basin-.46*bed+.22*(low.b-.5),0.,1.);
        float detail = 1.-smoothstep(.57,2.1,fwidth(phase));
        float strand = detail;
        float train=smoothstep(.36,.75,low.b+.52*(ripple.b-.5)) * (1.-bed);
        strand *= (.202+.395*train)*(1.-rock)*smoothstep(.27,.63,low.b+.32*ripple.b)
                * (1.-smoothstep(.52,.81,shell.b));
        float waveSin=sin(phase);
        float rippleLight=strand*(waveSin-.285+.57*waveSin*waveSin);
        fines=clamp(fines+.145*rippleLight,0.,1.);
        // On the first ebb the whole bar is waterlogged. The bright skin
        // breaks on coarse crests first and shrinks into ripple troughs.
        // Only the narrow fringe touching the live shore stays saturated.
        float relief=.53*bars+.24*fines+.23*ripple.b+.092*rippleLight;
        // At rest the rim follows fixed ridges in the sand. Give the
        // submerged silt more of its own colour under this thin layer.
        float littoral=vShelf.y-surface+.055*(relief-.5)+.012*rippleLight;
        air=mix(air,smoothstep(-.06,.05,littoral),calm);
        float hollow=1.-smoothstep(.28,.69,relief+.065*rock);
        float shoreHeight=vShelf.y-surface+.113*(relief-.51);
        float fringe=1.-smoothstep(.022,.109,shoreHeight);
        float ledge=smoothstep(.123,.43,shoreHeight);
        // Water is sheltered beneath a grounded hull. Along the channel,
        // coarser, higher granules clear first. Pores carry repeated floods.
        float lee=sqrt(sqrt(max(vHull,0.)));
        float drainage=clamp(.89-.39*hollow+.36*ledge-.43*lee-.39*basin+.58*bed,.23,2.27);
        float dryAge=trace.y*drainage;
        float soak=1.-smoothstep(2.,40.,dryAge);
        float damp=max(.92*fringe,mix(soak,smoothstep(.03,.374,wet),.39));
        // The reflective skin drains before the damp patch fades. Leave
        // extra sheen where the shared wetness field records a second soak.
        float runoff=1.-smoothstep(.42,27.,dryAge);
        float retained=.11+.48*hollow+.41*narrow;
        float skin=runoff*(.46+.50*retained)+wet*(.54+.65*retained);
        // Water filling the grooves between wet sand ripples loses
        // lateral connection first on the bank and last at the trough.
        float residual=smoothstep(.105,.82,wet+runoff*.57+.145*hollow)
                      *narrow*(1.-smoothstep(.15,.38,grade));
        // Shallow depressions retain a coherent film after the gritty
        // shoulders have dried. A new flood tops up these tiny hollows.
        float hold=1.-smoothstep(8.,54.,trace.y*(1.13-.46*basin));
        float settling=.78*residual+.66*hold*smoothstep(.081,.72,basin);
        skin=max(skin,settling);
        float film=max(fringe,smoothstep(.041,1.06,skin))*(1.-rock*.69);
        // Capillary darkening extends a little beyond the moving line.
        // The sheen on top vanishes quickly once a wave has passed.
        float height=vShelf.y-surface;
        float softness=clamp(.84*fwidth(height),.004,.014);
        if (!trapped && trace.y>1. && height>-.04 && height<.094 && vShelf.y<-.12) {
          float swash=spentSurge(vShelf,softness,sill);
          float zone=(1.-smoothstep(.037,.094,height))*smoothstep(-.04,.0,height)
                    *(1.-smoothstep(-.64,-.12,vShelf.y))*smoothstep(1.,4.,trace.y);
          damp=mix(damp,max(damp*.81,.98*swash),zone);
          float lace=swash*(.94+.06*hollow);
          film=mix(film,max(.42*film,lace*(1.-rock*.65)),zone);
        }

        // Thin slate laminations show on steeper banks. Positions are
        // in world coordinates so a seam turns around a scoured point.
        vec2 cut=vec2(st.x*.78-st.y*.48,st.x*.33+st.y*.79)+vec2(.26,1.37)*vShelf.y;
        vec4 veneer=texture2D(uSlates,cut*.58+.034*low.b);
        float layer=(vShelf.y+.157*st.x-.064*st.y)*45.
                     +2.81*low.b+1.76*shell.b+1.66*veneer.b+.65*veneer.a;
        float seam=abs(fract(layer*.15915)-.5);
        float alias=1.-smoothstep(.39,2.04,fwidth(layer));
        float joint=(1.-smoothstep(.026,.124,seam))*alias;
        float rind=(1.-smoothstep(.05,.16,abs(seam-.101)))*alias;
        float dark=-cos(layer)*.047;
        float bedding=smoothstep(.16,.77,.65*bed+.64*(1.-narrow)+.32*(low.b-.5)-.12*basin);
        float shoreMix=(1.-bedding)*smoothstep(.12,.68,hollow*.51+shell.b*.36+narrow*.37);
        vec3 silt = mix(vec3(.065,.048,.039),vec3(.219,.164,.111),smoothstep(.25,.77,bars*.48+.52*fines));
        silt = mix(silt,vec3(.046,.055,.033), smoothstep(.53,.8,shell.b) * (1.-low.b));
        silt = mix(silt, vec3(.186,.144,.092)*(.66+.34*fines+.25*rippleLight),shoreMix);
        vec3 stone=mix(vec3(.035,.037,.041),vec3(.172,.143,.109),smoothstep(.21,.74,shell.b*.7+.3*low.b));
        stone*=.62+.47*ripple.b+.15*sin(layer)+.58*rind-.72*joint+dark*alias;
        stone+=vec3(.074,.068,.057)*rind*smoothstep(.38,.63,ripple.b)*smoothstep(.31,.76,shell.b);
        stone*=.14+1.13*veneer.b+.59*veneer.a;
        silt=mix(silt,stone,bedding);
        // Pale fragments settle between the ripples on a loose bed.
        float banks=smoothstep(.41,.76,low.b*.54+veneer.b*.35+shell.b*.24);
        float pearlSand=banks*smoothstep(.14,.66,shell.a+.12*(veneer.a-.4));
        silt+=vec3(.15,.114,.07)*pearlSand;
        vec3 shingle = mix(vec3(.051,.047,.042),vec3(.316,.269,.215),smoothstep(.36,.72,sand.b));
        vec3 minerals = mix(silt,shingle,rock) * (.75+.45*sand.a+.43*(fines-.38)+.16*(sand.b-.5));
        minerals*=1.+(.26*sand.a+.34*shell.a)*(1.-.65*wet);
        // An exposed bar scatters light even when its pores are saturated.
        // Use both surveyed bank spans and the ripple crests. Let the live
        // wash flood that texture again before the shoreline reaches it.
        float teeth=air*(1.-fringe)*smoothstep(.13,.74,relief+.15*bedding+.12*rock-.27*basin);
        minerals*=1.+teeth*mix(vec3(.11,-.027,-.186),vec3(-.31,-.183,-.01),bedding);
        // A diffuse salt bloom collects on the drying shell banks.
        minerals+=vec3(.022,.021,.018)*(banks*teeth*(1.-damp));
        vec3 tint=mix(vec3(1.31,1.163,1.03),vec3(.453,.487,.537),damp);
        vec3 submerged=mix(vec3(.72,1.43,1.64),vec3(.72,1.14,1.39),calm);
        diffuseColor.rgb *= minerals * mix(submerged,tint,air);
      `)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(.88,.152+.115*teeth,film*air);
      `)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        vec2 slope = (shell.rg-.5)*.57 + (sand.rg-.5)*.21;
        slope += vec2(.572,.82)*(ripple.g-.5)*.43*rippleMix;
        slope *= 1.-film*.73;
        slope += vec2(-.572,.82)*strand*.065*cos(phase)*(1.+.78*waveSin);
        slope+=bedding*(vec2(.85,-.35)*(.108*cos(layer)+.143*joint-.127*rind+.39*dark*alias)+.14*(ripple.rg-.5)+.63*(veneer.rg-.5));
        normal = normalize(normal + mat3(viewMatrix)*vec3(slope.x,0.,slope.y));
      `)
      .replace('#include <lights_fragment_begin>', /* glsl */ `
        // Keep contact sharp. Grow the existing 17 PCF taps where the
        // skiff casts its shadow across open air onto an exposed bar.
        float spread=vSpread*air;
        #define getShadow(m,s,t,b,r,c) getShadow(m,s,t*(1.-.235*spread),b,mix(r,max(r,.0063*s.x),spread),c)
        #include <lights_fragment_begin>
        #undef getShadow
      `)
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 eye = normalize(cameraPosition-vShelf);
        // Prevent the widening specular lobe of drying silt from bleaching
        // the entire intertidal flat. Shell facets still catch sharper light.
        outgoingLight -= totalSpecular;
        float peak = max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b));
        float polish=film*(1.-.57*teeth);
        outgoingLight += totalSpecular * (vec3(.34,.295,.34)+.16*rock) /
          (1. + peak * mix(2.3,.39,polish*polish));
        // Reflected apricot horizon and a broad broken glint on thin films.
        float sheen=air*polish*polish;
        if(sheen>0.){
          vec3 reflected = reflect(-eye, inverseTransformDirection(normal,viewMatrix));
          float horizon = 1. - smoothstep(.0,.57,abs(reflected.y));
          vec3 dusk = mix(vec3(.078,.067,.166),vec3(.44,.215,.20),horizon);
          dusk=mix(dusk,vec3(.083,.094,.178)+vec3(.314,.139,.141)*horizon,uTideDusk);
          float alignment = max(0.,dot(normalize(uPearl-vShelf),reflected));
          float lobe = pow(alignment,185.);
          float facing = 1. - max(0.,dot(normal,geometryViewDir));
          float fresnel = .045+.84*facing*facing*facing*facing*facing;
          outgoingLight += sheen*fresnel*(dusk*.34 + vec3(.61,.43,.36)*lobe)*vColor.rrr;
        }

        // Widen the meniscus where a single pixel spans several grains.
        float grainEdge=min(.071,.44*fwidth(relief));
        // Let the rim move as the bar drains. Keep the line derivative
        // outside the mask so all four neighbouring fragments contribute.
        float eddy=sin(st.x*5.43+st.y*14.+low.b*12.+1.84*runoff);
        float tideLine=st.y*21.38+st.x*5.01+low.b*14.1+2.73*shell.b+.65*eddy;
        float lineWidth=fwidth(tideLine);
        // A horizontal meniscus reflects the sky and nearby hulls. Above
        // this grade neither the film nor the sheltered bed holds water.
        if (air>.01 && uFlatLevel>-10. && damp>.06 && grade<.418) {
          float sediment=.18*low.b+.49*shell.b+.18*sand.b+.15*ripple.b;
          float fluting=(1.-smoothstep(.42,2.24,lineWidth))*sin(tideLine);
          float levelness=1.-smoothstep(.144,.392,grade);
          // The water table lags the ebb. At a pore's lip the last
          // continuous film retreats as the darker capillary stain dries.
          float table=1.-smoothstep(5.,38.,dryAge);
          float skinDepth=max(film,table*(.39+.61*narrow)*(1.-.68*rock));
          float heads=.60*sediment+.22*fines+.18*bars+.031*eddy+.084*rippleLight+.078*rock-.128*basin;
          float capacity=.309+skinDepth*.224+.073*fringe+.079*narrow;
          heads+=.042*bedding+.058*(shell.a-.23)+.037*fluting;
          float pond=1.-smoothstep(-.017-grainEdge,.032+grainEdge,heads-capacity);
          float meniscus=4.*pond*(1.-pond);
          float glass=levelness*air*smoothstep(.09,.63,damp)*skinDepth*(.161+.839*pond);
          // As little as a few millimetres of pooled water levels a ripple
          // crest. The uneven rock and the margin of a pool stay rough.
          vec2 micro=(sand.rg-.5)*.055+(shell.rg-.5)*.063+.052*(low.rg-.5);
          micro+=vec2(.572,.82)*(.061*(ripple.g-.5)+.021*rippleLight);
          micro+=vec2(.004,.016)*fluting;
          micro*=1.27-.53*glass;
          micro+=meniscus*(shell.rg+ripple.rg-1.)*.115+
                 runoff*(1.-runoff)*.038*vec2(eddy,rippleLight);
          vec3 slick=normalize(vec3(micro.x,1.,micro.y));
          vec3 fromSky=reflect(-eye,slick);
          vec3 source=vec3(vShelf.x,2.*uFlatLevel-vShelf.y,vShelf.z);
          float arm=length(cameraPosition-vShelf)*.58;
          vec4 plane=uFlatUV*vec4(source+arm*(fromSky-vec3(-eye.x,eye.y,-eye.z)),1.);
          vec2 uv=.5+.5*plane.xy/max(.01,plane.w);
          float valid=1.-smoothstep(.455,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
          vec3 flatRay=vec3(-eye.x,eye.y,-eye.z);
          vec3 rayHull=mix(flatRay,fromSky,.21);
          vec2 depthSize=vec2(textureSize(uFlatDepth,0));
          float skyDepth=textureLod(uFlatDepth,uv,0.).r;
          // A hull already in the sky lookup is displaced by twice the
          // difference in water heights. Reproject it from the local film
          // before blending the sharper, short-range trace below.
          if (skyDepth<.99999 && valid>.0 && vShelf.y>uFlatLevel+.002) {
            // Depth is nearest-filtered. Using the colour UV instead can
            // move a distant plank by several inches at grazing angles.
            vec2 centre=(floor(uv*depthSize)+.5)/depthSize;
            vec4 h=uFlatWorld*vec4(2.*vec3(centre,skyDepth)-1.,1.);
            if (h.w>.001) {
              vec3 seen=h.xyz/h.w;
              float boatImage=paintedHull(seen)*smoothstep(.002,.026,vShelf.y-uFlatLevel);
              if (boatImage>.0) {
                float run=max(0.,dot(seen-source,flatRay));
                vec4 corrected=uFlatUV*vec4(vShelf+run*rayHull,1.);
                vec2 c=.5+.5*corrected.xy/max(.01,corrected.w);
                uv=mix(uv,c,boatImage);
                valid=min(valid,1.-smoothstep(.455,.5,max(abs(uv.x-.5),abs(uv.y-.5))));
                skyDepth=textureLod(uFlatDepth,uv,0.).r;
              }
            }
          }
          vec3 sky=textureLod(uFlatSky,uv,.61+(1.-glass)*1.36).rgb;
          vec3 ray=normalize(uPearl-cameraPosition);
          vec2 error=vec2(dot(fromSky.xz,normalize(vec2(ray.z,-ray.x))),fromSky.y-ray.y);
          error+=vec2(1.,-1.)*.71*uShoreSource.xy;
          // Convolve the finite light with low, shoreward ripples. At a
          // grazing angle even small normal changes extend the silver path
          // along the eye line. A roof or breakwater masks this path.
          float toward=smoothstep(.59,.88,dot(ray,fromSky));
          float sigma=clamp(.075/max(.03,uShoreSource.z),.72,1.38);
          float axis=error.x*error.x*sigma*sigma, heightDiff=error.y*error.y;
          float disk=exp(-axis*277.-heightDiff*43.);
          float tail=exp(-axis*114.-heightDiff*10.6);
          vec2 pixel=vec2(1.,1.7)/depthSize;
          float skyView=.4*step(.99999,skyDepth)
                       +.3*step(.99999,textureLod(uFlatDepth,uv-pixel,0.).r)
                       +.3*step(.99999,textureLod(uFlatDepth,uv+pixel,0.).r);
          float beam=toward*(.035+.965*skyView)*(.42+.58*uShoreSource.w);
          vec3 pearl=mix(vec3(1.,.71,.51),vec3(.78,.81,1.),uTideDusk);
          float grazing=1.-clamp(eye.y,0.,1.);
          float gloss=.298+.673*grazing*grazing*grazing;
          float irradiance=dot(sky,vec3(.27,.6,.13));
          vec3 reflectedImage=mix(vec3(irradiance),sky,.81)*1.49;
          // Even in a fully soaked hollow only some facets line up to
          // reflect the lunar disc. The filtered grooves break the core
          // into short runs while the penumbra still fills the gaps.
          float fleck=.38*ripple.b+.33*shell.b+.29*fines+.14*rippleLight+.251*fluting;
          float facet=smoothstep(.325,.61,fleck);
          float flicker=.53+.65*facet;
          reflectedImage*=1.-.49*teeth;
          float glint=.20+.8*facet*facet;
          // Looking along the wet bed, more crests catch the same light.
          // Keep some broken facets even at the lowest grazing angle.
          float silver=.54*smoothstep(.65,.76,grazing);
          float broken=2.32*disk*glint+.57*tail*(.29+.58*facet);
          reflectedImage+=pearl*beam*mix(broken,2.32*disk+.57*tail,silver)*flicker;
          // Thick brine catches peach light near the horizon. Carry a
          // little through the layer of silt suspended around each edge.
          vec3 saltSky=mix(vec3(.137,.093,.074),vec3(.071,.063,.097),uTideDusk);
          float rose=1.-smoothstep(.18,.56,fromSky.y+.052*fluting);
          reflectedImage+=saltSky*(.18+.82*rose)*(.35+.65*skyView)*flicker;
          reflectedImage+=pearl*meniscus*(.061+.214*beam*disk)*smoothstep(.32,.66,ripple.b);
          // Trace a nearby hull from a horizontal water film. Preserve its
          // contact with the keel, then break the image across ripple crests.
          if (st.x> -9.5 && st.x<10.5 && st.y> -32. && st.y< -1.) {
            int boat=berthAt(st.y);
            mat4 local=uHullFrame[boat];
            vec3 p=(local*vec4(vShelf,1.)).xyz;
            float range=dot(p.xz,p.xz);
            if (range<20.25) {
              vec3 D=mat3(local)*rayHull;
              float span=boatLength(boat);
              vec2 trial=hullRay(p,D,span);
              float mask=trial.y*(1.-smoothstep(9.,20.25,range));
              if (mask>.001) {
                // A bilge is much narrower than the ellipsoid just above the
                // keel. Take one bounded step to the actual plank section.
                vec3 q=p+D*trial.x;
                vec4 rib=hullSection(q.z,span);
                float h=clamp((q.y-rib.z)/(rib.w-rib.z),0.,1.);
                float div=1./(1.+2.45*h), w=(.05+3.4*h)*div;
                float taper=-.372*rib.x*(rib.x<0.?.98:1.34+1.22*rib.x*rib.x)*w;
                float excess=abs(q.x)-rib.y*w-.018;
                float rate=3.2775*rib.y*div*div*D.y/(rib.w-rib.z)+taper*D.z-sign(q.x)*D.x;
                float correction=clamp(excess/max(.38,rate),-.29,.36);
                q+=D*correction;
                float miss=max(excess-correction*rate,max(abs(q.z)-.5*span,q.y-rib.w));
                mask*=1.-smoothstep(.018,.148,miss);
                trial.x=max(0.,trial.x+correction);
                float spread=smoothstep(.085,1.32,trial.x);
                vec3 point=vShelf+rayHull*trial.x;
                point.y+=(.021*eddy+.032*rippleLight+.087*(ripple.b-.47))*(.19+.81*spread);
                vec4 at=uFlatUV*vec4(point,1.);
                vec2 c=.5+.5*at.xy/max(.01,at.w);
                float vis=mask*step(.01,at.w)*(1.-smoothstep(.458,.5,max(abs(c.x-.5),abs(c.y-.5))));
                float fresh=smoothstep(.062,.65,max(wet,.51*runoff)+.34*film);
                vec3 paint=textureLod(uFlatSky,c,.42+.87*spread+.63*(1.-fresh)).rgb;
                paint*=1.91/(1.+1.98*max(paint.r,max(paint.g,paint.b)));
                // Water sheds from shoulders and pebbles before the sheltered bed.
                float rough=smoothstep(.39,.64,sediment+.043*eddy+.092*rippleLight+.12*rock-.11*basin);
                float gather=(1.-smoothstep(.157,.418,grade))*air*smoothstep(.061,.549,damp);
                gather*=mix(.29,.95,fresh)*(.94-.55*rough)*(.74+.26*film);
                reflectedImage=mix(reflectedImage,paint,vis);
                glass=max(glass,vis*gather);
                gloss=mix(gloss,max(gloss,.77-.28*smoothstep(.35,.82,eye.y)),vis);
                valid=max(valid,vis);
              }
            }
          }
          outgoingLight=mix(outgoingLight,reflectedImage*vColor.rrr,glass*valid*gloss);
        }
        float flood = smoothstep(.18,.9,surface-vShelf.y);
        float shade = vHull*.25;
        if (vHull>.00001 && flood<1.) {
          int i = berthAt(vShelf.z);
          vec3 p = (uHullFrame[i]*vec4(vShelf,1.)).xyz;
          float span = boatLength(i);
          vec3 key = mat3(uHullFrame[i])*normalize(uPearl-vShelf);
          float nearHull = hullShade(p,key,span)*smoothstep(.00001,.00018,vHull);
          shade = mix(nearHull,shade,flood);
          // Some cool hemispheric light survives beneath the strakes.
          outgoingLight += (1.-flood)*nearHull*vec3(.0021,.0029,.0058);
          // The lip breaks where it cuts across the existing sand ripples.
          // Turn the fine shingle gradient back into beach coordinates.
          if (vHull>.018 && height>-.026) {
            float rippleCut=waveSin*detail;
            vec2 grad=mat2(.8,.6,-.6,.8)*(sand.rg-.5)+.71*(shell.rg-.5);
            float grit=.029*(sand.b-.5)+.017*(ripple.b-.5)+.008*rippleCut;
            vec2 mark=pressedSand(i,st,vec3(grad,grit));
            if (mark.x+mark.y>0.) {
              float loose=(1.-.69*rock)*(1.-.88*bedding);
              float beach=smoothstep(-.026,.016,height)*(1.-smoothstep(.78,1.,rock));
              float grains=.31*sand.b+.17*ripple.b+.24*shell.a+.23*rippleCut;
              float clod=smoothstep(.09,.39,grains);
              float edge=.035+clod*(.55+1.35*clod);
              float glint=mark.y*edge*beach*(.28+.72*loose)*inversesqrt(max(.1,1.-nearHull));
              outgoingLight*=1.-.49*beach*loose*mark.x;
              outgoingLight+=mix(vec3(.153,.108,.067),vec3(.185,.141,.104),damp)*glint;
            }
          }
        }
        outgoingLight *= 1.-shade*mix(vec3(.995,.958,.89),vec3(1.),flood);
        #include <opaque_fragment>
      `)
  }
  const mesh = new Mesh(shelfGeometry(ctx.quality === 'low', slabs), material)
  mesh.name = 'Sandbars and scoured channels'
  // An opaque floor. Let objects above the bed populate depth first so
  // early depth rejection can skip the film shader under the entire quay.
  mesh.renderOrder = 8000
  // Flats form the lower envelope of the mirror. Omitting the dry bed in
  // that view avoids projecting its own silt onto rising facets.
  mesh.layers.set(2)
  ctx.camera.layers.enable(2)
  mesh.receiveShadow = true
  const sample = () => {
    // The sea can see around a submerged crest. Lend it the same
    // packed sand and shingle, owned by the terrain.
    glass.uShelfGrit.value=grit
    const sim = ctx.sim
    const sky=getWeather(ctx.scene)
    blueHour.value=sky?.dusk.value??ctx.story?.dusk??0
    aperture.set(sky?.centroid.value.x??0,sky?.centroid.value.y??0,
      ctx.moonRadius/Math.max(1,ctx.moonPosition.distanceTo(ctx.camera.position)),
      sky?.transmission.value??1)
    levels.set(sim.sample(-8,-55).surface, sim.sample(-8,-28).surface, sim.sea, sim.court)
    wetMap(sim)
  }
  sample()
  return {mesh, sample}
}
