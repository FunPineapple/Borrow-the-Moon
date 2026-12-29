import { Vector4, type Matrix4, type PointLight, type Scene, type Vector3 } from 'three'
import { lampGLSL } from './hallLamp'

// The draw also contains the house windows and the moving leaf. Only the
// opening's stationary faces lie behind the stop, at real room coordinates.
export const insideVertex=/* glsl */ `
  passage=vec4(0.);
  if(room==3.) {
    vec3 local=(intoKitchen*vec4(position,1.)).xyz-vec3(1.4762,-3.2,0.);
    if(local.z<=.1215) {
      passage=vec4(local,1.);
      // The rest of this draw contains distant window lights. The hall
      // uses surface reflectance instead, on the same answering clock.
      vColor.rgb=color.rgb*(1.+.38*lift);
    }else if(entryLeaf.w!=0.) {
      // The reeded glass turns away from the kitchen. Project the bulb
      // centre through the stop and lose the direct light as its incidence
      // falls to zero. Keep a weak amber return on both sides of the leaf.
      vec3 bulb=${lampGLSL};
      float facing=max(0.,entryLeaf.x+entryLeaf.y*(bulb.x+.387)/(.176-bulb.z));
      float at=mix(bulb.x,local.x,(.121-bulb.z)/(local.z-bulb.z));
      float clear=1.-smoothstep(.30,.414,abs(at));
      float through=mix(1.,clear*facing,smoothstep(0.,.27,abs(entryLeaf.w)));
      vec3 reflected=vColor.rgb*vec3(.208,.283,.452);
      if(local.y>1.2){
        reflected=vColor.rgb*vec3(.111,.156,.26)+vec3(.004,.007,.009);
        vec2 eye=(intoKitchen*vec4(cameraPosition-position,0.)).xz;
        float incidence=abs(dot(normalize(eye),vec2(entryLeaf.y,-entryLeaf.x)));
        // Undo the world-space turn through the cottage's unequal scales.
        // The two faces then sample each rib at its closed-door position.
        vec2 x=vec2(intoKitchen[0].x,intoKitchen[2].x),z=vec2(intoKitchen[0].z,intoKitchen[2].z);
        vec2 arm=local.xz-vec2(-.387,.176);
        float across=(dot(x,x)*arm.y-dot(x,z)*arm.x)/(x.x*z.y-x.y*z.x);
        float reed=dot(entryLeaf.xy,vec2(arm.x,across));
        // Negative W locates the reflected patch along the moving pane.
        passage=vec4(reed,local.y,1.-through,-.21-.35*incidence);
      }
      vColor.rgb=mix(reflected,vColor.rgb,through);
    }
  }
`

