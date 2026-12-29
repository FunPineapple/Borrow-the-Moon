import {
  BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, Group,
  Mesh, MeshStandardMaterial, ShaderChunk, SphereGeometry, TubeGeometry, Vector3,
} from 'three'
import { face } from './face'
import { fitHands } from './hands'

// The oilskin's deepest blend joins a sleeve with its half-angle fold
// and the chest. No vertex needs the fourth matrix in Three's palette.
const oilskinJoints=ShaderChunk.skinbase_vertex.replace(
  /getBoneMatrix\(\s*skinIndex\.w\s*\)/,'mat4(0.0)')

type Point = [number, number, number]
type Ring = [y: number, width: number, depth: number, z?: number, shade?: number, x?: number]
type Shape = (p: Vector3, a: number, v: number) => number
const {sin,cos,pow,abs,sign,PI} = Math
const gold = 0xfbad0d, piping = 0x9f5b18, boot = 0x373338, hide = 0x663b29, edge = 0x301d1a

// A cutter's pattern of elliptical sections, gathered at the seams and belt.
// The last number returned by a deformation is baked cavity shading.
function tailor() {
  const pos: number[] = [], color: number[] = [], indices: number[] = []
  const c = new Color(), p = new Vector3()
  function vertex(light = 1) {
    pos.push(p.x,p.y,p.z)
    color.push(c.r*light,c.g*light,c.b*light)
  }
  function panels(base: number, n: number, rows: number) {
    for (let i=0;i<rows-1;i++) for (let j=0;j<n;j++) {
      const a=base+i*n+j, b=base+i*n+(j+1)%n
      indices.push(a,b,a+n,b,b+n,a+n)
    }
  }
  const widths:number[]=[],depths:number[]=[]
  function cut(tint:number, rings:Ring[], n=24, shape?:Shape, round=1, lined?:number[]) {
    const base=pos.length/3
    c.set(tint)
    const side=(x:number)=>sign(x)*pow(abs(x),round)
    for(let j=0;j<n;j++){
      const a=j*2*PI/n
      widths[j]=side(sin(a))
      depths[j]=side(cos(a))
    }
    for (let i=0;i<rings.length;i++) {
      const [y,w,d,z=0,shade=1,x=0]=rings[i]
      for (let j=0;j<n;j++) {
        const a=j*2*PI/n
        p.set(x+w*widths[j],y,z+d*depths[j])
        vertex(shade*(shape ? shape(p,a,i/(rings.length-1)) : 1))
      }
    }
    panels(base,n,rings.length)
    // Return the lining over the scalloped hem. The centre stays open
    // for the knees to move apart during the climb.
    if(lined){
      const lining=pos.length/3
      for(const row of lined) for(let j=0;j<n;j++){
        const q=3*(base+row*n+j)
        p.set(pos[q]*.956,pos[q+1]+(row===0?-.001:.002),pos[q+2]*.952)
        vertex(row===0?.29:.087)
      }
      panels(lining,n,lined.length)
      const inside=lining+(lined.length-1)*n
      for(let j=0;j<n;j++){
        const k=(j+1)%n
        indices.push(inside+j,inside+k,base+j,inside+k,base+k,base+j)
      }
    }
    for (const end of lined?[1]:[0,1]) {
      const first=base+end*(rings.length-1)*n
      for (let j=1;j<n-1;j++)
        indices.push(first,first+j+1-end,first+j+end)
    }
    // A second pattern can sit directly on a folded panel. Interpolate
    // between the actual cut vertices so topstitching follows the creases.
    return (row:number,angle:number,offset=.003):Point=>{
      const i=Math.min(rings.length-2,Math.floor(row)), v=row-i
      const column=(angle/(2*PI)+2)*n
      const j=Math.floor(column),u=column-j
      const at=(y:number,x:number,c:number)=>pos[3*(base+y*n+x%n)+c]
      const read=(c:number)=>(1-v)*((1-u)*at(i,j,c)+u*at(i,j+1,c))
        +v*((1-u)*at(i+1,j,c)+u*at(i+1,j+1,c))
      return [read(0)+offset*sin(angle),read(1),read(2)+offset*cos(angle)]
    }
  }
  function patch(tint:number,anchor:ReturnType<typeof cut>,rows:number[],a:number,b:number,
    depth:number[],shade:number[],n=8,returnFold=false){
    const base=pos.length/3
    c.set(tint)
    for(let i=0;i<rows.length;i++)for(let j=0;j<=n;j++){
      const t=j/n
      p.set(...anchor(rows[i],a+(b-a)*t,depth[i]+.002*sin(t*PI)))
      vertex(shade[i]*(j===0||j===n ? .7 : 1))
      if(i&&j){
        const v=base+(i-1)*(n+1)+j-1
        indices.push(v,v+1,v+n+1,v+1,v+n+2,v+n+1)
      }
    }
    // Turn the sides of the bellows pocket back into the garment. Share
    // the same edge positions and joint weights without rounding the seam.
    if(returnFold) for(const j of [0,n]){
      for(let i=0;i<rows.length;i++){
        const q=3*(base+i*(n+1)+j)
        p.fromArray(pos,q)
        vertex(.66*shade[i])
        p.set(...anchor(rows[i],j?b+.028:a-.028,-.003))
        vertex(.26*shade[i])
        if(i){
          const v=pos.length/3-4
          if(j)indices.push(v,v+1,v+2,v+1,v+3,v+2)
          else indices.push(v,v+2,v+1,v+1,v+2,v+3)
        }
      }
    }
  }
  const sphere=new SphereGeometry(1,12,8), stud=new SphereGeometry(1,8,6)
  function append(g:BufferGeometry,tint:number,at?:Point,size?:Point) {
    c.set(tint)
    const base=pos.length/3
    for(let i=0;i<g.attributes.position.count;i++) {
      p.fromBufferAttribute(g.attributes.position,i)
      if(at&&size)p.set(at[0]+p.x*size[0],at[1]+p.y*size[1],at[2]+p.z*size[2])
      vertex()
    }
    if(g.index) for(const i of g.index.array) indices.push(base+i)
    if(!at)g.dispose()
  }
  function oval(tint:number,at:Point,size:Point) {
    append(size[0]<=.011?stud:sphere,tint,at,size)
  }
  function thread(points:Point[]) {
    const path=new CatmullRomCurve3(points.map(v=>new Vector3(...v)))
    path.arcLengthDivisions=Math.min(200,Math.max(24,(points.length-1)*16))
    return path
  }
  function cord(tint:number,radius:number,...points:Point[]) {
    append(new TubeGeometry(thread(points),points.length*2,radius,6,false),tint)
  }
  // A flat stitched strip with bevelled edges between two pattern lines.
  function binding(tint:number,edgeA:Point[],edgeB:Point[],thickness:number,rows=edgeA.length*3,stitchSide=0) {
    const start=pos.length/3
    const left=new CatmullRomCurve3(edgeA.map(q=>new Vector3(...q)))
    const right=new CatmullRomCurve3(edgeB.map(q=>new Vector3(...q)))
    const normal=new Vector3(), across=new Vector3()
    const seam:Point[]=[]
    const profile=[[.04,-1],[.96,-1],[1,-.55],[1,.55],[.96,1],[.04,1],[0,.55],[0,-.55]]
    c.set(tint)
    for(let i=0;i<=rows;i++){
      const f=i/rows,a=left.getPoint(f),b=right.getPoint(f)
      across.subVectors(b,a)
      normal.crossVectors(left.getTangent(f),across).normalize()
      if(stitchSide && i%3===0){
        p.lerpVectors(a,b,.83).addScaledVector(normal,stitchSide*(thickness+.0006))
        seam.push([p.x,p.y,p.z])
      }
      for(const [u,v] of profile){
        p.lerpVectors(a,b,u).addScaledVector(normal,v*thickness)
        vertex(abs(v)<1?.5:.93)
      }
    }
    panels(start,profile.length,rows+1)
    if(stitchSide)stitch(0xd69c60,...seam)
  }
  function stitch(tint:number,...points:Point[]) {
    const path=thread(points)
    const count=Math.ceil(path.getLength()/.014)
    const tangent=new Vector3(), axis=new Vector3(), other=new Vector3()
    c.set(tint)
    for (let j=0;j<count;j++) {
      const a=path.getPointAt((j+.09)/count), b=path.getPointAt((j+.73)/count)
      const at=a.clone().lerp(b,.5), n=pos.length/3
      tangent.subVectors(b,a).normalize()
      axis.set(0,0,1)
      if(abs(tangent.z)>.85)axis.set(1,0,0)
      axis.cross(tangent).normalize()
      other.crossVectors(tangent,axis)
      p.copy(a); vertex()
      p.copy(b); vertex()
      for(let i=0;i<4;i++){
        p.copy(at).addScaledVector(i%2 ? other : axis,i<2 ? .00155 : -.00155)
        vertex()
        const x=n+2+i,y=n+2+(i+1)%4
        indices.push(n,y,x,n+1,x,y)
      }
    }
  }
  function sew(parent:Group,material:MeshStandardMaterial,settle?:(point:Vector3)=>void) {
    // Fit the assembled pieces together before calculating normals.
    if(settle)for(let i=0;i<pos.length;i+=3){
      p.fromArray(pos,i)
      settle(p)
      p.toArray(pos,i)
    }
    const g=new BufferGeometry()
    g.setAttribute('position',new Float32BufferAttribute(pos,3))
    g.setAttribute('color',new Float32BufferAttribute(color,3))
    g.setIndex(indices)
    g.computeVertexNormals()
    const mesh=new Mesh(g,material)
    mesh.castShadow=mesh.receiveShadow=true
    mesh.name=parent.name+' • cut'
    parent.add(mesh)
    pos.length=color.length=indices.length=0
  }
  return {cut,patch,oval,cord,stitch,sew,binding}
}

