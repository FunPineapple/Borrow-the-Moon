import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, MeshStandardMaterial,
  Quaternion, Vector3, type DataTexture, type Group,
} from 'three'
import { laidHemp } from '../../cordage'

export const v=(x=0,y=0,z=0)=>new Vector3(x,y,z)
export const turn=2*Math.PI
export const hemp=0, hazel=1, chalk=2, weed=3, cork=4, iron=5

export function sequence(seed:number) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}

// One shader across all three batches. Attribute z selects the substrate.
// Filament/leaf markings follow the twist of the mesh instead of world axes.
export function gearMaterial(grit:DataTexture) {
  const m=new MeshStandardMaterial({vertexColors:true,roughness:.63,side:DoubleSide})
  m.name='Tide-stained hemp, wrack and calcite'
  m.onBeforeCompile=s=>{
    s.uniforms.uFibreMap={value:grit}
    const local='varying vec3 vYarn, vGear; varying mat3 vLoft;\n'
    s.vertexShader=local+'attribute vec3 yarn;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vYarn=yarn;
        vGear=position;
        vLoft=normalMatrix;
      `)
    s.fragmentShader=local+laidHemp+'uniform sampler2D uFibreMap;\n'+s.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        float kind=vYarn.z;
        vec3 rake=normalize(vLoft*vec3(.71,.32,.62));
        vec3 skyDir=normalize(vLoft*vec3(.53,.49,.73));
        // Blend three projections across the rounded floats and shell lips.
        // All gear is rigid and shares the same rotation as the doorway.
        vec3 weights=abs(vNormal*vLoft);
        weights*=weights;
        weights*=weights;
        weights/=max(.001,dot(weights,vec3(1.)));
        vec3 p=vGear*5.31;
        vec4 dx=texture2D(uFibreMap,p.zy);
        vec4 dy=texture2D(uFibreMap,p.xz);
        vec4 dz=texture2D(uFibreMap,p.xy);
        vec4 dust=dx*weights.x+dy*weights.y+dz*weights.z;
        vec3 grit=vec3(0.,dx.g-.5,dx.r-.5)*weights.x+vec3(dy.r-.5,0.,dy.g-.5)*weights.y+
                  vec3(dz.rg-.5,0.)*weights.z;
        vec4 pits=texture2D(uFibreMap,(vGear.xy+vGear.z*vec2(-.71,.36))*1.23);
        float f=clamp(dust.b*.52+pits.b*.48,0.,1.);
        float rough=.58, ridge=0., lift=1., edge=.15, through=0., slick=0.;
        float wear=smoothstep(.44,.74,.57*dust.b+pits.a*.46+.46*dust.a);
        float exposed=1., relief=0., resolved=0., nap=0., filament=0.;
        if(kind<1.5){
          // Darken the web inside the funnel and the hoops on the landing.
          float cavity=length((vGear-vec3(1.338,2.18,.25))/vec3(.36,.38,.39));
          exposed=(.37+.63*smoothstep(.63,.97,cavity))*(.43+.57*smoothstep(1.92,2.045,vGear.y));
        }
        vec3 albedo=diffuseColor.rgb;
        if(kind<.5){
          // One full lay in six diameters. The long ropes carry the same
          // turn in their cross section. The fine yarns run against it.
          vec2 lay=vec2(vYarn.x*(2.9/12.),vYarn.y);
          vec3 fibre=hemp(lay,.44*dust.b+.56*pits.b);
          float damp=1.-smoothstep(1.93,2.017,vGear.y+.028*(pits.b-.5));
          // The finest fibres catch the light only when wider than a
          // pixel. Keep their height separate from the broad strand.
          float yarn=dot(lay,vec2(13.,29.));
          float thread=sin(6.2831853*(yarn+.19*dust.b+.13*pits.b));
          nap=1.-smoothstep(.17,.51,fwidth(yarn));
          filament=.000091*thread;
          albedo*=max(.17,1.26*fibre.x-.224+.124*nap*thread)*(.94+.19*wear-.24*damp);
          resolved=1.-smoothstep(.14,.66,3.*fwidth(lay.x-lay.y));
          relief=.00155*fibre.y;
          rough=.78+fibre.z-.22*damp;
          edge=.068;
          lift=.81;
          slick=.15*damp;
        }else if(kind<1.5){
          vec4 grain=texture2D(uFibreMap,vYarn.xy*vec2(.024,.64));
          albedo*=.53+grain.b*.93;
          albedo+=vec3(.092,.067,.032)*smoothstep(.43,.74,grain.b*.48+grain.a);
          ridge=.27*(grain.g-.5);
          rough=.57;
          edge=.18;
        }else if(kind<2.5){
          // Pale growth ridges fade at the dark folded mouth of each shell.
          float calcite=smoothstep(.045,.20,albedo.r);
          float flute=14.*vYarn.y+.23*dust.b;
          float lines=cos(6.2831853*flute)*(1.-smoothstep(.15,.61,fwidth(flute)));
          albedo*=.54+.94*dust.b+.28*lines*calcite;
          albedo+=vec3(.13,.096,.074)*calcite*wear;
          albedo*=1.-.49*smoothstep(.29,.70,dust.a+.44*pits.a);
          ridge=.10*lines*calcite;
          rough=.43+.18*calcite;
          edge=.19+.57*calcite;
          lift=.89;
          slick=.27+.31*(1.-calcite);
        }else if(kind<3.5){
          // Thin, salt-paled margins and a darker rib emerge through
          // the wet cuticle. Round air vesicles lack the central vein.
          float blade=1.-step(3.125,kind);
          float fold=abs(vYarn.y)*blade;
          float rib=(1.-smoothstep(.025,.22,fold))*blade;
          float tip=smoothstep(.65,.98,fold);
          float fleck=smoothstep(.38,.78,dust.a+.24*pits.a+.28*pits.b);
          albedo*=1.04-.18*rib+.19*tip+.23*fleck;
          albedo+=vec3(.027,.015,.002)*(tip+.57*fleck);
          rough=.33+.04*fold+.09*wear;
          ridge=.11*rib;
          lift=1.13;
          edge=.21+.42*tip+.20*wear;
          through=(.22+.68*tip+.26*wear)*smoothstep(.014,.092,albedo.r);
          slick=.64+.26*fleck+.17*tip;
        }else if(kind<4.5){
          // Hand-cut cork discs, tar in the joints and ochre paint
          // rubbed through to a fibrous, matte surface on the shoulders.
          float skin=.46*dust.a+.48*pits.b+.45*dust.b;
          float chip=smoothstep(.47,.70,skin);
          float crust=1.-smoothstep(.004,.079,abs(.55-skin));
          float weather=.53*dust.b+.31*pits.b+.28*dust.a;
          vec3 centre=vGear.x<1.35?vec3(1.226,2.029,.794):vec3(1.461,2.,.755);
          vec3 offset=vGear-centre;
          float cut=dot(offset,vec3(.117,1.,-.066))+.0038*(weather-.5);
          float course=cut/.048+.32;
          float grain=abs(fract(course+.5)-.5);
          float join=(1.-smoothstep(.008,.047,grain))*(1.-smoothstep(.054,.31,fwidth(course)));
          float band=(1.-smoothstep(.009,.014,abs(cut-.04)))*smoothstep(.22,.53,weather);
          albedo=mix(albedo,vec3(.52,.406,.282),band*.52);
          albedo=mix(albedo,vec3(.197,.119,.065)*(.5+.64*vYarn.x),chip);
          albedo+=vec3(.048,.037,.021)*crust*(.32+.68*wear);
          albedo*=1.-.64*smoothstep(.28,.66,pits.a+.45*dust.a);
          albedo*=1.-.25*join;
          relief=.00081*(skin-.14*chip);
          resolved=1.;
          float soaked=1.-smoothstep(.005,.087,vGear.y-1.921+.021*(weather-.5));
          rough=.77+.11*chip-.19*soaked;
          edge=.106*(1.-.75*chip);
          lift=.79;
          slick=.067+.26*soaked;
          exposed=(.27+.73*smoothstep(1.925,2.023,vGear.y))*
            (.46+.54*smoothstep(.022,.054,length(offset.xz+vec2(.011,0.))+max(0.,-offset.y)));
        }else{
          albedo+=vec3(.14,.049,.011)*smoothstep(.5,.82,f+.34*dust.a);
          rough=.46;
          edge=.41;
        }
        diffuseColor.rgb=(albedo*(.39+1.26*f)+vec3(.058,.046,.031)*dust.a*pits.a)*exposed;
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=clamp(rough+.19*(f-.54)-dust.a*.05,.31,.91);
      `)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(kind<.5 || (kind>3.5 && kind<4.5)){
          // Take derivatives of the unfiltered height, then attenuate
          // subpixel ridges. No additional texture reads or tangent stream.
          vec3 tx=dFdx(-vViewPosition), ty=dFdy(-vViewPosition);
          vec3 s=cross(ty,normal), t=cross(normal,tx);
          float det=dot(tx,s);
          vec3 slope=resolved*(s*dFdx(relief)+t*dFdy(relief))+
            nap*(s*dFdx(filament)+t*dFdy(filament));
          normal=normalize(normal-sign(det)*slope/max(1.e-8,abs(det))+vLoft*grit*.57);
        }else normal=normalize(normal+vLoft*grit*.82+rake*ridge);
      `)
      .replace('#include <opaque_fragment>',`
        // Match the amber rake across the granite and cooler reflected sky.
        float quay=max(0.,dot(normal,rake));
        float sky=pow(max(0.,dot(normal,skyDir)),12.);
        outgoingLight+=diffuseColor.rgb*vec3(.86,.51,.21)*lift*(.11+quay);
        outgoingLight+=vec3(.18,.16,.151)*sky*exposed*edge*(.4+.64*f+.39*wear);
        outgoingLight+=vec3(.115,.056,.004)*through*(.22+.78*abs(dot(normal,rake)));
        // View-dependent streaks on the wet fronds, dark mussels and
        // soaked cork. Both bands match the neighboring wet granite.
        if(slick>0.) {
          vec3 eye=normalize(vViewPosition);
          vec3 glint=reflect(-eye,normal);
          float grazing=pow(1.-clamp(dot(eye,normal),0.,1.),3.);
          float cool=pow(max(0.,dot(glint,skyDir)),6.);
          float dusk=pow(max(0.,dot(glint,vLoft*vec3(.869,.091,.486))),17.);
          outgoingLight+=(vec3(.24,.29,.45)*cool+vec3(.89,.56,.33)*dusk)
              *(.145+.61*grazing)*exposed*slick;
        }
        #include <opaque_fragment>
      `)
  }
  return m
}

const colors=new Map<number,Color>()
const pigment=(c:number)=>Math.round(Math.min(1,c)*65535)
export class Batch {
  private xyz:Float32Array
  private shade:Uint16Array
  private yarn:Float32Array
  private indices:Uint16Array|Uint32Array
  private seams:number[]=[]
  private ni=0
  count=0

  // On high, all three batches previously exhausted their first allocation.
  // Reserve the larger one immediately. Finish still trims the unused tail.
  constructor(low:boolean) {
    const size=3*(low?5376:10752)
    this.xyz=new Float32Array(size)
    this.shade=new Uint16Array(size)
    this.yarn=new Float32Array(size)
    this.indices=new Uint16Array(2*size)
  }

  private grow() {
    const size=2*this.xyz.length
    const xyz=new Float32Array(size), shade=new Uint16Array(size), yarn=new Float32Array(size)
    const indices=size/3>65535?new Uint32Array(2*size):new Uint16Array(2*size)
    xyz.set(this.xyz)
    shade.set(this.shade)
    yarn.set(this.yarn)
    indices.set(this.indices)
    this.xyz=xyz
    this.shade=shade
    this.yarn=yarn
    this.indices=indices
  }

  vertex(p:Vector3, tone:number, ao:number, kind:number, u=0, w=0) {
    let c=colors.get(tone)
    if(!c){ c=new Color(tone); colors.set(tone,c) }
    const id=this.count++, at=3*id
    if(at===this.xyz.length)this.grow()
    this.xyz[at]=p.x
    this.xyz[at+1]=p.y
    this.xyz[at+2]=p.z
    this.shade[at]=pigment(c.r*ao)
    this.shade[at+1]=pigment(c.g*ao)
    this.shade[at+2]=pigment(c.b*ao)
    this.yarn[at]=u
    this.yarn[at+1]=w
    this.yarn[at+2]=kind
    return id
  }

  private triangle(a:number,b:number,c:number) {
    if(this.ni+3>this.indices.length)this.grow()
    this.indices[this.ni++]=a
    this.indices[this.ni++]=b
    this.indices[this.ni++]=c
  }

  quad(a:number,b:number,c:number,d:number) {
    this.triangle(a,b,c)
    this.triangle(c,b,d)
  }

  /** On the exposed lengths, turn a single three-lobed skin at the same
   * pitch as the shader. The buried part of the coil keeps round sections
   * and a coarser sampling without breaking the continuous surface. */
  cord(path:Vector3[],radius:number,tint:number,n=5,kind=hemp,ao=1,laidFrom=Infinity) {
    let length=0
    const count=n+1, up=v(0,1,0), tangent=v(), cross=v(), p=v()
    if(laidFrom<path.length)for(let i=1;i<=laidFrom;i++)length-=path[i].distanceTo(path[i-1])
    for(let i=0;i<path.length;i++) {
      if(i) length+=path[i].distanceTo(path[i-1])
      tangent.subVectors(path[Math.min(i+1,path.length-1)],path[Math.max(0,i-1)]).normalize()
      if(Math.abs(tangent.dot(up))>.98) Math.abs(tangent.z)<.8?up.set(0,0,1):up.set(1,0,0)
      cross.crossVectors(tangent,up).normalize()
      up.crossVectors(cross,tangent)
      const laid=i>=laidFrom, spin=(laid?length/(12*radius):0)+(laidFrom<path.length?1/6:0)
      const taper=radius<.0025?1-.86*i/(path.length-1):1
      for(let j=0;j<=n;j++) {
        const around=j/n+spin, angle=turn*around
        const valley=laid && j%(n/3)===0
        const r=radius*(laid?(valley?.872:1.048):taper)
        p.copy(path[i]).addScaledVector(up,r*Math.cos(angle)).addScaledVector(cross,r*Math.sin(angle))
        const id=this.vertex(p,tint,ao,kind,length/(radius*2.9),around)
        if(i && j) this.quad(id-count-1,id-count,id-1,id)
        if(j===n)this.seams.push(id-n,id)
      }
    }
    if(laidFrom<path.length){
      const end=this.vertex(path[path.length-1],tint,.59*ao,kind,length/(radius*2.9))
      for(let j=end-count;j<end-1;j++)this.triangle(j,j+1,end)
    }
  }

  /** Latitude rings also serve for cork markers, line knots and air bladders. */
  bead(p:Vector3,r:Vector3,tint:number,kind:number,n=6,rows=4,lean=0,axis?:Vector3,shade?:(p:Vector3)=>number) {
    const rotate=axis?new Quaternion().setFromUnitVectors(v(0,1,0),axis):undefined
    const start=this.count, q=v()
    for(let i=0;i<=rows;i++) {
      const y=-Math.cos(i*Math.PI/rows),width=Math.sin(i*Math.PI/rows)
      const slices=i===0||i===rows?1:n
      for(let j=0;j<slices;j++) {
        const a=turn*j/n
        // The two floats are built up from shaved cork discs. Preserve
        // their surveyed seats and the flattened bearing under each eye.
        const swell=kind===cork?1+.047*y*y+.012*Math.cos(5*a+1.46*i)+.009*Math.sin(3*a-.89*i):1
        q.set(swell*width*r.x*Math.cos(a)+lean*y,r.y*y,swell*width*r.z*Math.sin(a))
        if(rotate)q.applyQuaternion(rotate)
        q.add(p)
        this.vertex(q,tint,(.74+.28*y)*(shade?shade(q):1),kind,i/rows,j/n)
      }
    }
    for(let j=0;j<n;j++) {
      const k=(j+1)%n
      this.triangle(start,start+1+j,start+1+k)
      for(let i=0;i<rows-2;i++) {
        const id=start+1+i*n
        this.quad(id+j,id+n+j,id+k,id+n+k)
      }
      const id=start+1+(rows-2)*n
      this.triangle(id+n,id+k,id+j)
    }
  }

  finish(parent:Group,m:MeshStandardMaterial,name:string,shadow=true) {
    if(!this.ni)return
    // Drop unused capacity before retaining the finished batches.
    const geo=new BufferGeometry(), end=3*this.count
    geo.setAttribute('position',new BufferAttribute(this.xyz.slice(0,end),3))
    geo.setAttribute('color',new BufferAttribute(this.shade.slice(0,end),3,true))
    geo.setAttribute('yarn',new BufferAttribute(this.yarn.slice(0,end),3))
    geo.setIndex(new BufferAttribute(this.indices.slice(0,this.ni),1))
    geo.computeVertexNormals()
    // The texture seam runs down the rope, but the smooth normal must
    // continue across it or each hoop picks up an artificial hard edge.
    const normal=geo.attributes.normal, n=v(), other=v()
    for(let i=0;i<this.seams.length;i+=2) {
      const a=this.seams[i], b=this.seams[i+1]
      n.fromBufferAttribute(normal,a).add(other.fromBufferAttribute(normal,b)).normalize()
      normal.setXYZ(a,n.x,n.y,n.z)
      normal.setXYZ(b,n.x,n.y,n.z)
    }
    const mesh=new Mesh(geo,m)
    mesh.name=name
    mesh.receiveShadow=true
    mesh.castShadow=shadow
    parent.add(mesh)
  }
}
