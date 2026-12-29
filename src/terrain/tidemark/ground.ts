import {
  BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector3,
  DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, type Group,
} from 'three'
import { strandRange } from './range'
import { seabed } from '../../layout'
import { shelfAxes } from '../shelf'
import { wetHistoryGLSL } from '../wetMap'

// Match the two triangles in each cell of the visible shelf. A small chip
// sitting on the analytic bed would sometimes float above a diagonal cut.
function cell(axis:number[], value:number) {
  let lo=0, hi=axis.length-1
  while (hi-lo>1) {
    const i=(lo+hi)>>1
    if (axis[i]<value) lo=i
    else hi=i
  }
  return lo
}

export function tidemarkGround(low:boolean) {
  const {xs,zs}=shelfAxes(low)
  const n=xs.length
  const samples=new Float32Array(n*zs.length).fill(NaN)
  const shadow=new Float32Array(samples.length)
  // A fine contact mask in world metres shares the shingle pass. Preserve
  // small shadows between grid samples without splitting the shelf mesh.
  const size=low?320:512, scale=size/32
  const dust=new Uint8Array(size*size*2)
  const footprint=new Uint8Array(samples.length)
  const up=new Vector3(0,1,0), normal=new Vector3()
  function imprint(x:number,z:number,r:number,aspect:number,angle:number) {
    const span=r*1.38+.059
    if(x<=-10+span || x>=22-span || z<=-58+span || z>=6-span)return
    const a=1/(span*scale), b=1/((aspect*r*1.40+.057)*scale)
    const c=Math.cos(angle), s=Math.sin(angle)
    const ix=(x+10)*scale-.5, jz=(z+58)*scale-.5
    const reach=span*scale
    const first=Math.ceil(ix-reach), last=Math.floor(ix+reach)
    for(let j=Math.ceil(jz-reach);j<=jz+reach;j++) {
      const v=j-jz
      for(let i=first,k=j*size+i;i<=last;i++,k++) {
        const u=i-ix
        const ax=(u*c-v*s)*a, az=(u*s+v*c)*b
        const weight=1.-ax*ax-az*az
        if(weight>0)dust[k]=Math.max(dust[k],Math.round(255*weight*(.36+.64*weight)))
      }
    }
    const start=cell(xs,x-span), end=cell(xs,x+span)
    for(let j=cell(zs,z-span);j<zs.length-1&&zs[j]<z+span;j++)
      for(let i=start;i<=end;i++) footprint[j*n+i]=1
  }
  const yaw=new Matrix4(), tilt=new Quaternion(), stretch=new Vector3()
  function bottom(i:number,j:number) {
    const k=j*n+i
    if(Number.isNaN(samples[k])) samples[k]=seabed(xs[i],zs[j])
    return samples[k]
  }

  // A ribbon follows the same triangles as a stone foot. Sampling a
  // height alone should not allocate an entire placement matrix.
  function height(x:number,z:number,basis?:Vector3) {
    const i=cell(xs,x), j=cell(zs,z)
    const dx=xs[i+1]-xs[i], dz=zs[j+1]-zs[j]
    const u=(x-xs[i])/dx, v=(z-zs[j])/dz
    const right=bottom(i+1,j), far=bottom(i,j+1)
    const flip=u+v>1
    const base=flip ? bottom(i+1,j+1) : bottom(i,j)
    const gx=flip ? base-far : right-base, gz=flip ? base-right : far-base
    if(basis)basis.set(-gx/dx,1,-gz/dz)
    return base+gx*(flip?u-1:u)+gz*(flip?v-1:v)
  }

  function place(x:number,z:number,r:number,h:number,aspect:number,angle:number) {
    const y=height(x,z,normal)
    if(r<.2 && (y> -1.12 || y+h> -.9))imprint(x,z,r,aspect,angle)
    const slope=r<.18 ? 1 : .63
    normal.x*=slope
    normal.z*=slope
    normal.y=Math.max(1,Math.hypot(normal.x,normal.z))
    // Tall outcroppings are rooted in bedrock under the sediment.
    if (h>r*1.18) normal.set(0,1,0)
    const transform=new Matrix4().makeRotationFromQuaternion(tilt.setFromUnitVectors(up,normal.normalize()))
    return transform.multiply(yaw.makeRotationY(angle)).scale(stretch.set(r,h,aspect*r))
      .setPosition(x,y-Math.min(.018,h*.09),z)
  }

  // Coarse rock feet are already darkened in the shelf. Here the damp
  // recesses between smaller chips form linked, finer runs of dark shingle.
  function stain(x:number,z:number,r:number) {
    const w=.13+1.9*r
    const first=cell(xs,x-w)
    for(let j=cell(zs,z-w); j<zs.length&&zs[j]<z+w; j++) {
      const dz=(z-zs[j])/w
      for(let i=first; i<n&&xs[i]<x+w; i++) {
        const dx=(x-xs[i])/w, d=1-dx*dx-dz*dz
        if (d<=0) continue
        const k=j*n+i
        shadow[k]=Math.min(.55,shadow[k]+.35*d*d)
      }
    }
  }

  function finish(group:Group,grit:DataTexture,history:DataTexture) {
    const xyz:number[]=[],mask:number[]=[],indices:number[]=[]
    const ids=new Int32Array(samples.length).fill(-1)
    function id(p:number) {
      if(ids[p]>=0)return ids[p]
      const i=p%n, j=Math.floor(p/n)
      xyz.push(xs[i],bottom(i,j),zs[j])
      return ids[p]=mask.push(shadow[p])-1
    }
    for(let j=1;j<zs.length;j++) for(let i=1;i<n;i++) {
      const d=j*n+i, a=d-n-1, b=d-n, c=d-1
      if(footprint[a]||shadow[a]+shadow[b]+shadow[c]>.03)indices.push(id(a),id(c),id(b))
      if(footprint[a]||shadow[b]+shadow[c]+shadow[d]>.03)indices.push(id(b),id(c),id(d))
    }
    const geo=new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(xyz,3))
    geo.setAttribute('occlusion',new Float32BufferAttribute(mask,1))
    geo.setIndex(indices)
    const patch=new DataTexture(dust,size,size*2,RedFormat)
    patch.name='Shingle contact'
    patch.magFilter=LinearFilter
    patch.minFilter=LinearMipmapLinearFilter
    patch.generateMipmaps=true
    patch.needsUpdate=true
    const mat=new ShaderMaterial({
      uniforms:{grit:{value:grit},contact:{value:patch},uWetHistory:{value:history}},
      vertexShader:/* glsl */`
        varying float shadow;
        varying vec3 stone;
        attribute float occlusion;
        void main(){
          shadow=occlusion;
          stone=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }
      `,
      fragmentShader:/* glsl */`
        varying float shadow;
        varying vec3 stone;
        uniform sampler2D grit, contact;
        ${wetHistoryGLSL}
        void main(){
          vec4 grain=texture2D(grit,stone.xz*1.17);
          vec2 visit=wetTrace(stone,false);
          float wet=mix(visit.x,smoothstep(.014,.5,visit.x),.63);
          float sheet=1.-smoothstep(.04,3.2+11.5*grain.a,visit.y);
          float shade=texture2D(contact,(stone.xz+vec2(10.,58.))/vec2(32.,64.)).r;
          float furrow=shadow*clamp(1.19-grain.a*.85-.44*grain.b,.32,1.);
          float foot=smoothstep(.026,.78,shade);
          float edge=4.*foot*(1.-foot);
          // Fine olive growth in the protected furrows. A glistening line
          // on the outer edge fades as the surrounding sand dries.
          float growth=smoothstep(.48,.78,grain.b+.21*grain.a)*furrow;
          float bead=edge*sheet*smoothstep(.38,.68,grain.r+.34*grain.a);
          float alpha=clamp(furrow*(.75+.23*wet)+foot*(.30+.29*wet),0.,.70);
          vec3 tint=vec3(.011,.009,.015)+growth*vec3(.109,.147,.049);
          tint+=bead*vec3(.32,.30,.235);
          gl_FragColor=vec4(tint,alpha);
        }
      `,
      transparent:true, depthWrite:false, toneMapped:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    })
    // Bind only the texture so the material can release the survey grids.
    mat.addEventListener('dispose',patch.dispose.bind(patch))
    const mesh=new Mesh(geo,mat)
    mesh.name='Damp shingle'
    mesh.renderOrder=-20
    mesh.layers.set(2)
    strandRange(mesh)
    group.add(mesh)
  }
  return {height,place,stain,imprint,finish}
}
