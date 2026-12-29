import { DataTexture, DefaultLoadingManager, NearestFilter, RGFormat, type Group, type MeshLambertMaterial } from 'three'
import { atlasRows, border, faceSize, meters, readLampBytes, recoverDepth } from './practicalMap'

/** Five incandescent sources share one atlas. Missing or delayed data keeps
 * the normal unshadowed falloff, including on browsers without gzip streams. */
export function lampShadows(group:Group,low:boolean) {
  const side=faceSize(low)
  const map=new DataTexture(new Uint8Array([255,255]),1,1,RGFormat)
  map.minFilter=map.magFilter=NearestFilter
  map.needsUpdate=true
  const tile={value:0}
  const uniforms={quayAtlas:{value:map},quayTile:tile}
  const abort=new AbortController()
  async function load() {
    if(typeof document==='undefined'||typeof DecompressionStream==='undefined'||
       new URLSearchParams(location.search).has('no-lamp-shadows')) {
      group.userData.lamps='disabled'
      return
    }
    const url=import.meta.env.BASE_URL+'village/lamps/'+(low?'low':'high')+'.bin'
    DefaultLoadingManager.itemStart(url)
    group.userData.lamps='loading'
    try {
      const response=await fetch(url,{signal:abort.signal})
      if(!response.ok||!response.body)throw Error('No lamp depth atlas')
      const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
      const raw=await readLampBytes(stream,side)
      if(abort.signal.aborted)return
      const data=recoverDepth(raw,side)
      // A one-texel fallback may already be resident after a delayed load.
      map.dispose()
      map.image={data,width:side*6,height:side*atlasRows}
      map.needsUpdate=true
      tile.value=side
      group.userData.lamps='ready'
    } catch {
      if(!abort.signal.aborted)group.userData.lamps='unavailable'
    } finally {DefaultLoadingManager.itemEnd(url)}
  }
  void load()
  return {
    uniforms,
    // Three includes the defines in the program key. Keep the same
    // filter on restore, even while the atlas is still the 1x1 fallback.
    prepare(material:MeshLambertMaterial & {defines?:Record<string,unknown>}) {
      material.defines={...material.defines, QUAY_FACE_SIZE:side}
    },
    dispose(){abort.abort(); map.dispose(); group.userData.lamps='disposed'}
  }
}

export const comparePractical=`
  uniform sampler2D quayAtlas;
  uniform float quayTile;
  float compareLamp(ivec2 texel,float z,float fade) {
    vec2 bytes=texelFetch(quayAtlas,texel,0).rg;
    float gap=z-dot(bytes,vec2(1.,256.))*(255.*${meters});
    return smoothstep(.0,fade,gap);
  }
  float quayShadow(vec3 toLamp,vec3 N,float facing,float row) {
    if(row<0.||quayTile<1.) return 1.;
    // Axial projection matches tools/village/lamps/raster.ts. Move the
    // receiver off its face by a fraction of a sample at grazing incidence.
    float f=quayTile*.5-${border}.;
    vec3 a=abs(toLamp);
    float scale=max(a.x,max(a.y,a.z))/f;
    vec3 p= -toLamp+N*(.003+.75*scale*(1.-facing));
    a=abs(p);
    bool x=a.x>=max(a.y,a.z);
    bool y=!x&&a.y>=a.z;
    vec3 q=x?p.yzx:y?p.zxy:p;
    float face=(x?0.:y?2.:4.)+(q.z<0.?1.:0.);
    float z=abs(q.z);
    vec2 uv=(vec2(face,row)+.5)*quayTile-.5+q.xy*(f/z);
    // The market receivers are below their lights, even after bias.
    // Lamp 4 occupies the unused halves and +Y tile of lamp 3. Keep all
    // interpolation in the original frame, translating only integer reads.
    ivec2 shift=ivec2(0);
    if(row>3.) shift=ivec2((x?vec2(.5,-1.):y?vec2(-1.,-1.):vec2(0.,-.5))*quayTile);
    ivec2 sample0=ivec2(uv)+shift;
    vec2 st=fract(uv);
    float bias=.0024+scale*(.16+.49*(1.-facing));
    float farEdge=.014+scale*(.65+2.4*(1.-facing));
    z-=bias;
    ivec2 dx=ivec2(1,0),dy=ivec2(0,1);
    float shade=mix(
      mix(compareLamp(sample0,z,farEdge),compareLamp(sample0+dx,z,farEdge),st.x),
      mix(compareLamp(sample0+dy,z,farEdge),compareLamp(sample0+ivec2(1),z,farEdge),st.x),st.y);
    #if QUAY_FACE_SIZE > 160
    if(quayTile>160. && z>.41) {
      float broad=.0;
      for(int i=0;i<6;i++){
        float angle=.39+float(i)*1.04719755;
        vec2 tap=uv+.5+vec2(cos(angle),sin(angle))*1.735;
        broad+=compareLamp(ivec2(tap)+shift,z-.74*bias,farEdge*1.85);
      }
      shade=mix(shade,broad*(1./6.),.525);
    }
    #endif
    return 1.-.88*shade;
  }
`
