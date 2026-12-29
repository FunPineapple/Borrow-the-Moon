import {
  AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry,
  MathUtils, Matrix4, Mesh, MeshStandardMaterial, ShaderMaterial, Vector2, Vector3, type Vector4,
} from 'three'
import type { Context, Story } from '../api'
import { messenger } from './conduit'
import { peg } from './cord'
import { pilotSites, pilotState } from './pilots'
import { makePull, throwAt } from './pull'

const {smoothstep}=MathUtils

/** Each trip opens a dark lantern. Trace through the ribs to its recessed
 * pilot and the back lining in the same opaque draw as the glass. */
function glass(ctx:Context,lights:Vector4[],low:boolean,draught:Vector3){
  const shell=new LatheGeometry([
    [.067,-.1005],[.071,-.091],[.082,-.066],[.086,-.02],
    [.086,.022],[.082,.064],[.071,.09],[.067,.1005],
  ].map(q=>new Vector2(q[0],q[1])),low?12:24)
  const material=new ShaderMaterial({
    uniforms:{uPilot:{value:lights},uMoon:{value:ctx.moonPosition},uOil:{value:ctx.keeper.lantern},
      uDraught:{value:draught}},
    vertexShader:/* glsl */ `
      uniform vec4 uPilot[3];
      uniform vec3 uDraught;
      varying vec3 wall,local,eye;
      varying float power,lean;
      void main(){
        vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
        eye=cameraPosition-p.xyz;
        power=uPilot[gl_InstanceID].w;
        lean=uDraught[gl_InstanceID];
        wall=normal;
        local=position;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:/* glsl */ `
      uniform vec3 uMoon,uOil;
      varying vec3 wall,local,eye;
      varying float power,lean;

      // A turned burner viewed along a chord. Include the top faces seen
      // from above the shade. Distances inside the lens are in millimetres.
      vec4 burner(float x,float y,float slope,float aa){
        float halfLip=abs(slope)*sqrt(max(0.,34.*34.-x*x));
        float halfJet=abs(slope)*sqrt(max(0.,11.*11.-x*x));
        float feed=max(x-19.,y+49.);
        float lip=max(x-34.,abs(y+46.)-5.-halfLip);
        float nozzle=max(x-11.,y+30.-halfJet);
        float edge=min(feed,min(lip,nozzle));
        float face=1.-smoothstep(-aa,aa,edge);
        float catchLight=1.-smoothstep(.4,2.3+aa,abs(lip));
        float top=smoothstep(-43.-halfLip-aa,-39.-halfLip+aa,y);
        float brass=catchLight*(1.-top)+top*(.28+.72*smoothstep(6.,11.,x));
        vec3 bronze=vec3(.023,.013,.009)+brass*vec3(.086,.047,.016);
        vec3 reflection=vec3(.39,.135,.019)*brass;
        return vec4(bronze+power*reflection,face);
      }

      void main(){
        vec3 V=normalize(eye);
        float px=1000.*length(eye)*max(length(dFdx(V)),length(dFdy(V)));
        float distant=smoothstep(5.,18.,px);
        float count=local.y*41.+.023*sin(57.*local.x+29.*local.z);
        float clarity=1.-smoothstep(.19,.68,fwidth(count));
        float ridge=sin(6.283185*count)*clarity;
        float bevel=smoothstep(.39,.49,abs(fract(count)-.5))*clarity;
        vec3 inner=normalize(wall);
        vec3 N=normalize(inner+vec3(.0,.105*ridge,.0));
        float face=clamp(dot(V,N),0.,1.);
        float fresnel=.04+.96*pow(1.-face,5.);
        vec3 ray=reflect(-V,N);
        vec3 moon=normalize(uMoon-cameraPosition);
        vec3 toOil=uOil-cameraPosition+eye;
        float r2=max(.0001,dot(toOil,toOil));
        vec3 oil=toOil*inversesqrt(r2);
        float reflected=pow(max(.0,dot(ray,moon)),88.);
        float keeper=pow(max(.0,dot(ray,oil)),126.)/(1.+2.1*r2);
        float horizon=exp(-17.*abs(ray.y-.074));
        vec3 sky=mix(vec3(.027,.038,.062),vec3(.21,.28,.466),smoothstep(-.08,.28,ray.y));
        sky+=vec3(.46,.34,.26)*horizon;
        // The broad sky returns from both faces. Its second reflection
        // crosses the outer face twice. Keep sharp glints on the front.
        float both=fresnel*(1.+(1.-fresnel)*(1.-fresnel));
        vec3 glaze=both*sky+fresnel*(reflected*vec3(6.,6.3,8.)+keeper*vec3(21.,8.5,1.76));

        // The outer flutes bend the image. The smooth inner surface
        // returns the ray to air just 4 mm inside the shell.
        vec3 through=refract(-V,N,1./1.506);
        vec3 entry=local*1000.+through*(4./max(.65,-dot(through,inner)));
        vec3 beam=refract(through,inner,1.506);
        if(dot(beam,beam)<.01)beam=-V;
        float inv=inversesqrt(max(.01,dot(beam.xz,beam.xz)));
        vec2 along=beam.xz*inv;
        vec2 side=vec2(along.y,-along.x);
        float slope=beam.y*inv;
        float y=entry.y-slope*dot(entry.xz,along);
        float x=dot(entry.xz,side);
        float aa=clamp(.63*px,.6,14.);
        vec4 cup=burner(abs(x),y,slope,aa);
        float shade=1.-smoothstep(.053,.096,abs(local.y));
        vec3 lining=vec3(.019,.014,.011)*(.49+.51*face);
        lining+=vec3(.015,.019,.027)*shade*(1.-.66*bevel);

        // The jet is anchored on the feed. Only its tip follows the
        // draught. Integrate across the pixel as the last light recedes.
        float h=clamp((y+30.)/86.,0.,1.);
        vec2 bend=h*vec2(lean*h+2.4*sin(7.8*h),-3.7*h);
        float d=x-dot(bend,side);
        float radius=(12.8+4.8*distant)*(.43+.57*smoothstep(0.,.22,h))*
                     (1.-smoothstep(.22,1.1,h));
        float width2=radius*radius+.34*px*px+1.;
        float q=d*d/width2;
        float body=smoothstep(-32.-aa,-23.+aa,y)*(1.-smoothstep(39.-aa,56.+aa,y));
        body*=exp(-.86*q)*radius*inversesqrt(width2);
        float white=exp(-2.9*q)*smoothstep(.044,.21,h)*(1.-smoothstep(.48,.92,h));
        vec3 fire=mix(vec3(.19,.29,.58),vec3(2.9,.94,.13),smoothstep(.0,.154,h));
        fire+=vec3(6.4,4.6,1.97)*white;

        float spread=1./(1.+.00104*d*d+.00044*y*y);
        float veil=(.39+1.06*distant)*spread+.073*shade*(.67+.33*face);
        veil*=(.38+.62*shade)*(1.+.29*ridge-.63*bevel);
        vec3 inside=mix(lining,cup.rgb,cup.a);
        inside+=power*(fire*body+vec3(1.,.352,.075)*veil*(1.-.8*cup.a));
        vec3 color=glaze+(1.-both)*inside;
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const lamps=new InstancedMesh(shell,material,3)
  lamps.name='The lights between the lenses'
  const m=new Matrix4()
  pilotSites.forEach((p,i)=>lamps.setMatrixAt(i,m.setPosition(p)))
  return lamps
}

/** A single draw integrates the three haloes in the cold mist. Keep the
 * surface illumination on the actual street and the reflections in water. */
function warmth(strength:Vector3){
  const pos:number[]=[],uv:number[]=[],index:number[]=[]
  pilotSites.forEach(({x,y,z},i)=>{
    const idx=pos.length/3
    for(const u of [-1,1])for(const v of [-1,1]){
      pos.push(x,y,z)
      uv.push(u,v,i)
    }
    index.push(idx,idx+2,idx+1,idx+1,idx+2,idx+3)
  })
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(pos,3))
  geometry.setAttribute('site',new Float32BufferAttribute(uv,3))
  geometry.setIndex(index)
  const mesh=new Mesh(geometry,new ShaderMaterial({
    transparent:true,blending:AdditiveBlending,depthWrite:false,
    uniforms:{brightness:{value:strength}},
    vertexShader:`
      attribute vec3 site;
      uniform vec3 brightness;
      varying vec3 falloff;
      void main(){
        falloff=vec3(site.xy,brightness[int(site.z)]);
        vec4 v=modelViewMatrix*vec4(position,1.);
        v.xyz+=vec3(site.xy*.612,.172);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      varying vec3 falloff;
      void main(){
        float r=dot(falloff.xy,falloff.xy);
        float mist=.087*exp(-6.4*r)+.052*exp(-33.*r);
        gl_FragColor=vec4(1.,.47,.133,mist*falloff.z);
      }`,
  }))
  mesh.name='Storm light across wet flags'
  mesh.renderOrder=5
  return mesh
}

/** The fishing-line release trips the sealed pilots between the two drums.
 * The line hangs at nose height. The keeper must stay on the stones. */
export function lineAtTheBend(ctx:Context,s:Story,root:Group,metal:MeshStandardMaterial){
  const low=ctx.quality==='low'
  const {fixtures,anchor,slide}=messenger(low,metal)
  const tug=makePull(ctx,s,root,metal,anchor)
  const {lights,water}=pilotState(s),air=new Vector3(),draught=new Vector3()
  const lamps=glass(ctx,lights,low,draught),spill=warmth(air)
  root.add(fixtures,lamps,spill)
  function render(){
    const p=s.pipLine??-1
    slide(throwAt(ctx,s),s.pet.distanceTo(peg))
    tug()
    spill.visible=p>.46
    air.set(0,0,0)
    draught.set(0,0,0)
    const t=ctx.controls?.reduced?0:ctx.sim.time
    for(let i=0;i<3;i++){
      const light=lights[i]
      light.w=smoothstep(p,.46+i*.204,.59+i*.204)
      if(!light.w){water.setComponent(i,8);continue}
      draught.setComponent(i,4.7*Math.sin(3.7*t+2.3*i)+1.9*Math.sin(6.4*t-1.3*i))
      const surface=ctx.sim.sample(light.x,light.z).surface
      water.setComponent(i,surface)
      air.setComponent(i,light.w*smoothstep(light.y-surface,-.08,.132))
    }
    // No light reaches air above a fully drowned row. Leave the sealed
    // glass and the underwater powers alone, but skip both coat receivers.
    if(air.x+air.y+air.z===0)water.setScalar(8)
  }
  return {render,dispose:()=>lamps.dispose()}
}
