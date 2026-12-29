import {
  BackSide, DataTexture, LinearFilter, Mesh, RepeatWrapping, ShaderMaterial,
  SphereGeometry, Vector3, type Camera,
} from 'three'
import type { Quality } from '../api'
import { cloudLookup, loadWeather } from './weather'
import { makeMoon } from './moon'
import { starField } from './stars'
import { lunarVeil } from './veil'
import { makeTransmission, skyNoiseBytes } from './transmission'

function cloudNoise(raw: Uint8Array) {
  const map = new DataTexture(raw, 256, 256)
  map.wrapS = map.wrapT = RepeatWrapping
  map.magFilter = map.minFilter = LinearFilter
  map.needsUpdate = true
  return map
}

export function makeSky(quality: Quality = 'high', primary?: Camera) {
  const weather = loadWeather(quality)
  const raw = skyNoiseBytes()
  const meter = makeTransmission(weather.cloudTransfer.value, raw)
  const lunar = makeMoon(quality === 'low')
  const noise = cloudNoise(raw)
  const uniforms = {
    ...weather,
    ...lunar.uniforms,
    toneMappingExposure: {value: 1},
    skyNoise: {value: noise},
    moon: {value: new Vector3()},
    tangent: {value: .078},
    showDisc: {value: 1},
    wind: {value: 0},
    borrowed: {value: 0},
    meteorAge: {value: -1},
  }
  const material = new ShaderMaterial({
    uniforms,
    defines: quality === 'low' ? {LIGHT_SKY:1} : {},
    side: BackSide, depthWrite: false, toneMapped: false,
    vertexShader: /* glsl */ `
    varying vec3 ray;
    void main(){
      ray = (modelMatrix * vec4(position,1.)).xyz-cameraPosition;
      vec4 clip = projectionMatrix * modelViewMatrix * vec4(position,1.);
      gl_Position = clip.xyww;
    }`,
    fragmentShader: /* glsl */ `
    varying vec3 ray;
    uniform sampler2D skyNoise;
    uniform vec3 moon;
    uniform float wind, dusk, borrowed, tangent, showDisc;
    #include <tonemapping_pars_fragment>
    ${cloudLookup}
    ${lunar.shader}
    ${lunarVeil}
    ${starField}
    #ifndef LIGHT_SKY
    // The same cloud atlas seen along the path from a visible fold
    // towards the extended moon. The illuminated area widens with depth.
    float cloudShadow(vec2 uv, vec2 rayStep, vec2 extent, float depth) {
      vec2 span=extent*depth;
      return textureGrad(cloudTransfer,uv+rayStep*depth,
                         vec2(span.x,0.),vec2(0.,span.y)).g;
    }
    #endif
    // A second, high ice veil, sheared by a different wind from the stratus.
    float cirrus(vec3 v, out float lift, out vec2 iceWind) {
      float h=max(0.,v.y);
      vec2 flow=vec2(wind,0.);
      // Retain the broad mass sampled by the lunar exposure meter. On
      // the finer wisps, ease the foreshortening at grazing angles so the
      // wind combs out filaments without stretching them into scan lines.
      vec2 sheet=v.xz/(h+.13)*vec2(.025,.06)+flow;
      vec3 r=textureLod(skyNoise,sheet*.21,0.).rgb;
      vec2 p=v.xz/(h+.50)*vec2(.146,.104)+flow;
      p=mat2(.8,.6,-.6,.8)*p+.004*r.gb;
      // Return unresolved octaves to their mean on smaller targets.
      vec2 footprint=fwidth(p)*256.;
      float texels=max(footprint.x,footprint.y);
      vec3 detail=clamp(1.45-texels*vec3(1.,3.2,8.1),0.,1.);
      // Another channel carries a long wave in the lower deck. Keep
      // screen derivatives out of that displacement since the cloud
      // lookup needs its own gradients of the displaced coordinates.
      vec3 flowDetail=textureLod(skyNoise,p,0.).rgb-.5;
      lift=flowDetail.g;
      // A long wave tilts the ice sheet. Shorter ripples shear the
      // crests and turn patches of crystals away from the light.
      iceWind=vec2(.020*(r.b-.5)+.030*flowDetail.b,
                   .82+.46*(r.g-.5)+1.09*flowDetail.r);
      float n=.54*r.r+.245+.27*detail.x*flowDetail.r;
      #ifndef LIGHT_SKY
      n+=.14*detail.y*(texture2D(skyNoise,p*3.2).b-.5)
        +.08*detail.z*(texture2D(skyNoise,p*8.1).g-.5);
      #endif
      return smoothstep(.46,.78,n);
    }
    void main(){
      vec3 v=normalize(ray);
      float h=max(0.,v.y);
      float nearMoon=length(v-moon);
      float align=clamp(dot(v,vec3(-.28,.0,-.96)),0.,1.);
      // As the west darkens, the last afterglow narrows towards the
      // water. A column of blue air survives above the band of sea haze.
      float late=smoothstep(.55,.92,dusk);
      float ebb=borrowed*(1.-.53*late);
      float west=align*align;
      float warm=(.18+.82*west)*(1.-.93*dusk);
      float twilight=exp(-h*(13.3+2.7*ebb));
      float shade=ebb*smoothstep(.026,.192,h+borrowed*.046);
      // Grazing light peaks higher in the west. Give the slant path a
      // finite spread so there is no sharp line at the brightest altitude.
      float offset=(h-.036-.024*west+.016*borrowed)*(26.+6.*ebb);
      float glimmer=warm/(1.+offset*offset);
      warm*=1.-shade*(.64-.23*west);
      float mist=1.-exp(-.042/(h+.016));
      // Short wavelengths dominate the high vault. The slant path through
      // salt haze at grazing angles adds the final red arc of twilight.
      float daylight=exp(-h*3.22);
      vec3 vault=mix(vec3(.075,.108,.281),vec3(.323,.398,.683),daylight);
      vec3 scatter=vec3(.244,.217,.196)*mist;
      vec3 arc=vec3(.651,.159,-.052)*twilight + vec3(.137,.024,.057)*daylight;
      vec3 col=vault*(1.-dusk*vec3(.391,.335,.267)) + scatter + arc*warm;
      col*=1.-shade*vec3(.338,.271,.139);
      col+=glimmer*(vec3(.081,.023,-.069)+vec3(.413,.057,-.094)*(ebb*west*west));
      // At the quay the solar arc is gone. As the moon returns, the
      // lower air briefly catches the warmer light of the harbour.
      float last=late*(1.-borrowed);
      col+=last*vec3(.123,.054,.027)*(.27+.73*align)*exp(-h*4.2);
      float horizon=smoothstep(.001,.057,h);
      vec3 low=mix(vec3(.31,.318,.46),vec3(.231,.294,.44),dusk);
      col=mix(low,col,.195+.805*horizon);
      float beam=exp(-4.1*nearMoon);
      col+=vec3(.122,.102,.091)*beam;
      // Low moonlight scatters through the shallower salt layer just
      // above the longest path through the offshore haze. The steep
      // forward lobe fades as the moon clears the water.
      float seaLight=beam*beam*mist;
      col+=seaLight*seaLight*mix(vec3(.412,.228,.084),vec3(.071,.176,.312),dusk);
      // Light reflected back from the harbor through coastal haze.
      float port=max(0.,dot(v.xz,vec2(.243,-.97)));
      port*=port;
      port*=port;
      col+=vec3(.127,.045,.012)*port*port*port*daylight*dusk;
      // Salt and ice scatter moonlight forward. The aureole widens
      // through the lower cloud deck while the clear sky stays dark.
      float scatterLight=borrowed*beam;
      col+=scatterLight*beam*vec3(.008,.025,.079);
      col+=last*beam*vec3(.093,.053,.027);
      vec3 clearAir=col;
      vec3 cloud=vec3(0.);
      float opening=1.;
      float veil=0., remoteWeight=0., path=humidity(h);
      // Leave a margin for texture derivatives below the visible bank.
      // At zero altitude all three layers have zero optical thickness.
      if(v.y>-.012) {
        vec2 uv=cloudUV(v);
        vec2 shear=vec2(5.*uv.x,1.10*uv.y);
        // This linear noise texture has one level. Set it explicitly
        // for all inputs to the cloud coordinates.
        vec3 gust=textureLod(skyNoise,shear+wind,0.).rgb-.5;
        vec2 hair=textureLod(skyNoise,shear*vec2(3.2,3.5)+gust.rg*.01+wind,0.).rg-.5;
        uv+=vec2(.000362,.0021)*(gust.rg+.46*hair);
        float lift;
        vec2 iceWind;
        veil=cirrus(v,lift,iceWind)*smoothstep(0.,.076,h);
        // Keep the stratus and its shadow probes together, independent
        // of the high ice and the offshore haze.
        float layer=uv.y;
        uv.y+=.015*path*lift;
        cloud=cloudAt(uv);
        // Wind strips the thin margins and gathers the thicker folds.
        // Hold both endpoints of the optical depth curve fixed. Sampling
        // lower on the sheet lifts a crest into the light.
        float clear=1.-cloud.g;
        cloud*=1.+clear*(.47*gust.b+.31*hair.g+.74*(cloud.g-.468));
        cloud.b+=(.29*gust.b-.23*lift)*cloud.b*(cloud.g-cloud.b);
        opening=1.-cloud.g;
        float lunarFlux=cloud.r;
        #ifdef LIGHT_SKY
        // Sky bounce includes the height of each scattering event. Near
        // the crest, oblique light can reach an opaque fold from above.
        // Estimate that path from the same sample on smaller devices.
        float crest=clamp(1.36*cloud.b+.46*cloud.r-.31*cloud.g,0.,.48*cloud.g);
        opening+=crest;
        lunarFlux=mix(cloud.r,cloud.g*opening,.45*borrowed);
        #else
        if(path>0. && nearMoon<.85) {
          // Project the incident direction onto the stratus shell's
          // local tangent. Altitude is quadratic in the vertical UV.
          vec2 metric=vec2(.159154943/(1.-h*h),1./(.392+.616*uv.y));
          vec2 rayStep=metric*vec2(dot(vec2(-v.z,v.x),moon.xz),moon.y-h*dot(v,moon));
          vec2 extent=metric*tangent;
          // Shell base 1.35 km. Evaluate a face just inside the cloud
          // and a second intercept .41 km into the bank.
          float depth=.41*h/(1.35*max(.025,moon.y)+.41*h);
          float face=cloudShadow(uv,rayStep,extent,.28*depth);
          float inside=cloudShadow(uv,rayStep,extent,depth);
          float reach=path*(1.-smoothstep(.58,.85,nearMoon));
          opening=mix(opening,1.-mix(face,inside,.43),reach);
          // Keep broad multiple scattering from the atlas as the moon
          // leaves the bearing of the setting sun.
          lunarFlux=mix(cloud.r,cloud.g*opening,reach*(.14+.44*borrowed+.17*late));
        }
        #endif
        // Ice well outside the moon's path loses the last pink light.
        // The moon still catches it obliquely above the blue stratus.
        vec3 iceLight=mix(vec3(.069,.048,.06),vec3(.023,.032,.055),dusk)
                       +scatterLight*vec3(.047,.064,.091);
        col+=veil*iceLight;
        float weight=path*(.92-.25*dusk);
        // At the horizon this lookup resolves the distant deck. Above it,
        // reuse the same sample for thin, wind-sheared ice. Both layers
        // fade to zero at the boundary between their elevation bands.
        vec2 lower=vec2(uv.x*2.+.061+wind*1.04,layer*1.23);
        vec2 ice=vec2(uv.x+.019+wind*.61,-.58+layer*1.25+.035*v.x+.004*gust.g+.001*hair.r);
        float highIce=smoothstep(.263,.356,h)*(1.-smoothstep(.69,.88,h));
        ice.y+=highIce*iceWind.x;
        vec3 distant=cloudAt(h>.26 ? ice : lower);
        float frost=highIce*distant.g;
        veil+=1.42*frost;
        // Thick stretches of high ice veil the sky between their lit
        // crests. Only the crests retain direct light late in the dusk.
        float grazing=1.-.89*dusk*(1.-beam);
        // Tilt changes the returned light while leaving the extinction
        // of the moon and stars tied to the same column of ice.
        float crests=.83+2.31*distant.b+1.14*grazing*distant.r;
        col+=frost*(iceLight*(crests*iceWind.y)-col*(.165*distant.g));
        vec3 remote=mix(vec3(.221,.261,.407),vec3(.149,.194,.356),dusk);
        remote += vec3(.46,.218,.137)*warm*distant.r;
        remoteWeight=distant.g*weight*.225*(1.-smoothstep(.11,.26,h));
        col=mix(col,remote,remoteWeight);
        vec3 underside=mix(vec3(.096,.112,.252),vec3(.043,.067,.154),dusk);
        underside+=vec3(.248,.152,.184)*mist;
        vec3 bounce=mix(vec3(.17,.152,.202),vec3(.147,.183,.238),dusk);
        vec3 apricot=mix(vec3(.756,.435,.237),vec3(.437,.250,.215),smoothstep(.04,.21,h));
        underside*=1.-shade*vec3(.19,.12,.054);
        float silver=beam*(.183+1.28*opening);
        vec3 source=silver*(vec3(.30,.354,.397)
                    +warm*vec3(.067,-.016,-.096)+last*vec3(.148,.074,.024));
        vec3 inscatter=underside*cloud.g + bounce*cloud.b + apricot*warm*cloud.r + source*lunarFlux;
        // The sky bounce is integrated with height and local density.
        // Its excess over a level bank separates the higher sunlit
        // folds from the broad, wet base without dividing by opacity.
        float relief=cloud.b-.31*cloud.g;
        inscatter+=relief*(vec3(.173,.19,.222)+warm*vec3(.151,.042,-.046));
        col=col*(1.-weight*cloud.g)+weight*inscatter;
        // At a break in the bank, direct light reaches farther down the
        // cloud wall. The denser folds shade each other on the far side.
        float fleck=cloud.g*opening*weight*(.51+1.18*cloud.g);
        col+=vec3(.151,.146,.139)*silver*fleck;
        vec3 hem=mix(vec3(.375,.291,.206),vec3(.223,.342,.449),
                     smoothstep(.043,.21,h+.063*dusk));
        col+=scatterLight*(.58+.42*beam)*fleck*hem;
      }
      col=mix(col,vec3(.19,.23,.379),smoothstep(.0,.33,-v.y));
      col+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/245.;
      vec3 sky=pow(clamp(col,0.,1.),vec3(2.2));
      // The shaded side of the bank follows the western sunset across the whole sky.
      float bankShade=warm*warm*dampStratus(h,cloud,path,remoteWeight);
      sky*=1.-vec3(.57,.53,.35)*bankShade;
      sky+=starlight(v, h, nearMoon, path, cloud.g, veil, remoteWeight);
      // A local horizon and meridian fixed on the celestial sphere. The
      // true angular limb projects from a ray cone, even off the lens axis.
      if(nearMoon<3.5*tangent){
        float radius;
        float edge=0.;
        vec3 pearl=vec3(0.);
        if(showDisc>.5){
          vec3 east=normalize(vec3(-moon.z,0.,moon.x));
          vec3 north=cross(east,moon);
          vec2 q=vec2(dot(v,east),dot(v,north));
          vec2 p=q*sqrt(1.+tangent*tangent)/tangent;
          // The portrait lens can stretch a distant sphere into a conspicuous
          // oval. Parallel transport the off-axis ray to its local horizon.
          // Retain the true centre, angular scale and a trace of lens stretch.
          vec3 axis=-vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
          float c=dot(axis,moon);
          vec2 tilt=vec2(dot(axis,east),dot(axis,north));
          vec2 planar=(c*q+tilt*dot(tilt,q)/max(1.,1.+c))/(max(.25,dot(v,axis))*tangent);
          float correction=.94*smoothstep(.008,.076,1.-c)*(1.-smoothstep(1.5,2.96,length(p)));
          p=mix(p,planar,correction);
          radius=length(p);
          float aa=max(.001,.65*fwidth(radius));
          edge=1.-smoothstep(1.-aa,1.+aa,radius);
          // At grazing altitudes the limb first reddens, then disappears
          // beneath the salt layer. Its forward-scattered light survives.
          edge*=smoothstep(-.013,.004,v.y)*(.78+.22*smoothstep(0.,.039,h));
          if(radius<1.12) pearl=ACESFilmicToneMapping(lunarSurface(p,v.y));
        } else {
          // The reflection needs only the scattering radius. Convert the
          // chord between unit rays to the sine of their shared angle.
          radius=nearMoon*sqrt((1.-.25*nearMoon*nearMoon)*(1.+tangent*tangent))/tangent;
        }
        sky=throughCloud(sky,clearAir,pearl,radius,edge,cloud,path,veil,remoteWeight,opening,bankShade);
      }
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`,
  })
  material.addEventListener('dispose', () => {
    noise.dispose()
    lunar.dispose()
    weather.cloudTransfer.value.dispose()
  })
  const object = new Mesh(new SphereGeometry(300,24,12),material)
  object.name = 'Last light over the strait'
  object.frustumCulled = false
  object.renderOrder = 9000
  // Water carries its own analytic glints. Keep the reflected atmosphere,
  // including irradiance, while omitting the sharp disc in reflected views.
  object.onBeforeRender = (_r,_s,camera) => {
    lunar.prepare()
    uniforms.showDisc.value = !primary || primary === camera ? 1 : 0
  }
  return {
    weather, object,
    update(time: number, direction: Vector3, dusk = 0, tangentRadius = .078, borrowed = 0, meteorAge = -1) {
      weather.transmission.value = meter.sample(direction,tangentRadius,time,dusk)
      weather.centroid.value.set(meter.centroid.x,meter.centroid.y)
      weather.drift.value.set((time * .000085)%1,.002*Math.sin(time*.035),.004*Math.sin(time*.028))
      uniforms.wind.value = -.033*Math.sin(.006*time)
      uniforms.moon.value.copy(direction)
      uniforms.tangent.value = tangentRadius
      uniforms.dusk.value = dusk
      uniforms.borrowed.value = borrowed
      uniforms.meteorAge.value = meteorAge
    },
  }
}
