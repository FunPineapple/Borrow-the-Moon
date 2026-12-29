import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Vector3, type MeshStandardMaterial } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Sim } from '../api'
import { wetHistoryGLSL, wetMap } from '../terrain/wetMap'
import { CORD, OAK, STONE } from './wear'
import { fittings } from './fittings'

const { sin, cos, PI, abs, min, max, floor } = Math
const tau = PI * 2
const inset = .242
const cut = 6, blade = 7
const clamp = (n:number)=>min(1,max(0,n))

// The faces at either collar are round. Exposed wood above them breaks on
// the grain. Sweep the cap inward on the very same rays so the checks in
// the crown continue down the sides, even where the lip has torn away.
export function harborPost(index:number, low:boolean) {
  const parts:BufferGeometry[]=[]
  let seed = 1337 + index*6881
  const rand = () => (seed = Math.imul(seed,1664525)+1013904223>>>0) / 4294967296
  const shift = index*1.93+.312
  const grain = new Color([0x897261,0x776355,0x896e57][index])
  const rim = new Color([0xa38b71,0x977a5f,0x9e8267][index])
  const p:number[]=[], c:number[]=[], uv:number[]=[], stock:number[]=[], ids:number[]=[]
  const steps = low ? 29 : 52
  const angles = Array.from({length:steps},(_,i)=>i*tau/steps + .024*(rand()-.5))
  const section = [
    [-1.14,.207],[-.795,.199],[-.655,.195],[-.591,.192],
    [-.566,.19],[-.493,.1875],[-.38,.18],[-.258,.172],[-.19,.164],
    [-.159,.16],[-.099,.157],[-.05,.157],[-.025,.157],[.05,.157],
    [.078,.16],[.121,.167],[.173,.17],[.207,.169],[.229,.164],
    [.239,.155],[.243,.141],[.244,.105],[.245,.048],[.245,0],
  ]
  const channels = [0, .61, 1.45, 2.83, 3.64, 4.17, 5.43]
  const checks = angles.map(a=>{
    let loss=0, bruise=0
    for(let j=0;j<channels.length;j++) {
      const d=abs(sin(.5*(a-shift-channels[j])))
      loss=max(loss,clamp(1-(j%2 ? 31:14)*d)*(1-.097*j))
      bruise=max(bruise,clamp(1-(j%3 ? 14:6)*d)*(1-.079*j))
    }
    const wear = .004*sin(5*a+shift)+.002*cos(13*a-2*shift)+.0017*sin(30*a)
    const tear = .007*loss+.003*bruise
    return {loss,bruise,wear,tear}
  })
  function course(j:number, end:boolean) {
    const [height,radius]=section[j]
    const rise = clamp((height-.069)*6.54)
    const base = clamp((-height-.564)*12)+clamp((-.187-height)*16)*clamp((height+.5)*15)
    const fade = clamp((radius-.008)/.133)
    const dip = rise*rise
    // At the sawn centre the radius and fade both vanish. Each sector
    // shares the same position, end grain UV, colour and upright normal.
    for(let k=0;k<=(radius===0?0:steps);k++) {
      const n=k%steps, a=angles[n], {wear,tear,loss,bruise}=checks[n]
      const knot=.0011*sin(3*a+shift)-.00031*cos(11*a+shift)
      const wood=(j>=20 ? .56:1)*(knot+rise*wear+base*(wear+.003*sin(a*4+height*8)))
      const r=radius + fade*(wood-(.34*rise+.42*dip)*tear)
      const x=r*sin(a), z=r*cos(a)
      const y=height+fade*(dip*(.006*sin(a+shift)+.002*cos(2*a)-tear*fade)+.003*base*sin(8*a+height*9))
      const sx=x-.018*y
      const dark = clamp((-.139-y)*1.94)
      const foot = (1-.72*dark)*(1-.56*clamp((-y-.64)*2.7))
      const hoop = min(abs(y-.012),abs(y+.53))-.032
      const shade=1-.53*clamp(1-abs(hoop)*42)-.28*clamp(1-abs(y+.13)*17)
      const factor = foot*shade*(1-.21*loss*dip*fade-.06*bruise*rise*fade+.067*sin(a*14+shift)*fade)
      const moss = dark*clamp(.53+.34*sin(a*7+7*height)+.26*cos(a*21-shift))
      const color=end ? rim : grain
      c.push(factor*(color.r-.082*moss),factor*(color.g+.002*moss),factor*(color.b-.027*moss))
      p.push(sx,y,z+inset)
      if(end)uv.push(x*2.9,z*2.9)
      else uv.push(y*1.12+.531*index+.015*sin(a*3), (k===steps?1:0)*3+a*(3/tau)+.491*index+.009*sin(14*a+4*y))
      stock.push(end?cut:OAK,end?shift:height)
    }
  }
  // A separate unwrap on the sawn end keeps the tree's heart and growth
  // rings in the wood. The two sides still share a continuous rounded lip.
  function join(start:number, center=false) {
    for(let k=0;k<steps;k++) {
      const n=start+k, m=n+steps+1
      ids.push(n,n+1,center?start+steps+1:m)
      if(!center)ids.push(m,n+1,m+1)
    }
  }
  const shoulder=18
  for(let j=0;j<=shoulder;j++) {
    course(j,false)
    if(j)join((j-1)*(steps+1))
  }
  for(let j=shoulder;j<section.length;j++) {
    course(j,true)
    if(j>shoulder)join(j*(steps+1),j===section.length-1)
  }
  const shell = new BufferGeometry()
  shell.setAttribute('position',new Float32BufferAttribute(p,3))
  shell.setAttribute('color',new Float32BufferAttribute(c,3))
  shell.setAttribute('uv',new Float32BufferAttribute(uv,2))
  shell.setAttribute('stock',new Float32BufferAttribute(stock,2))
  shell.setIndex(ids)
  shell.computeVertexNormals()
  const normal=shell.getAttribute('normal')
  const n=new Vector3(),v=new Vector3()
  function share(a:number,b:number) {
    n.fromBufferAttribute(normal,a).add(v.fromBufferAttribute(normal,b)).normalize()
    for(const at of [a,b]) normal.setXYZ(at,n.x,n.y,n.z)
  }
  for(let j=0;j<=23;j++)share(j*(steps+1),j*(steps+1)+steps)
  for(let k=0;k<=steps;k++)share(shoulder*(steps+1)+k,(shoulder+1)*(steps+1)+k)
  normal.setXYZ(normal.count-1,0,1,0)
  parts.push(shell)

  fittings((g,paint,kind,u,v)=>{
    const count=g.getAttribute('position').count, tex=g.getAttribute('uv')
    const tint=new Color(paint), rgb=new Float32Array(3*count), info=new Float32Array(2*count)
    for(let k=0;k<count;k++) {
      const light=.926+.144*rand()
      rgb[3*k]=tint.r*light
      rgb[3*k+1]=tint.g*light
      rgb[3*k+2]=tint.b*light
      info[2*k]=kind
      if(kind===CORD)info[2*k+1]=1
      tex.setXY(k,tex.getX(k)*u,tex.getY(k)*v)
    }
    g.setAttribute('color',new BufferAttribute(rgb,3))
    g.setAttribute('stock',new BufferAttribute(info,2))
    if(!g.index)g.setIndex(new BufferAttribute(Uint16Array.from({ length: count }, (_,i)=>i),1))
    else {
      // A rolled pole can leave the first or last seam vertex unreferenced.
      // Trim after tinting so the remaining fittings keep their grain.
      const ids=g.index.array
      const first=ids.includes(0)?0:1, end=ids.includes(count-1)?count:count-1
      if(first || end<count) {
        if(first)for(let i=0;i<ids.length;i++)ids[i]--
        for(const [key,a] of Object.entries(g.attributes)) {
          const n=a.itemSize
          g.setAttribute(key,new BufferAttribute(a.array.subarray(first*n,end*n),n,a.normalized))
        }
      }
    }
    parts.push(g)
  },index,low,inset)

  // Bed against the actual triangle. Shells cluster on the sheltered flank
  // between the kelp stain and the lower ring of iron.
  const shellP:number[]=[],shellC:number[]=[],shellUV:number[]=[],shellI:number[]=[],shellStock:number[]=[]
  for(let i=0;i<(low?27:71);i++) {
    const tier=i%3===1?1:6
    const cy=tier===1 ? -.71 : -.327
    const patch=(i%6)*1.045-.046+shift*.35
    const a=patch+.62*(rand()+rand()-1)
    const y=cy+.062*(rand()+rand()-1)
    const h=clamp((y-section[tier][0])/(section[tier+1][0]-section[tier][0]))
    const f=(a/tau+1)%1*steps, k=floor(f), u=f-k
    const pos=(tier*(steps+1)+k)*3
    const lerp=(j:number)=> {
      const p0=p[pos+j],p1=p[pos+j+3],p2=p[pos+3*(steps+1)+j],p3=p[pos+3*(steps+2)+j]
      return u+h<=1?p0+(p1-p0)*u+(p2-p0)*h:p3+(p2-p3)*(1-u)+(p1-p3)*(1-h)
    }
    const x=lerp(0), z=lerp(2)
    const r=.0048+.016*rand()**2
    const light=new Color(i%7===0?0x413832:i%5===0?0xa48b78:0xd7c6a7)
    const first=shellP.length/3, side=low?4:6
    const axisX=sin(a),axisZ=cos(a)
    for(let turn=0;turn<2;turn++) {
      const length=r*(turn?.34:1), depth=r*(turn?.64:-.32)
      for(let j=0;j<side;j++) {
        const phi=tau*j/side+patch, dx=cos(phi)*length, dy=sin(phi)*length
        shellP.push(x+dx*axisZ+depth*axisX,lerp(1)+dy,z-dx*axisX+depth*axisZ)
        const value=(turn?1.09:.56)*(.71+.38*rand())
        shellC.push(light.r*value,light.g*value,light.b*value)
        shellUV.push(a+j/side*.17,y+turn*.21)
        shellStock.push(STONE,0)
        if(!turn){
          const next=(j+1)%side
          shellI.push(first+j,first+next,first+side+j,first+side+j,first+next,first+side+next)
        }
      }
    }
  }
  // A few torn ribbons of bladderwrack catch on the leeward seam.
  // Model a central vein with two crinkled edges. The root comes out of
  // the crimp between the timber and the lower iron, well below the line.
  for(let clump=0;clump<2;clump++) {
    const start=1.03+3.33*clump+index*.48
    const strips=clump ? (low?2:4) : (low?3:5)
    for(let j=0;j<strips;j++) {
      const first=shellP.length/3, count=low?9:14
      const angle=start+.063*(j-strips*.5)+rand()*.022
      const len=.144+rand()*.18, twist=(rand()-.6)*.51
      const width=.007+rand()*.012
      const tint=new Color(j%3?0x765624:0x8d732a)
      for(let i=0;i<=count;i++) {
        const f=i/count, y=-.502-f*len, curve=j+7*f+shift
        const a=angle+twist*f+.06*sin(curve)*f
        const dist=.189+.022*clamp(f*count)+.019*sin(f*PI)+.006*sin(1.41*curve)*f
        const reach=width*(.38+.63*sin(f*PI)+.21*sin(3.4*curve))
        for(let d=-1;d<=1;d++) {
          const offset=reach*d, r=dist+.005*cos(curve*2.05)*d+(d===0?.003:0)
          shellP.push(r*sin(a)-.018*y+offset*cos(a),y+.005*d*f*sin(curve*1.5),
            inset+r*cos(a)-offset*sin(a))
          const tinting=(.59+.24*abs(d))*(1-.34*f)*(.77+.35*rand())
          shellC.push(tint.r*tinting,tint.g*tinting,tint.b*tinting)
          shellUV.push(y*1.25+j,d*.046)
          shellStock.push(blade,0)
          if(d<1&&i<count){
            const n=first+3*i+d+1
            shellI.push(n,n+3,n+4,n,n+4,n+1)
          }
        }
      }
    }
  }
  const shells=new BufferGeometry()
  shells.setAttribute('position',new Float32BufferAttribute(shellP,3))
  shells.setAttribute('color',new Float32BufferAttribute(shellC,3))
  shells.setAttribute('uv',new Float32BufferAttribute(shellUV,2))
  shells.setAttribute('stock',new Float32BufferAttribute(shellStock,2))
  shells.setIndex(shellI)
  shells.computeVertexNormals()
  parts.push(shells)
  const post=mergeGeometries(parts)
  for(const part of parts)part.dispose()
  return post
}