function joint(parent: Group,name:string,x=0,y=0,z=0) {
  const pivot=new Group()
  pivot.position.set(x,y,z)
  pivot.name=name
  parent.add(pivot)
  return pivot
}

export function createFigure() {
  const root=new Group()
  root.name='The keeper'
  const pelvis=joint(root,'Hips',0,.87), torso=joint(pelvis,'Reefer')
  const coat=joint(pelvis,'Coattails'), head=joint(torso,'Storm hood',0,.63)
  const bag=joint(torso,'Dispatch bag',-.16,.125,.14)
  const material=new MeshStandardMaterial({vertexColors:true,roughness:.52,metalness:.03})
  const flame=new Vector3(), chest=new Vector3(), palm=new Vector3()
  // Marbling and flaked wax stay attached to the panels as the rig moves.
  // Fade out fine grain at distance to avoid crawling highlights.
  material.onBeforeCompile=shader=>{
    // The lantern is the scene's point light. Project soft shadows from
    // the keeper's chest and carrying hand without six cubemap renders.
    shader.uniforms.oilFlame={value:flame}
    shader.uniforms.oilChest={value:chest}
    shader.uniforms.oilPalm={value:palm}
    shader.vertexShader=`
      varying vec3 cutPosition;
      varying float lampVisibility, dryRelief;
      uniform vec3 oilFlame, oilChest, oilPalm;
      float shadeAlong(vec3 ray, vec3 centre, float radius, float invLenSq) {
        vec3 toCentre=centre-oilFlame;
        vec3 miss=toCentre-ray*clamp(dot(toCentre,ray)*invLenSq,0.,.85);
        return smoothstep(.32,1.6,dot(miss,miss)/(radius*radius));
      }
    `+shader.vertexShader
      .replace('#include <skinbase_vertex>',oilskinJoints)
      .replace('#include <begin_vertex>','#include <begin_vertex>\ncutPosition = position;')
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        vec3 toCloth=(modelMatrix*vec4(transformed,1.)).xyz-oilFlame;
        float rangeSq=dot(toCloth,toCloth);
        float invRange=1./max(.001,rangeSq);
        dryRelief=smoothstep(.095,.35,rangeSq);
        float body=shadeAlong(toCloth,oilChest,.168,invRange);
        float hand=shadeAlong(toCloth,oilPalm,.073,invRange);
        // The bail axis follows the swinging lamp. Seen from the flame,
        // the 68 mm cap sits 78 mm up, the 61 mm burner rim 47 mm down.
        // Feather both cutoffs in squared cosine for the width of the wick.
        vec3 shaft=oilPalm-oilFlame;
        float height=dot(toCloth,shaft);
        float angleSq=height*height*invRange/max(.001,dot(shaft,shaft));
        float edge=height>0. ? .57 : .37;
        float shield=smoothstep(edge-.28,edge+.28,angleSq);
        // A warm return from the spun brass still reaches the curled hand.
        lampVisibility=(.23+.77*min(body,hand))*(1.13-.72*shield);
      `)
    shader.fragmentShader=`
      varying vec3 cutPosition;
      varying float lampVisibility, dryRelief;
      float patina(float i){
        i=fract(i*.1031);
        i*=i+33.33;
        return fract(i*(i+i));
      }
      float wear(vec3 p){
        float k=dot(floor(p),vec3(1.,71.,113.));
        vec3 f=smoothstep(0.,1.,fract(p));
        return mix(mix(mix(patina(k),patina(k+1.),f.x),
          mix(patina(k+71.),patina(k+72.),f.x),f.y),
          mix(mix(patina(k+113.),patina(k+114.),f.x),
          mix(patina(k+184.),patina(k+185.),f.x),f.y),f.z);
      }
    `+shader.fragmentShader
      .replace('#include <lights_fragment_begin>',ShaderChunk.lights_fragment_begin.replace(
        'getPointLightInfo( pointLight, geometryPosition, directLight );',
        `$&
        // A finite lantern burns behind the glass and two iron guards.
        // Soften the point approximation close to the waxed skirts.
        directLight.color*=lampVisibility/(1.+.031*max(directLight.color.r,0.)*oilskin);`))
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=cutPosition;
        // Vertex colours identify the yellow panels on this single skinned
        // draw. Compare dye ratios so the shaded tucks keep their finish.
        vec2 dye=diffuseColor.gb/max(.04,diffuseColor.r);
        float oilskin=smoothstep(.065,.16,diffuseColor.r)*smoothstep(.23,.36,dye.x)
          *(1.-smoothstep(.033,.093,dye.y));
        float leather=smoothstep(.04,.079,diffuseColor.r)*(1.-smoothstep(.21,.34,diffuseColor.r))
          *smoothstep(.054,.096,dye.y)*(1.-smoothstep(.21,.38,dye.y));
        float skin=smoothstep(.225,.41,diffuseColor.r)*smoothstep(.096,.153,dye.y)
          *(1.-smoothstep(.251,.34,dye.y));
        float footprint=length(fwidth(p));
        float fine=1.-smoothstep(.003,.013,footprint);
        float middle=1.-smoothstep(.012,.039,footprint);
        // Irregular streaks of wax run with gravity. Skew the finer
        // marks across them, keeping the open panels fairly quiet.
        float wax=wear(p*22.+p.zxy*7.)-.5;
        float drag=wear(p*vec3(39.,16.,44.)+wax*.44)-.5;
        float bias=wear(p*vec3(28.,76.,24.)-abs(p.x)*vec3(2.,37.,6.)+.56*drag+.42*wax)-.5;
        float fibre=wear(p*vec3(202.,266.,181.)+p.zxy*72.+.56*bias)-.5;
        float grain=fibre*fine;
        float mark=drag*middle;
        float crease=bias*middle;
        // Rain pools in the scallops. The cuff, turned collar and
        // outer crests bleach where the wax has rubbed thin.
        float splash=1.-smoothstep(.462,.677,p.y+.089*drag+.062*wax);
        float cuff=(1.-smoothstep(.02,.091,abs(p.y-.843)))*smoothstep(.112,.189,abs(p.x));
        float rim=1.-smoothstep(.008,.045,abs(p.y-1.427));
        float crown=smoothstep(.52,.94,diffuseColor.r);
        float back=smoothstep(.04,.105,p.z);
        float panels=1.-smoothstep(1.245,1.265,p.y)+smoothstep(1.457,1.488,p.y);
        float centre=p.x+.032*(1.-smoothstep(.462,.99,p.y));
        float seam=abs(centre+.0011*grain);
        float valley=(1.-smoothstep(0.,.015+footprint*.45,seam))*back*panels;
        float scuff=(1.-smoothstep(.001,.005+footprint*.5,abs(seam-.009)))*back*panels;
        float rub=smoothstep(.25,.52,.59*crease+.45*mark+.79*grain+.28*wax)
          *(.14+.57*splash+.38*cuff+.26*rim+.2*crown);
        vec3 pigment=diffuseColor.rgb*vec3(.927,.915,.89);
        pigment*=1.+.139*wax+.127*mark+.21*crease+.178*grain-.21*valley-.198*splash;
        pigment+=vec3(.097,.066,.032)*(.47*scuff+rub);
        diffuseColor.rgb*=1.+(.16*wax+.13*grain)*(1.-.62*skin)+leather*.2*mark;
        diffuseColor.rgb+=vec3(.039,.019,.009)*smoothstep(.31,.53,mark+.52*grain)*leather;
        diffuseColor.rgb=mix(diffuseColor.rgb,pigment,oilskin);
      `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        // The worn grain scatters the grazing highlight on the rolled flap.
        roughnessFactor+=mix(.093*wax+.103*grain+.09*leather+.079*skin,
          .132*wax+.094*mark+.076*crease+.06*grain+.088*(1.-crown)+.084*rub-.065*splash+.036*valley,oilskin);
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 dX=dFdx(vViewPosition), dY=dFdy(vViewPosition);
        // Apply pixel filtering after differentiation. Nested derivatives
        // of fwidth-dependent heights are undefined on mobile GPUs.
        float ditch=(1.-smoothstep(0.,.018,abs(centre)))*back*panels;
        // A finite flame cannot resolve each tiny crease. Soften the
        // relief nearest the lamp while retaining the dyed grain.
        vec3 relief=mix(vec3(.00056*wax,.00046*drag,.00013*fibre)*leather,
          vec3(.00118*wax-.00114*ditch,.00114*drag,.00131*bias+.000145*fibre),oilskin);
        vec3 weights=vec3(1.,middle,fine);
        weights.z*=mix(1.,dryRelief,oilskin);
        vec3 tangentX=cross(dY,normal), tangentY=cross(normal,dX);
        float determinantSign=dot(dX,tangentX);
        vec3 emboss=dot(dFdx(relief),weights)*tangentX+dot(dFdy(relief),weights)*tangentY;
        normal=normalize(normal+sign(determinantSign)*emboss/max(abs(determinantSign),.000002));
      `)
  }
  const {cut,patch,cord,stitch,oval,sew,binding}=tailor()

  // A pressed fold has a tight shaded hollow and a broader rolled lip.
  // Distances below are signed across the fold, in units of its width.
  const press=(d:number)=>Math.exp(-d*d)
  const tuck=(d:number)=>press(.76*(d-1.26))-1.28*press(d)
  const strapShade=(x:number,y:number)=>press((x-.731*y+.267)/.048)

  // The vertical pleats fan outward below the belt, with a heavier
  // scalloped hem and a vent which opens at the back.
  const tails:Shape=(p,a)=>{
    const fall=Math.max(0,(.073-p.y)/.472)
    const angle=Math.atan2(sin(a),cos(a))
    const b=a+.11*sin(2*a+.3+fall)-.13*fall
    const vent=press((angle-.058*fall)/.137)
    // Two pleats leave the back belt loops at different angles. The
    // weight of the satchel pins the shorter fold against the left hip.
    const drape=tuck((angle-.48-.37*fall)/.126)+.71*tuck((-.41-angle-.48*fall)/.152)
      +.8*tuck((angle-1.18+.079*sin(fall*4))/.119)
    const flare=.82*sin(5*b-.6)+.56*sin(8*b+1.6)+.32*cos(12*b-.25)+.29*cos(16*b+.77)
    const pinch=press((p.y-.014)/.132)*(sin(15*b+1.15)-.56*cos(19*b))
    const r=Math.min(1,fall*10)*(.015*drape+.014*flare+.008*pinch-.032*vent*fall)
    p.x+=r*sin(a)-.032*fall
    p.z+=r*cos(a)+.063*fall*fall
    p.y+=(.012*sin(5*b)+.024*sin(b)+.053*vent+.005*drape)*fall
    // Ease the front over the raised knees. The right pleat needs
    // extra width because the satchel draws the hem to the left.
    // Stop below the pocket and past the ends of the skin blends.
    if(fall>.78 && p.z<0){
      const drop=Math.min(1,(fall-.78)*8)
      const right=drop*press((a-2.37)/.43),left=drop*press((a-3.75)/.38)
      const side=drop*press((a-2.11)/.29)
      p.x+=(.052*right+.026*side)*Math.min(1,Math.max(0,(p.x-.105)/.035))
        -.032*left*Math.min(1,Math.max(0,(-p.x-.105)/.035))
      p.z-=(.042*right+.044*left)*Math.min(1,Math.max(0,(-p.z-.096)/.03))
    }
    return Math.max(.19,.805+.175*drape+.115*flare+.137*pinch-.37*vent-.07*press((fall-.037)/.06))
  }
  const skirt=cut(gold,[[-.399,.292,.217,0,.28],[-.396,.298,.224,0,.61],
    [-.389,.298,.224],[-.376,.295,.22],[-.359,.291,.221],
    [-.295,.275,.215],[-.203,.248,.185],[-.107,.228,.172],
    [-.038,.201,.157],[.023,.19,.145],[.059,.18,.131,0,.7],
    [.074,.164,.116,0,.51],[.11,.153,.109]],56,tails,1,[10,6,4,0])
  patch(0xe8a12e,skirt,[1.1,1.7,2.3,2.55],0,2*PI,[.0002,.001,.001,.0002],[.45,1,.93,.53],56)
  for(const s of [-1,1]){
    const a=s*2.01
    // Bellows pocket below the belt, with a weather flap and popper.
    patch(0xe59a12,skirt,[5.5,5.68,6,7,8,8.5],a-.41,a+.41,
      [.004,.018,.021,.018,.011,.003],[.4,.8,.94,.97,.75,.56],8,true)
    patch(0xffb620,skirt,[7.28,7.36,7.5,8,8.55],a-.44,a+.44,
      [.018,.029,.03,.023,.009],[.35,.72,1,.99,.68],8,true)
    oval(0x86542b,skirt(7.69,a,.033),[.009,.011,.011])
    stitch(0xffcf64,...[-.36,-.18,0,.18,.36].map(d=>skirt(7.5,a+d,.034)))
    for(const d of [-.41,.41])cord(0xb26a20,.002,
      ...[5.5,5.68,6,7,7.33].map((i,j)=>skirt(i,a+d,[.004,.018,.021,.018,.016][j])))
    cord(0xbc7620,.0026,...[1,3,4,5,6,7,8,9,10].map(i=>skirt(i,s*1.42,.001)))
  }
  cord(0xc1822e,.0029,...[1,3,4,5,6,7,8,9,10].map(i=>skirt(i,0,.003)))
  stitch(0xffce63,...[1,3,4,5,6,7,8,9,10].map(i=>skirt(i,.036,.003)))
  sew(coat,material,p=>{
    // Let the pockets and their piping ride over both knees together.
    // The centre hangs clear as the two knees pass on a climb.
    if(p.z>=0 || p.y>=-.14)return
    const right=press((p.x-.2)/.085)*press((p.y+.281)/.075)
    const left=press((p.x+.17)/.085)*press((p.y+.295)/.075)
    const centre=press((p.x-.012)/.079)*Math.min(1,Math.max(0,(-p.y-.22)/.11))
    p.x+=.016*right*Math.min(1,Math.max(0,(p.x-.105)/.035))
    p.z-=(.012*right+.017*left+.021*centre)*Math.min(1,Math.max(0,(-p.z-.096)/.03))
  })
  const gathers:Shape=(p,a)=>{
    const waist=press((p.y-.133)/.102)
    const side=sin(a)**8
    const strap=strapShade(p.x,p.y)*(1-side)
    const pleat=sin(10*a+.6-5.8*p.y)+.49*cos(14*a+6*p.y)
    // The belt gathers the waist vertically. The satchel pulls a
    // diagonal fan of folds from the right blade across the back.
    const diagonal=tuck((p.x-.45*p.y+.112)/.031)
      +.84*tuck((p.x-.9*p.y+.327)/.036)
    const pull=diagonal*press((p.y-.272)/.143)*(1-side)
    const slack=tuck((p.y-.162-.047*sin(2*a+.35))/.034)
    // The overlapping fronts draw together under the snaps and ease
    // out between them. The pull fades across the bias of the cloth.
    const fastening=cos(a)<0 ? press((p.x-.012)/.037)*cos(93*(p.y-.17)+13*p.x) : 0
    const dr=Math.min(1,Math.max(0,(p.y-.098)*22))*(.0079*waist*pleat+.008*pull+.0049*slack-.007*strap-.003*fastening)
    p.x+=sin(a)*dr
    p.z+=cos(a)*dr
    p.y+=.009*cos(a*4+p.y*7.5)
    return Math.max(.21,.89+.12*waist*pleat+.137*pull+.081*slack-.27*side-.31*strap-.105*fastening)
  }
  const back=cut(gold,[[.061,.17,.124,0,.48],[.1,.177,.133,0,.69],[.127,.181,.133],
    [.144,.188,.14],[.17,.177,.137],[.204,.183,.132],[.241,.186,.131],
    [.286,.194,.135],[.333,.201,.14],[.377,.202,.137,0,.7],
    [.42,.183,.114,0,.38],[.468,.157,.095,0,.27]],48,gathers)
  // Floating storm yoke, cut on the bias and bound around the drip edge.
  const yoke=cut(0xf2a21a,[[.378,.211,.144,0,.41],[.387,.217,.151,0,.64],
    [.391,.218,.152],[.406,.222,.15],[.467,.221,.135],[.508,.206,.122],
    [.54,.154,.101,0,.79],[.554,.12,.092,0,.51]],36,(p,a)=>{
      // Shallow bias folds where the yoke bridges the shoulder blades.
      const v=(p.y-.378)/.176
      const strap=strapShade(p.x,p.y)
      const bias=sin(5*a-2*v+.3)+.47*sin(9*a+3*v)+.47*tuck((p.x+.54*p.y-.182)/.037)
      const turn=.0053*(1-v)*(bias+.45)-.006*strap
      p.x+=turn*sin(a)
      p.z+=turn*cos(a)
      p.y+=(.026*abs(sin(a))+.006*sin(5*a)-.003*bias)*(1-v)
      return .974+.105*bias-.22*v*v-.248*strap
    })
  const belt=cut(hide,[[.063,.185,.137,0,.46],[.067,.188,.144],[.094,.188,.144],[.101,.181,.14]],32)
  oval(0xb78b4b,[0,.086,-.14],[.036,.019,.008])
  for(const s of [-1,1]) {
    const a=s<0?PI:0
    cord(piping,.003,...[1,2,3,4,5,6,7,8,9.25].map(y=>back(y,a,.002)))
    for(const q of [.85,2.14])patch(0x9b5420,belt,[.1,.6,1,2,2.5,2.95],s*q-.061,s*q+.061,
      [.001,.007,.007,.007,.007,.001],[.6,.98,1,.92,.91,.61],3)
    // Turn the leather onto its edge around the left hip. Each row
    // gives the strap centre and the half-width vector in millimetres.
    const route:[Point,Point][]=s>0 ? [
      [[-203,97,132],[21,-9,0]], [[-209,119,150],[19,-14,4]],
      [[-176,147,134],[18,-15,2]], [[-141,183,124],[18,-15,7]],
    ] : [
      [[-267,97,129],[13,-14,5]], [[-206,116,34],[4,-22,-3]],
      [[-171,149,-74],[9,-20,-8]], [[-135,183,-104],[16,-16,-10]],
    ]
    route.push(
      [[-70,268,136*s],[20,-14,6*s]], [[11,376,157*s],[21,-14,-s]],
      [[81,477,133*s],[21,-13,-5*s]], [[128,539,80*s],[23,-7,-7*s]],
      [[136,558,0],[24,0,0]],
    )
    const side=(d:number)=>route.map(([[x,y,z],[u,v,w]]):Point=>
      [.001*(x+d*u),.001*(y+d*v),.001*(z+d*w)])
    binding(hide,side(-1),side(1),.006,24,-s)
    if(s>0){
      // Rolled brass slider. It wraps across the shoulder strap.
      cord(0xaf7b42,.003,[-.19,.169,.132],[-.178,.183,.138],[-.158,.165,.144],
        [-.141,.146,.139],[-.154,.132,.131],[-.173,.151,.121],[-.19,.169,.132])
    }
  }
  // Bed the shanks in the gathered chest. The last snap sits on the
  // storm flap itself, clear of the strap as it climbs to the shoulder.
  for(const row of [4,6,7.5,8.84])
    oval(0xc18c5c,back(row,PI-.064,-.0008),[.008,.008,.006])
  oval(0xc18c5c,yoke(3.66,PI-.054,-.0008),[.008,.008,.006])
  cut(0x422b25,[[.486,.109,.082],[.58,.1,.107],[.638,.089,.076]],10)
  sew(torso,material)

  // Turned collar and rain hood. Keep a deep shadow under the overhang.
  const hood:Shape=(p,a)=>{
    const gather=press((p.y-.013)/.121)
    // The gussets hang from the crown. Excess cloth buckles against
    // the high collar in a sweeping fold, lower over the nape.
    const nape=Math.max(0,cos(a-.27))
    const stack=tuck((p.y-.042+.053*nape+.018*sin(3*a))/.036)
    const fold=gather*(.62*cos(5*a-5*p.y)+.58*sin(8*a+12*p.y)+.89*stack)
    const turn=.012*fold
    p.z+=turn*cos(a)+.016*nape*gather
    p.y+=(.012*sin(3*a-4*p.y)-.006*nape)*gather
    p.x+=turn*sin(a)
    return .893+fold*.196-.129*press((p.y+.063)/.028)
  }
  // The turned collar stands against the jaw and folds under itself
  // at the nape. Let the roll slump toward one shoulder, taking its
  // binding with it. Keep the inside return tucked into the hood.
  const collar=cut(0xd68a0a,[[-.133,.123,.101,.027,.29],[-.114,.155,.131,.032,.47],
    [-.093,.171,.142,.033,.76],[-.078,.17,.142,.032],[-.059,.154,.135,.025],
    [-.033,.12,.107,.015,.63]],40,(p,a,v)=>{
      const roll=sin(PI*v)
      const sag=.012*sin(a+.41)+.006*sin(3*a-.48)
      const fold=tuck((v-.34+.16*sin(2*a-.7)+.09*cos(3*a))/.24)
      const pleat=sin(5*a-1.8*v)+.55*sin(8*a+1.4*v)
      const turn=roll*(.008*fold+.006*pleat)
      p.x+=turn*sin(a)
      p.z+=turn*cos(a)
      p.y+=roll*(sag-.015*cos(a)+.003*pleat)
      return .92+roll*(.18*fold+.106*pleat)
    })
  patch(0xd59231,collar,[1.89,2.3,2.65],0,2*PI,[.001,.003,.002],[.38,1,.59],40)
  const shell=cut(gold,[[-.096,.106,.126,.018,.45],[-.079,.137,.137,.017,.72],
    [-.044,.15,.14,.018],[-.004,.147,.139,.012],[.022,.134,.135,.013],
    [.067,.136,.137,.01],[.118,.132,.143,-.005],[.163,.123,.153,-.021],
    [.192,.106,.127,-.012],[.217,.084,.092,.002],[.237,.054,.056,.008],
    [.245,.028,.031,.006],[.248,.003,.003,.006]],40,hood)
  // Three panels meet at a common point above the crown.
  const crown:Point=[0,.249,.006]
  const seam:Point[]=[1,2,3,4,5,6,7,8,9,10].map(i=>shell(i,0))
  seam.push(crown)
  cord(0xc87d16,.0026,...seam)
  stitch(0xffcc53,...seam.map(([x,y,z]):Point=>[x+.005,y,z]))
  for(const s of [-1,1]){
    const gusset=[1,2,3,4,5,6,7,8,10].map(i=>shell(i,s*(.95+i*.074)))
    gusset.push(crown)
    cord(0xad6a18,.003,...gusset)
    cord(0xffca51,.0016,...gusset.map(([x,y,z]):Point=>[x+.002*s,y,z+.005]))
    cord(0x402622,.003,[s*.083,-.042,-.138],[s*.091,-.101,-.155],[s*.084,-.151,-.16])
    oval(0xba8848,[s*.085,-.046,-.143],[.009,.01,.009])
  }
  // Fold one continuous strip around the face. Carry the tangent
  // across the forehead so the piping rounds over the watch cap.
  const brim=(s:number):Point[]=>[[s*.043,-.062,-.148],[s*.116,.004,-.128],
    [s*.112,.114,-.133],[s*.075,.159,-.169]]
  // The straight facing spans two deep folds beside each cheek.
  // Leave extra cloth inside the shell where the gusset turns inward.
  const facing=(s:number)=>[shell(1.5,s*2.765,-.012),shell(3.2,s*2.09,-.019),
    shell(6,s*2.15,-.014),shell(7.25,s*2.51,-.003)]
  const trim:Point[]=[...brim(-1),[0,.172,-.193],...brim(1).reverse()]
  binding(0xd88c11,trim,[...facing(-1),shell(7.4,PI,-.002),...facing(1).reverse()],.0045,30)
  cord(piping,.007,...trim)
  sew(head,material)
  const eyes=face(head,material)

  // Oiled cowhide. The convex gussets, overlapping flap and folded
  // tongues are cut separately so the seams still catch a grazing light.
  const casework:Shape=(p,a,v)=>{
    const fold=.0032*sin(14*v+.9*sin(a*4))*sin(a)**4
    p.x+=sin(a)*fold
    p.y+=.0024*cos(a*3+3*v)
    return .91+.067*cos(5*a-2*v)+.055*sin(27*v+a*2)
  }
  cut(0x70412c,[[-.294,.085,.042,0,.42],[-.282,.122,.059,0,.77],[-.263,.131,.065],
    [-.247,.134,.069],[-.221,.135,.071],[-.183,.13,.069],[-.154,.131,.067,0,.72],
    [-.142,.129,.064,0,.52],[-.059,.121,.053],[-.023,.113,.047],
    [-.006,.103,.029]],24,casework,.44)
  // Roll the flap over the opening. A narrow crown lets the reflection
  // travel around the bend as the satchel swings.
  cut(0x86462b,[[-.151,.118,.058,.013,.42],[-.146,.131,.067,.01,.72],
    [-.139,.135,.069,.009],[-.119,.136,.067,.009],[-.045,.132,.061,.008],
    [-.021,.128,.056,.005],[-.003,.116,.039,.003],[.008,.087,.007,.001,.81]],
    24,casework,.42)
  for(const s of [-1,1]){
    const x=s*.076
    // Tapered saddle tabs, lip keepers and rolled brass tongues.
    const tab=(d:number):Point[]=>[[x+d*.23,-.234,.075],[x+d,-.226,.078],
      [x+d,-.19,.077],[x+d,-.168,.079],[x+d,-.145,.085],
      [x+d,-.119,.08],[x+d,-.046,.071],[x+d*.62,-.037,.068]]
    binding(0x48251a,tab(-.013),tab(.013),.0036,14)
    const buckle:Point[]=[[x-.02,-.154,.088],[x+.02,-.154,.088],
      [x+.02,-.177,.088],[x+.016,-.182,.088],[x-.016,-.182,.088],
      [x-.02,-.177,.088],[x-.02,-.154,.088]]
    cord(0xc08a48,.0035,...buckle)
    cord(0xe5b362,.0028,[x,-.152,.091],[x,-.167,.089],[x,-.183,.093])
    oval(0xc49455,[x,-.055,.076],[.006,.006,.004])
    binding(0x542d21,[[x-.018,-.206,.071],[x-.012,-.206,.085],[x+.012,-.206,.085],[x+.018,-.206,.071]],
      [[x-.018,-.196,.071],[x-.012,-.196,.085],[x+.012,-.196,.085],[x+.018,-.196,.071]],.0027,6)
    stitch(0xd49358,[s*.125,-.104,.064],[s*.107,-.134,.075],[0,-.136,.079])
    stitch(0xb07546,[s*.118,-.157,.052],[s*.116,-.245,.06],[s*.092,-.267,.062],[0,-.271,.067])
    // Side gusset, shoulder-strap keeper and brass rivet.
    cord(edge,.006,[s*.117,-.053,-.044],[s*.127,-.188,-.042],[s*.124,-.258,-.032],
      [s*.121,-.274,.009],[s*.126,-.256,.039],[s*.129,-.145,.048])
    cord(0x4d2a1a,.016,[s*.135,-.117,0],[s*.136,-.043,-.006],[s*.094,-.01,-.014])
    oval(0xd79850,[s*.152,-.105,0],[.005,.009,.009])
    cord(0x462518,.005,[s*.133,-.107,-.025],[s*.127,-.136,-.002],
      [s*.126,-.151,.039],[s*.099,-.147,.068],[0,-.147,.076])
  }
  sew(bag,material)
  const legs=[-1,1].map(s=>{
    const upper=joint(pelvis,'Thigh',s*.107), lower=joint(upper,'Shin',0,-.4)
    const end=joint(lower,'Ankle',0,-.39)
    // Taper the hidden trouser front so the knee can rise under the pocket.
    cut(0x383045,[[-.332,.058,.064],[-.298,.076,.079],[-.225,.075,.060,.02],
      [-.146,.065,.044,.025],[-.105,.04,.031,.024]],16)
    sew(upper,material)
    // Folded trouser cuffs tuck inside the boot, and overlap the thigh
    // above the knee, clear of the visible bend.
    cut(0x403a47,[[-.163,.069,.077],[-.133,.074,.082,0,.54],[-.113,.084,.089],
      [-.1,.086,.088],[-.087,.079,.082,0,.73],[-.067,.083,.084],
      [-.04,.08,.083],[-.008,.079,.082],[.027,.082,.087],[.066,.079,.086],
      [.097,.075,.082],[.122,.072,.077,0,.56]],20,(p,a,v)=>{
      const f=sin(5*a+s+14*v)+.71*cos(7*a-4*v), d=.003*f
      p.x+=d*sin(a);p.z+=d*cos(a)
      p.y+=.007*sin(3*a+s+v*4)
      return .8-.21*v+.085*f
    })
    sew(lower,material)
    // The welt, leather and shaft use one continuous ankle. The hidden
    // crease is skinned to both foot and shin, keeping the heel planted.
    // Separate bearing surfaces leave daylight under the arch. Roll up
    // the front edge and burnish the outer heel where it strikes stone.
    const tread:Shape=(p,a,v)=>{
      const turn=Math.max(0,-p.z-.16),outer=Math.max(0,s*sin(a))
      p.y+=.14*turn+.0017*outer*Math.max(0,cos(a))*(1-v)
      return .84+.17*outer+.11*cos(4*a+s)-.24*v
    }
    cut(0x433c3a,[[-.08,.058,.046,.032,.53],[-.075,.064,.05,.032],
      [-.062,.064,.05,.032,.69]],12,tread,.68)
    cut(0x41393a,[[-.08,.068,.066,-.127,.54],[-.075,.073,.07,-.127],
      [-.062,.073,.07,-.127,.7]],16,tread,.72)
    cut(0x463c3a,[[-.066,.074,.139,-.057,.32],[-.063,.079,.142,-.057,.68],
      [-.056,.079,.142,-.057],[-.049,.076,.139,-.057,.52]],20,(p,a,v)=>{
      const arch=Math.exp(-920*(p.z+.037)**2),turn=Math.max(0,-p.z-.16)
      p.y+=.003*arch*(1-v)+.14*turn
      p.x*=1-.082*arch*(1-v)
      return .9+.14*sin(4*a+s)-.31*arch*(1-v)
    },.63)
    const shaft=cut(boot,[[-.051,.076,.138,-.057,.57],[-.044,.076,.138,-.057],
      [-.018,.073,.133,-.054],[.001,.069,.119,-.045],[.017,.067,.098,-.025],
      [.029,.066,.082,-.007],[.041,.064,.073,-.002,.83],[.056,.07,.079],
      [.067,.068,.075,0,.76],[.084,.071,.081],[.103,.071,.083,.004,.92],
      [.139,.078,.091,.008],[.177,.083,.096,.011],[.205,.087,.097,.006],
      [.23,.086,.094,.003,.76],[.242,.093,.097],[.256,.095,.099],[.265,.094,.098],
      [.264,.083,.088,0,.44]],20,(p,a,v)=>{
      const ankle=press((p.y-.06)/.053)
      const k=sin(125*p.y+.73*sin(a*3+s)+s*1.28*sin(a))
      const seat=press((p.y+.018)/.043)
      const roll=sin(5*a+31*p.y+1.3*s)
      // The instep creases behind the toe cap. The leather pulls
      // in above the outer toes while the tread stays full width.
      const outer=s*sin(a),toe=Math.max(0,-cos(a))
      const vamp=press((p.y-.014+.009*outer)/.024)*toe
      const calf=press((p.y-.164)/.068)
      const crease=sin(131*p.y+1.4*outer+.29*s)*vamp
      // The shaft buckles above the instep. One shallow roll turns up
      // toward the pull tab, the other dies away along the inner calf.
      const band=Math.max(0,1-((p.y-.132)/.068)**2)
      const leather=band>0 ? band*(tuck((p.y-.104-.023*outer+.017*cos(a)+.004*s)/.021)
        +.68*outer*tuck((.171+.018*cos(a+.4*s)-p.y)/.023)) : 0
      const ripple=.0047*k*ankle+.0018*roll*seat+.0036*crease
        +.0031*calf*(cos(3*a+.48*s)-.42*sin(6*a-s))+.0052*leather
      p.x+=sin(a)*ripple-s*.003*vamp
      p.z+=cos(a)*ripple
      p.y+=ankle*(.008*sin(a*2+s+v*3)+.003*cos(a*3-v*17))
        +.13*Math.max(0,-p.z-.16)+.002*vamp*(1-outer)
      // Polished toes and a scuffed outer heel, dulled under the cuff.
      const scuff=seat*Math.max(0,cos(a-.56*s)+.42*roll)
      return 1.09+.23*k*ankle+.16*crease+seat*(.17+.17*roll+.24*toe)
        +.38*scuff-.17*Math.max(0,-outer)+.12*calf*sin(6*a+28*p.y+s)
        +.18*band+.27*leather
    },.84)
    patch(0x896448,shaft,[.24,.8,1.14],0,2*PI,[.002,.004,.002],[.37,.91,.55],20)
    patch(0x59463a,shaft,[14.18,14.87,15.24,15.49],0,2*PI,
      [.001,.003,.003,.002],[.41,.78,1,.52],20)
    const spine=Array.from({length:16},(_,j)=>j+2)
    patch(0x574036,shaft,spine,-.077,.077,
      spine.map(i=>(i===2||i===17) ? .001 : .003),spine.map(i=>.5+.32*sin((i-2)*PI/15)),2)
    cord(0x251d23,.0021,...[-1.6,-1.34,-.94,-.46,0,.46,.94,1.34,1.6]
      .map(a=>shaft(2.85-2.35*(a/1.6)**4,PI+a,.002)))
    // Rubberised loop folded over the top edge with its ends tucked inside.
    const pull=(d:number):Point[]=>[[s*.078,.199,d],[s*.096,.246,d],
      [s*.098,.281,d],[s*.089,.29,d],[s*.074,.273,d],[s*.072,.235,d]]
    binding(0x604537,pull(-.014*s),pull(.014*s),.0038,8)
    sew(end,material)
    return {upper,lower,end}
  })
  const arms=[-1,1].map(s=>{
    const upper=joint(torso,'Shoulder',s*.19,.5), lower=joint(upper,'Elbow',0,-.31)
    const end=joint(lower,'Grip',0,-.29)
    // One raglan sleeve from the wrist to the nape. The cloth bunches in
    // diagonal folds at the elbow and pulls taut over the shoulder blade.
    const sleeve:Shape=(p,a)=>{
      const h=p.y+.31, outer=s*sin(a), bend=.648-.39*cos(a)
      // Stagger the two pinches so their lips lie between the hollows.
      // The cloth draws tight over the outside point of the elbow.
      const kink=tuck((h+.007-.041*outer+.004*cos(a)+.004*s)/.018)
      const brace=tuck((h+.064+.012*outer+.007*cos(a+.3*s))/.021)
      const elbow=(kink+.81*brace)*bend
      const pull=press((h-.176)/.124)*(sin(4*a+13*h)+.56*sin(6*a-16*h))
      // A broad compression fold runs from the point of the elbow up
      // the biceps. Leave the rear seam taut and let the raised lip
      // round into the shoulder before its skin starts to turn.
      let roll=0
      if(h>0 && h<.244 && outer>0 && cos(a)<.49){
        const side=Math.min(1,1.56*(.49-cos(a)))
        const span=outer*side*side*(3-2*side)*sin(PI*h/.244)
        roll=span*tuck((h-.095+.069*cos(a)+.009*s)/.036)
      }
      // The fastening draws the loose waxed sleeve into a diagonal
      // gather. Let the fold soften along the inner arm.
      const cuff=tuck((h+.188+.024*cos(a+.24*s))/.021)
      const draw=press((h+.128)/.085)*(.66+.34*outer)
      const gather=draw*(tuck((h+.117-.027*cos(a)+.014*outer)/.018)-.69)
      const twist=press((h+.089)/.241)*(sin(4*a+16*h+s)+.68*cos(38*h-3*a))
      const ripple=.0035*twist+.0054*pull+.0082*elbow+.006*cuff+.0063*gather+.0095*roll
      p.z+=ripple*cos(a)
      p.x+=ripple*sin(a)
      p.y+=.006*sin(2*a+h*17)+.008*press(h/.114)*outer
      return .913+.083*twist+.097*pull+.151*elbow+.136*cuff+.102*gather+.16*roll-.24*Math.max(0,-outer)
    }
    const cloth=cut(gold,[
      [-.567,.055,.053,0,.27],[-.562,.07,.069,0,.7],[-.544,.072,.071],
      [-.536,.071,.069,0,.69],[-.527,.076,.076],[-.504,.08,.078],[-.485,.077,.078],
      [-.465,.078,.08],[-.444,.079,.082],[-.421,.079,.083],[-.401,.08,.084],
      [-.382,.081,.085,.001],[-.364,.081,.086,.002],[-.35,.081,.087,.004],
      [-.337,.08,.087,.005],[-.324,.08,.087,.007],[-.312,.08,.087,.0075],
      [-.299,.081,.087,.007],[-.286,.082,.087,.005],[-.272,.083,.087,.003],
      [-.258,.083,.085,.001],[-.242,.082,.084],[-.212,.081,.085],[-.164,.085,.089],
      [-.108,.087,.093],[-.066,.088,.095],[-.038,.088,.096,0,1,-s*.005],
      [-.016,.086,.093,0,1,-s*.009],[.007,.084,.088,0,1,-s*.019],
      [.026,.076,.081,0,1,-s*.033],[.041,.067,.072,0,.94,-s*.052],
      [.052,.049,.057,0,.78,-s*.069],[.058,.032,.035,0,.62,-s*.083],
    ],24,sleeve)
    // The seam continues up the rear of the sleeve beneath the storm yoke.
    cord(0xca8624,.0022,...[4,6,8,9,11,13,15,17,19,21,22,23,24,25,26,27,28,29,30]
      .map(i=>cloth(i,s*(.84-.037*Math.max(0,i-18)),.0017)))
    patch(0xe39619,cloth,[1.6,1.94,2.5,3.5,4,4.2],0,2*PI,
      [.002,.004,.006,.008,.005,.002],[.49,.96,.88,1,.82,.5],24)
    oval(0x88512d,cloth(3.1,s*1.7,.01),[.005,.01,.01])
    // Turn the wool back at the wrist. Rib tops catch the light
    // while the return disappears into the shade of the oilskin.
    cut(0x604444,[[-.589,.035,.036,0,.42],[-.59,.042,.043,0,.96],
      [-.586,.045,.046],[-.578,.045,.047,0,.84],[-.537,.053,.057,0,.36]],24,(p,a,v)=>{
      const rib=cos(12*a)
      p.x+=.0009*rib*sin(a)
      p.z+=.0009*rib*cos(a)
      p.y+=.0019*sin(2*a+s+v)
      return .92+.26*rib+.065*sin(4*a+s)
    })
    sew(upper,material)
    return {upper,lower,end}
  })
  const grip=fitHands(arms,material)
  function spill(lantern:Vector3) {
    flame.copy(lantern)
    chest.set(0,.344,0).applyMatrix4(torso.matrixWorld)
    palm.setFromMatrixPosition(arms[1].end.matrixWorld)
  }
  return {root,pelvis,torso,head,eyes,legs,arms,bag,coat,grip,spill}
}
