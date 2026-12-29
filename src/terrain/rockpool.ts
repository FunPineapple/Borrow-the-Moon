import {
  BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedMesh,
  Matrix4, Mesh, MeshStandardMaterial, Ray, Vector3, type DataTexture, type Group,
} from 'three'
import type { Context } from '../api'
import { BOATS, COURT, roadWidth, roadX } from '../layout'
import { runoffGLSL } from './tidemark/runoff'
import { wetHistoryGLSL, wetMap } from './wetMap'
import { tidemarkGround } from './tidemark/ground'
import { coat, frond, makeLife, shell, softenCanopy } from './tidemark/life'
import { scree } from './tidemark/scree'
import { rockRange, strandRange } from './tidemark/range'
import { bedding } from './bedding'
import { ledges, wrack } from './wrack'
import { apronContact, apronLedge } from './tidemark/apron'
import { graniteUniform } from './quayhouse/surfaces'

type Slab = { shape: Vector3[][]; instances: { matrix: Matrix4; color: Color }[] }
type Detail = 'wrack' | 'star'
const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)
const tau = Math.PI * 2

// Thin bedded slate, a steep fluted edge, and a deeply worn shoulder.
// A notch in a ring runs through the next three courses. This leaves a
// continuous fissure even on the narrowest ledges, where a map blurs away.
function weathered(rings:Vector3[][], kind:number) {
  return rings.map((row,h)=>{
    const points:Vector3[]=[]
    const shift=kind===0 ? .09 : kind===1 ? -.06 : -.14
    const heights=[-.69,.12,.49,.69]
    for(let i=0;i<row.length;i++) {
      const p=row[i], q=row[(i+1)%row.length]
      const cuts=kind===0 ? i===2 : kind===1 ? i===0||i===4 : i===1||i===5
      const count=cuts ? 2 : 1
      for(let j=0;j<count;j++) {
        const v=p.clone().lerp(q,.49*j)
        if(j) v.multiplyScalar(kind===2?.66:.78)
        if(kind===0){
          v.z=Math.sign(v.z)*Math.pow(Math.abs(v.z),.73)
          v.x=Math.sign(v.x)*Math.pow(Math.abs(v.x),.86)
        }else if(kind===1) {
          v.x+=.14*(1-h/3)
          if(h===2)v.z*=1.12
        }else {
          v.z+=.21*v.x
          v.x*=h===3?.79:.97
        }
        const ledge=h===2 ? (kind===0?.12:kind===1?-.14:0) : 0
        v.y=heights[h]+.24*v.y+ledge+shift*v.z+.086*Math.sin(2.4*i+kind)
        // A nearly level sandstone cap survives on the broad shelves at
        // the foot of the threshold. Waves lap against its lower course.
        if(kind===2 && h===3) {
          v.x*=1.42
          v.z*=1.20
        }
        if(h===2) v.y=Math.min(v.y,.712+.043*Math.sin(i*1.45+kind)-.04*j)
        if(h===3) {
          const x=v.x-.17
          // Each incision ends on a shallow, sloping cap.
          v.y=.92-.15*Math.hypot(x,v.z)+.077*x-.064*v.z-.019*j
        }
        points.push(v)
      }
    }
    return points
  })
}

