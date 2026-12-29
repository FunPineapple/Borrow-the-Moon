import { type Group, type Matrix4, MeshStandardMaterial, SkinnedMesh, Vector3, Vector4 } from 'three'
import type { Context } from '../api'
import { pilotState } from '../story/pilots'
import { hallLamp, lampDepth, lampGLSL, pinZ, rightStop, sillRange } from './hallLamp'

type Aperture={
  doorOpen:{value:Vector3}
  footlight:{value:Vector4}
  intoKitchen:{value:Matrix4}
}

// The latch and the watcher's skirt are already projected by kitchen.ts.
// Use that same aperture on moving surfaces, after skinning and fur cutout.
const receive=/* glsl */ `
  // The three shuttered lenses already light the stone. Use their live
  // powers here too, and the waterline at each post as the tide returns.
  if(pilotWater.x<7. && uPilot[0].w>0.){
    vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
    if(world.z> -52.5 && world.z< -44.){
      vec3 surface=normal*mat3(viewMatrix);
      float glow=0.;
      // Both outer lenses are more than two metres from the middle
      // one along z. Only one of them can reach this piece of coat.
      bool nearEnd=world.z>uPilot[1].z;
      for(int i=0;i<2;i++){
        vec4 bulb=i==0?uPilot[1]:(nearEnd?uPilot[0]:uPilot[2]);
        float tide=i==0?pilotWater.y:(nearEnd?pilotWater.x:pilotWater.z);
        vec3 ray=bulb.xyz-world;
        float r2=dot(ray,ray);
        if(bulb.w>0. && r2<4.){
          vec3 aim=ray*inversesqrt(max(.0001,r2));
          // The upper and lower lips each stand 92 mm from the wick,
          // with a little light returned through the ribbed glass.
          float glass=1.-.78*smoothstep(.50,.81,abs(aim.y));
          float air=smoothstep(-.08,.132,bulb.y-tide);
          air*=smoothstep(-.052,.036,world.y-tide);
          float wrap=max(0.,.24+.76*dot(surface,aim));
          glow+=bulb.w*glass*air*wrap*(1.-smoothstep(1.,4.,r2))/(.22+r2);
        }
      }
      reflectedLight.directDiffuse+=material.diffuseColor*vec3(1.,.409,.095)*
        (.31*glow/(1.+.67*reflectedLight.directDiffuse.r+.10*glow));
    }
  }
  if (arrivalDoor.x>0.) {
    vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec3 q=(arrivalRoom*vec4(world,1.)).xyz-vec3(1.4762,-3.2,${pinZ});
    float d=max(0.,q.z);
    float k=${lampDepth.toFixed(6)}/(${lampDepth.toFixed(6)}+d);
    vec2 through=mix(${lampGLSL}.xy,q.xy,k);
    float blur=.034+.124*(1.-k);
    vec2 low=smoothstep(vec2(arrivalDoor.y,.241)-blur,vec2(arrivalDoor.y,.241)+blur,through);
    vec2 jamb=vec2(${rightStop.toFixed(6)},1.91);
    vec2 high=1.-smoothstep(jamb-blur,jamb+blur,through);
    float clear=low.x*low.y*high.x*high.y;
    if(clear>0. && d<11.2){
      // She steps between the visitors and the lamp. Her head drops
      // toward the sill as she bends. Leave room for diffuse jamb bounce.
      if(arrivalDoor.w>=0.){
        float crown=mix(1.75,1.24,arrivalDoor.w);
        float width=.192-.085*smoothstep(.63,crown,through.y);
        float shade=1.-smoothstep(width-blur,width+blur,abs(through.x-arrivalDoor.z));
        clear*=1.-.68*shade*(1.-smoothstep(crown-blur,crown+blur,through.y));
      }
      // From the fourth tread, only rays clearing the upper landing reach
      // the opening. Pip can briefly cross those rays on the climb.
      vec3 path=world-arrivalLamp;
      float over=path.y+path.z*(arrivalLamp.y-4.062)/max(.01,-73.1-arrivalLamp.z);
      clear*=mix(1.,smoothstep(-.14,.16,over),smoothstep(-73.1,-72.7,world.z));
      vec3 axis=arrivalOther-arrivalLamp;
      axis.y+=OTHER_HEIGHT;
      float range2=max(.01,dot(path,path));
      vec3 miss=axis-path*clamp(dot(axis,path)/range2,0.,1.);
      miss.y*=OTHER_ASPECT;
      clear*=.39+.61*smoothstep(.011,.075,dot(miss,miss));
      float fade=smoothstep(.02,.42,arrivalDoor.x)*(1.-smoothstep(9.9,11.2,d));
      vec3 ray=mat3(viewMatrix)*normalize(path);
      float incident=max(0.,.22-.78*dot(normal,ray));
      PELT_TRANSMISSION
      float amount=1.82*clear*fade*incident*min(1.,${(1.32*sillRange*sillRange).toFixed(6)}/range2);
      // Allow the bright, damp wool less headroom than the darker locks.
      reflectedLight.directDiffuse+=material.diffuseColor*vec3(1.,.33,.069)
        *(amount/(1.+.67*reflectedLight.directDiffuse.r));
    }
  }
`

