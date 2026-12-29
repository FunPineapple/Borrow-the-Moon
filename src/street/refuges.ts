import {
  BufferAttribute, BufferGeometry, Color, DataTexture, Float32BufferAttribute, LinearFilter,
  LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, RepeatWrapping, Vector3,
} from 'three'
import type { Context, System } from '../api'
import { REFUGES, refugeHalf, roadX, roadY, seabed } from '../layout'
import { runoffGLSL } from '../terrain/tidemark/runoff'
import { wetHistoryGLSL, wetMap } from '../terrain/wetMap'
import { laidHemp } from '../cordage'
import { tideStaff } from './landing/gauge'
import { salvage } from './landing/salvage'
import { woodwork } from './landing/woodwork'
import { grainTile } from './landing/pine'
import { postGrain, rainCap } from './landing/post'
import { carpentry } from './landing/hewn'
import { handline } from './landing/handline'
import { repairs } from './landing/repairs'
import { Faces } from './landing/stock'

const iron=0x6e4333, coal=0x49383a, copper=0x886543
const Y = new Vector3(0,1,0), X = new Vector3(1,0,0)
const TAU = Math.PI*2
function weathering() {
  const texture=new DataTexture(grainTile(),256,256)
  texture.generateMipmaps=true
  texture.minFilter=LinearMipmapLinearFilter
  texture.magFilter=LinearFilter
  texture.wrapS=texture.wrapT=RepeatWrapping
  texture.anisotropy=4
  texture.needsUpdate=true
  return texture
}

