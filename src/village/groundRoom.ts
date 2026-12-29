import type { Batch, Point } from './batch'

/** Start at the sash origin. Dimensions below use the front of the house
 * so the boards, partitions and lamps agree with the open hallway. */
export function groundRoom(b:Batch,west:boolean) {
  const cx=west?-1.4762:1.4762
  const floor=.25,head=2.59,front=-.195
  const l=west?-2.24:1.02,r=west?-1.055:2.24,rear=west?-1.34:-3.58
  const oak=0x805234,dark=0x593929,plaster=0xd6bfa4
  const point=(x:number,y:number,z:number):Point=>[x-cx,y-1.21,z]
  const panel=(a:Point,c:Point,d:Point,e:Point,color:number,light:number[])=>
    b.panel(a,c,d,e,color,light,'home')
  const face=(x:number,u:number,y:number,v:number,z:number,color:number,
              light=[.70,.75,.89,.83])=>
    panel(point(x,y,z),point(u,y,z),point(u,v,z),point(x,v,z),color,light)
  const side=(x:number,y:number,v:number,z:number,t:number,color:number,
              light=[.66,.68,.83,.79])=>
    panel(point(x,y,z),point(x,y,t),point(x,v,t),point(x,v,z),color,light)
  const board=(x:number,u:number,y:number,z:number,t:number,color:number,
               light=[.93,.88,.73,.69])=>
    panel(point(x,y,z),point(u,y,z),point(u,y,t),point(x,y,t),color,light)

  // The splayed timber lining extends 15 mm past the front plaster
  // and hides all four edges. Keep the returns overlapping the case.
  side(l,floor,head,front,rear,plaster)
  side(r,floor,head,rear,front,0xcbb995)
  face(l,r,floor,head,rear,plaster,[.48,.52,.78,.71])
  board(l,r,head,rear,front,0xb4a184)
  const strips=b.low?1:5
  for(let i=0;i<strips;i++){
    const x=l+(r-l)*i/strips,u=l+(r-l)*(i+1)/strips
    board(x,u,floor,front,rear,i%2?oak:0x8d5d40,[.58,.66,.48,.40])
  }
  if(!b.low){
    face(l,r,floor,.397,rear+.018,dark)
    side(l+.018,floor,.397,front,rear+.018,dark)
    side(r-.018,floor,.397,rear+.018,front,dark)
  }

  // A turned section carries its own colour up to the next shoulder.
  // Close ends where an elevated or low approach can see the interior.
  type Ring=[height:number,radius:number,color:number,light:number,lean?:number]
  // The closed turns sit behind a .690 by .958 opening at z = -.210.
  // Omit a side only if both triangles face away from all four corners
  // by over 2 mm. Sorted keys give the sector i and ring j as 100*i+j.
  function turn(x:number,z:number,n:number,rows:Ring[],bottom=0,top=0,hidden?:number[]){
    const at=(i:number,[y,d,,,lean=0]:Ring)=>{
      const a=2*Math.PI*(i%n)/n+.18
      return point(x+lean+d*Math.sin(a),y,z+d*Math.cos(a))
    }
    let omit=0
    for(let i=0;i<n;i++){
      for(let j=1;j<rows.length;j++){
        if(hidden?.[omit]===100*i+j){omit++;continue}
        const a=rows[j-1],d=rows[j]
        panel(at(i,a),at(i+1,a),at(i+1,d),at(i,d),a[2],[a[3],a[3],d[3],d[3]])
      }
      if(i===0||i>=n-1)continue
      const first=rows[0],last=rows[rows.length-1]
      if(bottom)b.tri(at(0,first),at(i+1,first),at(i,first),bottom,'home')
      if(top)b.tri(at(0,last),at(i,last),at(i+1,last),top,'home')
    }
  }
  const brass=0xa47847,glass=0xffe9c0
  if(west){
    // A short settle leaves the foreground clear for the watcher.
    const a=-2.209,d=-1.58,back=-1.305,z=-.815
    face(a,d,floor,.671,z,oak,[.39,.57,.76,.65])
    side(d,floor,.671,back,z,dark)
    face(a,d,.63,.671,z+.01,0xb07b50)
    board(a,d,.671,z+.01,back,oak)
    const wool=0x687779
    panel(point(a,.671,z),point(d,.671,z),point(d-.021,.739,z-.023),
      point(a+.014,.728,z-.018),wool,[.55,.67,.94,.86])
    panel(point(d,.671,back),point(d,.671,z),point(d-.021,.739,z-.023),
      point(d-.018,.723,back),wool,[.54,.61,.92,.68])
    panel(point(a+.014,.728,z-.018),point(d-.021,.739,z-.023),
      point(d-.018,.723,back),point(a+.02,.736,back),wool,[.96,.87,.61,.48])
    // A folded blanket hangs over one end of the cushion.
    const hem=(i:number,u:number)=>{
      const [y,t]=[[.44,z+.034],[.685,z+.036],[.762,z-.04],[.75,back]][i]
      return point(a+.038+.222*u,y-.012*Math.sin(4*u),t+.011*Math.cos(7*u))
    }
    const n=b.low?2:4
    for(let i=0;i<n;i++)for(let j=0;j<3;j++){
      const u=i/n,v=(i+1)/n
      panel(hem(j,u),hem(j,v),hem(j+1,v),hem(j+1,u),i===0?0x995a43:0xb87553,
        [.74,.87,.95,.89])
    }
    // The lower seam presses into the folded cloth. The back leans
    // against the plaster, leaving the rest of the seat free.
    const sides=b.low?5:8,spans=b.low?2:3
    const bolster=(i:number,j:number):Point=>{
      const u=i/spans,angle=2*Math.PI*(j%sides)/sides
      const lift=Math.cos(angle),edge=Math.sin(angle)
      const taper=1-.17*(2*u-1)**2
      return point(-2.17+.423*u-.019*lift,.908+(.18*lift-.012*u)*taper,
        -1.181+.115*edge*taper-.064*lift+.017*u)
    }
    const woolLight=(j:number)=>{
      const angle=2*Math.PI*(j%sides)/sides
      return .61+.17*Math.cos(angle)+.193*Math.sin(angle)
    }
    // The whole aperture is on the right of the left end cap. The
    // rear half of the roll faces away even from the lower corners.
    for(let j=0;j<sides;j++){
      const a=woolLight(j),d=woolLight(j+1)
      if(j*2<sides)for(let i=0;i<spans;i++){
        panel(bolster(i,j),bolster(i,j+1),bolster(i+1,j+1),bolster(i+1,j),0x51798e,
          [a,d,d,a])
      }
      if(j>0&&j<sides-1){
        b.tri(bolster(spans,0),bolster(spans,j),bolster(spans,j+1),0x678390,'home')
      }
    }
    // The side light is fixed to the partition, beyond the hand and wick.
    side(r-.009,1.36,1.69,-1.02,-.78,oak)
    face(-1.213,r,1.424,1.46,-.883,brass)
    board(-1.213,r,1.46,-.883,-.918,brass)
    const lamp:Ring[]=[[1.46,.035,brass,.74],[1.53,.07,glass,.83],
      [1.74,.078,brass,.94],[1.783,.031,brass,.71]]
    if(!b.low)lamp.splice(2,0,[1.629,.089,glass,1.04])
    turn(-1.187,-.9,b.low?4:8,lamp,dark,brass,
      b.low?[101,102,103]:[201,202,203,204,301,302,303,304,402,403,404])
    return
  }

  // The right-hand room continues past the desk to the rear terrace.
  // A bow in the top rail catches the light over the shoulder of
  // the lamp. Its middle splat slopes back as it rises from the seat.
  const seat=1.558,rail=(u:number,y:number,z:number)=>
    point(seat+u+.17*z,y,-1.67+z-.17*u-.105*(y-.75))
  for(const s of [-1,1]){
    const u=s*.20
    panel(rail(u-.019,floor,0),rail(u+.019,floor,0),rail(u+.019,1.29,0),
      rail(u-.019,1.29,0),oak,[.39,.42,.89,.74])
    panel(rail(u-.017,floor,.388),rail(u+.017,floor,.388),rail(u+.017,.744,.388),
      rail(u-.017,.744,.388),dark,[.38,.41,.68,.69])
    if(!b.low)panel(rail(u+.019,floor,0),rail(u+.019,floor,-.036),
      rail(u+.019,1.29,-.036),rail(u+.019,1.29,0),dark,[.29,.42,.71,.86])
  }
  panel(rail(-.225,.744,.416),rail(.225,.744,.416),rail(.225,.744,.018),
    rail(-.225,.744,.018),0xaa8052,[.81,.72,.54,.68])
  panel(rail(-.029,.744,.02),rail(.029,.744,.02),rail(.062,1.249,-.03),
    rail(-.062,1.249,-.03),oak,[.46,.49,.77,.58])
  const runs=b.low?2:3
  const bow=(i:number,y:number,z:number)=>{
    const w=2*i/runs-1
    return rail(.181*w,y-.063*w*w,z-.031*(1-w*w))
  }
  for(let i=0;i<runs;i++){
    panel(bow(i,1.249,0),bow(i+1,1.249,0),bow(i+1,1.34,0),bow(i,1.34,0),
      oak,[.48,.61,.92,.87])
    if(!b.low){
      panel(bow(i,1.34,0),bow(i+1,1.34,0),
        bow(i+1,1.348,-.009),bow(i,1.348,-.009),0xb78451,[.8,.8,.93,.93])
      panel(bow(i,1.348,-.009),bow(i+1,1.348,-.009),
        bow(i+1,1.348,-.033),bow(i,1.348,-.033),oak,[.88,.91,.54,.49])
    }
  }

  const a=1.074,d=1.87,z=-.305,back=-.745,top=.921
  face(a+.023,d-.023,floor,.883,z-.024,oak,[.44,.43,.69,.61])
  for(const x of [a+.023,d-.023])side(x,floor,.883,back,z-.024,dark)
  face(a,d,.883,top,z,0x986344)
  for(const x of [a,d])side(x,.883,top,z,back,oak)
  board(a,d,top,z,back,0xa46f47)
  // Two small drawers. The pulls sit clear of the central glazing bar.
  for(const s of [-1,1]){
    const x=(a+d)/2+s*.174
    face(x-.166,x+.166,.701,.851,z-.015,0x71422e)
    face(x-.031,x+.031,.761,.785,z-.003,brass)
    if(!b.low){
      face(x-.166,x+.166,.701,.719,z-.013,dark)
      board(x-.166,x+.166,.851,z-.015,z-.024,oak)
      board(x-.031,x+.031,.785,z-.003,z-.015,0xb98954)
      for(const end of [x-.031,x+.031])side(end,.761,.785,z-.015,z-.003,dark)
    }
  }

  // The spun foot narrows to a stem. The shoulder of the oil
  // reservoir rises to a dark burner with a rolled brass collar.
  const lamp=1.601,t=-.458
  const patina=0x815536,polish=0xbc8b4e
  const base:Ring[]=[[top,.089,polish,.42],[.938,.087,brass,.96],
    [.979,.043,patina,.64],[1.047,.096,brass,.94],[1.118,.036,patina,.74],
    [1.149,.037,polish,.69],[1.157,.054,patina,.96],[1.178,.052,brass,.92]]
  if(!b.low){
    base.splice(7,0,[1.169,.052,polish,.85])
    base.splice(4,0,[1.076,.091,brass,1.02],[1.111,.053,patina,.78])
    base.splice(3,0,[1.013,.081,brass,.63])
  }
  turn(lamp,t,b.low?6:8,base,0,0x815536,
    b.low?[201,203,205,207]:[301,304,305,308,310,311])
  // Only the flame lies inside the ignition selector with a pale
  // pigment. The charred wick remains visible when the lamp is cold.
  turn(lamp,t,4,[[1.178,.009,dark,.47],[1.192,.007,dark,.56]],0,0x3c281e)
  const flame=0xffe9c0
  const fire:Ring[]=[[1.192,.006,flame,.78],[1.219,.015,flame,1.05],
    [1.239,.011,flame,.98,.002],[1.266,.0015,flame,.8,.007]]
  if(!b.low)fire.splice(1,0,[1.204,.013,flame,.92,-.001])
  turn(lamp,t,b.low?3:5,fire)

  // Keep the sightline to the wick open. The far side and two glass
  // returns swell around it, then narrow to a complete rim at the lip.
  const chimney=[[1.178,.052],[1.232,.068],[1.260,.061],[1.295,.037],
    [1.320,.028],[1.417,.030],[1.427,.034]]
  if(!b.low){
    chimney.splice(4,0,[1.306,.0315])
    chimney.splice(1,0,[1.205,.064])
  }
  const count=b.low?3:5
  const corner=(j:number,angle:number)=>point(lamp+Math.sin(angle)*chimney[j][1],
    chimney[j][0],t+Math.cos(angle)*chimney[j][1])
  for(let j=1;j<chimney.length;j++){
    const strip=(a:number,d:number,color:number,k:number)=>
      panel(corner(j-1,a),corner(j-1,d),corner(j,d),corner(j,a),color,[k*.82,k,k*.92,k])
    const rim=j===chimney.length-1
    const start=1.26,step=(2*Math.PI-2*start)/count
    for(let i=0;i<count;i++){
      const edge=i===0||i===count-1
      strip(start+i*step,start+(i+1)*step,rim?0xb18751:edge?0x92918a:0x85776b,edge?.83:.58)
    }
    strip(-1.26,-1.035,rim?0xb18751:0xa7a9a5,.87)
    strip(1.035,1.26,rim?0xb18751:0x98a8ad,.72)
    if(rim){
      const n=b.low?2:3
      for(let i=0;i<n;i++)strip(-1.035+i*2.07/n,-1.035+(i+1)*2.07/n,0xb18751,.96)
    }
  }
  const green=0x31504a
  turn(1.305,-.386,b.low?4:7,[[top,.044,green,.49],[1.045,.044,green,.8],
    [1.063,.041,green,.87],[1.082,.024,green,.96],[1.098,.018,green,.9],
    [1.167,.018,green,.65]],0,0x20362e,b.low?undefined:[301,302,305])
  turn(1.184,-.43,b.low?4:7,[[top,.034,0x705033,.56],[1.062,.04,0x705033,.87]],
    0,0x3b2d28,b.low?[201]:[301,401])
}
