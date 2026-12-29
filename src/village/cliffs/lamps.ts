import type { Batch, Point } from '../batch'

const iron=0x303638, bronze=0xb6804a, edge=0xc29559, pitch=0x1e232b, oxide=0x555648
const casting={
  iron:0x203943,oxide:0x405b5b,copper:0x654f3e,bronze:0x806948,edge:0xae8d5a,
  enamel:0x32535b,verdigris:0x456565,flue:0x101418,
}
const tau=Math.PI*2
const brass=0xd0a060, soot=0x1e2024, copper=0x775032, patina=0x426462

// Profile coordinates in millimetres. The colour belongs to the strip
// *ending* at that ring. The last two gains follow the profile from the
// preceding ring to this one, including the returns underneath each lip.
type Ring = [height:number,radius:number,tint:number,cut?:number,from?:number,to?:number]
function turn(b:Batch, sides:number, phase:number, profile:Ring[], post=0) {
  const vx:number[]=[],vz:number[]=[],streak:number[]=[]
  for(let i=0;i<sides;i++){
    const angle=phase+tau*i/sides
    vx.push(Math.sin(angle));vz.push(Math.cos(angle))
    streak.push(post ? .87+.20*Math.sin(2*angle+post)+.11*Math.cos(angle-post)
      : .892+.138*Math.sin(i*5.72+.14))
  }
  let last:Point[]=[],accepted=0
  const low:number[]=[],high:number[]=[]
  for(let k=0;k<profile.length;k++){
    const [height,radius,tint,cut=0,from=1,to=1]=profile[k]
    // Keep both ends of a contour and every fold of the hexagonal shade.
    if(b.low&&sides!==6&&k&&k<profile.length-1){
      const [previousY,previousR]=profile[accepted]
      if(Math.abs(height-previousY)+Math.abs(radius-previousR)<15)continue
    }
    accepted=k
    const rim:Point[]=[]
    for(let i=0;i<sides;i++){
      const r=(radius-(cut&&i%3===1?cut:0))*.001
      rim.push([vx[i]*r,height*.001,vz[i]*r])
      const age=streak[i]+.072*Math.cos(height*.039+i*1.7)
      const flute=cut&&i%3===1
      low[i]=from*age*(flute?.34:.93)
      high[i]=to*age*(flute?.48:cut&&i%3===2?1.45:post&&(tint===casting.edge||tint===brass)?1.28:1.13)
    }
    if(last.length){
      if(sides===6){
        for(let i=0;i<sides;i++){
          const j=(i+1)%sides
          // Keep rain streaks on one facet through the successive folds.
          // A bare seam weathers to green where the paint stays damp.
          const wet=streak[i]<.75
          let coat=tint
          if(post&&tint===casting.copper)coat=wet?patina:streak[i]>1.08?copper:tint
          if(post&&tint===casting.enamel)coat=wet?casting.verdigris:streak[i]>1.03?0x27474c:tint
          if(post&&tint===casting.edge&&wet)coat=casting.bronze
          b.panel(last[i],last[j],rim[j],rim[i],coat,
            post?[.76*low[i],low[j],high[j],high[i]]:[low[i],low[i],high[i],high[i]],'joinery')
        }
      }else{
        // Share the circles around a turned fitting. Start the next strip
        // separately so that the stepped lips keep a hard edge.
        const start=b.ring(last,-1,tint,low)
        b.ring(rim,start,tint,high)
      }
    }
    last=rim
  }
}

// Cold bent round stock, measured in millimetres like the pressed tin.
function bow(b:Batch,path:number[][],depth:number,radius:number,tint:number){
  const n=b.low?4:6,light=Array<number>(n).fill(1)
  let last=-1
  for(let i=0;i<path.length;i++){
    const [x,y]=path[i],a=path[Math.max(0,i-1)],c=path[Math.min(path.length-1,i+1)]
    const t=Math.atan2(c[1]-a[1],c[0]-a[0])
    const rim:Point[]=[]
    for(let j=0;j<n;j++){
      const phase=-j*tau/n,s=radius*Math.sin(phase)
      rim.push([.001*(x-s*Math.sin(t)),.001*(y+s*Math.cos(t)),.001*(depth+radius*Math.cos(phase))])
    }
    last=b.ring(rim,last,tint,light)
  }
}