function timber(ctx:Context) {
  const map=weathering()
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.76})
  const soles=new Vector3(), axis=new Vector3()
  const paws=ctx.story?.pet ?? new Vector3(0,-100,0)
  material.name='Landing timbers • salt and rust'
  material.onBeforeCompile=s=>{
    s.uniforms.uTimber={value:map}
    s.uniforms.uWetHistory={value:wetMap(ctx.sim)}
    s.uniforms.uSoles={value:soles}
    s.uniforms.uAxis={value:axis}
    s.uniforms.uPaws={value:paws}
    s.vertexShader='attribute float alloy; varying vec3 vWork; varying vec3 vGrain;\n'+s.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nvWork=position; vGrain=vec3(uv,alloy);')
    s.fragmentShader='varying vec3 vWork; varying vec3 vGrain; uniform sampler2D uTimber; uniform vec3 uSoles, uAxis, uPaws;\n'
      +wetHistoryGLSL+runoffGLSL+laidHemp+s.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          vec4 splinter=texture2D(uTimber,vGrain.xy);
          vec4 flake=texture2D(uTimber,vGrain.xy*vec2(.55,3.7)+.138);
          // −1 marks a sawn face, −2 and below measure along gangboards.
          // 0–1 grade into iron, 2 is canvas, 3 the twist of the handlines.
          float cord=step(2.5,vGrain.z);
          float canvas=step(1.5,vGrain.z)-cord;
          float metal=max(0.,vGrain.z)*(1.-canvas-cord);
          // The lowest positive range belongs to the enameled staff.
          // Its mineral flecks have no preferred direction of grain.
          float enamel=step(.10,metal)-step(.27,metal);
          float upright=1.-smoothstep(.1,.94,abs((normalize(vNormal)*mat3(viewMatrix)).y));
          vec4 run=runOff(vWork,upright,.6*flake.a+.4*splinter.g,1.-splinter.r);
          float wet=run.x;
          vec4 salts=texture2D(uTimber,(vWork.xz+vWork.y*vec2(.44,-.83))*.66);
          // Sawn ends expose growth rings across the grain. Fade rings
          // narrower than a pixel before applying the small normal relief.
          vec2 cut=vGrain.xy-.5;
          float arc=length(cut*vec2(.89,1.14))*79.+.26*splinter.g+.44*splinter.a;
          float ring=sin(arc*6.283185)*(1.-smoothstep(.15,.54,fwidth(arc)));
          float end=.08+.47*splinter.a+.19*flake.g+.11*ring;
          float cutEnd=1.-step(.5,abs(1.+vGrain.z));
          // Derive normal relief from filtered samples alone. Taking a
          // derivative of the antialiasing widths below is undefined.
          float glaze=.31+.24*salts.g+.16*salts.b;
          float relief=mix(mix(.76*splinter.r+.24*flake.r,flake.g,metal),splinter.a,cutEnd);
          relief=mix(relief,glaze,enamel);
          float lightness=mix(relief,end,cutEnd);
          // Water raises the soft springwood, leaving a pitted, grey
          // surface wherever a boot has not burnished the latewood.
          float wood=1.-clamp(metal+canvas+cord+enamel,0.,1.);
          float rubbed=smoothstep(.33,.81, .7*splinter.a+.3*flake.g);
          lightness+=wood*(.36*(splinter.r-.49)+.14*(rubbed-.5)+.43*min(0.,splinter.r-.31));
          // Broad, polished islands sit above the water-darkened checks.
          // The blue and alpha channels carry opposite sides of the same
          // weathering field. Their coarse patches survive minification.
          float timber=step(vGrain.z,0.);
          float polish=smoothstep(.32,.70,.58*splinter.a+.27*(1.-splinter.b)+.15*flake.a);
          // On the raised crosspieces, boot wear smooths the edges of
          // even the deepest knots. Leave the sheltered planks alone.
          float checks=(1.-smoothstep(.15,.39,splinter.r))*(1.-.8*step(-.5,vGrain.z)*(1.-upright));
          float shelter=timber*(.45*checks+.28*(1.-polish));
          lightness+=timber*.24*(polish-.5);
          lightness=mix(lightness,.46+.22*salts.g+.09*salts.b,canvas);
          float fibreRoughness=0., fibreSlope=1., nap=1.;
          vec2 twist=vec2(0.);
          if(canvas>.5){
            // The weave crosses the folds in the front panels. A
            // close inspection resolves the heavier fill threads.
            vec2 weave=vGrain.xy*vec2(191.,222.)+vec2(.19,.26)*salts.b;
            vec2 visible=1.-smoothstep(vec2(.15),vec2(.47),fwidth(weave));
            vec2 yarn=cos(6.283185*weave);
            float coarse=dot(visible*yarn,vec2(.054,.084));
            float worn=smoothstep(.36,.77,.72*salts.a+.28*flake.g);
            lightness+=coarse+.19*(worn-.47);
            relief=.20*salts.g+.24*flake.r+.56*splinter.a;
            fibreRoughness=.082+.065*(1.-worn);
          }
          if(cord>.5){
            // The first coordinate follows the rope, the second wraps
            // around it. Fine yarns turn back against the three strands.
            vec2 lay=vec2(vGrain.y/.18,vGrain.x/.375);
            vec3 fibre=hemp(lay,.53*salts.g+.47*flake.g);
            // Each bundle is made up of shorter counter-twisted yarns.
            // Bend their course around the three crowns and filter
            // before allowing the fine relief to catch the sky.
            float ridge=cos(18.849556*(lay.x-lay.y));
            float path=dot(lay,vec2(12.,27.))+.31*ridge+.29*salts.a;
            float detail=(1.-smoothstep(.16,.48,fwidth(path)))*(.72+.28*ridge);
            float yarn=cos(6.283185*path);
            twist=.174*detail*vec2(dFdx(yarn),dFdy(yarn));
            lightness=.019+.535*fibre.x+.095*flake.g;
            relief=.53+1.33*fibre.y+.23*(salts.a-.45);
            fibreSlope=1.-smoothstep(.14,.66,3.*fwidth(lay.x-lay.y));
            fibreRoughness=fibre.z-.068*detail*yarn;
            nap=(.47+.61*fibre.x)*(1.+.207*detail*yarn);
            shelter=.28*max(0.,1.-fibre.x)*fibreSlope;
          }
          float bleaching=smoothstep(.46,.88,splinter.r+.31*flake.a-.16*flake.r)*(1.-metal)*(1.-enamel);
          bleaching=mix(bleaching,smoothstep(.53,.92,salts.a+.17*salts.g),canvas);
          float tideLine=1.-smoothstep(.008,.155,abs(vWork.y-1.15-.144*salts.a));
          float moss=(1.-smoothstep(.08,.66,vWork.y+.54*(salts.a-.5)));
          diffuseColor.rgb *= .21+1.12*lightness+.23*flake.a;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.26,.235,.21),.35*bleaching);
          diffuseColor.rgb *= .57+.31*mix(flake.r,salts.b,canvas+enamel)+.42*salts.a;
          diffuseColor.rgb *= mix(vec3(1.),vec3(.315,.35,.41),wet)*(1.-.19*run.z);
          diffuseColor.rgb *= mix(vec3(1.),vec3(.49,.71,.38),moss);
          diffuseColor.rgb += tideLine*(.004+.098*flake.a*salts.a)*(1.-shelter);
          diffuseColor.rgb += vec3(.18,.16,.12)*smoothstep(.75,.89,flake.a)*moss*(1.-shelter);
          diffuseColor.rgb *= mix(vec3(1.),vec3(1.53,.66,.35),metal*flake.g);
          // Silt collects on the uphill side of a cleat. Rust from each
          // nail leaches down the grain in the other direction.
          if(vGrain.z < -1.5) {
            float offset=fract(-2.-vGrain.z)-.5;
            float side=abs(fract(vWork.z+.5)-.5);
            float seam=abs(fract(side/.232+.5)-.5);
            float edge=smoothstep(.30,.51,seam);
            float pocket=exp2(-14.*max(0.,abs(offset)-.15));
            float soak=exp2(-5.*abs(offset))*(.87+.6*offset);
            float split=side-.267+.016*(splinter.r-.44);
            float drip=exp2(-2300.*split*split-4.5*abs(offset+.15))*(.51+flake.g)
              *(1.-smoothstep(.34,.5,abs(offset)));
            float wear=smoothstep(.12,.83,.28*salts.a+.43*splinter.r+.29*flake.g);
            diffuseColor.rgb*=mix(vec3(.54,.54,.49),vec3(1.29,1.21,1.10),wear);
            diffuseColor.rgb*=mix(vec3(1.),vec3(.67,.37,.22),min(1.,drip));
            float contact=.30*edge+.31*pocket+.18*soak;
            diffuseColor.rgb*=1.-contact;
            shelter=min(.86,shelter+.83*contact+.1*drip);
          }
          // Local contact stays legible on a landing barely above the tide,
          // even with the distant shadow map disabled.
          vec3 boot=vWork-uSoles;
          float d2=dot(boot,boot)+dot(uAxis,uAxis)-2.*abs(dot(boot,uAxis));
          float shade=exp(-d2*57.);
          vec3 paw=vWork-uPaws;
          float pet=exp(-dot(paw,paw)*44.);
          diffuseColor.rgb*=(1.-.58*shade)*(1.-.57*pet)*nap;
          diffuseColor.rgb *= mix(vec3(1.),mix(vec3(1.24,.97,.74),vec3(1.10,1.12,1.14),rubbed),wood);
          diffuseColor.rgb*=1.-wood*.39*(1.-smoothstep(.13,.32,splinter.r));
        `)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=clamp(.82-.28*wet-.22*metal+(lightness-.5)*.31
            -.14*wet*step(1.5,-vGrain.z)-.29*enamel-.14*run.y-.08*run.z
            +timber*(.075*wet+.23*(.5-polish)+.21*checks)+fibreRoughness,.239,.91);`)
        .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
          metalnessFactor=metal*(.19+.38*flake.r);`)
        .replace('#include <opaque_fragment>', `
          vec3 topN=inverseTransformDirection(normal,viewMatrix);
          // A cleat screens the reflected sky as well as the diffuse
          // light. Keep the wet sheen broken across the bedding line.
          vec3 film=seepLight(topN,normalize(cameraPosition-vWork),run);
          vec3 wetSpec=reflectedLight.directSpecular;
          vec3 rolloff=wet*wetSpec*(1.-1./(1.+3.*wetSpec));
          outgoingLight+=film-rolloff-shelter*(film+wetSpec-rolloff+reflectedLight.indirectSpecular);
          #include <opaque_fragment>`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 tangent = cross(dy,normal), bitangent = cross(normal,dx);
          float area = dot(dx,tangent);
          vec3 slope = tangent*(dFdx(relief)+twist.x)+bitangent*(dFdy(relief)+twist.y);
          normal=normalize(normal - .0012*fibreSlope*sign(area)*slope/max(1.e-7,abs(area)));`)
  }
  return {
    material,
    render(){
      const k=ctx.keeper
      soles.set(k.x,k.y,k.z)
      axis.set(.105*Math.cos(k.yaw),0,-.105*Math.sin(k.yaw))
    },
    dispose(){map.dispose();material.dispose()},
  }
}

/** Cut all braces, boards, ropes and hardware into a single static batch.
 * Grain runs from a to b. Optional skew lets the steps follow curved paving. */
function refugeGeometry(low:boolean) {
  const positions:number[]=[],colors:number[]=[],uv:number[]=[],alloy:number[]=[]
  const indices=new Faces(low?150000:350000)
  const seams:number[]=[]
  const buried:number[]=[]
  const tint=new Color()
  let seed=7292
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  function member(a:Vector3,b:Vector3,w:number,h:number,hex:number,metal=0,sides=0,
                  taper=1,skew?:Vector3,wear=1,upright=false,cleats=0) {
    const direction=b.clone().sub(a)
    const len=direction.length()
    if(len<.0001)return
    direction.multiplyScalar(1/len)
    const lateral=skew ?? new Vector3().crossVectors(Math.abs(direction.y)>.88 ? X:Y,direction).normalize()
    const up=upright ? Y : new Vector3().crossVectors(direction,lateral).normalize()
    tint.setHex(hex).multiplyScalar(wear)
    const base=positions.length/3, u=rnd(),v=rnd()
    const count=sides||8
    const r=Math.min(.015,w*.22,h*.22)
    const hw=w*.5,hh=h*.5
    const box=[[-hw+r,-hh],[hw-r,-hh],[hw,-hh+r],[hw,hh-r],[hw-r,hh],[-hw+r,hh],[-hw,hh-r],[-hw,-hh+r]]
    const cut=!sides&&!metal
    const stride=count+(sides ? 1 : 0)
    const wrap=Math.PI*w/.42
    for(let ring=0;ring<2;ring++){
      const p=ring ? b:a
      for(let i=0;i<stride;i++){
        const angle=TAU*i/count
        const dx=(sides?Math.cos(angle)*hw:box[i][0])*(ring?taper:1)
        const dy=(sides?Math.sin(angle)*hh:box[i][1])*(ring?taper:1)
        const y=p.y+dx*lateral.y+dy*up.y
        positions.push(p.x+dx*lateral.x+dy*up.x,y,p.z+dx*lateral.z+dy*up.z)
        if(i===count) {
          const start=base+ring*stride
          seams.push(start,start+count)
          colors.push(colors[start*3],colors[start*3+1],colors[start*3+2])
        } else {
          const shade=(.88+.2*rnd())*(sides?1:dy>0?1.05:.68)
          colors.push(tint.r*shade,tint.g*shade,tint.b*shade)
        }
        uv.push(u+(sides ? i/count*(wrap>.72 ? Math.round(wrap) : wrap) : (dx+.45*dy)/.42),v+ring*len/2.1)
        alloy.push(cleats ? -2-ring*cleats : metal)
      }
    }
    const caps=cut ? positions.length/3 : base
    if(cut) {
      // Duplicate the end loops so the sawn plane keeps its own normal.
      for(let j=0;j<count*2;j++) {
        const i=(base+j)*3
        positions.push(positions[i],positions[i+1],positions[i+2])
        colors.push(colors[i]*.82,colors[i+1]*.79,colors[i+2]*.71)
        const [dx,dy]=box[j%count]
        uv.push(.5+dx+(u-.5)*.16,.5+dy+(v-.5)*.19)
        alloy.push(-1)
      }
    }
    // Gauge enamel uses three reserved alloy values. The panels (.14)
    // meet under the bars, the painted digits (.19) and combs (.25)
    // bed into their face. Keep both bevels of the full-width bars
    // where they cross the folded iron edge. Preserve the original
    // faces for normal accumulation and skip them only at draw time.
    const panel=metal===.14, stroke=metal===.19||metal===.25
    for(let i=0;i<count;i++){
      const c=base+i,d=sides ? c+1 : base+(i+1)%count
      if((panel&&i===6)||(stroke&&(lateral.z>0 ? i>=5 : Math.abs(b.x-a.x)>.22 ? i===2 : i>=1&&i<=3)))
        buried.push(indices.length,indices.length+3)
      indices.push(c,d,d+stride,c,d+stride,c+stride)
      if(i>0&&i<count-1){
        const inset=stroke&&lateral.z>0&&i>=5
        if(inset||(panel&&a.y>=-.5))buried.push(indices.length)
        if(inset||(panel&&b.y<=.5))buried.push(indices.length+3)
        indices.push(caps,caps+i+1,caps+i,caps+stride,caps+i+stride,caps+i+1+stride)
      }
    }
  }
  const {board,stringer}=carpentry({positions,colors,uv,alloy,indices},low,rnd)
  for(const z of REFUGES){
    const near=z>=-13
    const start=roadY(z), half=refugeHalf(z), rise=1.69-start
    const pier=roadX(z)+2.23
    const floor=seabed(pier,z)-.22
    // Hewn stacks, repaired pairs of piles, and storm-braced landings
    // alternate along the route. No added fitting crosses the walking line.
    const old=z===-31
    const rig=z===-21||z===-41||z===-56
    const cleated=z===-26||z===-41||z===-51
    const oak=cleated ? 0x857568 : 0x664e3e
    const heart=cleated ? 0x65574a : 0x48362f
    const plank=cleated ? 0x837669 : 0x705341
    const point=(x:number,y:number,d:number)=>new Vector3(roadX(z+d)+x,y,z+d)
    const height=(x:number)=>start+rise*Math.max(0,Math.min(1,(x-.1)/1.8))
    if(near||z===-16||z===-46)continue
    if(!old) {
      const pair=rig||z===-26
      for(const sign of pair?[-1,1]:[0]) {
        const dz=sign*.167, radius=pair ? .134 : .196
        const cap=new Vector3(pier,1.455,z+dz)
        const base=new Vector3(pier+.10,floor,z+dz*1.7)
        // The shelf falls away across the near skiff pile. Continue its
        // existing axis and taper into the bed without moving the bands.
        const extra=z===-26&&sign===1 ? .18/base.distanceTo(cap) : 0
        const foot=base.clone().lerp(cap,-extra), scale=1+.15*extra
        member(foot,cap,radius*2.26*scale,radius*2.26*scale,heart,0,low?7:10,.85/scale)
        for(const y of [1.26,.56+.21*rnd(),-.06]){
          const t=(y-floor)/(cap.y-floor)
          const here=base.clone().lerp(cap,t)
          const thick=2*radius*(1.18-.16*t)
          member(here,here.clone().addScaledVector(Y,.07),thick,thick,y>.88?iron:coal,.94,low?7:10)
        }
        if(!low&&z>=-41) {
          // Rope fairlead and compression bolts on the seaward pile.
          for(const y of [1.28,1.325]) {
            const p=new Vector3(pier+radius*.91,y,z+dz)
            member(p,p.clone().addScaledVector(X,.067),.046,.046,copper,.82,6)
          }
          for(let i=0;i<3;i++) {
            const y=.89+.024*i
            const here=base.clone().lerp(cap,(y-floor)/(cap.y-floor))
            member(here,here.clone().addScaledVector(Y,.025),radius*2.39,radius*2.39,
              i===0?heart:0x84684c,0,8)
          }
        }
      }
      // Knee braces between pier and the battered outer face of the causeway.
      const leg=pair?.186:0
      member(new Vector3(pier,.62,z+leg),new Vector3(pier-.91,-.14,z),.15,.14,heart)
      member(new Vector3(pier+.02,.06,z-leg),new Vector3(pier-.98,start-.142,z),.13,.14,oak)
      for(const dx of [1.99,2.49])member(point(dx,1.505,-.313),point(dx,1.505,.313),.15,.17,heart,0,0,1,X)
      member(point(2.23,1.426,-half),point(2.23,1.426,half),.69,.105,heart,0,0,1,X)
    }
    const n=Math.ceil(rise/(rig ? .153 : .18))
    // Cut the sloping stringers, gangboards and cleats on a common
    // chord. At the last signal a square-cut rail would push through
    // the gangboard on one side and leave daylight on the other.
    const cross=new Vector3((roadX(z-half)-roadX(z+half))/(2*half),0,-1)
    const origin=(roadX(z-half)+roadX(z+half))/2
    for(const sign of [-1,1]){
      const d=sign*(half-.083)
      if(cleated){
        const x=origin-cross.x*d
        member(new Vector3(x+.1,start-.16,z+d),new Vector3(x+1.9,1.53,z+d),.109,.149,heart,0,0,1,cross,1,true)
      }
      else stringer(point(.1,start,d),n,rise,heart)
      member(point(.13,start+.011,d),point(.39,start+.011,d),.151,.031,iron,1)
    }
    member(point(.22,start-.034,-half),point(.22,start-.034,half),.24,.134,heart,0,0,1,X)
    if (cleated) {
      // Cleated gangboards span posts replaced after the breakwater failed.
      for(let i=-1;i<=1;i++) {
        const d=i*.232
        const face=i===0 ? 1.06 : i===1 ? .88 : .79
        const x=origin-cross.x*d
        board('gangboard',new Vector3(x+.1,start-.054,z+d),new Vector3(x+1.9,1.636,z+d),
          cross,.229,.107,i===0?oak:plank,face,n)
      }
    }
    for(let i=0;i<n;i++){
      const a=.1+i*1.8/n,b=.1+(i+1)*1.8/n
      const dx=(a+b)/2, y=height(dx)
      const thick=cleated ? .048 : .067+rnd()*.029
      const face=half-.013*rnd()
      const top=cleated?y+.022:y-thick*.5
      const faded=i===2&&z!==-41&&rnd()>.48
      // Cleats sit flush on the raked boards. Nails are driven normal
      // to that face even where the road curves sharply near the quay.
      const back=point(dx,top,-face), front=point(dx,top,face)
      const along=cleated ? new Vector3(1,rise/1.8,0) : X
      const normal=front.clone().sub(back).cross(along).normalize()
      // The pair above the wet heel on the granite pier went in together.
      // At the signal a single replacement interrupts older silvered boards.
      let timber=cleated?heart:faded?0x977c5b:plank
      if(old)timber=i===2?0xa78a65:i===3?0xb59871:0x6e5c52
      if(z===-36)timber=i===n-3?0xae875f:0x7c7267
      board(cleated?'cleat':'tread',back,front,along,cleated ? .068 : b-a+.029,thick,
        timber,.71+.55*rnd())
      for(const sign of [-1,1]){
        const d=(half-.083)*sign
        if(!low || i%2===0){
          const nail=back.clone().lerp(front,.5+.5*d/face)
          nail.y+=thick*.5
          // Old hand-forged heads mushroom as they are driven down.
          // Sink the shank past the washer and into the dished surface.
          const strike=.5+.5*Math.sin(z*5+i*13.7+sign*2.3)
          const size=.027+.004*strike
          member(nail.clone().addScaledVector(normal,-.006),nail.addScaledVector(normal,.010-.004*strike),
            size,size,strike>.7 ? 0x665647 : coal,.93,5,.81+.17*strike)
        }
        if(!low&&!cleated)member(point(a+.032,y-.096,d),point(b-.04,y-.096,d),.126,.055,iron,.77,4)
      }
    }
    if(!old){
      const ends=[1.846,2.065,2.388,2.65]
      for(let i=0;i<3;i++){
        const x=(ends[i]+ends[i+1])*.5
        const spliced=z===-21&&i===2||z===-41&&i===0||z===-51&&i===1
        board('deck',point(x,1.64,-half),point(x,1.64,half),X,
          ends[i+1]-ends[i]-.003,.099,spliced?0xad8963:oak,.80+.46*rnd())
      }
      // The centre board bears on two transverse rails let into the outer
      // members. Each plank is secured from above at both shoulders.
      const resume=seed
      for(const side of [-1,1]){
        const d=side*.23
        const rail=(x:number,y:number)=>point(x,y,-half).lerp(point(x,y,half),.5+.5*d/half)
        member(rail(2.02,1.534),rail(2.46,1.534),.104,.124,heart)
        for(const x of [1.98,2.22,2.5]){
          const foot=rail(x,1.68)
          if(!low)member(foot,rail(x,1.69),.046,.046,iron,.76,8,.86)
          member(foot,rail(x,1.696),.027,.027,coal,.84,low?5:7,.87)
        }
      }
      seed=resume
    }
    if(rig) {
      const lip=-half+.025
      const uprights:[Vector3,Vector3][]=[]
      const batch={positions,colors,uv,alloy,indices,seams}
      for(const dx of [.27,2.49]){
        const y=height(dx)
        const toe=point(dx,y-.15,lip)
        // Keep both the line and its sag clear of the outer deck. Here
        // the last plank begins before the nominal top of the stair.
        const head=point(dx,y+(dx<1?.574:.67)+.13*rnd(),lip-.019)
        const post=alloy.length
        member(toe,head,.087,.089,heart)
        postGrain(batch,post,toe,head)
        rainCap(batch,head,low,false,()=>{
          member(head,head.clone().addScaledVector(Y,.044),.105,.105,copper,.82,8)
        })
        uprights.push([toe,head])
      }
      handline(low,z,uprights,member,batch)
    }
  }
  salvage(low,member,{positions,colors,uv,alloy,indices,seams})
  for(const z of [-26,-36,-51])tideStaff(z,low,member)
  for(const z of REFUGES)if(z<=-21&&z!==-46)woodwork(z,low,member)
  repairs(low,member)
  const geometry=new BufferGeometry()
  const points=new Float32Array(positions)
  geometry.setAttribute('position',new BufferAttribute(points,3))
  const rgb=new Uint16Array(colors.length)
  for(let i=0;i<rgb.length;i++)rgb[i]=Math.round(Math.max(0,Math.min(1,colors[i]))*65535)
  geometry.setAttribute('color',new BufferAttribute(rgb,3,true))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.setAttribute('alloy',new Float32BufferAttribute(alloy,1))
  positions.length=colors.length=uv.length=alloy.length=0
  const raw=indices.values()
  geometry.setIndex(new BufferAttribute(raw,1))
  geometry.computeVertexNormals()
  const normals=geometry.getAttribute('normal').array,sum=new Vector3(),other=new Vector3()
  for(let i=0;i<seams.length;i+=2) {
    const a=3*seams[i],b=3*seams[i+1]
    sum.fromArray(normals,a).add(other.fromArray(normals,b)).normalize()
    sum.toArray(normals,a)
    sum.toArray(normals,b)
  }
  // Accumulate and weld in float before quantizing unit directions.
  const packed=new Int16Array(normals.length)
  for(let i=0;i<packed.length;i++)packed[i]=Math.round(normals[i]*32767)
  geometry.setAttribute('normal',new BufferAttribute(packed,3,true))
  // trimMasonry can skip complete landings at either end of the draw.
  // Collect the later hardware back into its five-metre station, keeping
  // the order inside each site and the original normal accumulation.
  const spans=[]
  let start=0,site=-1,skip=0
  for(let i=0;i<raw.length;i+=3){
    const station=Math.floor((2-points[3*raw[i]+2])/5)
    if(station===site&&i!==buried[skip])continue
    if(i>start)spans.push({site,start,end:i})
    site=station
    start=i
    if(i===buried[skip]){start+=3; skip++}
  }
  if(start<raw.length)spans.push({site,start,end:raw.length})
  // WebGL reserves 65535 for primitive restart. Only the surviving faces
  // need a permanent index after the buried enamel has shaded its edges.
  const Index=points.length/3>65535?Uint32Array:Uint16Array
  const sorted=new Index(raw.length-3*skip)
  let cursor=0
  for(const {start,end} of spans.sort((a,b)=>a.site-b.site)){
    sorted.set(raw.subarray(start,end),cursor)
    cursor+=end-start
  }
  geometry.setIndex(new BufferAttribute(sorted,1))
  return geometry
}

export function createRefuges(ctx:Context, _stone:MeshStandardMaterial):System {
  const geometry=refugeGeometry(ctx.quality==='low')
  const finish=timber(ctx)
  const stairs=new Mesh(geometry,finish.material)
  stairs.name='Storm refuges • side stairs'
  stairs.castShadow=stairs.receiveShadow=true
  ctx.scene.add(stairs)
  return {
    render:finish.render,
    dispose(){stairs.removeFromParent(); geometry.dispose(); finish.dispose()},
  }
}
