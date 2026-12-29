import { Color, Mesh, type DataTexture, type Group, type MeshLambertMaterial } from 'three'
import type { Sim } from '../api'
import { Batch, type Point } from '../village/batch'
import { graniteUniform } from './quayhouse/surfaces'
import { roadWidth, roadX } from '../layout'
import { skipMoonShadow } from '../display'
import { backshore } from './backshore'
import { weatherBank } from './bankMaterial'
import { strandRange } from './tidemark/range'

/** The reverse orbital view sees a fragment of the mainland beyond the
 * landing. Tops rise behind the net loft, clear of the playable crossing. */
function buildLandfall(low: boolean, grit: DataTexture, sim: Sim) {
  const b = new Batch(low, low ? 12_000 : 19_000)
  let seed=7126
  const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0)/4294967296)
  const pick = (p:number[]) => p[Math.floor(rand()*p.length)]
  const blocks = [0x9d9385,0x867f7a,0xb4a190,0x625c5b,0x8e807a]
  // Raised storm beach with a continuous stone landing under the loft.
  b.box(-5.73,-.41,5.48,6.55,4.17,5.43,0x666365)
  const lip=(z:number)=>roadX(z)+.5*roadWidth(z)
  const west=-9.875, east=lip(10)-.085
  b.box((east+west)*.5,-.45,9.91,east-west,4.28,4.97,0x55545a)
  for (let i=0;i<8;i++) {
    const px=-8.45+i*.803
    b.box(px,1.625,2.64,.79,.42,.58,pick(blocks),0,.03*rand())
    for (let j=0;j<5;j++) {
      b.box(px,1.206-j*.427,2.75,.792,.411,.6+.12*rand(),pick(blocks),0,(rand()-.5)*.11)
    }
  }
  // The street supplies one dressed curb. Keep these courses behind its
  // retaining wall, stepping out under the overhang once the wall ends.
  for(let i=0;i<6;i++) {
    const pz=7.76+i*.82
    const face=lip(pz+.405)-(pz<9.8?.08:.035)
    b.box(face-.245,1.53,pz,.49,.268,.8,pick(blocks))
    for(let j=0;j<5;j++) b.box(face-.285,1.20-j*.43,pz,.51+rand()*.11,.412,.81,pick(blocks))
  }
  const prepare=netSlip(b,grit)
  const shore=b.finish()
  shore.group.name='Net loft | mainland'
  const dock=shore.group.children.find(o=>o.name.endsWith('stone'))
  if(dock instanceof Mesh) {
    prepare(dock)
    // The slip uses world-space texture projections throughout.
    dock.geometry.deleteAttribute('uv')
    strandRange(dock)
  }
  const bank=backshore(low)
  skipMoonShadow(bank.material)
  weatherBank(bank.material,grit,sim)
  shore.group.add(bank)
  // Batch disposes all child geometries and its own materials.
  return {...shore,dispose(){bank.material.dispose();shore.dispose()}}
}

export function addLandfall(parent: Group, low: boolean, grit: DataTexture, sim: Sim) {
  const shore=buildLandfall(low,grit,sim)
  parent.add(shore.group)
  return shore
}

/** Keep the working quay separate from the tidal causeway. These narrow
 * flags top the mainland at y=1.675. Their seaward edge follows the kerb
 * from the loft's projecting abutment to the end of the dressed wall. */