function burner(b:Batch,x:number,z:number){
  const phase=.37*x+.59*z
  // Soot collects behind the tabs. The rubbed roll of the gallery is
  // the only clean brass this close to the jet.
  const cup:Ring[]=[
    [-171,82,pitch],[-157,80,casting.iron,0,.38,1],[-150,69,casting.bronze],[-150,30,soot,0,.86,.3],
    [-126,27,casting.flue],[-126,57,soot],[-118,62,casting.copper],[-113,57,brass,0,.42,1],
    [-115,18,casting.copper,0,1,.24],[-92,15,casting.flue],[-86,5,b.low?soot:casting.bronze],
  ]
  turn(b,b.low?6:10,phase,b.low?cup.filter((_,i)=>i!==1&&i!==6&&i!==9):cup)

  // Gaps between the five folded tabs admit air beneath the lip.
  for(let i=0;i<5;i++){
    b.push(0,0,0,phase+tau*i/5)
    const foot:Point=[.009,-.151,.057],head:Point=[.009,-.125,.047]
    b.panel([-.012,-.151,.057],foot,head,[-.012,-.125,.047],
      casting.bronze,[.46,1.23,.72,.3],'joinery')
    if(!b.low)b.quad(foot,[.013,-.151,.052],[.013,-.125,.042],head,edge,'joinery')
    b.pop()
  }

  // Only the hot root is opaque. The moving flame starts on this seat.
  const n=b.low?4:6
  const ember=(i:number,r:number,y:number):Point=>
    [r*Math.sin(tau*i/n),y,r*Math.cos(tau*i/n)]
  for(let i=0;i<n;i++){
    const j=(i+1)%n
    const l=ember(i,.005,-.079),r=ember(j,.005,-.079)
    b.panel(ember(i,.008,-.086),ember(j,.008,-.086),r,l,0xffb860,[.53,.53,1,1],'lit')
    b.tri(l,r,[0,-.076,0],0xffcf87,'lit')
  }
}

