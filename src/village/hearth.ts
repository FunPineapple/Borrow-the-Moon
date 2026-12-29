import {
  BufferGeometry, Float32BufferAttribute, Int8BufferAttribute, Mesh, ShaderMaterial,
  Uint8BufferAttribute, Vector3, Vector4, type InstancedMesh, type PointLight,
} from 'three'
import { lampGLSL } from './hallLamp'

type Ring = [y:number, width:number, depth:number, z?:number, shade?:number, x?:number, dye?:number]
type Cut = (point:Vector3, angle:number, row:number)=>number
const { PI,sin,cos,abs,exp }=Math

/** Cut each pattern in its joint's coordinates. The same matrices that
 * move the shadow on the flags also fit the shoes, skirt and sleeves. */
function tailor(low:boolean) {
  const pos:number[]=[], tint:number[]=[], index:number[]=[]
  const p=new Vector3()
  function add(part:number,c:number,shade:number){
    pos.push(p.x,p.y,p.z)
    tint.push(Math.min(255,(c>>16)*shade),Math.min(255,((c>>8)&255)*shade),
      Math.min(255,(c&255)*shade),part)
  }
  function loft(part:number,c:number,rows:Ring[],n:number,cut?:Cut,caps=0,focus=0){
    const start=pos.length/3
    for(let i=0;i<rows.length;i++){
      const [y,w,d,z=0,value=1,x=0,dye=c]=rows[i]
      for(let j=0;j<n;j++){
        const t=2*PI*j/n,a=t-focus*sin(t)
        p.set(x+w*sin(a),y,z+d*cos(a))
        add(part,dye,value*(cut ? cut(p,a,i) : 1))
        if(i){
          const u=start+(i-1)*n+j,v=start+(i-1)*n+(j+1)%n
          index.push(u,v,u+n,v,v+n,u+n)
        }
      }
    }
    for(let i=0;i<2;i++){
      if(!(caps&(1<<i)))continue
      const row=i*(rows.length-1),base=start+row*n,m=pos.length/3
      const [y,,,z=0,value=1,x=0,dye=c]=rows[row]
      p.set(x,y,z)
      add(part,dye,value)
      for(let j=0;j<n;j++){
        const u=base+j,v=base+(j+1)%n
        if(i)index.push(m,u,v)
        else index.push(m,v,u)
      }
    }
  }
  const wool=0x52404e, linen=0xb58a69, skin=0xc88563, hair=0x533732
  for(const joint of [0,2]){
    // Worn leather turns up over the last. Keep the flat welt on the
    // exact plane the moving footlight uses for its contact shadow.
    loft(joint,0x32262a,[[-1,.93,.98,0,.75],[-.81,1,1.02,0,.92],
      [-.72,.98,1.02,0,1.4],[-.65,.94,1,0,.74],[-.17,.96,.96,0,1,0,0x593c30],
      [.12,.85,.79,-.12,1,0,0x614134],[.77,.73,.45,-.39,.87,0,0x55372d],
      [.92,.68,.40,-.40,.68]],low?8:12,(v,a)=>{
        v.x*=1+.12*cos(a)
        v.x+=.115*(joint-1)*v.z
        return 1
      },3)
    loft(joint+1,0x473440,[[-.96,.62,.72,-.13],[-.41,.77,.77,-.1],
      [-.37,.82,.83,-.1,1.16],[-.22,.81,.82,-.1],[-.17,.68,.70,-.09,.67],
      [.41,.87,.9,0,.83],[1.19,.98,1,0,.51]],low?6:8)
  }

  // A cut linen front, sewn over a fuller skirt. One cloth ring runs
  // through both so the apron cannot drift away as the knees advance.
  const fabric:Ring[]=[[-.59,.94,1,0,.67],[-.56,.98,1.04,0,1.07],
    [-.487,.96,1.03],[-.45,.95,1.03],[-.17,.91,1.03],[.06,.87,1],
    [.39,.79,.94,-.02],[.66,.64,.79,0,.82],[.687,.67,.83],[.77,.66,.81],
    [.795,.61,.727,0,.81]]
  const seams=low?20:28
  // The tie catches more fullness on one side. Open the two gathers
  // over the knees, with a broad hollow between them even on low.
  const press=(t:number)=>exp(-t*t)
  const drape:Cut=(v,a,i)=>{
    const fall=(.69-v.y)/1.18,front=Math.max(0,cos(a)),u=sin(a)
    const gather=press((u+.232+.159*fall)/.204)+.76*press((u-.263-.09*fall)/.228)
      -.95*press((u+.041-.146*fall)/.185)-.74*press((u+.489+.17*fall)/.158)
      -.61*press((u-.519-.112*fall)/.161)
    const phase=a+.09*sin(a*2+v.y*2)+.11*v.y
    const pleat=front*gather*(i>=8?0:i===7?.42:1-.26*fall)
    const fold=.031*sin(phase*6)+.016*cos(phase*4-.3)+.106*pleat
    v.z*=1+fold
    v.x*=1+.42*fold
    if(i<4)v.y+=.011*sin(phase*5)+(i>1?front*(.018*gather+.042*u*u+.021*u):0)
    if(i>=7)v.y+=.021*u*front-.017*cos(a)
    return 1+fold*1.73+.074*Math.min(0,pleat)
  }
  loft(4,0x434050,fabric,seams,drape,1)
  const half=Math.floor(seams*.15)
  // Share the exact cut and triangulation. Only the depth changes at
  // the doubled lower hem and in the cloth caught under the waist tie.
  for(let i=2;i<fabric.length;i++){
    const [y,w,d,z=0]=fabric[i]
    for(let j=-half;j<=half;j++){
      const a=j*2*PI/seams
      p.set(sin(a)*w,y,z+cos(a)*d)
      const value=drape(p,a,i)
      const edge=abs(j)===half, band=i>=8
      p.z+=edge?.028:i===3?.063:band?.044:.036
      const shade=i===2?.73:i===3?1.103:i===7?.64:i===8?.93:i===9?1.06:i===10?.78:1
      const id=pos.length/3
      add(4,band?0x997052:linen,(edge?.79:1)*shade*value)
      if(j>-half&&i>2){
        const u=id-2*half-2
        index.push(u,u+1,id-1,u+1,id,id-1)
      }
    }
  }
  const knit:Cut=(v,a)=>{
    const tuck=sin(4*a+3*v.y)+.52*sin(3*a-4*v.y)
    v.x*=1+.019*tuck
    v.z+=.012*tuck*cos(a)
    return .98+.074*tuck
  }
  loft(6,wool,[[-.71,.7,.74,0,.58],[-.44,.85,.91,0,.83],
    [-.29,.86,.94,0,.97],[.03,.96,1.07,.04],[.36,1.05,1.07,.1],
    [.61,1.04,.89,.05,.92],[.91,.72,.68,0,.75]],low?10:14,knit)
  // Bind the square bib along its turned edge. Continue both tapes
  // over the yoke, under the collar at the back of the neck.
  const panel=[[.79,-.595,.88,.972],[.69,-.26,.91,1.026],[.61,.035,.99,1.17],
    [.57,.32,1.06,1.23],[.57,.37,1.06,1.207]]
  const bib=pos.length/3
  for(let i=0;i<panel.length;i++){
    const [r,y,w,d]=panel[i]
    for(let j=0;j<=8;j++){
      const x=(j*.25-1)*r
      const sag=1-(x/r)**2,pleat=cos(8*x-1.9*y)-.4*sin(5*x+y)
      const turn=i===3?.81:i===4?1.095:i===0?.65:1
      p.set(x,y+.043*x*x-.046*sag+.021*x,d*Math.sqrt(1-(x/w)**2)+.023+(i<3?.028:.016)*pleat)
      add(6,linen,turn*(j===0||j===8?.83:1)*(.98+(i<3?.104:.052)*pleat))
      if(i&&j){
        const u=bib+(i-1)*9+j-1
        index.push(u,u+1,u+9,u+1,u+10,u+9)
      }
    }
  }
  for(const side of [-1,1]){
    const start=pos.length/3
    const rows=[[.35,-1.01,1.075],[.35,-.62,1.167],[.38,-.13,.98],
      [.39,.24,.95],[.38,.56,.84],[.35,.76,.65],[.33,.84,.29],[.33,.71,-.39]]
    for(let i=0;i<rows.length;i++){
      const [x,y,z]=rows[i]
      p.set(side*x-.082,y+.018*side,z+.041*side)
      add(7,linen,1)
      p.set(side*x+.082,y-.018*side,z-.041*side)
      add(7,linen,.89)
      if(!i)continue
      const u=start+2*(i-1)
      index.push(u,u+1,u+2,u+1,u+3,u+2)
    }
  }
  loft(7,wool,[[-.81,.66,.74],[-.37,.903,.91],[.18,.911,.98],[.50,.81,.91],
    [.73,.55,.76,0,.88],[.92,.32,.62,0,.77]],low?12:16,knit)
  loft(8,skin,[[-.59,1.21,1.17,0,.53],[-.15,.93,.92,0,.76],
    [.35,.88,.89,0,.77],[.84,1.06,1.13,0,.52]],8)
  // Close the collar over the back of the neck as she bends to Pip.
  loft(7,0x885349,[[.56,.48,.84,0,.63],[.76,.43,.79],[.82,.43,.77,0,1.1],
    [1.05,.35,.70],[1.11,.31,.66,0,.69]],low?10:12,undefined,2)

  // Carry the cheek around the side of the orbit so it keeps its
  // breadth in three-quarter view. Bake the soft occlusion under the
  // nose, lip and hairline here, before the face turns towards the lamp.
  loft(9,skin,[[-.91,.248,.278,.438,.66],[-.839,.415,.436,.356,.9],
    [-.675,.568,.584,.226,.97],[-.515,.664,.66,.177],[-.387,.738,.742,.105],
    [-.24,.802,.807,.069,1.024],[-.11,.838,.836,.042,1.03],[-.026,.844,.835,.026],
    [.036,.852,.835,.018,.98],[.117,.863,.85,.009],[.209,.862,.883],
    [.444,.836,.876,0,.959],[.768,.702,.746,0,.75]],low?18:28,(v,a)=>{
    if(cos(a)<=0)return 1
    const u=abs(v.x),y=v.y
    const socket=press((u-.316)/.222)*press((y-.052)/.116)
    const cheek=press((u-.467)/.267)*press((y+.155-.049*u-.019*v.x)/.187)
    const arch=press((u-.344)/.264)*press((y-.152)/.073)
    const bridge=press(u/.153)*press((y+.051)/.199)
    const fold=press((u-.224+.54*(y+.402))/.084)*press((y+.409)/.15)
    const lip=press(u/.234)*press((y+.49-.19*u)/.103)
    const shade=.15*press(u/.157)*press((y+.352)/.09)+.088*press(u/.174)*press((y+.65)/.087)
    const roots=press((y-.518+.28*u*u-.046*v.x)/.143)
    v.z+=.072*cheek+.031*arch-.042*socket+.049*bridge+.054*lip-.021*fold
    return 1-.169*socket+.052*cheek-.066*fold-shade-.17*roots
  },1,.542)
  loft(9,0xc88260,[[-.336,.058,.072,.83,.69],[-.292,.151,.13,.866,.85],
    [-.25,.145,.153,.887,1.01],[-.20,.111,.16,.889,1.036],
    [-.069,.1,.134,.85],[.038,.112,.108,.812],[.171,.157,.087,.779]],
    low?8:12,(v,a,i)=>{
      if(i===1||i===2){
        const wing=sin(a)**2
        v.y+=wing*(i===1?.003:.013)
        v.z+=.029*wing
        if(i===1)return 1-.225*press((wing-.39)/.29)
      }
      return 1
    },1)
  for(const s of [-1,1]){
    loft(9,0xc07557,[[-.344,.053,.072,-.018,.77,s*.803],[-.22,.111,.112,-.025,.92,s*.826],
      [-.048,.108,.14,-.068,1,s*.844],[.048,.065,.078,-.083,.91,s*.826]],low?6:8,undefined,3)
  }
  // Gather the hair off centre. Keep one broad sweep across the
  // forehead, flattening the two shorter locks against the temples.
  const sweep=[.93,.94,.632,.332,.157,.054,0,0]
  const reach=[.212,.13,.109,.052,0,0,0,0]
  loft(9,hair,[[-.654,.606,.58,-.204,.52],[-.412,.837,.83,-.143,.81],
    [-.04,.951,.971,-.092],[.352,.984,1.036,-.102,1.08],[.625,.943,1.017,-.12,1.03],
    [.887,.81,.953,-.14,1.11],[1.072,.581,.71,-.192],[1.138,.279,.356,-.211]],
    low?18:26,(v,a,i)=>{
      const f=cos(a),side=sin(a),lift=Math.max(0,Math.min(1,(f+.03)*1.17))
      const part=lift*press((side-.321+.024*i)/.166)
      const turn=a-.12*i+.16*sin(2*a+.39*i)
      const lock=sin(5*turn)+.54*cos(3*turn+.55)+.29*sin(8*turn+.78)
      v.y+=sweep[i]*lift+(.064*side+.077*part)*f+.012*lock
      v.x+=.021*side*lock-.051*lift+.048*sin(i*.82)
      v.z+=reach[i]*lift+.019*lock*f-.033*part
      return 1+.074*lock+.077*side**4-.17*part
    },3)
  const temple:Cut=(v,a)=>{
    const turn=sin(a)*v.x*Math.min(1,.34+3*v.y)
    v.y-=.045*turn
    v.z-=.066*turn
    return .909+.098*cos(a)
  }
  loft(9,0x583831,[[-.047,.017,.024,.263,.79,-.809],[.174,.052,.056,.407,.92,-.816],
    [.325,.076,.062,.563,1,-.73],[.454,.12,.072,.708,1.08,-.561],
    [.527,.15,.068,.827,1.07,-.336],[.641,.148,.058,.869,.91,-.086]],
    low?4:6,temple,3)
  loft(9,0x5a3b32,[[.016,.014,.024,.294,.83,.819],[.248,.057,.06,.412,.94,.828],
    [.382,.085,.067,.551,1,.763],[.53,.119,.076,.691,1.08,.624],
    [.649,.143,.062,.778,.94,.43]],low?4:6,temple,3)
  loft(9,0x614035,[[.255,.19,.192,-.921,.69,.421],[.418,.389,.37,-.996,.87,.466],
    [.618,.492,.471,-1.015,1,.513],[.831,.45,.443,-1.012,1.12,.548],
    [.992,.343,.315,-.983,.96,.583],[1.077,.161,.142,-.97,.85,.564]],
    low?8:11,(v,a)=>{
      const roll=sin(a*4+v.y*7.3)
      v.y+=.019*roll
      v.x+=.018*roll
      return .953+.088*roll
    },3)

  for(const start of [13,16]){
    // Carry one oblique tuck around the elbow, easing the wool back
    // into the shoulder cap. Keep the rounded overlap for the wave.
    const arm=start===13?1:-1
    loft(start,wool,[[-1.2,.37,.36],[-1.03,.97,.95],[-.8,1.17,1.16],
      [-.36,1.13,1.08],[.19,.96,.99,0,.91],[.487,1.14,1.12,0,1.065],
      [.63,.976,.972,0,.84],[.83,1.04,1.01],[1.02,.91,.91],[1.15,.51,.5]],
      low?8:10,(v,a,i)=>{
        const fold=sin(3*a+v.y*3.4)+.6*sin(2*a-5*v.y+.53*arm)
        const bias=arm*sin(a+.54*arm)
        const pinch=i===6?.55+.45*cos(a-.78*arm):0
        v.x*=1+.044*fold-.084*pinch
        v.z*=1+.051*fold-.08*pinch
        v.y+=.038*cos(2*a+.6*v.y)+(i===5||i===6?.139:i===7?.098:.034)*bias
        return 1+.119*fold-.179*pinch
      },3)
    const cuff=0x92594e, knuckles=0xc37559
    // The outer muscle swells towards the thumb. Flatten the underside
    // towards the wrist and bury the end of the forearm in the hand.
    loft(start+1,wool,[[-1.14,.58,.58],[-.94,1.22,1.2],[-.66,1.35,1.29],
      [-.57,1.21,1.18,0,.69],[-.53,1.32,1.31,0,.89,0,cuff],[-.34,1.39,1.36,0,1.13,0,cuff],
      [-.245,1.18,1.14,0,.77,0,cuff],[-.205,1.01,.99,0,.77,0,knuckles],
      [.033,1.01,.95,-.025,.97,.078*arm,skin],[.45,.767,.742,0,1,.022*arm,skin],
      [.786,.681,.592,.008,.98,-.019*arm,0xc28466],[.951,.52,.427,0,.95,0,skin]],low?7:10,
      (v,a,i)=>{
        if(i>=8){
          const radial=arm*sin(a),inner=cos(a)
          const belly=i===8?1:i===9?.48:0, wrist=i===10?1:i===9?.47:0
          v.y+=radial*(.063*belly-.038*wrist)
          v.z*=1+.16*wrist*radial*radial
          v.x-=arm*.052*inner*belly
          return 1-.071*inner-.041*radial*radial+.024*radial
        }
        const crease=sin(3*a+v.y*4+.46*arm)
        if(i<7){v.x*=1+.046*crease;v.z*=1+.045*crease}
        v.y+=.055*cos(a-1.2)+.025*sin(3*a+.46*arm)
        if(i===5)v.y+=.047*sin(2*a-.65*arm)
        return 1+.105*crease
      },3)
    const left=start===13, hand=start+2
    if(left){
      // The heel and pad follow the stile, then the crown. Let the little
      // finger fall away first and leave a wider gap beside the index.
      loft(hand,skin,[[-1.08,.57,.66],[-.87,.69,.70],
        [-.24,.93,.74,.02],[.027,.965,.65,.067],[.23,.834,.46,.07,.91,0,knuckles]],
        low?8:10,(v,a,i)=>{
          // Let the knuckles slope towards the little finger on the
          // back of the hand. Keep the pad fitted to the crown.
          if(i<2||v.z>=0)return 1
          const back=-cos(a),side=sin(a)
          v.z-=back*(.16*side*side+.04*side)
          v.y-=.05*(i-2)*back*(side-.2)**2
          return 1+.055*side*back
        },3)
      for(let j=0;j<4;j++){
        const x=(j-1.5)*.431, end=[-.889,-.318,.203,.875][j]
        const tip=[.72,.923,1,.908][j], pad=[.68,.57,.55,.675][j]
        const w=[.88,.98,1.04,1][j]
        loft(hand,skin,[[.024,.234,.41,.09,.84,x],
          [.34*tip,.215*w,.369,.11,1.03,x+.16*(end-x)],
          [.63*tip,.211*w,.323,.39*pad,1.055,x+.58*(end-x),knuckles],
          [tip-.094,.17*w,.263,.78*pad,.99,end],[tip,.094*w,.128,pad,.96,end,knuckles]],
          low?5:6,(_,a)=>1-.126*sin(a)**2-.085*cos(a),2)
      }
      loft(hand,skin,[[-.52,.219,.42,.13,.87,.45],[-.24,.359,.51,.253,1,.65],
        [-.08,.275,.43,.32,1,.934],[.166,.221,.375,.437,1,1.151],
        [.321,.18,.278,.57,1,1.18],[.385,.088,.147,.635,.96,1.132,knuckles]],low?6:8,undefined,2)
    }else{
      // The lamp stays in this hand throughout the greeting. Wrap each
      // section around the bail at the joint origin, including its normals.
      loft(hand,skin,[[-.61,.57,.66],[-.39,.73,.66,-.13],
        [-.23,.94,.58,-.25],[.028,.95,.415,-.35],[.21,.825,.31,-.38,.91,0,knuckles]],
        low?8:10,undefined,3)
      const bend=[0,.21,1.18,2.14,3.01,3.68]
      for(let j=0;j<4;j++){
        const x=(1.5-j)*.43, reach=[.77,.94,1,.91][j]
        // The middle knuckle leads. The two outer fingers curl in
        // towards it as they take the weight of the handle.
        const w=[.84,.98,1.045,1][j], knuckle=[.115,.026,-.075,-.026][j]
        const tuck=[-.127,-.092,-.021,.049][j]
        const rows:Ring[]=[[-.09,.235,.345,-.38,.88,x],
          [.28*reach,.235*w,.31*w,-.39+knuckle,1.03,x,knuckles],
          [.485*reach,.219*w,.294*w,-.12+knuckle,1.04,x+.2*tuck],
          [.423*reach,.213*w,.275*w,.34+.4*knuckle,1,x+.65*tuck],
          [.16*reach,.195*w,.24*w,.54,.91,x+tuck,knuckles],
          [-.078,.112*w,.14*w,.418,.79,x+tuck]]
        loft(hand,skin,rows,low?5:6,(v,a,i)=>{
          const z=rows[i][3]!,r=v.z-z
          v.y-=r*(.034/.053)*sin(bend[i])
          v.z=z+r*cos(bend[i])
          return 1-.167*sin(a)**2-.108*cos(a)
        },2)
      }
      // The thumb crosses the index from the side nearest the apron.
      const turn=[0,0,0,.504,1.16,1.49]
      const thumb:Ring[]=[[-.47,.24,.45,-.11,.85,-.4],[-.22,.312,.51,.19,1,-.689],
        [.026,.268,.411,.507,1,-.82],[.207,.251,.33,.75,1.03,-.755,knuckles],
        [.342,.204,.275,.776,1,-.465],[.36,.104,.143,.728,.93,-.303,knuckles]]
      loft(hand,skin,thumb,low?6:8,(v,a,i)=>{
        const x=thumb[i][5]!,r=v.x-x
        v.y-=r*(.044/.053)*sin(turn[i])
        v.x=x+r*cos(turn[i])
        return 1-.1*sin(a)**2
      },2)
    }
  }
  // Bent wire rises 185 mm from the burner into the closed hand.
  // Steam-darkened brass, a shallow hood and two protective stays.
  const arch=pos.length/3,turns=low?8:10,wire=low?4:5,brass=0x885237
  for(let i=0;i<=turns;i++){
    const a=PI*i/turns
    for(let j=0;j<wire;j++){
      const b=2*PI*j/wire
      p.set((.93+.063*cos(b))*cos(a)+.115*sin(a),.6+(1.31+.045*cos(b))*sin(a),-.075*sin(b))
      add(21,0x624535,1)
      if(i){
        const u=arch+(i-1)*wire+j,v=arch+(i-1)*wire+(j+1)%wire
        index.push(u,v,u+wire,v,v+wire,u+wire)
      }
    }
  }
  const lamp=low?8:10
  loft(21,brass,[[.48,1.06,1.04,0,.70],[.545,1.095,1.087,0,1.2],
    [.604,1.035,1.018],[.846,.54,.59],[.968,.486,.48]],lamp,undefined,3)
  loft(21,0xb07b43,[[-.74,.62,.64],[-.42,.84,.80],[.27,.76,.75],[.54,.58,.62]],lamp)
  for(const s of [-1,1]){
    loft(21,0x51332a,[[-.80,.081,.086,.14,1,s*.81],[.56,.076,.09,.14,1,s*.9]],5)
  }
  loft(21,brass,[[-.86,.92,.86],[-.75,.94,.92],[-.61,.75,.74]],lamp,undefined,2)
  loft(22,0xffffff,[[-.84,.52,.6],[-.48,.84,.77],[.31,.66,.76],[.73,.23,.54]],lamp,undefined,3)
  loft(23,0x744b2d,[[-.82,.915,.95],[-.62,1,1],[.63,.985,.984],[.88,.82,.82]],lamp,undefined,3)

  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(pos,3))
  geometry.setAttribute('dye',new Uint8BufferAttribute(tint,4))
  geometry.setIndex(index)
  geometry.setDrawRange(0,index.length)
  geometry.computeVertexNormals()
  const normals=geometry.getAttribute('normal')
  geometry.setAttribute('normal',new Int8BufferAttribute(Int8Array.from(normals.array,v=>Math.round(v*127)),3,true))
  return geometry
}

