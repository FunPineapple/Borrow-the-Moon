import type { Batch, Point } from './batch'

// Metres in the sash frame. Keep that frame for every surface, including
// the low furniture, so the whole room answers on a single light clock.
const floor=-.490, ceiling=.875, back=-1.92, front=-.195
const oak=0x805038, endgrain=0x593623, brass=0xa46d38

export function upperRoom(b:Batch,west:boolean) {
  const left=west?-.80:-1.36, right=west?1.36:.80
  const plaster=west?0xe7ca9e:0xd1bea6
  const panel=(p:Point,q:Point,r:Point,s:Point,c:number,g=[1,1,1,1])=>
    b.panel(p,q,r,s,c,g,'home')
  const face=(l:number,r:number,y:number,h:number,z:number,c:number,g?:number[])=>
    panel([l,y,z],[r,y,z],[r,h,z],[l,h,z],c,g)
  const flat=(l:number,r:number,y:number,z0:number,z1:number,c:number,g?:number[])=>
    panel([l,y,z1],[r,y,z1],[r,y,z0],[l,y,z0],c,g)

  // Plaster turns under the pitch of the slates before meeting the
  // joists. The side returns overlap the splayed sash lining by 15 mm.
  // The lining already hides the adjoining wall on all four sides.
  const knee=-.400, head=.665
  face(left,right,floor,ceiling,back,plaster,[.79,.79,.97,.97])
  flat(left,right,floor,back,front,0x896148,[.8,.8,.74,.74])
  flat(left,right,ceiling,back,knee,0xe4d2b3)
  panel([left,head,front],[right,head,front],[right,ceiling,knee],[left,ceiling,knee],plaster)
  for(const x of [left,right]){
    panel([x,floor,front],[x,floor,knee],[x,ceiling,knee],[x,head,front],plaster,[.76,.8,.95,.87])
    panel([x,floor,knee],[x,floor,back],[x,ceiling,back],[x,ceiling,knee],plaster,[.8,.78,.93,.95])
  }
  if(!b.low){
    // The exposed joist has a dark lower edge where the oil collected.
    face(left,right,.789,ceiling,-1.225,oak)
    flat(left,right,.789,-1.325,-1.225,0x67412c)
    face(left,right,floor,-.416,back+.012,oak)
    for(const x of [left+.012,right-.012]){
      panel([x,floor,front],[x,floor,back],[x,-.416,back],[x,-.416,front],oak)
    }
  }

  // A larger suspended shade over the stairs and a short lamp on
  // the bedside cupboard. Both have an opal bowl below a linen skirt.
  const cx=west?.224:-.238,cz=west?-.94:-.637
  const base=west?.493:-.006, top=west?.694:.167
  const skirt=west?.168:.125, neck=west?.094:.080, bowl=west?.072:.061
  const sides=b.low?6:9
  const ring=(i:number,y:number,r:number):Point=>{
    const t=(i+.23)*2*Math.PI/sides
    return [cx+r*Math.sin(t),y,cz+r*Math.cos(t)]
  }
  // The narrow braid lies on the cone, so its two rims still coincide
  // with the edges of the diffuser used for the pool on the plaster.
  const seam=top-.009, band=neck+(skirt-neck)*(top-seam)/(top-base)
  for(let i=0;i<sides;i++){
    if(west){
      panel(ring(i,base,skirt),ring(i+1,base,skirt),ring(i+1,top,neck),ring(i,top,neck),
        0xffd492,[.94,1.03,.96,.88])
    }else{
      panel(ring(i,base,skirt),ring(i+1,base,skirt),ring(i+1,seam,band),ring(i,seam,band),
        0xffcc86,[.91,1.04,.89,.77])
      panel(ring(i,seam,band),ring(i+1,seam,band),ring(i+1,top,neck),ring(i,top,neck),
        0xc8844e,[.88,.94,.99,.94])
    }
    if(!b.low){
      panel(ring(i,base-.012,skirt),ring(i+1,base-.012,skirt),
        ring(i+1,base,skirt),ring(i,base,skirt),0xa05c2b)
    }
    b.tri(ring(i,base+.027,bowl),ring(i+1,base+.027,bowl),[cx,base-.028,cz],0xffe9c0,'home')
  }
  for(let i=1;i<sides-1;i++){
    b.tri(ring(0,top,neck),ring(i,top,neck),ring(i+1,top,neck),0xba8853,'home')
  }
  const lower=west?base+.013:-.19,upper=west?ceiling:top
  const stem=west?.008:.013
  face(cx-stem,cx+stem,lower,upper,cz,west?endgrain:brass)
  panel([cx,lower,cz-stem],[cx,lower,cz+stem],[cx,upper,cz+stem],[cx,upper,cz-stem],brass)
  if(!west&&!b.low){
    // The turned foot rests level on the cupboard and flares out
    // below the stem. Leave the centre of the post on the lamp axis.
    const foot=(i:number,y:number,r:number):Point=>{
      const a=(i+.5)*Math.PI/3
      return [cx+r*Math.sin(a),y,cz+r*Math.cos(a)]
    }
    const turn=(y:number,r:number,h:number,s:number,c:number)=>{
      for(let i=0;i<6;i++){
        panel(foot(i,y,r),foot(i+1,y,r),foot(i+1,h,s),foot(i,h,s),c,[.74,.82,1.06,.96])
      }
    }
    turn(lower,.074,lower+.013,.074,0x754226)
    turn(lower+.013,.074,lower+.029,.032,0xc38948)
    turn(lower+.029,.032,lower+.049,stem,brass)
  }else if(!west||!b.low){
    const y=west?top-.018:lower
    panel([cx-.073,y,cz],[cx+.073,y,cz],[cx+.018,y+.034,cz],[cx-.018,y+.034,cz],brass)
  }

  if(west){
    // Tide books on the left return. From the quay the spines face
    // across the aperture, above the rail.
    b.push(0,.161,0,0)
    const deck=-.074, under=deck-.038, edge=-.567
    const near=-.906, far=-1.670
    const along=(x:number,a:number,d:number,y:number,h:number,c:number,g?:number[])=>
      panel([x,y,a],[x,y,d],[x,h,d],[x,h,a],c,g)
    flat(left,edge,under,far,near,endgrain,[.66,.96,.88,.58])
    along(edge,near,far,under,deck,oak,[.77,.61,1.12,1.23])
    face(left,edge,under,deck,near,endgrain,[.76,.95,1.07,.81])
    const spine=-.621
    flat(spine,edge,deck,far,near,0xad764e,[.83,1.05,.93,.75])
    for(const z of [-.982,-1.655]){
      const toe:Point=[left,under-.172,z], heel:Point=[left,under,z]
      const head:Point=[edge-.017,under,z]
      b.tri(toe,head,heel,oak,'home')
      panel(toe,[left,toe[1],z-.028],[head[0],under,z-.028],head,endgrain)
    }

    // The bound ledgers lie flat, with a bookmark caught in the top one.
    // Omit backs, bottoms and contacting sides of the books.
    const sheets=0xd9bd8f
    const ledger=(z:number,d:number,y:number,h:number,c:number)=>{
      along(spine,z,d,y,h,c,[.67,.74,1.19,.98])
      face(left,spine,y,h,z,sheets,[.58,.74,1.08,.9])
    }
    ledger(-.956,-1.230,deck,-.022,0x644135)
    ledger(-.974,-1.204,-.022,.017,0x4e6863)
    flat(left,spine,.017,-1.204,-.974,0x64736a)
    if(!b.low){
      flat(left,spine,-.022,-.974,-.956,0x724435)
      flat(left,spine,-.022,-1.230,-1.204,0x724435)
      panel([-.704,-.005,-.974],[-.685,-.005,-.974],[-.679,-.039,-.935],
        [-.698,-.039,-.935],0xb56139,[.8,.9,1.14,1])
    }

    // A loose volume leans into the last spine. Its lower fore-edge
    // lifts by the same pitch as its top. Only exposed page edges
    // of the tightly packed books need a face toward the sash.
    const book=(a:number,d:number,h:number,next:number,c:number,gilt=false)=>{
      if(!b.low && gilt){
        along(spine,a,d,deck,h-.059,c,[.56,.76,1.1,.94])
        along(spine,a,d,h-.059,h-.044,0xc29255)
        along(spine,a,d,h-.044,h,c,[.97,1.05,.91,.74])
      }else along(spine,a,d,deck,h,c,[.65,.79,1.12,.89])
      face(left,spine,next,h,a,c,[.64,.89,1.01,.8])
      flat(left,spine,h,d,a,sheets)
    }
    book(-1.596,-1.670,.184,.151,0x4a5e60)
    book(-1.535,-1.596,.151,.132,0x884333,true)
    book(-1.473,-1.535,.132,deck,0x996439)
    const lean=(x:number,u:number,v:number):Point=>
      [x,deck+.018*u+.192*v,-1.409+.054*u-.064*v]
    panel(lean(spine,1,0),lean(spine,0,0),lean(spine,0,1),lean(spine,1,1),
      0x435857,[.69,.77,1.18,.94])
    panel(lean(left,1,0),lean(spine,1,0),lean(spine,1,1),lean(left,1,1),
      0x536c67,[.65,.9,1.05,.87])
    for(const i of [0,1]){
      panel(lean(left,0,i),lean(spine,0,i),lean(spine,1,i),lean(left,1,i),sheets)
    }
    flat(left,spine,deck,-1.473,-1.230,oak)
    flat(left,spine,deck,-.956,near,oak)
    b.pop()

    // The west turn brings a small ship's clock into view. Follow the
    // turned oak out from the plaster, then back down the brass rebate
    // to the ivory dial. All rings share edges. No backing plate.
    const divisions=b.low?12:14
    const onClock=(x:number,y:number,d:number):Point=>[-.26+.84*x,.105+.88*y,back+d]
    const angle=(i:number)=>(i+.5)*2*Math.PI/divisions
    const clock=(i:number,r:number,d:number)=>
      onClock(r*Math.cos(angle(i)),r*Math.sin(angle(i)),d)
    const dial=(i:number)=>clock(i,.093,.048)
    const lip=(i:number)=>clock(i,.107,.061)
    const caseEdge=(i:number,d:number)=>clock(i,.135,d)
    const bead=(i:number)=>clock(i,.119,.054)
    const glint=(i:number)=>.76+.38*Math.cos(angle(i)-.72)+.19*Math.sin(2*angle(i))
    for(let i=0;i<divisions;i++){
      const j=i+1
      if(b.low){
        panel(caseEdge(i,0),caseEdge(j,0),lip(j),lip(i),0x563324,[.53,.51,1.17,1.24])
      }else{
        // The leftmost barrel facet faces entirely outside the jamb.
        // Even its nearest x is below −.37, while the opening ends at −.345.
        if(j!==divisions/2)panel(caseEdge(i,0),caseEdge(j,0),caseEdge(j,.034),
          caseEdge(i,.034),0x4a2c20,[.48,.52,.91,.88])
        panel(caseEdge(i,.034),caseEdge(j,.034),bead(j),bead(i),0x653825,
          [.56,.56,.83+.49*glint(j),.83+.49*glint(i)])
        panel(bead(i),bead(j),lip(j),lip(i),0xc28c48,
          [.55*glint(i),.55*glint(j),1.49*glint(j),1.49*glint(i)])
      }
      panel(lip(i),lip(j),dial(j),dial(i),0xbc8244,
        [1.28*glint(i),1.28*glint(j),.32,.32])
    }
    // The overhang shades the perimeter. Only the four longer hour
    // strokes survive the narrow pane without a flickering minute track.
    for(let i=0;i<divisions;i+=2){
      panel(onClock(0,0,.048),dial(i),dial(i+1),dial(i+2),0xd9caad,
        [1.04,.56,.56,.56])
    }
    // The clock glass resolves the four marks and two hands in the
    // room shader. Only the raised brass spindle breaks its surface.
    const pin=(i:number)=>{
      const a=i*Math.PI/(b.low?2:3)
      return onClock(.013*Math.cos(a),.013*Math.sin(a),.055)
    }
    if(b.low)panel(pin(0),pin(1),pin(2),pin(3),brass,[1.56,.74,.65,.97])
    else for(let i=0;i<6;i+=2){
      panel(onClock(0,0,.059),pin(i),pin(i+1),pin(i+2),0xad763e,[1.67,.88,.62,.88])
    }

    // The descending rail is behind the entire sweep of the hand.
    // Its pitch changes in projection as the camera moves up the quay.
    const post=(t:number,u:number,v:number,w:number):Point=>
      [-.465+1.125*t+u,-.046-.352*t+v,-.765-.545*t+w]
    const turn=(t:number,r:number,y:number,h:number)=>{
      const [x,,z]=post(t,0,0,0)
      const at=(u:number,w:number,a:number):Point=>[x+u,a,z+w]
      panel(at(-r,r,y),at(r,r,y),at(r,r,h),at(-r,r,h),oak,[.77,.81,1.04,.99])
      for(const s of [-1,1]){
        if(s<0 && (t===0 ? h===.045 : b.low))continue
        panel(at(s*r,-r,y),at(s*r,r,y),at(s*r,r,h),at(s*r,-r,h),endgrain)
      }
      if(t===0 && (b.low||h>.045))
        panel(at(-r,r,h),at(r,r,h),at(r,-r,h),at(-r,-r,h),0xa87850)
    }
    turn(0,.041,floor,.045)
    if(!b.low)turn(0,.062,.045,.075)
    const n=b.low?4:7
    for(let i=1;i<=n;i++){
      const t=i/n
      turn(t,i===n?.029:.017,floor,post(t,0,-.022,0)[1])
    }
    const rail=(t:number,v:number,w:number)=>post(t,0,v,w)
    for(const s of [1,-1]){
      const v=.031*s
      panel(rail(0,v,.036),rail(1,v,.036),rail(1,v,-.036),rail(0,v,-.036),s>0?0xb07c50:endgrain)
    }
    panel(rail(0,-.031,.036),rail(1,-.031,.036),rail(1,.031,.036),rail(0,.031,.036),oak)
    if(!b.low){
      // A partly open door on the return gives the occupied landing
      // a second visible corner, away from the answering silhouette.
      face(.51,1.258,floor,.765,back+.024,0x49352d)
      face(.468,.51,floor,.765,back+.055,oak)
      face(.468,1.30,.765,.815,back+.055,oak)
      face(1.258,1.30,floor,.765,back+.055,oak)
      panel([.713,floor,-1.478],[1.258,floor,back+.053],[1.258,.755,back+.053],
        [.713,.755,-1.478],0x6c5246)
      face(.693,.713,floor,.755,-1.478,0xae805c)
    }
    return
  }

  // The bed stands crosswise under the eaves, with a single pillow
  // tucked against the headboard and a folded blanket by the pillow.
  const foot=-1.26,headboard=.71,hem=-.978
  flat(foot,headboard,-.04,-1.86,hem,0x698987)
  face(foot,headboard,floor,-.203,hem-.035,endgrain)
  const folds=b.low?[foot,-.16,.42,headboard]:[foot,-.82,-.61,-.308,-.16,.106,.24,.42,.561,headboard]
  const edge=(i:number):Point=>[folds[i],-.276+.024*Math.sin(i*2.71),hem+.013*Math.cos(i*2.64)]
  for(let j=1;j<folds.length;j++){
    const a=folds[j-1],d=folds[j]
    panel(edge(j-1),edge(j),[d,-.04,hem],[a,-.04,hem],0x547779,[.78,.85,1.05,.97])
  }
  panel([headboard,floor,-1.86],[headboard,floor,hem],[headboard,.206,hem],[headboard,.206,-1.86],oak)
  face(.668,.738,floor,.248,hem+.018,oak)
  const pillow=b.low?[[.156,-.04],[.342,.068],[.642,.033],[.661,-.04]]:
    [[.156,-.04],[.192,.015],[.298,.069],[.503,.058],[.605,.083],[.642,.033],[.661,-.04]]
  for(let j=1;j<pillow.length;j++){
    const [a,h]=pillow[j-1],[c,k]=pillow[j]
    panel([a,h,-1.787],[c,k,-1.787],[c,k,-1.11],[a,h,-1.11],0xe1d4b9,[.91,.99,1.04,.97])
    b.tri([a,h,-1.11],[c,k,-1.11],[.39,-.04,-1.11],0xc5b69e,'home')
  }
  // The blanket turns over the quilt and sags between the two folds.
  // A narrow bound hem rolls back into the shadow under its stitching.
  const linen=(x:number,j:number):Point=>{
    const t=x+.043, tuck=Math.cos(31*t)
    if(j===0)return [x-.031,-.019,-1.829]
    if(j===1)return [x,-.012+.027*t,hem-.037]
    if(j===2)return [x+.003,-.047+.016*t,hem+.038+.007*tuck]
    const y=-.292+.087*t+.021*Math.sin(20*t),z=hem+.056+.024*tuck
    if(j===3)return [x+.025,y,z]
    if(j===4)return [x+.026,y-.014,z+.004]
    return [x+.026,y-.021,z-.004]
  }
  const widths=b.low?[-.365,-.053,.131]:[-.365,-.231,-.136,-.053,.045,.131]
  for(let i=1;i<widths.length;i++)for(let j=0;j<(b.low?4:5);j++){
    const a=widths[i-1],c=widths[i]
    const hue=j===4?0x96826c:j===3?0x95a09a:0xcfbea5
    const fall=i%2?[.91,1.02,.96,.78]:[1.02,.91,.78,.96]
    panel(linen(a,j),linen(c,j),linen(c,j+1),linen(a,j+1),hue,fall)
  }

  // The framed print and its sailing boat belong to the back wall.
  // Keep a wide moulding so its silhouette survives the far approach.
  face(-.275,.155,.237,.523,back+.029,endgrain)
  face(-.248,.128,.263,.497,back+.033,0xb6ada0)
  face(-.248,.128,.263,.321,back+.036,0x4d6e76)
  b.tri([-.079,.337,back+.040],[-.079,.462,back+.040],[-.189,.337,back+.040],0xf3dcab,'home')
  b.tri([-.065,.337,back+.040],[-.065,.437,back+.040],[.026,.337,back+.040],0x894632,'home')
  panel([-.147,.312,back+.042],[-.016,.312,back+.042],[.031,.329,back+.042],
    [-.184,.329,back+.042],0x442c25)
  if(!b.low){
    for(const y of [.237,.523])flat(-.275,.155,y,back,back+.029,oak)
    for(const x of [-.275,.155]){
      panel([x,.237,back],[x,.237,back+.029],[x,.523,back+.029],[x,.523,back],oak)
    }
  }

  // The lamp foot bears on a projecting oak top. The rubbed edge
  // catches the light before the darker boards below.
  flat(-.38,.026,-.19,-.82,-.463,0x996949)
  panel([-.38,-.19,-.463],[.026,-.19,-.463],[.026,-.198,-.455],[-.38,-.198,-.455],0xb07c53)
  face(-.38,.026,b.low?-.226:-.218,-.198,-.455,oak,[.82,.73,.94,1.02])
  if(!b.low){
    panel([-.38,-.218,-.455],[.026,-.218,-.455],[.026,-.226,-.463],[-.38,-.226,-.463],endgrain)
    for(const x of [-.38,.026]){
      panel([x,-.226,-.82],[x,-.226,-.463],[x,-.19,-.463],[x,-.19,-.82],endgrain)
      panel([x,-.226,-.463],[x,-.218,-.455],[x,-.198,-.455],[x,-.19,-.463],endgrain)
    }
  }
  face(-.359,.005,floor,-.226,-.474,0x5f3d29,[.73,.74,.89,.94])
  for(const x of [-.359,.005]){
    panel([x,floor,-.81],[x,floor,-.474],[x,-.19,-.474],[x,-.19,-.81],endgrain)
  }
  face(-.342,-.012,-.354,-.246,-.462,0x895437,[.91,.77,.89,.96])
  if(!b.low){
    const bevel=(i:number,f:number):Point=>[
      -.177+(i===1||i===2?1:-1)*(.165+.007*f),
      -.30+(i>=2?1:-1)*(.054+.007*f),-.462-.012*f
    ]
    for(let i=0;i<4;i++){
      const j=(i+1)%4
      panel(bevel(i,0),bevel(j,0),bevel(j,1),bevel(i,1),i===2?0xac6d49:endgrain)
    }
  }
  // Pressed brass cup with a shallow hollow under its lower lip.
  const steps=b.low?3:5
  const pull=(i:number,lip:boolean):Point=>{
    const a=Math.PI*(i/steps-.5), arch=Math.cos(a)
    return [-.177+(lip?.047:.055)*Math.sin(a),-.312+(lip?.006:.038)*arch,
      lip?-.449+.013*arch:-.462]
  }
  face(-.221,-.133,-.316,-.304,-.457,0x41271c)
  for(let i=0;i<steps;i++){
    panel(pull(i,false),pull(i+1,false),pull(i+1,true),pull(i,true),0xb47a3d,[.81,.74,.96,1.05])
  }

  // A rooted cutting occupies the inside edge of the sill.
  flat(-.345,.345,-.479,-.414,-.210,0xaa8261)
  // The lip is turned out of the wall of the pot. Keep the widest
  // point in the band of returned light above the clay's own shadow.
  const pot=(i:number,r:number,y:number):Point=>{
    const t=i*Math.PI*2/sides
    return [.14+r*Math.cos(t),y,-.321+r*Math.sin(t)]
  }
  const clay=(r:number,y:number,s:number,h:number,c:number)=>{
    for(let i=0;i<sides;i++){
      // The rear facets of the foot, body and upright rim face away
      // from every corner of the opening. The return at the lip can show.
      if(b.low?i===4:(i===6||i===7)&&(y<=-.469||y===-.354))continue
      panel(pot(i,r,y),pot(i+1,r,y),pot(i+1,s,h),pot(i,s,h),c,[.85,.89,.98,1])
    }
  }
  if(b.low)clay(.044,-.479,.058,-.361,0xb5633c)
  else{
    clay(.044,-.479,.046,-.469,0x81462c)
    clay(.046,-.469,.058,-.361,0xb5633c)
  }
  clay(.058,-.361,.068,-.354,0x8a432b)
  const lip=b.low?.067:.059
  clay(.068,-.354,.067,b.low?-.328:-.335,0xc67047)
  if(!b.low)clay(.067,-.335,lip,-.328,0xdd8962)
  for(let i=1;i<sides-1;i++){
    b.tri(pot(0,lip,-.328),pot(i,lip,-.328),pot(i+1,lip,-.328),0x403229,'home')
  }

  // Trace each petiole from the soil into a cupped blade. Vary the
  // tilt of the blades so the cutting keeps its gaps from the stairs.
  const leaf=(x:number,y:number,z:number,a:number,length:number,width:number,roll:number,c:number)=>{
    const root=.14+.28*(x-.14), depth=-.321+.24*(z+.321)
    const stalk=(t:number,s:number):Point=>[
      root+(x-root)*t*t+s*(.0054-.0018*t),-.338+(y+.338)*t,
      depth+(z-depth)*t-.009*Math.sin(t*Math.PI)
    ]
    const shoot=(u:number,v:number)=>
      panel(stalk(u,-1),stalk(u,1),stalk(v,1),stalk(v,-1),0x586235,[.89,.97,1.03,.95])
    if(b.low)shoot(0,1)
    else {shoot(0,.54);shoot(.54,1)}
    const ca=Math.cos(a),sa=Math.sin(a)
    const at=(t:number,w:number,h:number):Point=>[
      x+length*t*sa+width*w*ca,y+length*t*ca-width*w*sa,z+width*w*roll+h
    ]
    const centre=at(.42,0,.013)
    const n=b.low?6:10
    const edge=(i:number):Point=>{
      const arc=2*Math.PI*i/n,t=.5-.5*Math.cos(arc)
      const w=Math.sin(arc)*(1.17-.39*t)
      return at(t,w,-.014*t+.006*w*w)
    }
    for(let i=0;i<n;i+=2){
      const shade=i<n*.5?.93:.75
      panel(centre,edge(i),edge(i+1),edge(i+2),c,[1.07,shade,shade+.063,shade])
    }
  }
  leaf(.162,-.233,-.329,.56,.092,.032,.47,0x78904a)
  leaf(.114,-.247,-.317,-.86,.081,.031,-.57,0x61773e)
  leaf(.144,-.205,-.35,-.28,.076,.029,.19,0x8c9a52)
  leaf(.162,-.272,-.291,1.29,.071,.024,-.32,0x698141)
  leaf(.127,-.271,-.28,-1.27,.064,.026,.5,0x849549)
  if(!b.low){
    leaf(.14,-.229,-.285,-2.81,.062,.021,-.3,0x61773f)
    leaf(.118,-.284,-.351,-1.88,.059,.023,.73,0x4e6638)
  }
}