function landingLight(b:Batch,x:number,y:number,z:number,h:number) {
  const {iron,oxide,copper,bronze,edge,enamel,flue}=casting
  const fine=!b.low, n=fine?24:12
  b.push(x,y,z,0)
  const neck=1000*h
  // The raised flutes are part of the stem. Their root swells around
  // the socket in the stone cap and ends in a rolled ferrule.
  turn(b,n,0,[
    [0,180,pitch],[7,180,pitch,0,.23,.51],[17,174,iron],[22,162,oxide],[38,157,iron],
    [43,157,oxide],[46,151,pitch],[60,151,iron],[66,149,oxide],
    [72,142,iron],[78,141,copper],[84,136,bronze],[91,136,patina],
    [97,129,oxide],[110,117,iron],[123,115,pitch],[132,117,copper],
    [138,117,bronze],[144,114,oxide],[163,112,iron,8,.44,.86],[301,96,enamel,9,1,.72],
    [326,92,oxide,6],[338,89,iron],[345,92,patina],[354,92,oxide],
    [362,85,iron],[373,75,pitch],[399,70,iron],[414,76,oxide],
    [425,82,iron],[436,82,copper],[442,82,brass],[450,80,bronze],
    [460,69,patina],[465,63,iron],[496,61,pitch],[506,67,iron],
    [516,71,oxide],[526,72,copper],[530,72,edge],[536,69,bronze],
    [540,64,pitch],[556,60,iron,4,.32,1],[neck-510,46,enamel,4,1,.69],[neck-494,46,iron],
    [neck-489,51,copper],[neck-482,54,brass],[neck-475,54,bronze],
    [neck-461,50,pitch],[neck-438,55,iron],[neck-423,54,oxide],
    [neck-412,61,edge],[neck-403,61,bronze],[neck-394,53,copper],
    [neck-378,55,iron],[neck-351,68,iron],[neck-337,71,patina],
    [neck-324,84,oxide],[neck-317,87,pitch],[neck-309,93,bronze],
    [neck-301,93,copper],[neck-274,78,iron],
  ],x)
  // Only the dark mouth of the slot shows on each screw head.
  function slot(v:number,r:number,a:number) {
    const c=Math.cos(a),s=Math.sin(a)
    const end=(u:number,w:number):Point=>[u*c-w*s,v+u*s+w*c,r]
    b.quad(end(-.007,-.001),end(.007,-.001),end(.007,.001),end(-.007,.001),pitch,'joinery')
  }
  for(let i=0;i<(fine?8:4);i++) {
    b.push(0,0,0,tau*i/(fine?8:4))
    b.cyl(0,.091,.132,.016,.016,.014,pitch,7,Math.PI/2,0,0,'joinery')
    b.cyl(0,.091,.145,.010,.013,.016,i%3?bronze:patina,6,Math.PI/2,0,0,'joinery')
    if(fine) {
      slot(.091,.1536,.71*i)
      b.cyl(0,.386,.074,.011,.015,.013,oxide,7,Math.PI/2,0,0,'joinery')
      slot(.386,.0811,.47*i)
    }
    b.pop()
  }
  b.push(0,h,0,0)
  if(fine){
    // The short square spindle ends in a flat gas key facing the steps.
    b.push(0,-.345,0,x<15?1.12:-.97)
    b.box(0,0,.088,.015,.056,.015,iron,Math.PI/2,0,0,'joinery',0)
    b.box(0,0,.116,.024,.061,.013,0x82603d,0,0,x<15?.41:-.36,'joinery')
    b.pop()
  }
  // A dark rebate between the two rolled edges of the gallery tray.
  turn(b,6,.228,[
    [-291,63,pitch],[-270,99,pitch],[-243,126,iron],[-224,170,enamel,0,.65,1.15],
    [-222,180,copper],[-216,184,edge],[-204,184,enamel],[-197,177,oxide],
    [-192,164,flue],[-184,176,iron,0,.28,.74],[-171,175,copper],[-164,166,bronze],
    [-167,136,pitch],[-168,66,iron,0,.82,.23],
  ],x)
  burner(b,x,z)

  // One folded section encloses both glass edges. The narrow return
  // faces the flame. Both ends finish inside the fastened collars.
  const slope=26/173, rake=Math.atan(slope)
  const rib=fine?[[-10,-9],[-10,10],[-4,15],[4,15],[10,10],[10,-9],[6,-17],[-6,-17]]
    :[[-10,-16],[-10,10],[-4,15],[4,15],[10,10],[10,-16]]
  const rail=(v:number):Point[]=>rib.map(([w,d])=>[w*.001,v,.176+v*slope+d*.001])
  const foot=rail(-.15), head=rail(.15)
  for(let j=0;j<6;j++){
    b.push(0,0,0,j*tau/6+.228)
    const salt=Math.sin(x+4.6*j)>.55
    for(let k=0;k<rib.length;k++) {
      const m=(k+1)%rib.length
      const tint=k===2?(salt?patina:copper):k===rib.length-2?bronze:k===1?oxide:k===3?bronze:iron
      b.panel(foot[k],foot[m],head[m],head[k],tint,[.48,1.26,.76,.29],'joinery')
    }
    for(const sign of [-1,1]) {
      const v=.153*sign, r=.176+v*slope
      const ear=j===0?1:j===1?-1:0
      b.box(.002*ear,v,r-.001,ear?.035:.028,.044,.038,salt?oxide:iron,rake,0,0,'joinery')
      b.cyl(0,v,r+.021,.008,.011,.014,sign>0?bronze:edge,5,Math.PI/2,0,0,'joinery')
      if(ear) {
        // The pin runs into the projecting ear at the same rake as
        // the glazing. Its black keeper divides the two brass leaves.
        const u=sign*.11, d=.18+u*slope
        b.cyl(ear*.016,u,d,.009,.009,.046,0x936a43,6,rake,0,0,'joinery')
        b.cyl(ear*.016,u,d,.011,.011,.009,pitch,6,rake,0,0,'joinery')
      }
    }
    b.pop()
  }
  // Keep the polished thread on the outboard edge of the drip lip.
  turn(b,6,.228,[
    [177,1,soot],[178,68,flue],[171,204,soot],[174,214,copper],[183,217,iron],
    [188,230,iron,0,.28,.89],[191,235,bronze],[198,236,edge,0,.56,1],[204,231,copper],
    [207,226,flue],[214,219,patina],[228,188,enamel,0,.57,1],[248,157,enamel,0,1.19,.97],
    [273,133,enamel,0,1.11,.71],[285,126,enamel,0,.86,.32],[289,130,iron],[295,130,bronze],
    [301,124,copper],[311,107,enamel],[319,94,iron],[321,66,soot],
  ],x)
  const fold=fine?[[-7,-6],[-4,5],[4,5],[7,-6]]:[[-7,-6],[0,5],[7,-6]]
  const seam=[[202,225],[214,219],[228,188],[248,157],[273,133],[285,126],[292,122]]
    .map(([v,r])=>fold.map(([u,d]):Point=>[u*.001,v*.001,(r+d)*.001]))
  for(let j=0;j<6;j++){
    b.push(0,0,0,j*tau/6+.228)
    // Darken the fold at the eaves where runoff collects. Let the
    // raised crown of the seam catch the light up to the upper lip.
    const worn=Math.sin(5.7*j+x)>.22
    for(let i=1;i<seam.length;i++){
      const prev=seam[i-1], line=seam[i]
      for(let k=1;k<fold.length;k++){
        const tint=i<=2&&worn?patina:k===2?(worn?copper:bronze):iron
        b.panel(prev[k-1],prev[k],line[k],line[k-1],tint,[.42,1.06,1.17,.48],'joinery')
      }
    }
    b.box(0,.342,.078,.015,.057,.018,worn?oxide:copper,-.078,0,0,'joinery',0)
    b.pop()
  }
  // Set the soot-black flue well behind the six rain cap supports.
  turn(b,fine?16:8,.228,[
    [310,72,soot],[320,83,oxide],[327,57,pitch],[359,54,flue,0,.82,.31],
    [360,89,pitch],[364,94,oxide],[371,95,copper],[376,88,bronze],[389,63,enamel],
    [402,45,iron],[409,35,patina],[416,34,edge],[421,23,bronze],
    [431,18,iron],[440,22,copper],[450,20,bronze],[459,12,edge],[462,2,brass],
  ],x)
  b.pop()
  b.pop()
}