const brine=/* glsl */ `
  vec2 trace=wetTrace(vStake,false);
  float film=trace.x;
  // Every tide dissolves part of the salt fringe, leaving streaks where
  // iron ran down the grain. The foot stays green even after a long ebb.
  if(board<.5 && vStake.x<0.) {
    float band=vFinish.y;
    float rust=max(smoothstep(-.27,-.037,band)*(1.-step(-.019,band)),
                   smoothstep(-.8,-.564,band)*(1.-step(-.55,band)));
    float gouge=.29*(scab.b-.5)+.71*surface.b;
    float mark=rust*smoothstep(.49,.81,gouge)*(.34+.8*scab.g);
    diffuseColor.rgb*=1.-vec3(.48,.73,.86)*mark;
    float scar=1.-smoothstep(.116,.24,.76*grainR+.24*stain);
    height-=.37*scar;
    diffuseColor.rgb*=1.-.51*scar;
  }
  float salt=.37*(scab.b-.5)+.33*(grainR-.5)+.3*(surface.a-.5);
  float deposited=smoothstep(.09,.38,salt);
  if(board>6.5) {
    height*=.38;
    roughnessFactor=.48;
  } else if(board>5.5) {
    float shift=vFinish.y;
    vec2 cut=vMapUv-vec2(.074*cos(shift),.063*sin(shift));
    float growth=length(cut*vec2(.91,1.04));
    float rings=growth*198.+3.1*sin(growth*24.+shift)+1.9*(surface.a-.5)+1.1*(surface.b-.5);
    float line=sin(rings)*(1.-smoothstep(1.6,4.2,fwidth(rings)));
    float split=1.;
    float radialWidth=max(fwidth(cut.x),fwidth(cut.y));
    vec2 d=normalize(cut+vec2(.0001));
    for(int i=0;i<4;i++) {
      float a=shift+1.57+float(i)*2.723;
      vec2 root=vec2(cos(a),sin(a));
      float dist=abs(dot(cut,root)+.023*(surface.a-.5)+.005*(scab.b-.5));
      float thin=smoothstep(.027+.088*float(i),.36,growth);
      float stroke=mix(.002,.009,thin);
      float blade=1.-smoothstep(.0,stroke+radialWidth*.61,dist);
      split=min(split,1.-blade*thin*step(.0,dot(d,vec2(root.y,-root.x))));
    }
    float scar=smoothstep(.62,.84,pock+.43*salt);
    diffuseColor.rgb*=(.95+.117*line+.61*salt-.28*scar)*(.06+.94*split);
    height=.64*height+.39*split-.058*line+.24*salt-.17*scar;
  }
  float wet=clamp(film*(1.12-.45*salt),0.,1.);
  float oxide=clamp(1.-film-.48*stain,.0,1.)*deposited;
  diffuseColor.rgb*=1.-wet*.42;
  diffuseColor.rgb+=vec3(.061,.059,.053)*oxide;
  roughnessFactor=mix(roughnessFactor,clamp(.28+.31*pock-.12*grainR,.24,.58),wet);
`