const vertexShader=`
  uniform mat4 pose[24];
  uniform vec3 wick;
  uniform vec4 hurricane;
  uniform vec4 expression;
  attribute vec4 dye;
  varying vec3 radiance;
  varying vec3 local;
  flat varying int joint;
  void main(){
    joint=int(dye.a);
    mat4 bone=pose[joint];
    vec3 p=position, n=normal;
    local=p;
    if(joint==4){
      // The waist moves down while the feet stay planted. Let the cloth
      // hang over both knees and take up at the hip behind the apron.
      float sit=1.-smoothstep(.27,.454,bone[1].y);
      float front=smoothstep(-.45,.55,p.z);
      float k=clamp((p.y+.04)*1.78,-1.,1.);
      float h=clamp((p.y-.4)*2.7,-1.,1.);
      float lap=1.-k*k, hip=1.-h*h;
      p.z+=sit*mix(-.40*hip*hip,.45*lap*lap,front);
      n.y-=sit*n.z*mix(4.32*h*hip,-3.204*k*lap,front);
    }
    vec3 point=(bone*vec4(p,1.)).xyz;
    mat3 m=mat3(bone);
    n=normalize(cross(m[1],m[2])*n.x+cross(m[2],m[0])*n.y+cross(m[0],m[1])*n.z);
    vec3 albedo=dye.rgb/255.;
    albedo*=albedo;
    // The kitchen source that projects both shoes onto the step, in
    // coordinates relative to the sternum. The sky fills the turned face.
    vec3 kitchen=normalize(${lampGLSL}-vec3(.088,1.30,.316)-point);
    float key=max(0.,.15+.85*dot(kitchen,n));
    float sky=max(0.,.42+.58*dot(n,vec3(-.26,.76,.59)));
    float hem=smoothstep(-1.11,-.71,point.y);
    vec3 light=vec3(.22,.19,.23)+vec3(.54,.67,.91)*sky;
    light+=vec3(1.,.33,.069)*key*2.8;
    light+=vec3(.43,.19,.061)*max(0.,dot(n,vec3(-.88,-.29,.37)));
    vec3 delta=pose[22][3].xyz-point;
    float d2=dot(delta,delta)+.0004;
    // The glass sees two bright strips of sky between the roof lines.
    // Send the broad reflection to the fragment stage where the narrow
    // strips can be filtered as the lantern recedes to a few pixels.
    bool glass=joint==21&&dye.g>100.;
    bool iron=joint==21&&(dye.r==98.||dye.r==81.);
    vec3 toEye=-(modelViewMatrix*vec4(point,1.)).xyz;
    vec3 nv=normalize(normalMatrix*n);
    // The lantern on the far side of the step is the same point source
    // as on the flags. Its throw ends well before the first greeting.
    float flash=0.;
    if(hurricane.w>0.){
      vec3 ray=mat3(viewMatrix)*(hurricane.xyz-cameraPosition)+toEye;
      float range2=dot(ray,ray);
      vec3 towardLamp=ray*inversesqrt(max(.001,range2));
      float reach=max(0.,1.-range2*range2*(1./410.0625));
      float energy=hurricane.w*reach*reach/(.071+range2);
      float face=max(0.,dot(nv,towardLamp));
      light+=vec3(1.,.352,.050)*energy*(.018+.30*face);
      if((joint==21&&!iron)||joint==23){
        // A broad lobe survives the eight-sided rolled lip at phone size.
        vec3 halfway=normalize(towardLamp+normalize(toEye));
        float h=max(0.,dot(nv,halfway));
        h*=h; h*=h; h*=h; h*=h;
        flash=energy*h*face*(glass?.22:.86);
      }
    }
    float exposed=1.;
    if(joint==21||joint==23){
      float lip=1.-smoothstep(.015,.12,abs(abs(p.y)-.56));
      exposed=glass ? .39 : .035+.19*lip;
      vec3 eye=normalize(toEye);
      vec3 side=normalize(cross(vec3(0.,1.,0.),eye));
      local=vec3(dot(nv,side),nv.y,p.y);
    }
    light+=exposed*wick*(.27+.73*max(0.,dot(n,delta)*inversesqrt(d2)))*(.018/(.032+d2));
    // Light lost under the head and an arm's length from the apron.
    // All three points share the pose used by the projecting lamp.
    if(joint==4||joint==6||joint==7||joint==8){
      vec3 head=pose[9][3].xyz-point;
      float h2=dot(head,head)+.001;
      float hood=(.42+.58*max(0.,dot(n,head)*inversesqrt(h2)))*.038/(.031+h2);
      vec3 left=pose[14][3].xyz-point, right=pose[17][3].xyz-point;
      float cuff=.011/(.013+min(dot(left,left),dot(right,right)));
      light*=1.-.64*hood-.49*cuff;
    }
    if(joint==9||(joint>=13&&joint<=18)){
      vec3 chest=pose[6][3].xyz-point;
      float c2=dot(chest,chest)+.001;
      float inward=max(0.,dot(n,chest)*inversesqrt(c2));
      float shade=(.29+.71*inward)*.036/(.023+c2);
      light*=1.-.68*shade;
      // A soft return from the light linen beneath her face and wrists.
      float apron=max(0.,dot(n,vec3(.17,-.93,.32)));
      light+=vec3(.31,.152,.093)*apron*(.56+shade);
      light+=vec3(.086,.119,.185)*apron*expression.w;
    }
    vec3 eye=normalize(toEye);
    float grazing=1.-clamp(dot(eye,nv),0.,1.);
    // A broad glint from the wet street picks out the soft wool pile
    // and turns under the rolled edge, where the cloth shades the arm.
    bool arm=joint==14||joint==17;
    if(joint==4||joint==6||joint==7||joint==13||joint==16||(arm&&p.y<-.23)){
      light+=vec3(.27,.31,.39)*grazing*grazing*(.48+sky);
    }
    // The chestnut dyes have more than half as much blue as red, even
    // in shade. Keep the flat material tag uniform across every triangle.
    bool hair=joint==9&&dye.b>.5*dye.r;
    if(hair){
      float glint=max(0.,dot(n,vec3(-.55,.73,.4)));
      glint*=glint;
      light+=vec3(1.3,.81,.54)*(grazing*grazing*(.71+.51*key))+
             vec3(.58,.62,.76)*glint*glint;
    }else if(joint==9||joint==15||joint==18||(arm&&p.y>=-.23)){
      float returnLight=max(0.,dot(n,vec3(-.28,.52,.804)));
      returnLight*=returnLight;
      returnLight*=returnLight;
      light+=vec3(.081,.137,.228)*returnLight*returnLight;
      light*=mix(vec3(1.),vec3(1.04,.87,.84),1.-sky);
      if(arm)light*=.68+.32*smoothstep(-.23,.035,p.y);
    }
    radiance=albedo*light*mix(.60,1.,hem)+vec3(1.,.32,.043)*flash;
    // Light passes through the thin edges of the ears and fingers.
    if((joint==9&&dye.r>136.)||joint==15||joint==18){
      radiance+=vec3(.081,.022,.008)*(1.-sky)*(.22+.78*key);
    }
    if(joint==22)radiance=wick;
    // After skinning, distinguish glass and iron carried on the same joint.
    if(glass)joint=24;
    if(iron)joint=25;
    if(hair)joint=26;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(point,1.);
  }
`