function streetLight(b:Batch,x:number,y:number,z:number,h:number) {
  const {iron,oxide,copper,bronze,edge,enamel,flue}=casting
  const low=b.low, n=low?8:12, phase=.228, neck=h*1000
  b.push(x,y+h,z,0)
  // Carry the flutes up the taper, fading the relief into the turned
  // collars. The foot sinks just below the uneven top of the coping.
  const rim:Point[]=[], shade:number[]=[]
  let last=-1
  function cast(v:number,r:number,tint:number,cut=0) {
    for(let i=0;i<n;i++){
      const a=phase+i*tau/n, flute=i%(low?2:3)===1
      const radius=.001*(flute?r-cut:r)
      rim[i]=[radius*Math.sin(a),.001*(v-neck),radius*Math.cos(a)]
      shade[i]=(.93+.22*Math.sin(3*a+x)+.14*Math.cos(a+v*.019))*(cut ? flute ? .3 : 1.32 : 1)
    }
    last=b.ring(rim,last,tint,shade)
  }
  cast(-18,180,pitch)
  cast(21,179,pitch)
  if(!low)cast(38,158,oxide)
  cast(71,151,iron)
  if(!low)cast(83,143,bronze)
  cast(124,114,pitch)
  if(!low)cast(146,112,enamel,9)
  cast(318,96,enamel,9)
  if(!low)cast(340,89,oxide)
  cast(384,67,pitch)
  cast(420,84,iron)
  if(!low)cast(432,84,copper)
  cast(447,76,bronze)
  cast(464,59,iron)
  if(!low)cast(495,59,enamel,5)
  cast(neck-461,42,enamel,4)
  if(!low)cast(neck-429,48,pitch)
  cast(neck-409,55,bronze)
  if(!low)cast(neck-391,48,pitch)
  cast(neck-329,70,iron)
  if(!low)cast(neck-313,86,oxide)
  cast(neck-300,86,bronze)
  cast(neck-275,66,pitch)
  turn(b,6,phase,[
    [-309,67,pitch],[-278,95,pitch],[-241,128,iron],[-216,176,enamel,0,.67,1.13],
    [-195,176,iron],[-183,170,copper,0,.93,.29],[-166,173,bronze,0,.33,1.36],[-168,66,iron,0,.89,.25],
  ],x)
  burner(b,x,z)
  turn(b,6,phase,[
    [174,58,flue],[168,210,soot],[176,220,pitch],[194,227,iron,0,.37,.9],
    [198,233,edge],[211,229,copper,0,1,.37],[217,211,patina],[251,147,enamel,0,.64,1.15],
    [287,116,enamel,0,1.31,.41],[299,121,bronze],[320,72,oxide],[354,68,flue,0,.82,.32],
    [359,93,pitch],[371,89,bronze,0,.41,1],[394,45,enamel],[405,27,patina],[421,33,copper],
  ],x)
  // The folded rail wraps both edges of the glazing. The inside takes
  // the flame light while the narrow arris faces the weather.
  const rail=low?[[-10,-14],[-10,10],[10,10],[10,-14]]
    :[[-10,-14],[-10,6],[-4,12],[4,12],[10,6],[10,-14]]
  const point=(i:number,s:number):Point=>[rail[i][0]*.001,.173*s,(176+s*26+rail[i][1])*.001]
  const side=Math.sin(tau/6)
  const seam=(v:number,u:number,s:number):Point=>[s*.008,v*.001,(u+(s?-7:5))*.001]
  for(let j=0;j<6;j++){
    b.push(0,0,0,phase+j*tau/6)
    if(low&&!j){
      // Fold the two brass leaves over the sloping glazing rail.
      const tab=(u:number,v:number,d=.012):Point=>[u,v,.176+v*26/173+d]
      for(const sign of [-1,1]){
        const y=.102*sign, top=y+.022
        const a=tab(-.025,top), c=tab(-.006,top)
        b.quad(tab(-.025,y-.022),tab(-.006,y-.022),c,a,bronze,'joinery')
        b.quad(a,c,tab(-.006,top,-.008),tab(-.025,top,-.008),edge,'joinery')
      }
    }
    const worn=Math.sin(x+j*4.6)>.55?patina:copper
    for(let i=0;i<rail.length;i++){
      const k=(i+1)%rail.length
      b.panel(point(i,-1),point(k,-1),point(k,1),point(i,1),
        !k?bronze:i===1?worn:i===3&&!low?oxide:iron,[.48,1.27,.77,.29],'joinery')
    }
    b.tri([0,.174,.058],[0,.179,0],[side*.058,.174,.029],soot,'joinery')
    b.tri([0,.421,.033],[side*.033,.421,.0165],[0,.438,0],edge,'joinery')
    if(!low){
      // The standing seams follow both pitches. The short straps carry
      // the rain cap over the recessed black vent.
      for(const sign of [-1,1]){
        const l=Math.min(0,sign), r=Math.max(0,sign)
        const strip=(a:number,u:number,c:number,t:number)=>
          b.panel(seam(a,u,l),seam(a,u,r),seam(c,t,r),seam(c,t,l),
            sign>0?oxide:worn,sign>0?[1.28,.4,.32,1.13]:[.39,1.32,1.25,.34],'joinery')
        strip(214,211,251,147)
        strip(251,147,291,112)
        strip(316,73,357,70)
        if(!j)b.box(-.015,.102*sign,.176+.0153*sign,.021,.047,.019,
          bronze,Math.atan(52/346),0,0,'joinery')
      }
    }
    b.pop()
  }
  b.pop()
}