/** Keep the local tide in the same texture as the beach. Weather in the
 * parent material still handles rust, timber fibres and tarred hemp.
 * A draw-wide flag keeps the lines out of the pile weathering pass. */
export function castWeather(material:MeshStandardMaterial,sim:Sim,piles=true) {
  Object.assign((material as MeshStandardMaterial & { defines:Record<string,number|string> }).defines,{BERTH:1})
  material.onBeforeCompile=shader=>{
    shader.uniforms.uPiles={value:piles}
    shader.uniforms.uWetHistory={value:wetMap(sim)}
    const varying='varying vec3 vStake;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvStake=position;')
    shader.fragmentShader=varying+'uniform bool uPiles;\n'+wetHistoryGLSL+shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',`#include <normal_fragment_begin>
      if(uPiles){${brine}} else if(board>7.5 && board<8.) {
        // Water drains off the raised fibres first. Judge the crown by
        // the smooth rope normal and world up, before the fine yarn relief.
        float crown=smoothstep(0.,.8,dot(normal,viewMatrix[1].xyz));
        float damp=clamp((8.-board)*2.5,0.,1.)*(1.-.22*crown);
        diffuseColor.rgb*=1.-vec3(.56,.50,.43)*damp;
        roughnessFactor=mix(roughnessFactor,.50+.17*pock,damp);
      }`)
  }
}