function netSlip(b:Batch, grit:DataTexture) {
  const end:number[]=[b.count]
  const low=b.low
  let seed=93264
  const jitter=()=>((seed=(Math.imul(seed,1103515245)+12345)>>>0)/4294967296)
  const pick=(p:number[])=>p[Math.floor(jitter()*p.length)]
  const around=(n:number,fn:(i:number,j:number)=>void)=>{
    for(let i=0;i<n;i++)fn(i,(i+1)%n)
  }
  function blank(x:number,z:number,width:number,depth:number,y:number,h:number,stone:boolean) {
    const w=width*.5,d=depth*.5
    const c=stone?.023:.011
    const chip=()=>c*(.46+1.21*jitter())
    const a=chip(),a1=chip(),a2=chip(),a3=chip()
    const corner=[[-w,-d+a],[-w,d-a1],[-w+a1,d],[w-a2,d],[w,d-a2],[w,-d+a3],[w-a3,-d],[-w+a,-d]]
    const tint=stone?pick([0x817d7c,0x726d6b,0x63636b,0x6a6261,0x817676]):
      pick([0x7b5343,0x8b6756,0x665052,0x896958,0x90705a])
    const skirt=new Color(tint).multiplyScalar(stone?.43:.69)
    const foot=corner.map(([u,v]):Point=>[x+u,y-h,z+v])
    const waist=corner.map(([u,v]):Point=>[x+u,y-c*(.77+.42*jitter()),z+v])
    const crown=corner.map(([u,v]):Point=>[x+u*(1.-c/w),y+jitter()*(stone?.007:.002),z+v*(1.-c/d)])
    const centre:Point=[x,y+(stone?.005:.002),z]
    around(8,(i,j)=>{
      b.quad(foot[i],foot[j],waist[j],waist[i],skirt)
      b.quad(waist[i],waist[j],crown[j],crown[i],tint)
      b.tri(crown[i],crown[j],centre,tint)
      if(!stone&&i&&j)b.tri(foot[0],foot[j],foot[i],skirt)
    })
  }

  let front=5.681
  blank(-3.339,5.558,.329,.235,1.724,.091,true)
  blank(-2.968,5.558,.383,.229,1.722,.091,true)
  blank(-2.632,5.558,.264,.231,1.72,.097,true)
  for(let row=0;row<7;row++){
    const back=front+.346+jitter()*.074, z=.5*(front+back)
    const l=-3.46-.0208*(z-4), r=roadX(back)-roadWidth(back)*.5-.047
    let from=l
    const count=row%3===0?3:2
    for(let col=0;col<count;col++) {
      const to=col===count-1?r:l+(r-l)*(col+1)/count+.113*(jitter()-.5)
      blank(.5*(to+from),z,to-from-.012,back-front-.011,1.723+.016*jitter(),.101,true)
      from=to
    }
    front=back
  }
  end.push(b.count)

  // Four short boards end at the creel seat. A narrow plank fills
  // the return at the corner. Below them two oak ledgers carry the
  // deck to the cut end, beyond the last post.
  const beam=0x49302a
  b.box(-5.89,1.709,1.93,6.193,.18,.212,beam)
  b.box(-5.89,1.72,2.16,6.189,.15,.121,beam)
  for(let i=0;i<21;i++) {
    const x=-8.87+i*.298
    const z1=i>=17?2.245:2.875
    blank(x,(z1+1.765)*.5,.288,z1-1.765,1.917+.003*jitter(),.126,false)
    if(i===17)blank(-3.8795,2.567,.139,.614,1.917,.126,false)
  }
  b.box(-3.086,1.341,1.931,.141,.839,.146,beam,0,0,-.742)
  for(let i=0;i<4;i++) {
    const x=-8.8+(i+.5)*1.36
    for(const d of [-1,1])b.box(x+d*.277,1.247,1.93,.126,1.189,.125,0x614334,0,0,-d*.77)
  }
  end.push(b.count)
  const post=(i:number)=>-8.80+i*1.36
  // Overlap only the buried tenons and tie the cap to the post with
  // a wrought band. Two ribs preserve its round silhouette from the steps.
  function column(x:number,t:number,u:number,r:number,s:number,tone:number) {
    const n=low?8:14
    const ring=(j:number,h:number,w:number):Point=>[x+w*Math.sin(2*Math.PI*j/n),h,1.93+w*Math.cos(2*Math.PI*j/n)]
    around(n,(i,j)=>{
      const color=new Color(tone).multiplyScalar(.89+.16*jitter())
      const p=ring(i,t,r),q=ring(j,t,r)
      b.quad(ring(i,u,s),ring(j,u,s),q,p,color)
      b.tri(p,q,[x,t,1.93],tone)
    })
  }
  for(let i=0;i<5;i++){
    const x=post(i)
    column(x,2.564,-2.204,.106,.129,0x6e5140)
    column(x,2.578,2.543,.094,.107,0x7c6153)
  }
  end.push(b.count)
  for(let i=0;i<5;i++){
    const x=post(i)
    column(x,2.548,2.495,.116,.117,0x49342c)
    column(x,2.554,2.538,.117,.117,0x926a49)
    column(x,2.498,2.486,.118,.118,0x765039)
    column(x,2.394,2.32,.121,.122,0x715343)
    column(x,2.022,1.917,.124,.136,0x3a2c29)
    for(const dy of [2.519,2.354,1.987]) {
      const off=dy>2.5?.118:dy>2.3?.122:.129
      b.cyl(x+off,dy,1.93,.015,.018,.018,0x997754,low?6:10,0,0,-Math.PI*.5)
    }
  }
  // A steel strap closes the open end of each ledger.
  for (const [x,y,z,w,h] of [[-2.7935,1.709,1.93,.212,.18],[-2.7955,1.72,2.16,.121,.15]]) {
    b.box(x+.005,y,z,.016,h-.007,w-.008,0x47302a)
    for(const d of [-1,1]) {
      b.box(x-.074,y,z+d*w*.5,.172,h-.011,.014,0x49312a)
      b.cyl(x-.075,y,z+d*(w*.5+.009),.015,.019,.018,0x8d6b49,low?6:10,Math.PI*.5)
    }
    for(const d of [-1,1]) {
      const head=y+d*(h*.241)
      b.cyl(x+.014,head,z,.027,.031,.011,0x291f1f,low?7:10,0,0,-Math.PI*.5)
      b.cyl(x+.023,head,z,.016,.021,.014,0x9e7652,6,0,0,-Math.PI*.5)
    }
  }
  for(let i=low?15:0;i<21;i++){
    const x=-8.87+i*.298
    for(const dx of [-.082,.082]){
      if(Math.abs(x+dx-post(Math.round((x+dx+8.8)/1.36)))<.153)continue
      b.cyl(x+dx,1.9195,1.944,.012,.02,.011,0x44302a,low?5:8)
    }
  }
  end.push(b.count)
  for(let i=1;i<5;i++) {
    const steps=low?10:16,n=low?5:8
    const ring=(k:number,j:number):Point=>{
      const t=k/steps,a=j*2*Math.PI/n
      return [post(i-1)+.112+1.136*t,2.358-.254*Math.sin(Math.PI*t)+.018*Math.cos(a),1.93+.018*Math.sin(a)]
    }
    for(let k=0;k<steps;k++)around(n,(j,h)=>{
      b.quad(ring(k,j),ring(k,h),ring(k+1,h),ring(k+1,j),0xc7a471)
    })
  }
  end.push(b.count)

  // The mainland has no window lamps. Reuse the last lamp component as
  // a material tag for the existing stone batch, including its sheltered
  // flags, oak boards, uprights, straps and slung rope. All work here
  // precedes the crag geometry, so the batch contains only stone indices.
  return dressSlip(end,grit)
}