// Close the charred throat with a 7 mm ember. The glass carries the
// translucent flame, so only this tip interrupts the view through it.
function wickTip(b:Batch,n:number) {
  const seat=(i:number):Point=>[.005*Math.sin(.41+tau*i/n),.140,.005*Math.cos(.41+tau*i/n)]
  for(let i=0;i<n;i++)b.tri(seat(i),seat(i+1),[0,.147,0],0xff8d44,'lit')
}

// A small pressed-tin light beside the cask. The wire guard sits proud
// of the glass, and the bail ends in two hinged ears on the chimney.
function caskLight(b:Batch,x:number,y:number,z:number) {
  const n=b.low?10:20
  b.push(x,y,z,0)
  turn(b,n,.41,[
    [0,113,pitch],[6,117,oxide],[13,118,iron],[17,119,edge],[23,118,copper],
    [27,111,pitch],[35,110,iron],[45,103,iron],[54,93,bronze],
    [59,81,edge],[69,80,copper],[73,86,brass],[80,98,bronze],
    [86,79,pitch],[92,64,oxide],[100,57,copper],[103,58,edge],
    [119,54,bronze],[124,47,copper],[128,44,brass],[131,23,pitch],
    [139,15,soot],[140,5,soot],
  ])
  wickTip(b,n)
  turn(b,n,.41,[
    [320,1,soot],[321,36,soot],[318,98,pitch],[318,111,iron],[323,119,bronze],
    [333,122,edge],[339,118,copper],[345,101,iron],[357,83,iron],
    [369,68,oxide],[375,58,iron],[379,51,copper],[392,47,soot],
    [399,59,pitch],[405,63,bronze],[413,61,edge],[422,45,iron],
    [430,30,patina],[438,17,iron],[439,1,bronze],
  ])
  for(let j=0;j<4;j++){
    b.push(0,0,0,Math.PI*j*.5+.41)
    b.box(0,.202,.102,.012,.249,.016,iron,.0205,0,0,'joinery',0)
    b.box(0,.202,.1095,.005,.236,.004,bronze,.0205,0,0,'joinery',1)
    b.box(0,.081,.097,.018,.017,.025,copper,0,0,0,'joinery')
    if(!b.low)b.cyl(0,.081,.111,.005,.006,.006,bronze,8,Math.PI/2,0,0,'joinery')
    b.pop()
  }
  for(const sign of [-1,1]){
    const path=[[78,45],[105,58],[119,87],[122,121],[122,314],[115,343],[95,358],[54,360]]
    bow(b,path.map(([x,y])=>[sign*x,y]),0,11,iron)
    b.cyl(sign*.114,.347,0,.016,.020,.024,copper,10,0,0,-sign*Math.PI/2,'joinery')
    b.cyl(sign*.126,.347,0,.009,.013,.012,bronze,9,0,0,-sign*Math.PI/2,'joinery')
    if(!b.low)b.box(sign*.132,.347,0,.002,.002,.014,pitch,.19,0,0,'joinery')
  }
  const count=b.low?12:20
  const arc=Array.from({length:count+1},(_,i)=>{
    const a=i*Math.PI/count
    return [Math.cos(a)*122,371+Math.sin(a)*128]
  })
  bow(b,[[120,344],...arc,[-120,344]],0,5.8,oxide)
  bow(b,[[-32,494],[0,499],[32,494]],0,9,bronze)
  b.pop()
}