export const insideFragment=/* glsl */ `
  varying vec4 passage;
  uniform sampler2D hallTimber;
  uniform vec4 entryOil,entryWick,entryLeaf;
  const vec3 scaleRoom=vec3(.90,.86,.88);

  // The opening at the outer wall limits light from the two hand lamps.
  // Intersect their rays with the actual moving door, then with the jamb.
  float fromStep(vec4 source,vec3 p,vec3 n) {
    if(source.w<=0. || source.z<=.122 || p.z< -1.52)return 0.;
    vec3 axis=source.xyz-p;
    float t=(.122-p.z)/axis.z;
    vec2 hit=p.xy+axis.xy*t;
    float blur=.04+.11*t;
    float inside=1.-smoothstep(.356-blur,.356+blur,abs(hit.x));
    inside*=smoothstep(.25-blur,.25+blur,hit.y);
    if(inside<=0.)return 0.;
    vec2 pin=vec2(-.387,.176)-p.xz;
    float det=axis.z*entryLeaf.x-axis.x*entryLeaf.y;
    float d=(axis.x*pin.y-axis.z*pin.x)/(abs(det)<.0001?.0001:det);
    float u=(entryLeaf.x*pin.y-entryLeaf.y*pin.x)/(abs(det)<.0001?.0001:det);
    if(u>0. && u<1. && d>0.)inside*=smoothstep(.764-blur,.764+blur,d);
    vec3 ray=axis*scaleRoom;
    float d2=dot(ray,ray)+.06;
    float face=max(0.,dot(n,ray)*inversesqrt(d2));
    float reach=max(0.,1.-d2*.083);
    return inside*source.w*(.084+.916*face)*reach*reach/d2;
  }

  // Each interruption is measured on the ray from the globe. The brass
  // bracket projects onto the plaster and the shelf shades the boards.
  float roomShade(vec3 p,vec3 lamp) {
    float clear=1.;
    if(p.z> -1.40) {
      float t=(p.z+1.52)/(p.z-lamp.z);
      vec2 aisle=mix(p.xy,lamp.xy,t);
      float edge=min(min(aisle.x+.82,.24-aisle.x),2.50-aisle.y);
      float blur=.012+.106*t;
      clear=smoothstep(-blur,blur,edge);
    }
    if(p.y<.98) {
      float t=(lamp.y-1.02)/(lamp.y-p.y);
      vec2 at=abs(mix(lamp.xz,p.xz,t)+vec2(1.104,2.583))-vec2(.194,.141);
      float soft=.013+.091*(1.-t);
      clear*=.13+.87*smoothstep(-soft,soft,max(at.x,at.y));
    }
    if(p.x< -1.38) {
      float t=(lamp.x+1.29)/(lamp.x-p.x);
      float z=mix(lamp.z,p.z,t);
      float blur=.016+.08*(1.-t);
      clear*=.14+.86*smoothstep(.042-blur,.042+blur,abs(z+2.65));
    }
    if(p.z< -3.553) {
      vec2 board=mix(lamp.xy,p.xy,(lamp.z+3.255)/(lamp.z-p.z));
      float jug=length((board+vec2(1.118,-1.2))*vec2(1.,.61))-.092;
      float cup=length((board+vec2(.901,-1.14))*vec2(1.,.79))-.051;
      clear*=.14+.86*smoothstep(-.024,.039,min(jug,cup));
      float wood=max(abs(p.x+1.353)-.615,p.y-1.083);
      clear*=.17+.83*smoothstep(-.09,.076,wood);
      // A linen towel hangs clear of the rear plaster. Compare the
      // projected width at this row with the pinched neck and the hem.
      vec2 linen=mix(lamp.xy,p.xy,(lamp.z+3.486)/(lamp.z-p.z));
      float across=linen.x+.12;
      float width=mix(.159,.026,smoothstep(.724,1.4,linen.y));
      float hem=.683-.14*across;
      float cloth=max(abs(across)-width,max(hem-linen.y,linen.y-1.396));
      vec2 rail=mix(lamp.xy,p.xy,(lamp.z+3.537)/(lamp.z-p.z));
      float edge=max(abs(rail.x+.025)-.346,abs(rail.y-1.375)-.05);
      clear*=.16+.84*smoothstep(-.019,.031,min(cloth,edge));
    }
    return clear;
  }

  vec3 hallReturn(vec3 paint,vec3 p,vec3 n,vec3 dx,vec3 dy) {
    vec3 lamp=${lampGLSL};
    vec3 local=lamp-p;
    // The filament shines through the centre of the glass. Retain an
    // amber rim and the lip of the green shade instead of one white disc.
    if(abs(local.y)<.084 && dot(local.xz,local.xz)<.0058 && paint.r>paint.g) {
      float centre=1.-smoothstep(.014,.078,length(local.xy));
      return paint*mix(vec3(2.02,1.04,.34),vec3(4.28,2.77,1.75),centre);
    }
    vec3 ray=local*scaleRoom;
    float d2=dot(ray,ray)+.309;
    vec3 light=ray*inversesqrt(d2);
    float direct=max(0.,dot(n,light));
    float shade=.13+.87*smoothstep(-.28,.19,light.y);
    float bulb=1.88*roomShade(p,lamp)*shade*(.039+.961*direct)/d2;
    float bounce=.163+.206/(.56+d2)+.059*max(0.,-n.y);
    vec3 room=vec3(1.,.577,.288)*(bulb+bounce);

    vec3 stepRay=vec3(-p.x,1.10-p.y,.176-p.z)*scaleRoom;
    float r2=.16+dot(stepRay,stepRay);
    float upright=max(0.,dot(n,stepRay)*inversesqrt(r2));
    float outside=abs(entryLeaf.w);
    float person=1.-smoothstep(.043,.328,abs(p.x-entryLeaf.z));
    float open=outside*(1.-(entryLeaf.w>0.?.52:0.)*person);
    room+=vec3(.468,.62,.882)*(.128+open*(.24+.76*upright)/(.49+.61*r2));
    room+=vec3(1.,.47,.21)*outside*
      (fromStep(entryOil,p,n)+fromStep(entryWick,p,n));

    // The blue channel carries the village's linear relief. Read it in
    // the direction of the floor grain, then across the plaster and oak.
    bool floorBoard=p.y<.258 && p.z< -.068;
    bool side=abs(n.x)>.63;
    vec2 grain=floorBoard?p.xz:side?p.zy:p.xy;
    vec2 gx=floorBoard?dx.xz:side?dx.zy:dx.xy;
    vec2 gy=floorBoard?dy.xz:side?dy.zy:dy.xy;
    float pores=textureGrad(hallTimber,.81*grain,.81*gx,.81*gy).b-.53;
    vec2 strand=floorBoard?vec2(2.48,.184):vec2(1.67,.923);
    float fibre=textureGrad(hallTimber,strand*grain+vec2(.021*pores,.274),strand*gx,strand*gy).b-.53;
    float body=dot(paint,vec3(.26,.57,.17));
    float wood=floorBoard?.34:.17;
    paint=mix(paint,vec3(body),wood);
    paint*=max(.44,1.+.27*pores+(floorBoard?1.23:.46)*fibre);
    if(floorBoard) {
      float wear=.31*(1.-smoothstep(.23,1.36,abs(p.x+.28)));
      paint=max(paint,vec3(.037,.022,.015));
      room*=vec3(.69,.78,.94);
      room+=vec3(.055,.088,.147)*(1.+wear);
      // The high open sky is on the seaward side. The cool reflection
      // loses strength along the polished boards toward the inner case.
      float sky=open*(1.-smoothstep(.5,2.54,-p.z));
      room+=vec3(.045,.125,.281)*sky;
    }
    vec3 value=paint*room;
    float hot=max(0.,max(value.r,max(value.g,value.b))-.58);
    return value/(1.+.82*hot);
  }
`

