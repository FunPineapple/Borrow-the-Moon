import {BufferAttribute, type BufferGeometry, type MeshBasicMaterial} from 'three'
import type {Batch} from './batch'
import {roomAtlas} from './roomAtlas'
import {roomPlates} from './roomPlates'

interface Sash {seed:number, x:number, y:number, yaw:number, z:number,west?:boolean}
const key=(s:Sash)=>[s.seed,s.x,s.y,s.z,s.yaw,Number(!!s.west)].map(x=>Math.round(x*1000)).join('/')
const plan=new Map(roomPlates.map((s,i)=>[key(s),i]))

/** Only the last surface behind the real jambs, lamps and stock receives a
 * view into the next space. The door and all six rooms of No. 13 stay physical. */
export class RoomMapping {
  readonly atlas:ReturnType<typeof roomAtlas>
  private readonly table=new Float32Array(20*roomPlates.length)
  private readonly grids:{start:number,end:number,slot:number}[]=[]
  constructor(low:boolean, eye?:{x:number,z:number}){
    // Sea and court reflections change only the eye height. Use all actual
    // plate centres and the shader's outer fade radius, regardless of yaw.
    const table=this.table
    this.atlas=roomAtlas(low,eye && (()=>{
      for(let i=0;i<table.length;i+=20) {
        const x=eye.x-table[i],z=eye.z-table[i+2]
        if(x*x+z*z<35*35)return true
      }
      return false
    }))
  }
  render(delta:number){ this.atlas.render(delta) }

  mark(b:Batch,s:Sash,count:number){
    const i=plan.get(key(s))
    if(i===undefined || s.seed===11)return
    const first=b.cursor('lit')
    const {center:[x,y,z],size:[w,h,d],gain,lowGain,back,front,strength}=roomPlates[i]
    const light=b.low ? lowGain??gain : gain
    const m=b.localFrame().elements
    const det=m[0]*m[10]-m[2]*m[8]
    // Invert the actual frame. The cottage's X and Z scales differ before yaw.
    this.table.set([
      m[12]+m[0]*x+m[8]*z, m[13]+m[5]*y, m[14]+m[2]*x+m[10]*z, light,
      m[10]/(det*w), -m[8]/(det*w), 1/(m[5]*h), strength,
      m[2]/(det*d), -m[0]/(det*d), 0, 0,
      ...back, ...front
    ],20*i)
    this.grids.push({start:first,end:first+count,slot:i+1})
  }
  install(g:BufferGeometry,material:MeshBasicMaterial) {
    if(!this.grids.length)return
    const tags=new Uint8Array(g.getAttribute('position').count)
    for(const {start,end,slot} of this.grids)tags.fill(slot,start,end)
    g.setAttribute('roomIndex',new BufferAttribute(tags,1))
    const before=material.onBeforeCompile,tag=material.customProgramCacheKey()
    const {atlas,table}=this
    material.customProgramCacheKey=()=>tag+'-room-1'
    const common=`
      varying vec4 roomRay;
      flat varying vec4 farPlate,nearPlate;
      flat varying vec2 roomLight;
    `
    material.onBeforeCompile=function(shader,renderer){
      before.call(this,shader,renderer)
      shader.uniforms.roomTable={value:table}
      shader.uniforms.roomReady=atlas.active
      shader.uniforms.roomMap=atlas.map
      shader.vertexShader=common+
        'attribute float roomIndex;uniform float roomReady;uniform vec4 roomTable['+(table.length/4)+'];\n'+
        shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          roomLight=vec2(0.);
          farPlate=nearPlate=roomRay=vec4(0.);
          if (roomIndex>.5 && roomReady>0.) {
            int j=5*(int(roomIndex)-1);
            vec4 center=roomTable[j];
            vec3 eye=center.xyz-cameraPosition;
            float depth=dot(eye.xz,roomTable[j+2].xy);
            float visibility=roomReady*(1.-smoothstep(17.,35.,length(eye)));
            if(depth>.001 && visibility>0.) {
              vec3 p=position-center.xyz, line=position-cameraPosition;
              vec3 axis=roomTable[j+1].xyz;
              // Every vertex shares this depth, so both parts of roomRay
              // interpolate linearly in the plane of the back grid.
              roomRay.xy=vec2(dot(p.xz,axis.xy),p.y*axis.z);
              roomRay.zw=vec2(dot(line.xz,axis.xy),line.y*axis.z)/depth;
              farPlate=roomTable[j+3];
              nearPlate=roomTable[j+4];
              roomLight=vec2(center.w,visibility*roomTable[j+1].w);
            }
          }
        `)
      shader.fragmentShader=common+sampleRoom+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        if(roomLight.y>0.) diffuseColor.rgb=insideRoom(diffuseColor.rgb);
      `)
    }
  }
  dispose(){this.atlas.dispose()}
}

const sampleRoom=`
  uniform sampler2D roomMap;
  // A continuous view spans the back, side walls, floor and ceiling.
  // Give the middle of each plate more resolution. Limit the last few
  // mip levels to fit the four-texel border (two on Low). At 1024x512 the
  // largest singular value of this derivative matrix is at most 7.79 texels.
  vec4 readRoom(vec4 rect,vec2 p,float z) {
    vec2 q=3.*p/(z+2.*abs(p));
    vec2 uv=rect.xy+rect.zw*(.5+vec2(.5,-.5)*q);
    vec2 limit=vec2(.0038,.0076);
    return textureGrad(roomMap,uv,clamp(dFdx(uv),-limit,limit),clamp(dFdy(uv),-limit,limit));
  }
  vec3 insideRoom(vec3 wall) {
    vec2 p=roomRay.xy, s=roomRay.zw;
    vec2 hit=abs(s)/(1.-sign(s)*p);
    float k=max(1.,max(hit.x,hit.y));
    vec3 paint=readRoom(farPlate,k*p+s,k+.74).rgb;
    // The nearer independent still sits at 45 percent depth. Its transparent
    // border is cropped to the section of the room visible at that distance.
    if(nearPlate.z>0.) {
      vec4 body=readRoom(nearPlate,clamp(p+.45*s,-1.,1.),1.);
      body*=1.-smoothstep(.965,1.,k*.45);
      paint=paint*(1.-body.a)+min(body.rgb,vec3(body.a));
    }
    float y=dot(wall,vec3(.213,.715,.072));
    vec3 light=roomLight.x<0.?mix(wall,y*vec3(.56,1.,2.30),.75):mix(wall,vec3(y),.67);
    vec3 room=paint*light*abs(roomLight.x);
    room/=1.+1.40*max(0.,max(room.r,max(room.g,room.b))-.33);
    return mix(wall,room,.92*roomLight.y);
  }
`