// Simpler stall lanterns. Fold the oil reservoir up under the lower
// glass edge and the bell down over the top. Both lips hide the rail ends.
function portableLight(b:Batch,x:number,y:number,z:number,yaw:number) {
  b.push(x,y,z,yaw)
  turn(b,8,.41,b.low?[
    [0,114,pitch],[30,117,iron],[64,97,iron],[81,109,bronze],
    [89,55,pitch],[123,36,copper],[140,5,soot],
  ]:[
    [0,114,pitch],[11,119,iron],[19,119,bronze],[35,113,iron],
    [61,89,oxide],[76,108,copper],[83,108,bronze],[87,55,pitch],
    [117,47,copper],[125,43,edge],[130,24,pitch],[138,17,soot],[140,5,soot],
  ])
  wickTip(b,8)
  turn(b,8,.41,b.low?[
    [320,1,soot],[317,107,soot],[334,124,bronze],
    [376,60,iron],[403,63,copper],[429,1,iron],
  ]:[
    [320,1,soot],[317,107,soot],[324,120,copper],[333,124,bronze],
    [339,117,edge],[373,62,iron],[392,54,pitch],[403,65,copper],
    [412,61,bronze],[429,1,iron],
  ])
  const worn=x>0?1:-1
  for(let j=0;j<4;j++){
    b.push(0,0,0,Math.PI*j*.5+.41)
    b.box(0,.202,.100,.011,.248,.012,j===(worn>0?0:3)?oxide:iron,.0205,0,0,'joinery',0)
    b.pop()
  }
  for(const s of [-1,1]){
    bow(b,[[82*s,44],[114*s,79],[114*s,315],[78*s,343]],0,10,iron)
    if(!b.low)b.cyl(s*.111,.344,0,.012,.016,.026,s===worn?patina:bronze,5,0,0,-s*Math.PI/2,'joinery')
  }
  bow(b,b.low?[[104,331],[99,420],[41,480],[-41,480],[-99,420],[-104,331]]:
    [[104,331],[110,384],[98,431],[67,467],[2,487],[-63,470],[-97,432],[-110,384],[-104,331]],
    0,7,oxide)
  b.pop()
}

