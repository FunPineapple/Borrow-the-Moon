import {
  DataTexture, DoubleSide, Group, LinearFilter, LinearMipmapLinearFilter, Mesh,
  MeshStandardMaterial, RepeatWrapping,
} from 'three'
import { graniteUniform } from '../../terrain/quayhouse/surfaces'
import { wetHistoryGLSL, wetMap } from '../../terrain/wetMap'
import type { Controls, Sim } from '../../api'
import { skipMoonShadow } from '../../display'
import { formation, lattice } from './formation'
import { installGlass } from './optics'
import { dressQuay } from './quayLight'

/** A seamless field of weathered granite. RG encode the surface gradient,
 * B the inclusions and hollows, A longer-lived damp patches and lichen. */
function strata(low:boolean) {
  const n=low?128:256, mask=n-1
  const data=new Uint8Array(n*n*4)
  const relief=new Float32Array(n*n)
  const field=lattice(78931)
  const seed=Float32Array.from({length:4096},(_,i)=>field(i&63,i>>6))
  const encode=(v:number)=>Math.round(255*Math.max(0,Math.min(1,v)))
  // Wrap each octave separately, keeping the long veins asymmetric.
  function sample(x:number,y:number,period:number) {
    const m=Math.min(64,period)-1, u=x*period, v=y*period
    const i=Math.floor(u), j=Math.floor(v)
    const a=u-i, b=v-j, s=a*a*(3-2*a), t=b*b*(3-2*b)
    const i0=i&m,i1=(i+1)&m,j0=(j&m)<<6,j1=((j+1)&m)<<6
    return ((1-s)*seed[j0+i0]+s*seed[j0+i1])*(1-t)+
      ((1-s)*seed[j1+i0]+s*seed[j1+i1])*t
  }
  // Intersections of the cooling joints. A tile edge advances six cells
  // east and two south, or one east and four north. Both translations
  // preserve the site index (4*x - y) modulo 26, including the warp.
  function joints(u:number,v:number) {
    const i=Math.floor(u),j=Math.floor(v)
    let a=9,b=9
    for(let y=j-1;y<=j+1;y++)for(let x=i-1;x<=i+1;x++){
      const k=(4*x-y+26)%26
      const dx=x+.1+.8*seed[691+k]-u,dy=y+.1+.8*seed[804+k]-v
      const d=dx*dx+dy*dy
      if(d<a){b=a;a=d}
      else if(d<b)b=d
    }
    return Math.max(0,1-(b-a)*12.1)
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=i/n,y=j/n
    const bank=sample(x,y,4), warp=sample(x,y,8)
    const s=sample(x,y,16), t=sample(x,y,32), q=sample(x,y,64)
    const g=sample(x,y,128), dust=sample(x,y,256)
    const broad=.44*bank+.32*warp+.24*s
    const vein=.42*warp+.31*s+.17*t+.07*q+.03*dust
    const fissure=Math.max(0,1-Math.abs(vein-.481)*29)
    const cut=joints(x*6+y+.25*warp+.075*t+.021*g,y*4-x*2+.22*s+.06*q+.026*dust)
    const seam=cut*Math.min(1,.11+1.51*bank+.24*s)*(.79+.42*g)
    const feldspar=Math.max(0,3.8*(.52*q+.48*g-.69))
    const grain=.14*s+.23*t+.24*q+.19*g+.2*dust
    const k=j*n+i
    relief[k]=grain-.22*fissure+.24*feldspar-.43*seam
    data[4*k+2]=encode(.54+1.04*(grain-.5)-.19*fissure+.28*feldspar-.503*seam)
    data[4*k+3]=encode(.5+1.23*(broad-.5))
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i
    const x=relief[j*n+((i-1)&mask)]-relief[j*n+((i+1)&mask)]
    const y=relief[((j-1)&mask)*n+i]-relief[((j+1)&mask)*n+i]
    data[4*k]=encode(.5+.88*x)
    data[4*k+1]=encode(.5+.88*y)
  }
  const map=new DataTexture(data,n,n)
  map.wrapS=map.wrapT=RepeatWrapping
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

/** Cliffs and shore talus are one draw. Work in world metres so mineral
 * veins continue over the lip of each broken slab. Ambient occlusion and
 * gorse density arrive in the mesh, highlights respond to the moving key. */
export function addGranite(group: Group, low:boolean, sim?:Sim, controls?:Pick<Controls,'reduced'>, skyBlockers=false) {
  const clearGlass=installGlass(group,sim,controls)
  const geometry=formation(low,skyBlockers)
  const material=new MeshStandardMaterial({
    roughness:.87, metalness:0, envMapIntensity:.28, side:DoubleSide
  })
  skipMoonShadow(material)
  const atlas=strata(low)
  // The dock wall and the headland share the same hydraulic reach.
  // Read it at uniform upload because the pier may draw first.
  const tide={get value(){return sim?.sample?.(7,-62).surface??sim?.sea??1.46}}
  const releaseLights=dressQuay(group,tide,low,sim)
  material.onBeforeCompile=shader=>{
    shader.uniforms.stoneGrain={value:atlas}
    shader.uniforms.uWetHistory={value:sim && 'writeWetness' in sim ? wetMap(sim) : null}
    shader.uniforms.pierGrain=graniteUniform(atlas)
    shader.uniforms.pierSea=tide
    shader.uniforms.gust={get value(){return controls?.reduced?0:sim?.time??0}}
    const vary='varying vec3 shelfPosition, shelfMask, shelfNormal;\n'
    shader.vertexShader='attribute vec3 weather; uniform float gust;\n'+vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      // Only the pale tips bend. Short gusts run along the cliff, with
      // faster small eddies on the back of the larger wave.
      if(weather.z>.5){
        float bend=smoothstep(.38,.91,weather.r);
        float swath=dot(position.xz,vec2(1.32,-.67))-gust*2.13;
        float breeze=.026*sin(swath)+.009*sin(3.14*swath+position.z*3.19);
        transformed+=vec3(1.,-.21,-.31)*(bend*breeze);
      }
      shelfPosition=position;
      shelfMask=weather;
      shelfNormal=normal;`)
    shader.fragmentShader=vary+wetHistoryGLSL+`
      uniform sampler2D stoneGrain, pierGrain;
      uniform float pierSea;
    `+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 rockP=shelfPosition;
        vec3 rockN=normalize(shelfNormal);
        vec3 rP=rockP*.918, dx=dFdx(rP),dy=dFdy(rP);
        vec3 face=normalize(cross(dx,dy)+vec3(0.,1.e-12,0.));
        float head=smoothstep(30.5,33.,rockP.x);
        vec3 weight=abs(rockN);
        weight*=weight;
        weight*=weight;
        // At a tight bevel a smooth normal can aim along the nearby
        // fracture. Reject the flattened projection using the true area.
        weight=mix(weight,weight*(abs(face)+.02)+.08*abs(face),head);
        weight/=max(.001,dot(weight,vec3(1.)));
        // Follow the same geological dip through every ledge and loose block.
        float bed=dot(rockP,vec3(.21,1.,-.105))+head*(.15*rockP.x-.105*rockP.z-12.72);
        vec3 slope=vec3(rockP.x,bed,rockP.z)*.093;
        vec4 seamX=texture2D(stoneGrain,slope.zy);
        vec4 seamY=texture2D(stoneGrain,slope.xz);
        vec4 seamZ=texture2D(stoneGrain,slope.xy);
        vec4 stone=seamX*weight.x+seamY*weight.y+seamZ*weight.z;
        vec4 grain=texture2D(stoneGrain,vec2(slope.x+.64*slope.z,slope.y-.21*slope.x)*3.67);
        float lo=stone.a-.5, hi=grain.a-.5, grit=grain.b-.5;
        float mineral=stone.b-.5;
        float fault=bed*.63+.37*lo+.085*hi;
        float strike=dot(rockP,vec3(.48,.16,.32))+.75*lo+.16*hi;
        float joint=1.-smoothstep(.02,.137,abs(fract(strike)-.5));
        float split=1.-smoothstep(.021,.101,abs(fract(fault)-.5));
        float quartz=1.-smoothstep(.0,.068,abs(fract(fault*.67-.15)-.5));
        joint*=smoothstep(.24,.6,stone.a+.47*hi);
        split*=smoothstep(.31,.68,grain.a-.49*lo);
        quartz*=smoothstep(.39,.74,stone.a+.42*grit);
        // Near the beacon a second, dipping fault intersects the first.
        // Broken quartz lenses and iron deposits follow the same beds.
        vec2 cutAxis=vec2(rockP.x-.49*rockP.z,rockP.z+.47*rockP.x);
        vec4 schist=texture2D(pierGrain,vec2(.165*(rockP.x+.68*rockP.z),.241*bed));
        float scale=schist.b-.50;
        float flakes=.94*scale+.38*grit;
        vec2 cleft=cutAxis*vec2(.365,.30)
          +rockP.y*vec2(.093,-.086)+vec2(.36,-.24)*lo+vec2(.14,.09)*hi+.086*grit+.046*scale;
        vec2 cut=abs(fract(cleft)-.5);
        vec2 pixel=clamp(fwidth(cleft),vec2(.015),vec2(.23));
        vec2 shadow=vec2(1.)-smoothstep(vec2(.0),vec2(.046,.036)+.67*pixel,cut);
        shadow*=vec2(.064)/(vec2(.056)+pixel);
        float trace=max(shadow.x,shadow.y)*smoothstep(.21,.58,stone.a-.51*hi+.37*mineral);
        float fold=bed/1.59-.28*lo+.056*hi+.041*grit+.118*flakes;
        float gap=abs(fract(fold)-.5);
        float scar=(1.-smoothstep(.008,.073,gap))*smoothstep(.41,.66,schist.a-.41*lo+.45*grit);
        float vein=(1.-smoothstep(.005,.059,abs(gap-.113)))*smoothstep(.56,.77,schist.a+.31*hi-.63*scale);
        joint=mix(joint,trace,head);
        split=mix(split,scar,head);
        quartz=mix(quartz,vein,head);
        // Grassy shelves grade into lichen and iron-stained rock at their lips.
        float ledge=smoothstep(.19,.88,rockN.y);
        float growth=.53*shelfMask.y+.46*ledge+.34*lo+.24*hi+.21*grit;
        float spray=smoothstep(1.7,5.45,rockP.y+.63*lo);
        float soil=ledge*.32+.46*shelfMask.y+.36*lo+.26*hi+.19*mineral-.26*joint-.16*flakes;
        float grass=mix(smoothstep(.31,.65,growth),smoothstep(.33,.57,soil),head)*spray;
        grass=max(grass,shelfMask.z);
        float lichen=smoothstep(.56,.78,stone.a+.31*mineral+.5*hi+.15*grit)*spray;
        float level=rockP.y-.27*hi-.14*mineral-.10*grit;
        float wet=1.-smoothstep(1.13,1.72,level);
        // The talus under the timber piers sits in the outer tidal basin.
        // Ramp off the fine grain before the bed becomes subpixel.
        float shelfLow=1.-smoothstep(1.21,2.,rockP.y);
        float talus=smoothstep(-68.,-63.3,rockP.z)*(1.-smoothstep(30.,34.,rockP.x))*shelfLow;
        float bankFade=smoothstep(21.,36.,distance(rockP,cameraPosition));
        float bank=talus*(1.-bankFade);
        // The entire headland is in the outer reach. Its tide turns
        // before the near shore. Exposed cracks drain more slowly.
        float waterline=pierSea;
        float fresh=1.-smoothstep(waterline-.05,waterline+.29,level);
        float salt=1.-smoothstep(.012,.145,abs(level-1.54));
        float wash=1.-smoothstep(.01,.109,abs(level-waterline-.032));
        float dew=rockP.y-pierSea+.071*flakes-.079*hi-.069*grit;
        float crust=(1.-smoothstep(.0,.174,abs(dew-.04)))*smoothstep(.21,.69,schist.a+.19*scale-.23*lo);
        float oxide=smoothstep(.28,.71,stone.a-.51*hi+.27*mineral);
        vec3 rock=mix(vec3(.259,.269,.296),vec3(.32,.293,.249),oxide);
        float runoff=smoothstep(.26,.74,stone.a-.47*hi-.18*grit-.39*mineral-.58*scale);
        float seep=wetHistory(rockP-vec3(0.,.014+.037*runoff,0.),false)*head;
        float film=max(fresh,seep*(.55+.45*runoff));
        float russet=smoothstep(.42,.76,stone.a+.57*hi+.29*grit-.36*mineral-.28*scale);
        float exposureLine=1.-smoothstep(1.4,3.27,level-.57*runoff-.2*flakes);
        vec3 slate=mix(vec3(.21,.211,.25),vec3(.418,.392,.344),oxide);
        slate=mix(slate,vec3(.43,.221,.105),russet*(.57-.29*ledge));
        slate*=1.-.32*runoff-.16*lichen;
        slate*=1.-.57*exposureLine;
        float fracture=1.-smoothstep(.14,.36,schist.b+.32*grit);
        float shell=smoothstep(.69,.84,schist.b+.23*grit+.06*hi);
        slate*=max(.11,1.+1.36*flakes-.46*fracture);
        slate+=vec3(.19,.16,.11)*shell;
        rock=mix(rock,slate,head);
        rock*=mix(vec3(1.),vec3(.78,.86,.48),lichen);
        rock*=max(.14,1.+(1.37-.51*head)*mineral+.89*grit);
        rock*=1.-.56*joint-.36*split;
        float crack=1.-smoothstep(.12,.39,stone.b);
        rock*=1.-.52*crack;
        rock+=vec3(.19,.167,.145)*quartz;
        rock*=mix(vec3(1.),vec3(.44,.49,.54),wet)*(1.-fresh*.14);
        rock+=vec3(.12,.109,.084)*salt*(.54+grit+.61*hi);
        rock*=1.-.52*seep;
        rock+=vec3(.065,.067,.055)*head*crust;
        vec3 turf=mix(vec3(.052,.074,.027),vec3(.222,.179,.056),
          smoothstep(.15,.8,stone.a-.66*hi+.44*mineral));
        float root=head*(1.-shelfMask.z);
        turf=mix(turf,vec3(.94,1.07,.86)*turf*max(.26,.58+1.21*flakes+.43*lo+.27*hi),root);
        float tips=shelfMask.z*shelfMask.g*smoothstep(.42,.89,shelfMask.r);
        turf+=vec3(.37,.194,.031)*tips*(.37+grain.a);
        turf*=max(.19,1.+.94*grit+.68*mineral-.48*joint);
        float exposure=shelfMask.r*(.88+.13*ledge)+.032;
        diffuseColor.rgb=mix(rock,turf,grass)*exposure;
        vec3 jointN=vec3(0.);
        float glisten=0., rind=0.;
        if(bank>.0001) {
          vec4 sx=textureGrad(pierGrain,rP.zy,dx.zy,dy.zy);
          vec4 sy=textureGrad(pierGrain,rP.xz,dx.xz,dy.xz);
          vec4 sz=textureGrad(pierGrain,rP.xy,dx.xy,dy.xy);
          // Skip projections parallel to a face. At the rounded rim the
          // vertex normals can point across a neighbouring fracture.
          vec3 area=abs(cross(dx,dy));
          vec3 axis=area/max(1.e-10,dot(area,vec3(1.)));
          vec3 pick=weight*(.055+axis)+.13*axis;
          pick/=max(.001,dot(pick,vec3(1.)));
          vec4 speck=sx*pick.x+sy*pick.y+sz*pick.z;
          vec4 seam=textureGrad(pierGrain,.41*rP.zy,.41*dx.zy,.41*dy.zy)*pick.x+
            textureGrad(pierGrain,.41*rP.xz,.41*dx.xz,.41*dy.xz)*pick.y+
            textureGrad(pierGrain,.41*rP.xy,.41*dx.xy,.41*dy.xy)*pick.z;
          jointN=vec3(0.,sx.g-.5,sx.r-.5)*pick.x+vec3(sy.r-.5,0.,sy.g-.5)*pick.y+
            vec3(sz.rg-.5,0.)*pick.z;
          float damp=smoothstep(.38,.78,speck.a+.17*seam.b-.1*hi);
          float host=smoothstep(.47,.77,seam.a+.33*mineral+.14*speck.b);
          float stain=smoothstep(.38,.72,seam.b+.29*hi-.14*grit);
          float cleavage=1.-smoothstep(.048,.19,abs(sin(bed*11.6+.91*hi+1.13*seam.b)));
          float bare=smoothstep(.59,.84,speck.b+.059*seam.a+.13*grit);
          float kelp=(1.-smoothstep(.39,.87,rockN.y))*host*(1.-smoothstep(.09,.75,level-.33*grit));
          float fringe=rockP.y-pierSea+.061*(seam.b-.43)+.048*(speck.b-.5);
          float edgeWet=1.-smoothstep(.015,.21,abs(fringe));
          float foam=(1.-smoothstep(.01,.075,abs(fringe)))*smoothstep(.42,.77,seam.a+.17*speck.b);
          wash=mix(wash,foam,bank);
          rind=host*bare;
          glisten=damp*(.41+.34*ledge+.31*fresh);
          vec3 hue=mix(vec3(.61,.71,.84),vec3(1.21,.98,.73),stain);
          vec3 local=rock*hue*(.21+1.32*speck.b+.52*seam.b+.16*grit);
          local=mix(local,vec3(.052,.059,.019),.8*kelp);
          local*=1.-.25*edgeWet;
          local*=1.-.43*cleavage*smoothstep(.32,.65,stone.b);
          local+=vec3(.135,.117,.093)*bare*(.16+.72*host+.21*damp);
          diffuseColor.rgb=mix(diffuseColor.rgb,local*exposure,bank);
        }
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.86-.25*wet-.24*film+.18*grit-.11*quartz,.34,.95);
        roughnessFactor=mix(roughnessFactor,clamp(.63-.31*glisten+.14*grit-.08*wash,.26,.81),bank);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // A filtered height gradient keeps glancing surfaces continuous even
        // when the viewpoint crosses the edge between two large triangles.
        vec3 chip=vec3(0.,seamX.g-.5,seamX.r-.5)*weight.x+
          vec3(seamY.r-.5,0.,seamY.g-.5)*weight.y+
          vec3(seamZ.rg-.5,0.)*weight.z;
        chip+=vec3(grain.rg-.5,grain.r-.5)*.39;
        chip+=head*.51*vec3(schist.rg-.5,schist.r-.5);
        chip+=bank*(.81+.42*rind)*jointN;
        // Steep scarps retain the plane of the fracture under the
        // rounded lip. Ledges carry a softer layer of soil and turf.
        float stoneFace=head*(1.-shelfMask.z)*(.47-.22*grass);
        normal=mix(normal,mat3(viewMatrix)*face,stoneFace);
        normal=normalize(normal+mat3(viewMatrix)*chip*(1.04-.38*grass));
      `)
      .replace('#include <opaque_fragment>',`
        vec3 n=normal*mat3(viewMatrix);
        float sunset=1.;
        #if NUM_HEMI_LIGHTS > 0
          sunset=smoothstep(.55,.84,hemisphereLights[0].skyColor.r);
        #endif
        // Amber from the western horizon catches the windward cuts. Some
        // warmth from the cottages remains when the sky turns to blue hour.
        float edge=max(0.,dot(n,vec3(-.85,.47,.24)));
        float west=smoothstep(25.,38.,rockP.x);
        float graze=(.29*edge+.75*edge*edge+.063)*(.41+.59*spray);
        vec3 glow=mix(vec3(.19,.11,.048),vec3(.51,.24,.081),sunset);
        outgoingLight+=diffuseColor.rgb*glow*graze*(.64+.36*west);
        outgoingLight+=vec3(.12,.073,.018)*tips*(.48+.52*sunset)*(.41+edge);
        float glint=max(0.,dot(n,vec3(-.19,.68,.705)));
        glint*=glint;
        outgoingLight+=vec3(.049,.060,.085)*glint*glint*(.45*wet+.68*fresh)*exposure*(1.-head);
        float sprayEdge=smoothstep(.28,.67,grain.a+.52*mineral);
        outgoingLight+=vec3(.095,.102,.132)*wash*sprayEdge*(1.-head*.73);
        outgoingLight+=vec3(.074,.083,.107)*crust*head;
        // A damp face reflects the actual angle of sky seen from the eye.
        // Cap the narrow specular lobe across the rough waterline.
        vec3 eye=normalize(cameraPosition-rockP);
        vec3 ray=reflect(-eye,n);
        float arc=1.-smoothstep(.025,.38,abs(ray.y-.115));
        float rim=1.-clamp(dot(n,eye),0.,1.);
        rim*=rim*rim;
        vec3 pool=vec3(.036,.058,.084)*smoothstep(-.24,.73,ray.y);
        pool+=mix(vec3(.068,.049,.062),vec3(.184,.103,.067),sunset)*arc;
        outgoingLight+=pool*head*exposure*(.12+.88*rim)*(.22*wet+.82*film);
        vec3 lobes=reflectedLight.directSpecular;
        outgoingLight-=head*lobes*(1.-1./(1.+lobes*(6.6+14.*film)));
        vec3 incidentSky=reflectedLight.directDiffuse;
        outgoingLight-=root*incidentSky*(1.-1./(1.+incidentSky*4.9));
        // As the fine cuts disappear, carry the same broad reflection
        // from the western pier to the low skerry beyond the ladder.
        float skerry=smoothstep(-71.,-65.,rockP.z)*shelfLow;
        float plates=mix(talus,skerry,min(1.,1.25*bankFade));
        float wetShelf=max(bank,plates*(1.-smoothstep(10.,22.,rockP.x)));
        if(wetShelf>.0001)outgoingLight-=wetShelf*lobes*(1.-1./(1.+2.47*lobes));
        if(bank>.0001) {
          vec3 incident=normalize(rockP-cameraPosition);
          float fresnel=pow(1.-clamp(dot(-incident,n),0.,1.),3.);
          vec3 r=reflect(incident,n);
          float sky=pow(max(0.,dot(r,normalize(vec3(-.41,.6,-.92)))),7.);
          float bounce=max(0.,dot(n,normalize(vec3(.59,.51,.68))));
          outgoingLight+=bank*(diffuseColor.rgb*vec3(.55,.42,.36)*bounce+
            vec3(.091,.117,.161)*glisten*(.14+.63*sky+.47*fresnel)*exposure);
        }
        #include <opaque_fragment>
      `)
  }
  const mesh=new Mesh(geometry,material)
  mesh.name='Tern Head · granite and gorse'
  group.add(mesh)
  return () => {
    releaseLights()
    clearGlass()
    mesh.removeFromParent()
    geometry.dispose()
    material.dispose()
    atlas.dispose()
  }
}