// Following the tide down an outcrop, the black wet line gives way to
// amber wrack, a chalky high-water line and finally lichen-dusted slate.
function slate(ctx: Pick<Context, 'sim'>, grit: DataTexture, contact: DataTexture) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: .68 })
  const wet = wetMap(ctx.sim)
  m.name = 'Intertidal slate and halite'
  m.addEventListener('dispose',()=>contact.dispose())
  m.onBeforeCompile = program => {
    program.uniforms.uWetHistory = { value: wet }
    program.uniforms.uGrit = { value: grit }
    program.uniforms.uPorphyry = graniteUniform(grit)
    program.uniforms.uApron = { value: contact }
    program.uniforms.uLandingSea = { get value(){return ctx.sim.sea} }
    // The armoured toe is the only deposit east of the landing, inland of
    // z=0. Tag whole stones so the change in finish never cuts across one.
    const varyings='varying vec3 vCliff; flat varying float vToe; varying vec2 vStaff;\n'
    program.vertexShader = varyings + program.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       vCliff = (modelMatrix * instanceMatrix * vec4(transformed,1.)).xyz;
       vToe = float(instanceMatrix[3].z>.0 && instanceMatrix[3].x>1.2);
       // The shingle pocket at the red cord. Measure lift along the
       // sloping bed normal, allowing for the buried part of each stone.
       vec2 q=instanceMatrix[3].xz-vec2(11.04,-45.95);
       vStaff=vec2(1.-smoothstep(1.56,4.08,dot(q,q)),
                   transformed.y-min(.09,.018/max(.001,instanceMatrix[1].y)));`
    )
    program.fragmentShader = `${varyings}
      uniform sampler2D uGrit, uPorphyry, uApron;
      uniform float uLandingSea;
      ${wetHistoryGLSL}
      ${runoffGLSL}
      ${program.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 uvSlate = vCliff.xz + vCliff.y * vec2(.47,1.35);
        vec3 stoneN = inverseTransformDirection(vNormal,viewMatrix);
        vec3 axis = stoneN;
        axis *= axis;
        axis *= axis;
        axis /= max(.001,dot(axis,vec3(1.)));
        float staff=vStaff.x, shear=0., soft=0.;
        vec3 dx=dFdx(vCliff),dy=dFdy(vCliff);
        if(staff>0.){
          // A rounded normal can favour a projection with almost no
          // area on this facet. Weight the actual footprints instead.
          vec3 plane=cross(dx,dy);
          plane*=inversesqrt(max(1.e-19,dot(plane,plane)));
          vec3 w=abs(plane)*(.09+stoneN*stoneN);
          axis=mix(axis,w/max(.0001,dot(w,vec3(1.))),staff);
          float spread=abs(dot(plane,vec3(.269,-.573,.773)));
          shear=staff*(1.-smoothstep(.05,.51,spread));
          soft=staff*smoothstep(.000018,.00030,max(dot(dx,dx),dot(dy,dy)));
        }
        vec4 gx=texture2D(uGrit,vCliff.yz*2.45);
        vec4 gy=texture2D(uGrit,vCliff.xz*2.45);
        vec4 gz=texture2D(uGrit,vCliff.xy*2.45);
        vec4 fleck=gx*axis.x+gy*axis.y+gz*axis.z;
        vec4 seams = texture2D(uGrit,uvSlate * vec2(.24,.56));
        // Granite from the same quarry as the landing. Follow all three
        // exposed fracture planes so veins turn the corner on vertical cuts.
        vec3 p = vCliff * 1.09;
        vec4 fx=texture2D(uPorphyry,p.zy);
        vec4 fy=texture2D(uPorphyry,p.xz);
        vec4 fz=texture2D(uPorphyry,p.xy);
        vec4 mineral=fx*axis.x+fy*axis.y+fz*axis.z;
        vec4 strata=texture2D(uPorphyry,uvSlate*vec2(.43,.27));
        // The broad diagonal wash runs out at a steep change in bedding.
        seams.ba=mix(seams.ba,vec2(.49,.126),shear);
        strata.ba=mix(strata.ba,vec2(.465,.29),shear);
        float mark = vCliff.y + (seams.b-.5)*.13 + (fleck.b-.5)*.052;
        float salt = 1. - smoothstep(.005, .047, abs(mark-1.405));
        float wall=1.-smoothstep(.1,.92,abs(stoneN.y));
        float seam=texture2D(uGrit,vec2((vCliff.x-vCliff.z*.59)*1.85,
                       vCliff.y*.23+.018*seams.b)).b;
        vec4 run=runOff(vCliff,wall,.32*seams.a+.43*strata.b+.33*mineral.b,seam);
        float wet=run.x;
        if(vCliff.y>1.35){
          float spray=wetHistory(vec3(vCliff.x,1.31,vCliff.z),false);
          wet=max(wet,spray*.49*(1.-smoothstep(1.43,1.86,mark)));
        }
        float grain = .61*fleck.b + .39*seams.b;
        float band = smoothstep(-.73,-.46,mark)*(1.-smoothstep(-.32,-.16,mark));
        float stratum = mark*49. + vCliff.x*5. + vCliff.z*8. + seams.b*1.8;
        float vein = smoothstep(.64,.95,sin(stratum)) * smoothstep(.25,.66,grain);
        float bladder = smoothstep(.41,.77,seams.b+.17*fleck.a)*band;
        diffuseColor.rgb *= (.49+grain*1.11) * (1.-wet*.39);
        diffuseColor.rgb *= (1.-.21*band-.22*vein);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.048,.042,.015),bladder*.68);
        float quartz = smoothstep(.70,.89,grain+.12*fleck.a);
        diffuseColor.rgb += (.018+.06*salt)*vec3(1.,.84,.58)*fleck.a;
        diffuseColor.rgb += vec3(.074,.061,.046)*quartz;
        diffuseColor.rgb += vec3(.05,.043,.024)*smoothstep(.65,.85,grain);
        float shine=clamp(.14+wet*.67+.24*stoneN.y+.41*(mineral.a-.5),0.,1.);
        float lip=smoothstep(1.12,1.49,vCliff.y);
        float near=1.-smoothstep(12.,25.,distance(vCliff,cameraPosition));
        float crust=smoothstep(.49,.85,strata.a+.49*(fleck.a-.17)+.18*(mineral.b-.43));
        float oxide=smoothstep(.44,.78,strata.b+.14*seams.b);
        float tide=(1.-smoothstep(.012,.112,abs(mark-uLandingSea)))*smoothstep(-10.,-6.5,vCliff.z);
        float cuts=vCliff.y*10.7-vCliff.x*2.31+vCliff.z*1.81+.91*strata.b+.37*seams.b;
        float crack=1.-smoothstep(.04,.18,abs(sin(cuts))+.064*(fleck.b-.5));
        crack*=smoothstep(.38,.66,seams.b*.52+strata.a*.65);
        float frost=smoothstep(.64,.86,mineral.b+.18*fleck.a+.071*strata.b);
        float shade=1.-.53*lip*texture2D(uApron,(vCliff.xz-vec2(1.,2.5))/3.).r;
        float side=1.-smoothstep(.21,.94,stoneN.y);
        float olive=crust*side*(.36+.39*lip+.31*wet);
        vec3 hue=mix(vec3(.67,.74,.88),vec3(1.31,1.09,.87),oxide);
        vec3 tone=diffuseColor.rgb*hue*(.18+1.42*mineral.b+.48*strata.b+.32*(fleck.a-.18));
        tone=mix(tone,vec3(.038,.043,.014),olive*.78);
        tone+=vec3(.11,.096,.066)*frost*(.19+.54*crust+.59*mineral.a);
        diffuseColor.rgb=mix(diffuseColor.rgb,tone*shade*(1.-.39*crack-.18*tide),near);
        // The water coats quartz and lichen as well as the slate below.
        diffuseColor.rgb *= mix(vec3(1.),vec3(.46,.506,.60),run.x)*(1.-.159*run.z);
        float seat=0.;
        if(staff>0.){
          float lift=vStaff.y+.12*(fleck.b-.5)+.08*(mineral.b-.46);
          seat=staff*(1.-smoothstep(.02,.54,lift));
          // Fine silt clings higher in pockets of open grain. It softens
          // a sheer face without carrying a stripe up the rounded crown.
          float fines=seat*(.16+.74*smoothstep(.31,.73,fleck.b+.16*seams.a));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.033,.031,.035)*(.43+mineral.b),fines);
          // After the surface film drains, salt blooms in exposed pores
          // above the darker pocket that stays in contact with the bed.
          float bloom=smoothstep(.57,.84,mineral.b+.18*fleck.a+.09*seams.b);
          bloom*=(staff-seat)*(1.-run.y)*(.31+2.1*wet*(1.-wet));
          diffuseColor.rgb+=vec3(.054,.052,.046)*bloom;
          diffuseColor.rgb*=1.-vec3(.17,.102,.045)*staff;
        }
        // Coarse, newly broken faces between the two rounded, inhabited
        // caps. Joint pockets hold the film long after the ridges lose it.
        float cleft = vToe * (1.-.71*lip);
        vec2 toeRoughness=vec2(0.);
        if(vToe>.5){
          float grit=smoothstep(.28,.81,.73*mineral.b+.36*seams.b+.18*fleck.a);
          float film=run.y*(.27+.73*run.z);
          toeRoughness=vec2(.69-.153*wet-.19*film+.13*(grit-.5),.94-.32*lip);
          float plane = vCliff.y-.37*vCliff.x-.22*vCliff.z+.067*(mineral.b-.5)+.13*(seams.b-.5);
          float joint=1.-smoothstep(.013,.061,min(abs(plane+.85),abs(plane+1.67)));
          float mica=smoothstep(.56,.82,.72*mineral.b+.41*strata.b+.26*fleck.a);
          float dark=(1.-.74*joint)*(1.-.34*crack);
          dark*=1.-wall*(1.-smoothstep(.96,1.30,mark))*(.16+.32*seam+.09*crust);
          vec3 mineralBed=mix(vec3(.026,.032,.041),vec3(.119,.102,.083),grit);
          mineralBed+=vec3(.068,.057,.04)*mica;
          mineralBed=mix(mineralBed,vec3(.043,.049,.018),olive*1.05);
          diffuseColor.rgb=(diffuseColor.rgb+mineralBed*cleft*(.69-.26*wet))*dark;
        }
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(.62,.24,wet) + (seams.b-.5)*.20 + .08*vein;
        roughnessFactor=mix(roughnessFactor,clamp(.68-.31*shine-.10*tide+.11*crust+.25*(mineral.a-.5),.22,.8),near);
        roughnessFactor=clamp(roughnessFactor-.119*run.y-.078*run.z,.20,.86);
        roughnessFactor=mix(roughnessFactor,toeRoughness.x,toeRoughness.y);
        roughnessFactor=max(roughnessFactor,staff*(.5-.19*run.y)+.13*soft+.08*seat);
      `)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 cut=axis.x*vec3(0.,fx.g-.5,fx.r-.5)+axis.y*vec3(fy.r-.5,0.,fy.g-.5)+
          axis.z*vec3(fz.rg-.5,0.);
        vec3 raise=vec3(fleck.rg-.5,seams.r-.5)*.27+near*(.73+crust*.53)*cut;
        if(staff>0.){
          // Return each pore gradient to its own plane, then project
          // onto the stone tangent. A wet film fills the shallow pits.
          vec3 slope=axis.x*vec3(0.,gx.rg-.5)+axis.y*vec3(gy.r-.5,0.,gy.g-.5)
                    +axis.z*vec3(gz.rg-.5,0.);
          slope=.24*slope+(.69+.25*crust)*cut;
          slope-=stoneN*dot(slope,stoneN);
          raise=mix(raise,slope*(1.-.68*soft),staff);
        }
        normal=normalize(normal + mat3(viewMatrix)*raise*(1.-.28*run.y+cleft*.87));
      `)
      .replace('#include <opaque_fragment>', `
        // A damp lip catches the band of pale sky near the open water.
        vec3 cutN=normalize(normal*mat3(viewMatrix));
        vec3 eye=normalize(cameraPosition-vCliff);
        vec3 reflected=reflect(-eye,cutN);
        float rim=pow(1.-clamp(dot(cutN,eye),0.,1.),3.);
        float cloud=pow(max(0.,dot(reflected,normalize(vec3(.69,.55,-.61)))),5.);
        float western=pow(max(0.,dot(reflected,normalize(vec3(-.52,.14,-.91)))),13.);
        vec3 sheen=vec3(.052,.073,.136)*(.28+.85*cloud)+vec3(.235,.117,.077)*western;
        float light=max(0.,dot(cutN,normalize(vec3(.64,.41,.73))));
        vec3 fill=diffuseColor.rgb*(.38+.46*crust)*light*vec3(1.15,.87,.66);
        float spark=(.15+.68*mineral.b+.51*frost)*shine;
        // Broad moonlight breaks into smaller flecks on mineral seams.
        vec3 spec=reflectedLight.directSpecular;
        outgoingLight-=near*spec*(1.-1./(1.+1.9*spec));
        outgoingLight+=near*shade*(fill+sheen*mix(.19,1.15,rim)*spark*(1.-cleft*.49));
        outgoingLight+=seepLight(cutN,eye,run)*shade;
        outgoingLight*=1.-near*(1.-shade)*.8;
        outgoingLight*=1.-seat*vec3(.63,.59,.54);
        #include <opaque_fragment>
      `)
  }
  return m
}