/** The seven tall lights and two cast plinth lights share the same gas jet.
 * Keep the coloured scattering modest at the burner, where the glass itself
 * carries the light. The broad glow keeps the far shore legible. */
export function pierLight(b:Batch,x:number,y:number,z:number,h:number,upperLanding=false) {
  const u=y+h,close=y<3
  b.markMetal(()=>close?landingLight(b,x,y,z,h):streetLight(b,x,y,z,h),[x,u,z])
  b.glow(x,u,z+.199,close?1.98:upperLanding?1.51:2.6,upperLanding?0xc66823:0xe87825,false,.199)
  b.glow(x,u,z+.201,.55,0xc96825,false,.201)
  b.spill(x,u-.033,z+.039,3.36,.204)
  b.spill(x,y+.31,z+.034,2.56,.165)
  if(close)b.spill(x+(x<15?.56:-.56),y+.098,z-.415,2.38,.157)
  else b.spill(x,y-.591,z+.477,2.21,.157)
}

/** Small oil lights on the worktables, cart and casks. */
export function tableLight(b:Batch,x:number,y:number,z:number,yaw=0) {
  b.markMetal(()=>y>3&&y<4?caskLight(b,x,y,z):portableLight(b,x,y,z,yaw),[x,y+.202,z])
  b.glow(x,y+.208,z+.126,1.31,0xff7927,false,.126)
  b.spill(x,y+.256,z+.052,1.9,.44)
}