const fragmentShader=`
  uniform vec4 expression;
  varying vec3 radiance;
  varying vec3 local;
  flat varying int joint;
  void main(){
    vec3 light=radiance;
    float px=clamp(fwidth(local.y),.004,.4);
    if(joint==9&&local.z>.42&&local.y<.37&&local.y>-.71&&px<.28){
      float u=abs(local.x),side=sign(local.x),y=local.y;
      float vis=(1.-smoothstep(.11,.28,px))*smoothstep(.42,.665,local.z);
      float ease=expression.w;
      float aa=.48*px;
      vec3 face=light;
      // Follow the downward gaze with the upper lid. Integrate the
      // open interval across a pixel so a narrow eye stays legible
      // in profile, including the last fraction of a blink.
      if(y>-.143){
        float x=u-.326;
        float arch=max(0.,1.-32.*x*x);
        float center=.021+.72*expression.y+.059*x;
        float lower=center-(.039-.011*ease)*arch;
        float lift=(1.-expression.z)*(.095-.012*ease-.064*x)*arch;
        float upper=lower+lift;
        float irisX=x+.009-side*expression.x*1.19;
        vec2 pupil=vec2(irisX*side,(y-.021-expression.y)*1.24);
        float radius=length(pupil);
        float iris=1.-smoothstep(.048-.47*aa,.074+.69*aa,radius);
        float spark=length(pupil+vec2(.019,-.021));
        vec3 eye=mix(light*vec3(1.09,1.56,1.82),light*vec3(.153,.226,.206),iris);
        eye*=.44+.56*smoothstep(.013,.039+aa,radius);
        eye+=vec3(.31,.29,.26)*(1.-smoothstep(.004,.017+aa,spark))*(1.-smoothstep(.019,.09,px));
        float span=max(.021,px);
        float opening=clamp(min(lift,min(y-lower,upper-y)+.5*span)/span,0.,1.);
        face=mix(face,eye,opening);
        float lid=1.-smoothstep(.005-.42*aa,.028+aa,abs(y-upper));
        float brow=y-.177+.94*x*x-.051*x-(.022-.067*x+.008*side)*ease;
        float root=(1.-smoothstep(.008-.26*aa,.045+.82*aa,abs(brow)+.056*x))
          *(1.-smoothstep(.129,.226,abs(x-.014)));
        face*=1.-vec3(.53,.59,.56)*root-.54*lid*(1.-smoothstep(.112,.19,abs(x)));
      }
      vec2 cheek=vec2(u-.464,(y+.223-.045*ease-.18*(u-.464))*1.34);
      float flush=1.-smoothstep(.046,.322,length(cheek));
      face*=1.+vec3(.144,-.094,-.068)*flush*(.67+.39*ease);
      if(y<-.30){
        // Slightly uneven corners and a soft lower lip that catches
        // the spill from the kitchen. Leave the mouth gently closed.
        float width=.215+.048*ease;
        float s=u/width;
        float corners=1.-smoothstep(.68,1.095,s);
        float mouth=y+.505-(.016+ease*(.059-.011*side))*s*s;
        float bow=max(0.,1.-3.*abs(s-.32));
        float lip=1.-smoothstep(.017,.068+aa,abs(mouth-.012*bow)+.018*s);
        float seam=1.-smoothstep(.003-.28*aa,.024+aa,abs(mouth-.006*bow));
        float lower=max(0.,1.-15.*abs(mouth+.049)-s);
        face*=1.-(vec3(.115,.336,.25)*lip+vec3(.418,.427,.418)*seam
          -vec3(.213,.134,.11)*lower)*corners;
      }
      light=mix(light,face,vis);
    }
    if(joint==26){
      // Sweep the curls away from the part and into the bun. Attenuate
      // each group as its span drops below two projected pixels.
      float u=local.x-.19+.12*local.z;
      float part=abs(u);
      float row=.62*local.y-.58*local.z+(.73-.42*part)*part+.21*u*local.z;
      float width=fwidth(row);
      float curl=.114*sin(27.*row+2.*local.z*local.z-3.9*u)*(1.-smoothstep(.053,.112,width));
      curl+=.102*sin(46.*row-5.*u-4.3*local.z)*(1.-smoothstep(.034,.073,width));
      float seam=1.-smoothstep(.015,.08+px,part);
      light*=1.+curl*(.52+.48*smoothstep(-.73,.55,local.z))-.16*seam*smoothstep(.52,1.,local.y);
    }else if(joint==4&&local.z>.48&&local.y<.675){
      // Tailored linen turns back on itself at the lower seam. The
      // slight bow follows the pulled edge of the apron over her knees.
      float y=local.y-.062*local.x*local.x-.02*local.x;
      float seam=1.-smoothstep(.003,.012+px*.48,abs(y+.39));
      float hem=1.-smoothstep(.015,.055+px,abs(y+.418));
      light*=1.+(.16*hem-.39*seam)*(1.-smoothstep(.026,.082,px));
    }else if(joint>=21&&joint!=22){
      float x=local.x,y=local.z;
      float w=clamp(fwidth(x),.016,.48);
      float band=1.-smoothstep(.018,.105+.52*w,abs(x+.52));
      float edge=1.-smoothstep(.012,.092+.48*w,abs(x-.76));
      if(joint==24){
        // The brass lip shades both ends of the chimney. Cooler
        // reflections sit over the amber transmitted through the centre.
        float rim=smoothstep(.16,.62,abs(y+.1));
        light*=vec3(.87,.75,.63)*(1.-.61*rim);
        light+=vec3(.19,.25,.36)*(.89*band+.67*edge)*(1.-.89*rim);
      }else{
        // A rolled lip catches the room at one narrow angle. The oil
        // reservoir and iron handle turn dark away from the reflection.
        bool base=joint==23;
        float d=base ? y-.60 : y-.544;
        float width=base ? .48 : .052;
        float span=clamp(fwidth(y),.008,.52);
        float lip=joint==25 ? 0. : 1.-smoothstep(.11*width,width+span*.28,abs(d));
        float flare=1.-smoothstep(.037,.22+.41*px,abs(local.y-.58));
        float key=(.41*band+.19*edge+.088)*(.27+.73*flare);
        light*=vec3(.34,.43,.48);
        light+=vec3(.94,.55,.21)*(key+.18*lip*(1.-x));
        if(joint==25)light+=vec3(.36,.28,.18)*max(0.,local.y+.12);
      }
    }
    gl_FragColor=vec4(light,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** A single outdoor draw replaces the compressed window silhouette.
 * Keep both resources in the scene for display setup and context restore.
 * The pose array belongs to the original figure, with no CPU skinning. */
export function hearth(figure:InstancedMesh,low:boolean){
  const geometry=tailor(low)
  const wick=new Vector3(),expression=new Vector4(0,-.012,0,.23)
  const hurricane=new Vector4(0,0,0,0)
  const material=new ShaderMaterial({
    uniforms:{pose:{value:figure.instanceMatrix.array},wick:{value:wick},expression:{value:expression},
      hurricane:{value:hurricane}},
    vertexShader,fragmentShader,
  })
  const mesh=new Mesh(geometry,material)
  mesh.name='At the kitchen door'
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.matrixAutoUpdate=false
  // The keeper updates after the house. Read his wrist after posing so
  // a turned shoulder and its reflection illuminate this very frame.
  let oil:PointLight|undefined
  mesh.onBeforeRender=(_,scene)=>{
    oil??=scene.getObjectByProperty('isPointLight',true) as PointLight|undefined
    const e=oil?.matrixWorld.elements
    if(oil&&e&&e[14]<-73)hurricane.set(e[12],e[13],e[14],oil.intensity)
    else hurricane.w=0
  }
  figure.add(mesh)
  const shadow=Array.isArray(figure.material)?figure.material[0]:figure.material
  return {
    expression,
    show(outside:boolean){
      shadow.visible=!outside
      mesh.visible=outside
      if(!outside)return
      wick.fromArray(figure.instanceColor!.array,22*3)
    },
    dispose(){
      shadow.visible=true
      mesh.removeFromParent()
      geometry.dispose()
      material.dispose()
    },
  }
}