/** Slabs and cobbles share a fracture profile. Life on their edges is
 * attached to the actual exposed facets, in a single vertex-colour batch. */
export function addRockpools(ctx: Pick<Context, 'quality' | 'sim'>, group: Group, grit: DataTexture) {
  let state = 9035
  function rng() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const pick = <T,>(options: T[]) => options[Math.floor(rng()*options.length)]
  const mobile = ctx.quality === 'low'
  const ground=tidemarkGround(mobile)
  const sides = 8
  const forms: Slab[] = []
  for(let k=0; k<3; k++) {
    const ring = Array.from({length: sides}, (_,i) => {
      const a = tau*(i + .46*rng())/sides, r = .79+.21*rng()
      return vec(Math.cos(a)*r, .84 + rng()*.11 + Math.cos(a)*.064, Math.sin(a)*r)
    })
    const shape = [
      ring.map(p=>vec(p.x*.93, -.48, p.z*.98)),
      ring.map(p=>vec(p.x, .1+.23*rng(), p.z)),
      ring.map(p=>vec(p.x*.89+.13, p.y*(.75+.16*rng()), p.z*.81)),
      ring.map(p=>vec(p.x*(.41+.21*rng())+.19, p.y, p.z*.55)),
    ]
    forms.push({shape:weathered(shape,k), instances:[]})
  }
  const ledge=apronLedge(mobile)
  // The surviving crown carries the sea star. Below it the exposed
  // blocks spread seawards along an oblique joint. The supporting layers
  // share these exact vertices, so the holdfasts follow the same cut.
  for(const row of ledge.skin)for(const p of row){
    const depth=Math.max(0,.79-p.y)
    p.x+=depth*.35
    p.z-=depth*.5
  }
  const apron:Slab={shape:ledge.layers,instances:[]}
  const pebble=[[-.87,-.27],[-.33,-.78],[.64,-.63],[.88,-.13],[.57,.73],[-.51,.64]]
  const chips: Slab = { shape:[
    pebble.map(([x,z])=>vec(x*1.05,-1.02,z*1.04)),
    pebble.map(([x,z],i)=>vec(x*.71+.109,.55+.17*Math.cos(i*1.7),z*.65)),
  ], instances:[] }

  // Keep the actual shell coordinates and tints in double precision
  // through the contact map and canopy averaging. The same scratch
  // space then serves each of the small instanced rock templates.
  let pos=new Float64Array((mobile?60_000:130_000)*3),rgb=new Float64Array(pos.length),used=0
  function vertex(x:number,y:number,z:number,r:number,g:number,b:number) {
    if(used===pos.length){
      const p=new Float64Array(used*2),c=new Float64Array(used*2)
      p.set(pos); c.set(rgb)
      pos=p; rgb=c
    }
    pos[used]=x; rgb[used++]=r
    pos[used]=y; rgb[used++]=g
    pos[used]=z; rgb[used++]=b
  }
  function facet(a: Vector3,b: Vector3,c: Vector3,col: Color, shade = 1) {
    const r=col.r*shade,g=col.g*shade,s=col.b*shade
    vertex(a.x,a.y,a.z,r,g,s)
    vertex(b.x,b.y,b.z,r,g,s)
    vertex(c.x,c.y,c.z,r,g,s)
  }

  let canopy=0
  function limpet(at: Vector3,n: Vector3,radius: number,visible=true) {
    const color = new Color(pick([0xa8997e,0xc9b595,0xb2aca2,0x756c63]))
    if(visible)shell(at,n,radius,color,at.z>3?(mobile?1:2):0,facet)
  }

  const crowns=makeLife(mobile,facet)
  function foreshore(rings: Vector3[][],hub: Vector3,scale:number) {
    const saved=state
    const edge=rings[3], tip=edge.map(p=>p.clone().lerp(hub,.247))
    // A last tuft above the tide, with the holdfast on the sloping cap.
    crowns([rings[1],rings[2],edge,tip],scale,state)
    for(let k=0;k<4;k++){
      const i=Math.floor((.121+.25*k)*edge.length)
      const a=edge[i], b=edge[(i+1)%edge.length]
      const normal=hub.clone().sub(a).cross(b.clone().sub(a)).normalize()
      const axis=b.clone().sub(a)
      const toward=hub.clone().sub(a)
      const u=.18+.28*rng(), v=.04+.097*rng()
      for(let l=0;l<(mobile?3:7);l++) {
        const p=a.clone().addScaledVector(axis,u+.17*rng()).addScaledVector(toward,v+.16*rng())
        limpet(p,normal,.007+.0105*rng())
      }
    }
    state=saved
  }

  // A single soft body. The five arm roots share the pentagonal disc.
  // Every point samples the actual piecewise planar cap beneath it.
  function seaStar(crown: Vector3[], hub: Vector3) {
    const ray = new Ray(vec(),vec(0,-1,0))
    const coral = new Color(0xbd5437), ridge = new Color(0xc86040)
    const spines = new Color(0xea9264), pale = new Color(0xe8ac83)
    const point=vec()
    function place(x:number,z:number,h:number) {
      ray.origin.set(hub.x-.089+x,hub.y+2,hub.z+.075+z)
      for(let pass=0;pass<6;pass++){
        for(let i=0; i<crown.length; i++) {
          if(ray.intersectTriangle(hub,crown[i],crown[(i+1)%crown.length],false,point)) {
            return vec(point.x,point.y+h,point.z)
          }
        }
        ray.origin.x+=(hub.x-ray.origin.x)*.16
        ray.origin.z+=(hub.z-ray.origin.z)*.16
      }
      return hub.clone()
    }
    // Short calcite spines grow in irregular files down the arms.
    function grains(p: Vector3, radius: number, phase:number) {
      const head=p.clone()
      head.y+=radius
      const color=Math.sin(phase*4)>0?pale:spines
      const n=mobile?3:5
      let q=vec(p.x+radius*Math.cos(phase),p.y-.00065,p.z+radius*Math.sin(phase))
      for(let j=1;j<=n;j++) {
        const a=phase+tau*j/n
        const r=vec(p.x+radius*Math.cos(a),p.y-.00065,p.z+radius*Math.sin(a))
        facet(head,r,q,color,.74+.23*Math.sin(j+phase))
        q=r
      }
    }
    const facets=mobile?6:10, segments=mobile?9:15
    const radius=.034
    const disc=place(0,0,.026)
    for(let arm=0; arm<5; arm++) {
      const a=arm*tau/5+.11, ca=Math.cos(a), sa=Math.sin(a)
      const bend=arm===0?-.032:.026*Math.sin(arm*4.24+.49)
      const root=radius*Math.cos(Math.PI/5)
      const reach=.115+.013*Math.sin(arm*1.81+.21)-root
      let prev: Vector3[]=[], pad:Vector3[]=[]
      for(let i=0;i<=segments;i++) {
        const s=i/(segments+.56), t=.31*s+.69*Math.sin(s*Math.PI/2), d=root+t*reach
        const curl=t*t*bend+Math.sin(Math.PI*t)*(arm===0?.015:.008*Math.cos(arm*2.62))
        const x=d*ca+sa*curl, z=d*sa-ca*curl
        const width=radius*Math.sin(Math.PI/5)*(1-t)**.505*(1+.34*t*t+.034*Math.sin(17*t+arm)*t)
        const ring:Vector3[]=[]
        for(let j=0;j<=facets;j++) {
          const phase=Math.PI*j/facets
          const offset=width*Math.cos(phase)
          const height=width*Math.sin(phase)*(.94+.019*Math.cos(i*1.93))-.0006
          const p=place(x-offset*sa,z+offset*ca,height)
          ring.push(p)
          if(!i) {
            const discPoint=place((x-offset*sa)*.57,(z+offset*ca)*.57,.019+.004*Math.sin(phase))
            pad.push(discPoint)
            if(j%3===1 && j<facets)grains(discPoint,.00175+.00025*Math.sin(j*2+arm),a+j)
          }
          if(j) {
            const lit=.76+.21*Math.sin(phase-.5*Math.PI/facets)+.029*Math.cos(i*1.97+j)
            const tint=Math.abs(j-(facets+1)*.5)<1.1?ridge:coral
            if(i) {
              facet(prev[j-1],ring[j-1],p,tint,lit)
              facet(prev[j-1],p,prev[j],tint,lit)
            } else {
              facet(pad[j-1],ring[j-1],p,tint,lit)
              facet(pad[j-1],p,pad[j],tint,lit)
              facet(disc,pad[j-1],pad[j],coral,.96)
            }
          }
          const row=Math.abs(j-facets*.5)
          if(i<segments-1 && ((row===0 && i%2===0) || (row===2 && (i+arm)%2===1))) {
            const size=(.00174+.00046*Math.sin(j*1.74+i*4.92+arm))*(1-.32*t)
            grains(p,size,arm+i*.27+j*.92)
          }
        }
        prev=ring
      }
      const tip=place((root+reach)*ca+sa*bend,(root+reach)*sa-ca*bend,.0004)
      for(let j=1;j<prev.length;j++)facet(prev[j-1],tip,prev[j],ridge,.84)
    }
    grains(disc,.0023,2.7)
  }

  function life(shape: Vector3[][], matrix: Matrix4, scale: number, detail: Detail) {
    const sides=shape[0].length
    const rings = shape.map(layer=>layer.map(p=>p.clone().applyMatrix4(matrix)))
    const front=matrix.elements[14]>3
    if(front)foreshore(rings,vec(.17,.92,0).applyMatrix4(matrix),scale)
    if (detail==='star') seaStar(rings[3],vec(.17,.92,0).applyMatrix4(matrix))
    for(let i=0; i<sides; i++) {
      const j = (i+1)%sides
      // Keep the seed stream identical for the surrounding pebble fan.
      // A more finely cut slab must not grow a shrub on every new facet.
      const visible=sides<=12 || Math.floor((i+1)*12/sides)!==Math.floor(i*12/sides)
      const row = rng() < .56 ? 2 : 1
      const a = rings[row][i], b = rings[row][j], c = rings[row+1][i]
      const normal = c.clone().sub(a).cross(b.clone().sub(a)).normalize()
      if(normal.z<-.55) continue
      if (rng() < .48) {
        const cluster = 2 + Math.floor(rng()*6)
        for(let l=0;l<cluster;l++) {
          const u = .09+.73*rng(), v = (.96-u)*rng()
          const at = a.clone().lerp(b,u).addScaledVector(c.clone().sub(a),v)
          limpet(at,normal, Math.min(.032,scale*.068)*(.39+.61*rng()),visible)
        }
      }
      if (rng() > .43 && !(detail==='wrack' && normal.z>.55)) continue
      // A holdfast on a fractured shelf carries a fan of folded kelp.
      const center = .1+rng()*.8, count = 6+Math.floor(rng()*6)
      for(let l=0; l<count; l++) {
        const start = center + (rng()-.5)*.13, spread = .58*(rng()-.5)
        const tone = new Color(pick([0x977035,0x684f1e,0x786d2a,0xb89540,0x61491e]))
        const width = scale*.037*(.56+rng()), length = .5+.5*rng()
        const twist = rng()*tau
        if(!visible || (front && l>=(mobile?5:6)))continue
        const quality=front?(mobile?1:2):0
        const half=front?Math.min(.013,width*.42):width*.85
        frond(rings,i,start,spread*1.83,half,length,twist,tone,quality,facet,front&&l===1)
      }
    }
    if(front)canopy=used/3
  }

  // Keep all boulders out of the swept hull volumes, spill, and road.
  function clear(x:number,z:number,r:number) {
    const shoulder=z<-46 && z>-57 ? 1.83 : 1
    if (Math.abs(x-roadX(z)) < roadWidth(z)*.5+shoulder*r+.08) return false
    if (x>COURT.left-r-.6 && x<COURT.right+r+.4 && z>COURT.far-r-.4 && z<COURT.near+r+.4) return false
    if (z>1 && x<0) return false
    if (x>-2.4-r && x<9.4+r && Math.abs(z+26.93)<1.55+r) return false
    if (z>-7 && z<-2.4 && x>4.45 && x<6.45) return false
    return !BOATS.some(p=>Math.hypot(p.x-x,p.z-z)<r+2.35)
  }
  const hues = [0x82796d,0x645f58,0x655d5e,0x514f51,0x576169,0x717478,0x635e57]
  // Set the buried edge of the inspection-pier stones against the same
  // shelf triangles as the sand. Carry the contact round the exposed toe.
  function bed(shape:Vector3[][],matrix:Matrix4,r:number) {
    const foot=shape[0].map(p=>p.clone().applyMatrix4(matrix))
    let sink=0
    for(let i=0;i<foot.length;i++){
      const p=foot[i], q=foot[(i+1)%foot.length]
      sink=Math.max(sink,p.y-ground.height(p.x,p.z)+.024,
        (p.y+q.y)*.5-ground.height((p.x+q.x)*.5,(p.z+q.z)*.5)+.024)
    }
    matrix.elements[13]-=sink
    // Trace the lower arris in the existing fine contact mask. The damp
    // band is measured in centimetres, even on the broad block.
    const rim=shape[1].map(p=>p.clone().applyMatrix4(matrix))
    for(let i=0;i<rim.length;i++){
      const p=rim[i], q=rim[(i+1)%rim.length]
      const span=Math.hypot(q.x-p.x,q.z-p.z)
      if(i%2===0)ground.stain(p.x,p.z,.28*r)
      const n=Math.ceil(span/.108)
      for(let j=0;j<n;j++){
        const t=(j+.5)/n
        ground.imprint(p.x+t*(q.x-p.x),p.z+t*(q.z-p.z),.067,.91,0)
      }
    }
  }
  function stone(x:number,z:number,r:number,h:number, angle:number, detail?: Detail) {
    if(!clear(x,z,r)) return
    // A handful of smaller fragments were wedged through the reverse
    // face of the pier and the large kelp shelf. Continue the fall of
    // the gravel around those faces, preserving the scatter sequence.
    if(z> -46.31 && z< -46.1) {
      if(x>9.9 && x<9.97 && clear(9.685,-45.956+r*1.92,r)) {
        x=9.685
        z=-45.956+r*1.92
      } else if(x>10.72 && x<10.76 && clear(x+.029,z-.35,r)) {
        x+=.029
        z-=.35
      } else if(x>11.3 && x<11.4 && clear(x+.62,z+.097,r)) {
        x+=.62
        z+=.097
      }
    }
    const matrix=ground.place(x,z,r,h,.46+.34*rng(),angle)
    const variation=r<.19 ? chips : pick(forms)
    let form = z>2.68 && h>1.18 ? apron : variation
    const color=new Color(pick(hues))
    if(form===apron)color.multiplyScalar(.57)
    else if(z>3)color.multiplyScalar(.46)
    // The old spur and the inhabited coping fell through one another.
    // Pick the original templates and colours first so the rest of the
    // reef keeps its scatter. Turn the broken spur along the pier instead.
    // One loose chip is completely enclosed by the masonry. Keep its
    // contact and seed above but omit the concealed instance.
    if(form===chips && Math.abs(x-10.10359)<.001 && Math.abs(z+46.21643)<.001)return
    // The inhabited shoulder also encloses a loose chip on both tiers.
    if(form===chips && Math.abs(x-11.18887)<.001 && Math.abs(z+46.29540)<.001)return
    if(z> -46 && z< -45.9 && x>11 && x<11.1 && r>.8 && clear(11.13,-45.97,.792)){
      matrix.copy(ground.place(11.13,-45.97,.792,.912,.606,1.125))
      bed(form.shape,matrix,.792)
    }
    if(z> -45.6 && z< -45.5 && x>9.9 && x<10 && r>.49 && clear(10.393,-45.245,.421)){
      form=forms[2]
      matrix.copy(ground.place(10.393,-45.245,.421,.382,.564,-.29))
      bed(form.shape,matrix,.421)
    }
    form.instances.push({matrix,color})
    if(detail && r>.24 && (z>-.8 || !mobile)) life(form.shape,matrix,r,detail)
  }

  function reef(x:number,z:number,r:number,h:number,angle:number, detail?: Detail) {
    // LOD may remove the smallest chips, but can never move the next reef.
    const next = rng()*4294967296
    state = Math.imul(state ^ (state >>> 16), 0x21f0aaad)
    stone(x,z,r,h,angle,detail)
    const count = mobile ? 3 : 6
    for(let n=0;n<count;n++) {
      const t = rng()*tau, dist = r*(.7 + 1.57*rng())
      const size = r*(.08 + .53*rng()**2)
      stone(x+Math.sin(t)*dist,z+Math.cos(t)*dist*.67,size,size*(.41+.49*rng()),angle+.6*rng())
    }
    state = next
  }

  // Larger ledges break the vertical face of the landing at the front.
  reef(2.16,4.68,.82,2.78,-.26,'wrack')
  reef(2.40,3.46,.84,2.78,.52,'star')
  const saved=state
  reef(1.84,4.03,.46,2.64,-.13)
  // The crest separates at high water. Lower fragments make a single low
  // shoulder when the sea drops below the narrow channels between them.
  stone(2.78,4.25,.64,2.34,.95)
  stone(3.34,4.65,.74,.93,-.52)
  stone(3.46,4.02,.51,1.15,.3)
  stone(3.74,3.96,.56,.68,-.6)
  stone(3.28,2.99,.61,.69,.29)
  stone(2.67,4.03,.54,2.61,-.43)
  stone(1.73,4.93,.46,2.31,.91)
  stone(2.97,3.34,.61,2.08,-.14)
  stone(2.53,5.08,.66,2.18,.7)
  // Stepping out to sea, the buried feet of the reef are only visible
  // at full ebb from the far end of the inspection orbit.
  stone(3.07,3.87,.72,1.46,.61)
  stone(2.94,3.05,.45,1.17,.48)
  stone(3.57,3.43,.36,.91,-.29)
  stone(2.82,4.72,.61,1.22,-.96)
  state=saved
  reef(2.42,2.60,.72,1.49,.28,'wrack')
  reef(2.55,1.42,.65,1.07,.13,'wrack')
  reef(2.72,.62,.46,.62,-.32,'wrack')
  reef(3.75,1.56,.49,.59,.11,'wrack')
  reef(-2.82,.48,.69,1.31,.25,'wrack')
  reef(-3.65,-.46,.51,.54,.31,'wrack')
  reef(-2.19,-1.87,.48,.42,-.37,'wrack')
  reef(3.42,-3.3,.54,.56,.04,'wrack')
  reef(6.87,-4.65,.49,.37,-.44)
  reef(-6.73,-1.64,.46,.38,.35)
  for (let i=0; i<88; i++) {
    const z = -rng()*59, side = rng()<.49?-1:1
    const r = .16 + rng()**1.8*.71
    const d = roadWidth(z)*.5 + r + .14 + rng()**2*10.5
    reef(roadX(z)+d*side,z,r,r*(.34+.81*rng()),.23+rng()*.63)
  }
  // Wave-scoured strips between the berths. Leave a navigable gap under
  // each keel and tuck the larger slate blocks against the collapsed walls.
  reef(-6.2,-2.8,.27,.22,1.03)
  reef(-7.36,-5.7,.39,.29,.51)
  reef(-5.99,-8.21,.32,.23,-.64)
  reef(-2.84,-8.86,.47,.24,-.25)
  reef(-1.77,-9.14,.22,.20,.23)
  reef(-.25,-11.10,.54,.34,.64,'wrack')
  reef(-.49,-11.51,.30,.41,-.12)
  reef(-2.20,-12.82,.32,.18,.45)
  reef(-5.79,-15.89,.23,.22,.11)
  reef(-1.94,-20.24,.29,.31,.86)
  reef(-4.50,-21.18,.51,.28,.34)
  reef(7.94,-9.16,.56,1.02,.4,'wrack')
  reef(10.64,-9.63,.47,.88,-.8,'wrack')
  reef(11.57,-10.02,.56,.91,.3)
  reef(8.38,-9.07,.30,.77,.19)
  reef(-18.22,-31.30,1.06,1.51,-.09)
  reef(-14.69,-30.52,.87,1.44,.47)
  reef(-13.15,-33.19,.61,1.14,.14)
  reef(-16.85,-38.20,.58,1.69,.81)
  // Mixed gravel and ochre stones in the two nearest drainage gullies.
  for(let i=0;i<(mobile ? 35 : 78);++i) {
    const z=-1.15-rng()*15.4
    const x=-8.3+8.23*rng()
    const r=.042+.125*rng()
    stone(x,z,r,r*(.45+rng()*.46),rng()*tau)
  }

  const attach=makeLife(mobile,facet,ground.height)
  scree(mobile,(x,z,r,h,aspect,angle,kind,colour,lifeSeed)=>{
    if(!clear(x,z,r))return false
    // Reuse the more deeply eroded shapes for fist-sized stones
    // immediately against the curb. The scatter seed remains untouched.
    const verge=r>.137&&Math.abs(x-roadX(z))<roadWidth(z)*.5+1.52
    const form=r<.18&&!verge ? chips : forms[kind]
    const matrix=ground.place(x,z,r,h,aspect,angle)
    if(lifeSeed===22)bed(form.shape,matrix,r)
    form.instances.push({matrix,color:new Color(colour)})
    if(lifeSeed!==undefined&&r>=.18) {
      const support=lifeSeed===22?ledges(form.shape):form.shape
      const rings=support.map(row=>row.map(p=>p.clone().applyMatrix4(matrix)))
      attach(rings,r,lifeSeed)
    }
    if(r<.20)ground.stain(x,z,r)
    return true
  })
  bedding(mobile,(x,z,r,h,aspect,angle,kind,colour)=>{
    if(!clear(x,z,r))return false
    const form=kind===3?chips:forms[kind]
    form.instances.push({matrix:ground.place(x,z,r,h,aspect,angle),color:new Color(colour)})
    if(r<.2)ground.stain(x,z,r)
    return true
  })
  const dress=wrack(mobile,ground,clear,facet,forms)
  // The wall sits on the same broken ledge as the two inhabited crowns.
  // Key these lower courses into the hidden face of the masonry, below
  // the curbstones. Leave the open-water boulder clearance unchanged.
  for(const [z,offset,rise,span,depth,angle,tint] of [
    [3.92,.035,1.075,.375,1.651,-.57,0x4d4b4b],
    [4.98,.12,.95,.425,1.223,.68,0x514d4a],
    [5.41,.27,.58,.51,1.21,-.45,0x595050],
  ]) {
    const x=roadX(z)+.5*roadWidth(z)+offset
    const h=(rise-ground.height(x,z)+.018)/.92
    const matrix=ground.place(x,z,span,h,depth,angle)
    apron.instances.push({matrix,color:new Color(tint)})
  }
  ground.finish(group,grit,wetMap(ctx.sim))
  if(used) {
    // Preserve metre-accurate contact while packing colour and normal. A
    // square-root transfer retains the dim mineral blues between mussels.
    const c=new Uint8Array(used)
    const geo=geometry(c)
    softenCanopy(geo,rgb,canopy)
    dress(geo)
    const normal=geo.getAttribute('normal')
    const n=new Int8Array(normal.array.length)
    for(let i=0;i<c.length;i++) {
      n[i]=Math.round(normal.array[i]*127)
      c[i]=Math.round(255*Math.sqrt(Math.min(1,Math.max(0,rgb[i]))))
    }
    geo.setAttribute('normal',new BufferAttribute(n,3,true))
    const material=new MeshStandardMaterial({side:DoubleSide,vertexColors:true,roughness:.38})
    coat(material,grit,wetMap(ctx.sim))
    const flora=new Mesh(geo,material)
    flora.name='Wrack, limpets and sea star'
    flora.receiveShadow=true
    strandRange(flora)
    group.add(flora)
  }
  // Only the two high apron crowns reach the contact atlas. Everything
  // after their canopy belongs to the lower reef and the distant shore.
  const mat = slate(ctx,grit,apronContact(pos.subarray(0,3*canopy),mobile))
  for(const recipe of [...forms,chips,apron]) {
    let shape=recipe===apron?ledge.skin:recipe.shape
    if(recipe!==apron&&recipe!==chips) {
      // A narrow secondary bevel rounds the shoulder of the larger
      // boulders. The contact points on both courses stay unchanged.
      shape=ledges(shape)
    }
    const instances=recipe.instances
    const sides=shape[0].length
    used=0
    const white = new Color(0xffffff)
    for (let i=0; i<sides; i++) {
      const j = (i+1)%sides
      for(let row=0; row<shape.length-1; row++) {
        const below = shape[row], above=shape[row+1]
        facet(below[i],above[i],below[j],white)
        facet(below[j],above[i],above[j],white)
      }
      const top=shape[shape.length-1]
      facet(top[i],vec(.17,.92,0),top[j],white)
    }
    const geo = geometry()
    // Tumbled corners retain part of the cleavage plane's normal. Only
    // soften the rim, leaving the underlying fractured shape intact.
    const vertices = geo.getAttribute('position'), normals = geo.getAttribute('normal')
    const face=vec(), colors=geo.getAttribute('color')
    const shared=new Map<string,Vector3>()
    const groupNormal:Vector3[]=[]
    for(let i=0; i<vertices.count; i++) {
      const x=vertices.getX(i), y=vertices.getY(i), z=vertices.getZ(i)
      const key=x+','+y+','+z
      const sum=shared.get(key)??vec()
      sum.add(face.fromBufferAttribute(normals,i))
      shared.set(key,sum)
      groupNormal.push(sum)
      const shade=Math.max(.26,.58+.57*y)
      colors.setXYZ(i,shade,shade,shade)
    }
    shared.forEach(sum=>sum.normalize())
    // Index the rolled edges once. A hard fault keeps its two distinct
    // normals, so an overhang cannot borrow light from the upper surface.
    const joined=new Map<Vector3,number>()
    const index:number[]=[], normal:number[]=[]
    used=0
    for(let i=0; i<vertices.count; i++) {
      face.fromBufferAttribute(normals,i)
      const avg=groupNormal[i], d=face.dot(avg)
      const split=recipe===apron&&vertices.getY(i)<.874
      const join=d>(split?.957:.54)
      let id=join?joined.get(avg):undefined
      if(id===undefined) {
        id=used/3
        if(join)joined.set(avg,id)
        const n=join?avg:face.lerp(avg,split?.59:d<.14?.53:.958).normalize()
        normal.push(n.x,n.y,n.z)
        vertex(vertices.getX(i),vertices.getY(i),vertices.getZ(i),colors.getX(i),colors.getY(i),colors.getZ(i))
      }
      index.push(id)
    }
    geo.setAttribute('position',new Float32BufferAttribute(pos.subarray(0,used),3))
    geo.setAttribute('normal',new Float32BufferAttribute(normal,3))
    geo.setAttribute('color',new Float32BufferAttribute(rgb.subarray(0,used),3))
    geo.setIndex(index)
    const mesh = new InstancedMesh(geo,mat,instances.length)
    mesh.name = shape === chips.shape ? 'Storm chips' : 'Salt shelves'
    instances.forEach(({matrix,color},i) => {
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color)
    })
    mesh.receiveShadow = true
    mesh.castShadow = !mobile && shape !== chips.shape
    rockRange(mesh)
    group.add(mesh)
  }
  function geometry(packed?:Uint8Array) {
    const geo = new BufferGeometry()
    geo.setAttribute('position',new Float32BufferAttribute(pos.subarray(0,used),3))
    geo.setAttribute('color',packed?new BufferAttribute(packed,3,true):new Float32BufferAttribute(rgb.subarray(0,used),3))
    geo.computeVertexNormals()
    return geo
  }
}