// Forward scattering through the fine tips, filtered by the same cutout
// and strand colour as the coat. The eyes and tag have no fur coverage.
const transmission=/* glsl */ `
      float fringe=1.-saturate(abs(dot(normal,geometryViewDir)));
      float backlight=smoothstep(.12,.86,dot(ray,geometryViewDir));
      incident+=fur*backlight*(.25+1.08*fringe*fringe);
      if(peltHead && arrivalDoor.w>0. && fur>0.) {
        // The hand covers a little sky and part of the doorway. Follow
        // the fingers along the crown and release the tips as they lift.
        vec3 under=q-arrivalPalm;
        under.x-=.21*under.z;
        under*=vec3(1.19,1.24,.74);
        float cover=(1.-smoothstep(.0005,.0121,dot(under,under)))
          *smoothstep(.36,.94,arrivalDoor.w);
        reflectedLight.indirectDiffuse*=1.-.37*cover;
        reflectedLight.directDiffuse*=1.-.26*cover;
        reflectedLight.directSpecular*=1.-.28*cover;
        incident*=1.-.54*cover;
        // The banked lantern beside the far ear turns with her wrist.
        // The same palm that presses down the crown shields those locks.
        vec3 ember=arrivalWick.xyz-world;
        float r2=dot(ember,ember);
        float lit=max(0.,dot(normal,mat3(viewMatrix)*ember)*inversesqrt(.001+r2));
        float wick=arrivalWick.w*.018/(.032+r2)*smoothstep(.06,.7,arrivalDoor.w);
        reflectedLight.directDiffuse+=material.diffuseColor*vec3(1.,.344,.088)*
          (wick*(.18+.82*lit)*(1.-.61*cover)/(1.+.57*reflectedLight.directDiffuse.r));
      }
`

export function visitorLight({doorOpen,footlight,intoKitchen}:Aperture,ctx?:Pick<Context,'story'|'keeper'>) {
  const {lights,water}=pilotState(ctx?.story)
  const dark=new Vector3(8,8,8),pilotWater={value:dark}
  const lamp=new Vector3(1.4762+hallLamp.x,-3.2+hallLamp.y,hallLamp.z)
    .applyMatrix4(intoKitchen.value.clone().invert())
  const pose=new Vector4(0,0,0,-1)
  const palm={value:new Vector3(0,-20,0)}
  const wick={value:new Vector4(0,0,0,0)}
  const pair={keeper:{value:new Vector3(0,-20,0)},pip:{value:new Vector3(0,-20,0)}}
  return {
    palm:palm.value,wick:wick.value,
    update(meet:number,reduced=false) {
      // The crossing sets the shared powers later in this render. Gate
      // on the current line release to include the very first pulse.
      pilotWater.value=ctx?.story && ctx.story.pipLine>.46 &&
        (Math.abs(ctx.keeper.z+48.28)<5.5 || Math.abs(ctx.story.pet.z+48.28)<5.5) ? water : dark
      const open=reduced ? 0 : doorOpen.value.x
      if(!open)wick.value.w=0
      if(!open && !pose.x)return
      const {y,z}=doorOpen.value
      pose.set(open,y,z,footlight.value.z<7 ? meet : -1)
    },
    dress(root:Group,who:keyof typeof pair){
      pair[who].value=root.position
      const other=who==='keeper'?'pip':'keeper'
      const shaderLight=receive.replace('OTHER_HEIGHT',other==='pip'?'.24':'.82')
        .replace('OTHER_ASPECT',other==='pip'?'1.':'.27')
        .replace('PELT_TRANSMISSION',who==='pip'?transmission:'')
      for(const mesh of root.children){
        if(!(mesh instanceof SkinnedMesh && mesh.material instanceof MeshStandardMaterial))continue
        const mat=mesh.material, prior=mat.onBeforeCompile
        const key=mat.customProgramCacheKey()+'/door/'+who
        mat.customProgramCacheKey=()=>key
        mat.onBeforeCompile=function(shader,renderer){
          prior.call(this,shader,renderer)
          Object.assign(shader.uniforms,{arrivalRoom:intoKitchen,arrivalDoor:{value:pose},
            uPilot:{value:lights},pilotWater,
            arrivalLamp:{value:lamp},arrivalOther:pair[other]})
          if(who==='pip'){
            shader.uniforms.arrivalPalm=palm
            shader.uniforms.arrivalWick=wick
          }
          shader.fragmentShader=`
            ${who==='pip'?'uniform vec3 arrivalPalm; uniform vec4 arrivalWick;':''}
            uniform mat4 arrivalRoom;
            uniform vec4 uPilot[3];
            uniform vec3 pilotWater;
            uniform vec4 arrivalDoor;
            uniform vec3 arrivalLamp, arrivalOther;
          `+shader.fragmentShader.replace('#include <lights_fragment_end>',
            '#include <lights_fragment_end>\n'+shaderLight)
        }
      }
    },
  }
}