export const insideColor=/* glsl */ `
  vec3 hallDx=dFdx(passage.xyz),hallDy=dFdy(passage.xyz);
  if(passage.w>.5) {
    vec3 slope=cross(hallDx*scaleRoom,hallDy*scaleRoom);
    vec3 facing=slope*inversesqrt(max(1e-20,dot(slope,slope)));
    if(passage.w>3.) {
      // The hall and sashes have independent light cues. Their paint
      // stays available even when the material's answer tint is dark.
      diffuseColor.rgb=windowReturn(vColor.rgb,passage.xyz,
        floor(passage.w+.5),facing,hallDx,hallDy);
    }else{
      diffuseColor.rgb=hallReturn(diffuseColor.rgb/vec3(6.005,5.008,4.015),passage.xyz,facing,hallDx,hallDy);
    }
  }else if(passage.w<0.) {
    // Match the broad ribs in fanlight.ts. At a grazing angle average
    // away the finer bands. The top catches a narrow return from dusk.
    float span=abs(hallDx.x)+abs(hallDy.x);
    float rib=sin(47.*(passage.x-.389)+11.)*(1.-smoothstep(.026,.079,span));
    vec2 q=passage.xy+vec2(passage.w,-1.48);
    float warm=1./(1.+96.*q.x*q.x+40.*q.y*q.y);
    float sky=smoothstep(-.026,.14,q.y+.23*q.x+.026*rib);
    vec3 shine=vec3(.26,.22,.16)+.175*rib+warm*vec3(1.42,.99,.63)+sky*vec3(.18,.49,1.25);
    diffuseColor.rgb*=1.+passage.z*shine;
  }
`

// The keeper updates after the house. Refresh the two existing sources
// just before this draw, after their posed wrists are in world space.
export function entryLights(transform:Matrix4,door:Vector3,feet:Vector4) {
  const oil=new Vector4(),wick=new Vector4(),leaf=new Vector4()
  const uniforms={entryOil:{value:oil},entryWick:{value:wick},entryLeaf:{value:leaf}}
  let keeper:PointLight|undefined
  function local(v:Vector4,power:number) {
    v.w=1
    v.applyMatrix4(transform)
    v.set(v.x-1.4762,v.y+3.2,v.z,power)
  }
  return {uniforms,update(scene:Scene) {
    if(!door.x){
      oil.w=wick.w=leaf.w=0
      return
    }
    const angle=1.4*door.x
    leaf.set(Math.cos(angle),Math.sin(angle),door.z,feet.z<7?door.x:-door.x)
    keeper??=scene.getObjectByProperty('isPointLight',true) as PointLight|undefined
    const hand=scene.userData.entrance?.spill?.wick as Vector4|undefined
    if(hand?.w)local(wick.copy(hand),hand.w*.036)
    else wick.w=0
    if(keeper && keeper.matrixWorld.elements[14]< -73){
      const a=keeper.matrixWorld.elements
      local(oil.set(a[12],a[13],a[14],1),keeper.intensity*.36)
    }else oil.w=0
  }}
}