function dressSlip(end:number[], grit:DataTexture) {
  return (mesh:Mesh)=>{
    const g=mesh.geometry, lamps=g.getAttribute('harborLamps'), ix=g.getIndex()!
    for(let id=1;id<end.length;id++){
      for(let i=end[id-1]*3;i<end[id]*3;i++) lamps.setZ(ix.getX(i),id*.2)
    }
    const m=mesh.material as MeshLambertMaterial
    skipMoonShadow(m)
    m.customProgramCacheKey=()=> 'wet-slip'
    m.onBeforeCompile=s=>{
      s.uniforms.uGranite=graniteUniform(grit)
      s.uniforms.uGrit={value:grit}
      s.vertexShader='attribute vec3 harborLamps; varying vec3 dock; varying float kind;\n'+s.vertexShader
        .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb*=vColor.rgb;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ndock=position;kind=harborLamps.z;')
      s.fragmentShader='varying vec3 dock; varying float kind; uniform sampler2D uGranite,uGrit;\n'+s.fragmentShader
        .replace('#include <map_fragment>', `
          vec3 direction=inverseTransformDirection(normalize(vNormal),viewMatrix);
          float slab=1.-step(.31,kind), tree=1.-step(.69,kind);
          vec2 axes=dock.xy+dock.z*vec2(.281,.77);
          vec2 board=mix(dock.xz+dock.y*vec2(.28,.57),vec2(dock.x+.68*dock.z,dock.y),step(.51,kind));
          vec4 frost=texture2D(uGranite,axes*1.49);
          vec4 knots=texture2D(uGrit,board*vec2(3.33,.41)+frost.rr*.027);
          vec4 ash=texture2D(uGrit,axes*2.23);
          float salts=smoothstep(.55,.79,frost.b+.15*ash.a);
          float thread=sin(316.*board.x+4.*knots.b+2.8*ash.b);
          float plank=.20+1.39*knots.b+.33*ash.b+.12*thread;
          float split=1.-smoothstep(.22,.43,knots.b+.12*ash.b);
          float footing=smoothstep(1.45,1.92,dock.y+.1*ash.b);
          float a=slab>.5?.149+1.27*frost.b+.47*ash.b:
            tree>.5?plank*(1.-.39*split):.32+.63*knots.b+.72*frost.b;
          float contact=mix(.53,1.,footing);
          if(kind>.1 && kind<.3)contact*=.41+.59*smoothstep(-3.537,-3.265,dock.x);
          diffuseColor.rgb*=a*contact;
        `)
        .replace('#include <normal_fragment_maps>', `
          vec2 fibre=mix(knots.rg-.49,frost.rg-.49,slab);
          normal=normalize(normal+mat3(viewMatrix)*vec3(fibre.x,fibre.y,ash.g-.5)*.57);
        `)
        .replace('#include <opaque_fragment>', `
          vec3 N=inverseTransformDirection(normal,viewMatrix);
          vec3 V=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
          float top=max(0.,direction.y);
          float bounced=pow(max(.0,dot(N,normalize(vec3(.63,.23,-.86)))),2.);
          float shine=pow(max(.0,dot(reflect(-V,N),normalize(vec3(.23,.21,-.86)))),12.);
          float damp=clamp(.34+.6*ash.b+.34*frost.b-.27*footing,.0,1.);
          float mark=abs(dock.y-1.513+(ash.b-.48)*.076);
          float brine=(1.-smoothstep(.015,.099,mark))*smoothstep(.24,.68,frost.b+.11*ash.a);
          outgoingLight+=vec3(.078,.073,.058)*brine;
          outgoingLight+=diffuseColor.rgb*vec3(1.39,.74,.41)*bounced;
          outgoingLight+=vec3(.036,.047,.082)*damp*(.3+.65*top)*contact;
          outgoingLight+=vec3(.74,.519,.359)*shine*damp*(.47+.89*salts)*contact;
          outgoingLight+=vec3(.116,.084,.052)*salts*(.23+.61*bounced)*contact;
          #include <opaque_fragment>
        `)
    }
  }
}
