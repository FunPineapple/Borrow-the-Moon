import type { Group, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial } from 'three'

/** The moving boards are at the very end of the untextured window
 * batch. Undo the current hinge only there, so the grain and nail
 * seats stay fixed in the wood. Clipping shortens only the index run. */
export function shutterFinish(group:Group,lit:Mesh,room:Matrix4,first:number,pivot:number,depth:number) {
  const surface=lit.material as MeshBasicMaterial
  const joinery=(group.getObjectByName('Headland · joinery') as Mesh).material as MeshLambertMaterial
  const axes=new Float32Array([1,0,1,0])
  const inverse=room.clone().invert()
  const compile=surface.onBeforeCompile,key=surface.customProgramCacheKey()
  surface.customProgramCacheKey=()=>key+'/shutters'
  surface.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.leafFirst={value:first}
    shader.uniforms.leafRoom={value:inverse}
    shader.uniforms.leafAxes={value:axes}
    // The shared saltwork atlas replaces the neutral loading texel.
    shader.uniforms.leafMap={get value(){return joinery.map}}
    shader.vertexShader=`
      uniform int leafFirst;
      uniform mat4 leafRoom;
      uniform vec4 leafAxes;
      varying vec4 vLeaf;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vLeaf=vec4(0.);
      if(gl_VertexID>=leafFirst) {
        vec3 q=(leafRoom*vec4(position,1.)).xyz;
        vec2 axis=q.x<0.?leafAxes.xy:leafAxes.zw;
        vec2 offset=vec2(${pivot}-abs(q.x),q.z-${depth});
        vLeaf=vec4(dot(offset,axis),q.y,dot(offset,vec2(-axis.y,axis.x)),sign(q.x));
      }
    `)
    shader.fragmentShader='uniform sampler2D leafMap; varying vec4 vLeaf;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
      if(abs(vLeaf.w)>.5) {
        vec2 p=vLeaf.xy;
        float depth=abs(vLeaf.z);
        float rail=step(.0195,depth);
        float strap=step(.027,depth);
        float y=p.y-(p.y>0.?.312:-.321);
        vec2 stock=mix(p,p.yx,rail);
        vec2 cut=vec2(.24*vLeaf.w+.11*sign(vLeaf.z),.41*rail);
        // Only the mineral noise channel of the frame atlas carries
        // paint. Run it along each board and across each nailed ledger.
        float dust=texture2D(leafMap,cut+p*.37).b-.53;
        float ray=texture2D(leafMap,cut+stock*vec2(.91,.126)+vec2(.013*dust,0.)).b-.53;
        float tooth=texture2D(leafMap,cut+p*1.27).b-.53;
        float face=.0645-abs(mod(p.x,.129)-.0645);
        float seam=mix(face,.037-abs(y),rail);
        float wear=1.-smoothstep(.001,.018,min(seam,.497-abs(p.y))+.009*dust);
        float loss=smoothstep(.23,.43,.16*wear+tooth+.72*dust+.51*ray);
        float grain=1.+1.43*ray+1.02*dust+.68*tooth;
        vec3 stain=vec3(max(.33,grain))*(.96+.11*wear);
        stain=mix(stain,vec3(1.91,1.27,.8),loss);
        // A soft contact shadow beneath the ledger and its iron strap.
        float shade=1.-smoothstep(.033,.065,abs(y+.007));
        stain*=1.-.47*shade*(1.-rail);
        stain*=1.-.29*rail*(1.-strap)*(1.-smoothstep(.013,.03,abs(y)))*(1.-smoothstep(.135,.145,p.x));
        vec3 rust=vec3(.98,.87,.81)*(.86+1.31*dust+.85*tooth);
        stain=mix(stain,rust,strap);
        // Dark compression around two strap bolts and a smaller nail
        // at the free end. Fade the bright upper lip at a distance.
        vec2 bolt=vec2(p.x-(p.x<.064?.022:p.x<.22?.106:.345),y);
        float r=length(bolt),aa=max(.001,max(fwidth(p.x),fwidth(p.y)));
        float radius=.0065+.0025*strap;
        float detail=1.-smoothstep(.008,.026,aa);
        float seat=detail*(1.-smoothstep(radius,radius+.005+aa,r));
        float head=detail*(1.-smoothstep(radius-aa,radius+aa,r));
        float rim=(1.-smoothstep(.003,.016,aa))*clamp(.55+(bolt.y-.36*bolt.x)/radius,0.,1.);
        stain*=1.-.63*seat*rail;
        stain=mix(stain,vec3(1.39,.82,.47)*(.46+2.17*rim+.51*dust),head*rail);
        diffuseColor.rgb*=stain;
      }`)
  }
  return axes
}
