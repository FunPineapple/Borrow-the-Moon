import {
  BufferGeometry, Float32BufferAttribute, Int16BufferAttribute, Mesh, ShaderMaterial, type Group
} from 'three'

type Anchor=[number,number,number,number?]
const post:Anchor[]=[
  [11.63,4.303,-68.426],[19.27,4.303,-68.426],
  [-3.33,5.97,-63.96],[4.14,5.97,-64.35],[10.66,5.97,-64.21],
  [20.44,5.97,-64.23],[27.68,5.97,-64.07],
  [32.64,8.63,-80.38],[38.22,10.47,-84.38]
]
// The three lamps on the market furniture live in the furniture's frame.
function frame(x:number,y:number,z:number,a:number,u:number,h:number,w:number,yaw=0):Anchor {
  return [x+u*Math.cos(a)+w*Math.sin(a),y+h+.202,z-u*Math.sin(a)+w*Math.cos(a),a+yaw]
}
const table:Anchor[]=[
  [11.715,3.232,-66.98],[-1.796,4.254,-64.565],
  frame(22.54,4.045,-67.79,-.219,1.281,.876,.311),
  frame(8.12,4.051,-66.494,.286,-.968,.879,.241),
  frame(9.3,4.066,-74.65,-.32,.733,1.115,.365,-.35)
]

/** One draw for every thin blown pane. Refract a view ray at both surfaces
 * of the glass and integrate the burner along it. Only the internal hot
 * gas is refracted; the actual buildings still show through the glass. */
