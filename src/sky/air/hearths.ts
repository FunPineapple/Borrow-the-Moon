import {
  Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh,
  ShaderMaterial, Sphere, Vector3, type Texture,
} from 'three'
import type { Context } from '../../api'
import { shoreMemory } from '../../terrain/wetMap'
import { banks, bankColor } from './haar'

// Flue centers in meters, measured at the top rim of each clay pot in the
// village batch. The last pair controls fire strength and wind exposure.
const activeFlues = [
  [-.206,11.525,-85.991, .93,1.12],
  [6.734,10.311,-76.816, .72,.87],
  [18.968,13.292,-93.817, 1.12,1.14],
  [24.520,9.510,-76.923, .61,.90],
  [38.392,13.432,-89.154, .72,1.10],
]

export function harborAir(ctx: Context,noise: Texture) {
  const low=ctx.quality==='low'
  const count=low?24:36
  const geometry=new InstancedBufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0,
  ],3))
  geometry.setIndex([0,1,2,0,2,3])
  const sources=[], parcels=[]
  // Submit banks and then smoke in one ordered batch per view, including
  // water mirrors. A negative last component selects a stationary sea bank.
  for(const [x,z,span,height,density,phase] of banks){
    sources.push(x,0,z,phase)
    parcels.push(span*.5/Math.hypot(x,z),height,density,-1)
  }
  for(let j=0;j<activeFlues.length;j++) {
    const [x,y,z,fire,exposure]=activeFlues[j]
    for(let p=0;p<count;p++) {
      sources.push(x,y-(low ? .048 : .015),z,j*8.68+.84)
      parcels.push(p,fire,exposure,1/count)
    }
  }
  geometry.setAttribute('flue',new InstancedBufferAttribute(new Float32Array(sources),4))
  geometry.setAttribute('parcel',new InstancedBufferAttribute(new Float32Array(parcels),4))
  geometry.instanceCount=activeFlues.length*count+banks.length
  geometry.boundingSphere=new Sphere(new Vector3(0,6,0),316)
  const uniforms={
    time:{value:0}, dusk:{value:0}, turbulence:{value:noise},
    moon:{value:ctx.moonPosition}, sea:{value:shoreMemory(ctx.sim).subarray(0,3)}, drift:{value:0},
  }
  const material=new ShaderMaterial({
    name:'Sea haze and chimney fires', uniforms, depthWrite:false, transparent:true,
    vertexShader:/*glsl*/`
    attribute vec4 flue, parcel;
    uniform float time;
    uniform vec3 moon, sea;
    varying vec2 q, phase;
    varying float strength, rise;
    varying float silver;
    void main(){
      if(parcel.w<0.) {
        q=position.xy*.5+.5;
        phase=vec2(parcel.z,flue.w);
        float u=position.x*parcel.x;
        // At the bar the open tide leads the water at the quay.
        // Use the same three reaches as the surface under each corner.
        float z=flue.z+flue.x*u;
        float level=mix(sea.x,sea.y,smoothstep(-55.,-28.,z));
        level=mix(level,sea.z,smoothstep(-28.,-7.,z));
        vec3 p=vec3(flue.x-flue.z*u,level+parcel.y*q.y,z);
        float a=dot(normalize(p.xz-cameraPosition.xz),normalize(moon.xz-cameraPosition.xz));
        strength=smoothstep(.72,.985,a);
        rise=-1.;
        silver=0.;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        return;
      }
      // Adjacent quads evaluate exactly the same two vertices at a join.
      // Only the air travels. The sampling stations stay fixed to the pot.
      float age=(parcel.x+(.5+.5*position.y))*parcel.w;
      float a=age*(.44+.56*age);
      float seed=flue.w;
      float elapsed=age*(6.7+1.1*sin(seed));
      float birth=time-elapsed;
      float roll=sin(1.57*birth+seed);
      float pulse=sin(2.34*birth+seed);
      float heat=sin(.83*birth+seed*.53)+.35*pulse;
      // Hot air lifts first. Average the gust over the flight, so the tip
      // responds to a change of wind later than the foot of the column.
      float gust=.84+.13*sin(.61*(time-.5*elapsed)-.062*flue.x)
                   +.074*sin(.93*(time-.42*elapsed)+seed);
      float lift=(1.-exp(-3.6*a))*parcel.y;
      // Roll across the bend in world space, including in the water image.
      float bend=a/(.25+a);
      // Sheltered pots vent into the lee of a roof. They rise farther
      // before catching the same prevailing wind as the higher stacks.
      float shelter=1.-2.8*max(0.,1.10-parcel.z)*(1.-bend)*(1.-.5*bend);
      float curl=lift*roll;
      float billow=bend*(.65*heat+.48*pulse-.42*roll);
      vec3 p=flue.xyz;
      p.y+=3.27*lift + a*(1.29+.39*sin(seed+.29*birth)) - .32*bend*curl;
      p.x+=9.5*parcel.z*gust*shelter*a*a/(a+.31) + .25*curl;
      p.z-=a*(1.02+.28*sin(.42*time+seed));
      vec4 view=viewMatrix*vec4(p,1.);
      // Turn each section across the projected mean flow. Keep small
      // eddies out of the tangent so tight curls cannot kink the edges.
      vec3 t=mat3(viewMatrix)*vec3(1.16*bend*shelter,1.-.42*bend,-.18*bend);
      vec2 d=view.xy*t.z-t.xy*view.z;
      vec2 across=vec2(d.y,-d.x)*inversesqrt(max(1e-8,dot(d,d)));
      float size=.157 + 1.86*a + lift*(.40+.12*heat);
      view.xy+=across*(size*(1.+.24*billow)*position.x);
      gl_Position=projectionMatrix*view;

      q=vec2(position.x,.103+.15*a+.045*lift);
      phase=vec2(seed*.43,seed*.11)+vec2(.035,.058)*birth+vec2(-.028,.024)*a;
      rise=a;
      silver=smoothstep(.096,.55,a+.071*bend*heat);
      strength=parcel.y*(.43+.065*heat)*(1.-.14*billow)*smoothstep(-.009,.006,a)*
        (1.-smoothstep(.32,1.,a))/(1.+2.05*a);
    }`,
    fragmentShader:/*glsl*/`
    uniform sampler2D turbulence;
    uniform float dusk, drift;
    ${bankColor}
    varying vec2 q, phase;
    varying float strength, rise;
    varying float silver;
    void main(){
      if (rise<0.) {
        gl_FragColor=saltMist(q,phase,strength);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        return;
      }
      // Shear the margins behind the faster core. Both noise scales
      // follow the same emission time, even where the plume stretches.
      vec2 uv=phase+q.y*vec2(q.x,-.52*q.x-.23*q.x*q.x);
      vec3 warp=texture2D(turbulence,uv).rgb-.5;
      vec2 detail=texture2D(turbulence,uv*2.34+.15*warp.gb).ra-.5;
      float grain=smoothstep(-.33,.33,detail.y+.97*warp.b);
      float u=q.x+warp.r*(.31+1.5*rise)+detail.x*(.13+.50*rise);
      float v=u-.34*detail.x;
      float veil=max(0.,1.-v*v);
      float core=max(0.,1.-u*u*(3.1+2.1*warp.g));
      float extinction=(.38*veil*veil+.62*core*core)*strength;
      extinction*=1.+min(1.8,.68+2.32*rise)*(grain-.5);
      extinction*=1.-smoothstep(.58,1.,abs(q.x));
      vec3 ash=mix(vec3(.082,.088,.111),vec3(.481,.408,.382),silver);
      ash=mix(ash,vec3(.144,.158,.223)+silver*vec3(.064,.076,.108),dusk);
      gl_FragColor=vec4(ash*(1.+warp.r*.36),extinction);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const object=new Mesh(geometry,material)
  object.name='Sea haze and chimney fires'
  object.renderOrder=-950
  return {
    object,
    update(time:number,dusk:number) {
      uniforms.time.value=time
      uniforms.drift.value=(time*.00225)%20
      uniforms.dusk.value=dusk
    },
    dispose() { geometry.dispose();material.dispose() },
  }
}