export function installGlass(group:Group,sim?:{time?:number},controls?:{reduced:boolean}) {
  const p:number[]=[],origin:number[]=[],planes:number[]=[],indices:number[]=[]
  function shell([x,y,z,yaw=0]:Anchor,small:boolean) {
    const n=small?8:6, r0=small?.091:.15, r1=small?.096:.202
    const dy=small?.122:.173, step=Math.PI*2/n, start=yaw+(small?.41:.228)
    // A single plane equation replaces both the normals and UVs. Linear UVs
    // on two triangles make upright reflections kink across the diagonal.
    const c=Math.cos(step/2), slope=(r1-r0)*c/(2*dy), radius=(r0+r1)*c/2
    for(let i=0;i<n;i++){
      const k=p.length/3, mid=start+(i+.5)*step
      const facet=[Math.sin(mid),-slope,Math.cos(mid),radius*4].map(v=>Math.round(v*32767))
      for(const j of [0,1,3,2]){
        const a=start+(i+(j&1))*step
        const r=j>1?r1:r0
        p.push(x+r*Math.sin(a),y+(j>1?dy:-dy),z+r*Math.cos(a))
        origin.push(x,y,z,dy)
        planes.push(...facet)
      }
      indices.push(k,k+1,k+2,k+2,k+3,k)
    }
  }
  for(const center of post)shell(center,false)
  for(const center of table)shell(center,true)
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(p,3))
  g.setAttribute('origin',new Float32BufferAttribute(origin,4))
  g.setAttribute('facet',new Int16BufferAttribute(planes,4,true))
  g.setIndex(indices)
  const seconds={value:0}
  const mat=new ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:{clock:seconds},
    vertexShader:`
      attribute vec4 origin,facet;
      uniform float clock;
      varying vec3 offset,pos,draught;
      varying vec4 front,back;
      varying float scale,phase;
      void main(){
        pos=position;
        scale=origin.w;
        offset=position-origin.xyz;
        front=facet*inversesqrt(dot(facet.xyz,facet.xyz));
        front.w*=.25;

        // A ray entering a side pane may see the image in a different
        // rear pane. Pick the facet facing away from the lens once per
        // vertex. The reflected image fades at the seam behind the rib.
        vec2 axis=front.xz, side=vec2(axis.y,-axis.x);
        vec2 sight=origin.xz-cameraPosition.xz;
        float pitch=scale>.15?1.04719755:.78539816;
        float angle=atan(dot(sight,side),-dot(sight,axis)+.000001);
        float turn=pitch*floor(.5+angle/pitch);
        back.xz=-axis*cos(turn)+side*sin(turn);
        back.y=front.y;
        back.w=1.-smoothstep(.32,.5,abs(angle-turn)/pitch);
        phase=origin.x*2.1;
        float pulse=sin(clock*3.7+phase);
        draught=vec3(.064*sin(phase)+.025*pulse+.011*sin(6.1*clock+1.7*phase),
                     .048*cos(phase)+.016*sin(2.8*clock+phase),1.+.024*pulse);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 offset,pos,draught;
      varying vec4 front,back;
      varying float scale,phase;
      vec3 closest(vec3 p,vec3 v){
        return p+v*max(0.,-dot(p.xz,v.xz)/max(.025,dot(v.xz,v.xz)));
      }
      void main(){
        vec3 dir=normalize(pos-cameraPosition);
        vec3 N=front.xyz;
        float halfSlope=scale>.15?.57735027:.41421356;
        vec2 crossAxis=vec2(N.z,-N.x);
        vec2 st=vec2(dot(offset.xz,crossAxis)/((front.w-N.y*offset.y)*halfSlope),offset.y/scale);
        float wide=max(fwidth(st.x),fwidth(st.y));
        float detail=1.-smoothstep(.05,.27,wide);
        float edge=min(1.-abs(st.x),1.-abs(st.y));
        float rolled=1.-smoothstep(.008,.108+.3*wide,edge);
        vec3 tangent=vec3(crossAxis.x,0.,crossAxis.y);
        float seed=phase+dot(N.xz,vec2(3.7,-1.5));
        float cord=sin(13.*st.x+2.4*st.y+seed)*detail;
        float waviness=.018*sin(4.3*st.y+seed)+.014*cord;
        vec3 warp=tangent*(waviness+st.x*(.039+.087*rolled*detail));
        warp.y=.034*st.y+.016*sin(6.2*st.x+seed)*detail;
        vec3 N1=normalize(N+warp);
        vec3 N2=normalize(N+.76*warp+vec3(0.,st.y*.01,0.));
        vec3 through=refract(dir,N1,1./1.51);
        vec3 ray=refract(through,N2,1.51);
        ray=dot(ray,ray)<.01?dir:ray;

        // Work in flame heights above the actual gallery lip.
        float height=(scale>.15?.168:.109)*draught.z;
        float foot=scale>.15?.086:.062;
        vec3 inside=offset+through*(.003/max(.7,-dot(through,N2)));
        vec3 entry=(inside+vec3(0.,foot,0.))/height;
        vec3 d=closest(entry,ray);
        float h=clamp(d.y,0.,1.);
        vec2 bend=h*(draught.xy*(1.8*h-.73)+vec2(.022,-.012)*sin(8.*h+phase));
        d=closest(entry-vec3(bend.x,0.,bend.y),ray);

        // The jet and its veil become a single source when the flame behind
        // an iron upright projects to just a few pixels.
        float px=length(pos-cameraPosition)*max(length(dFdx(dir)),length(dFdy(dir)))/height;
        float gas=scale>.15?1.:0.;
        float farJet=smoothstep(.044,.132,px);
        h=clamp((d.y+.42*px)/(1.+px),0.,1.);
        // A pinched blue foot gives way to the luminous sheath. Keep the
        // wider oil wick amber and let its crown round off a little sooner.
        float r=mix(.148-.029*gas,.204,farJet)*(.36+.64*smoothstep(.02,.25,h));
        r*=1.-smoothstep(.19+.08*gas,1.11,h);
        float sigma=sqrt(r*r+.39*px*px+.0001);
        float q=dot(d.xz,d.xz)/(sigma*sigma);
        float e=.65*px+.052*abs(ray.y);
        float lengthwise=smoothstep(-.025-e,.043+e,d.y)*(1.-smoothstep(.82-e,1.02+e,d.y));
        float body=lengthwise*exp(-.86*q)*r/sigma;
        float hot=exp(-3.2*q)*smoothstep(.071,.245,h)*(1.-smoothstep(.47,.88,h));
        float blue=gas*(1.-farJet)*(1.-smoothstep(.07,.23,h));
        vec3 fire=mix(vec3(2.96,.89,.11),vec3(.21,.62,1.27),blue);
        fire+=mix(vec3(4.2,2.18,.72),vec3(5.6,3.4,1.77),gas)*hot;

        // Intersect the actual inner face at the back. Clip at its four
        // edges before reflecting towards the burner, so the image can
        // move behind a neighbouring pane but never through the iron.
        vec3 rear=back.xyz;
        float travel=(front.w-.003-dot(inside,rear))/max(.1,dot(ray,rear));
        vec3 hit=inside+travel*ray;
        float across=dot(hit.xz,vec2(rear.z,-rear.x))/max(.02,(front.w-rear.y*hit.y)*halfSlope);
        float clip=1.-smoothstep(.78,.98,max(abs(across),abs(hit.y)/scale));
        vec3 ghost=closest(entry+travel/height*ray,reflect(ray,rear));
        float echo=back.w*clip*(1.-farJet)*exp(-115.*dot(ghost.xz,ghost.xz)-8.*(ghost.y-.39)*(ghost.y-.39));

        // The lower facets see the quay and slate water. A narrow streak
        // of open sky travels over the rolled returns as the eye moves.
        float sheen=.041+.959*pow(1.-clamp(dot(-dir,N1),0.,1.),5.);
        vec3 reflected=reflect(dir,N1);
        float town=smoothstep(-.15,.53,-reflected.z);
        float horizon=reflected.y+.041-town*(.26+.055*cos(24.*reflected.x));
        float sky=smoothstep(-.05,.07,horizon);
        float glint=1.-smoothstep(.016,.069,abs(horizon));
        float ash=smoothstep(.47,.99,st.y+.075*cord);
        float bead=1.-smoothstep(.016,.061+.3*wide,abs(edge-.175-.024*cord));
        bead*=detail*(.62+.38*cord)*(1.-ash);
        vec3 shore=mix(vec3(.047,.105,.16),vec3(.016,.019,.038),town);
        vec3 bounce=mix(shore,vec3(.24,.35,.66),sky)+vec3(.57,.63,.85)*glint;
        bounce*=1.-.71*ash;
        float film=.071+.70*sheen+.14*rolled+.16*ash+.085*glint;
        float spread=mix(24.,14.,farJet)*dot(d.xz,d.xz)+4.9*(d.y-.39)*(d.y-.39);
        float warmth=(.235+.68*farJet)/(1.+spread);
        warmth+=.075*rolled*(1.-ash);
        vec3 veil=vec3(1.,.34,.07)+vec3(1.61,.87,.23)*farJet*exp(-.84*spread);
        vec3 light=bounce*film+veil*warmth+vec3(.36,.143,.037)*echo;
        light+=mix(vec3(.075,.118,.212),vec3(.465,.216,.068),.5-.5*st.y)*bead;
        float alpha=mix(min(.88,film+warmth),1.,body);
        gl_FragColor=vec4(mix(light,fire,body)/alpha,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new Mesh(g,mat)
  mesh.name='Quay lamps · blown glass'
  mesh.onBeforeRender=()=>{seconds.value=controls?.reduced?0:sim?.time??0}
  group.add(mesh)
  return ()=>{mesh.removeFromParent();mat.dispose();g.dispose()}
}
