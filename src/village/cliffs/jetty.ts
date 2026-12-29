import type { Batch, Point } from '../batch'

const { sin,cos,PI }=Math
const tar=0x553e35, strap=0x61453b, scale=0x382f34, head=0xab8e6c

// Split off the sharp end grain from the long worn arrises. The same
// section makes the braces, the ladder cheeks and the sawn oak rungs.
function timber(b:Batch, a:Point, d:Point, width:number, depth:number,
                color:number, worn=false, ends:boolean|'head'=false) {
  const dx=d[0]-a[0],dy=d[1]-a[1],length=Math.hypot(dx,dy)
  const half=width*.5, lip=depth*.5, cut=Math.min(half,lip)*(worn?.43:.29)
  const section=b.low&&!worn ?
    [[-half,lip],[half,lip],[half,-lip],[-half,-lip]] :
    [[-half+cut,lip],[half-cut,lip],[half,lip-cut],[half,-lip+cut],
     [half-cut,-lip],[-half+cut,-lip],[-half,-lip+cut],[-half,lip-cut]]
  const contour=(p:Point)=>section.map(([r,z]):Point=>[p[0]-dy*r/length,p[1]+dx*r/length,p[2]+z])
  const at=contour(a),to=contour(d)
  // Occlusion at both mortises, with daylight on the worn centre.
  const mid=!b.low&&width>.18?contour([(a[0]+d[0])/2,(a[1]+d[1])/2,(a[2]+d[2])/2]):null
  const n=section.length
  for(let i=0;i<n;i++){
    const next=(i+1)%n
    const tone=n===4?1:i%2?1.27:i===2?1.11:.96
    if(mid) {
      b.panel(at[i],mid[i],mid[next],at[next],color,
        [.53*tone,tone,1.19*tone,.74*tone],'joinery')
      b.panel(mid[i],to[i],to[next],mid[next],color,
        [tone,.41*tone,.59*tone,1.19*tone],'joinery')
    } else b.panel(at[i],to[i],to[next],at[next],color,
      [.72*tone,.83*tone,tone,1.08*tone],'joinery')
  }
  // Both ends of the ladder stiles show. The sister's foot is buried.
  if(ends)for(let j=1;j<n-1;j++) {
    if(ends===true)b.tri(at[0],at[j],at[j+1],tar,'joinery')
    b.tri(to[0],to[j+1],to[j],0x997255,'joinery')
  }
}

// The washer, nut and crown are joined sections on the existing iron
// channel. The concealed back of the washer beds into the beam.
function pin(b:Batch,x:number,y:number,z:number,r:number) {
  b.markMetal(()=>{
    if(b.low) {
      const tip:Point=[x,y,z+.52*r]
      for(let j=0;j<4;j++){
        const a=j*PI*.5+.31
        b.tri([x+r*sin(a),y-r*cos(a),z-.33*r],[x+r*cos(a),y+r*sin(a),z-.33*r],tip,j%2?strap:head,'joinery')
      }
      return
    }
    const n=6
    const angle=sin(x*9.5+y)*.46
    let last=-1
    const edge:Point[]=[], gain:number[]=[]
    for(const [d,rad,c] of [[-.36,1.33,scale],[.05,1.21,strap],[.5,.68,head]]){
      for(let j=0;j<n;j++){
        const a=2*PI*j/n+angle
        edge[j]=[x+r*rad*sin(a),y-r*rad*cos(a),z+d*r]
        gain[j]=.91-.32*cos(a)
      }
      last=b.ring(edge,last,c,gain)
    }
    for(let i=1;i<n-1;i++)b.tri(edge[0],edge[i],edge[i+1],head,'joinery')
  })
}

// Keep piles plumb under the deck and let the foot lean into the seabed.
// Each iron hoop follows the changing section of its own weathered shaft.
export function bent(b:Batch,x:number,z:number,top:number,color:number,rake:number,outer:boolean,repair:boolean){
  const n=b.low?8:x<2?9:11
  const phase=x*7.26
  const cx=(y:number)=>x+(3.74-y)*rake
  const heavy=outer||x< -3
  const radius=(h:number)=>.15+(heavy?.016:.008)*(top-h)
  const edge:Point[]=[],gain:number[]=[]
  function section(y:number,r:number,light:number,iron=false){
    for(let j=0;j<n;j++){
      const a=PI*2*j/n+.11*sin(phase)
      const worn=.023*sin(phase+3*a)+.029*sin(5*a+1.45*phase)-.014*sin(2*a+y*.56)
      const k=r*(1+worn*(iron?.28:1))
      edge[j]=[cx(y)+k*sin(a),y,z+k*cos(a)]
      gain[j]=light*(.93+.14*sin(phase+3*a+y*.13)+.07*cos(8*a+phase))
    }
  }
  // Project grain separately on each face. A single projection would
  // stretch the fibres to stripes where the round timber turns away.
  const line=1.44+.083*sin(phase)
  const levels=b.low ? [[-3.4,.4],[line,.67],[3.4,.87],[top,1.11]]:
    [[-3.4,.4],[.78,.64],[line,.61],[2.27,1.38],[3.4,.58],[top,1.11]]
  section(-3.4,radius(-3.4),.4)
  for(let k=1;k<levels.length;k++){
    const from=edge.slice(),shade=gain.slice()
    const [y,light]=levels[k]
    section(y,radius(y),light)
    for(let j=0;j<n;j++){
      const next=(j+1)%n
      b.panel(from[j],from[next],edge[next],edge[j],color,[shade[j],shade[next],gain[next],gain[j]],'joinery')
    }
    b.smoothMetalRing(n,k>1)
  }
  // A single bevel closes the sawn head against the actual outside
  // contour. The top has separate end grain and no buried underside.
  const rim=edge.slice()
  section(top+.03,.137,1)
  for(let j=0;j<n;j++){
    const k=(j+1)%n
    b.panel(rim[j],rim[k],edge[k],edge[j],color,[1,1,1.36,1.36],'joinery')
  }
  for(let j=1;j<n-1;j++)b.tri(edge[0],edge[j],edge[j+1],0x9f8268,'joinery')
  b.markMetal(()=>{
    const bands=heavy?[line,3.392,top-.094]:[line,top-.094]
    if(!b.low && heavy)bands.push(3.596)
    for(const y of bands) {
      const r=radius(y)+.02
      let last=-1
      const profile=b.low||y>3&&y<4?
        [[-.055,r,scale,.73],[.035,r,strap,1.13],[.047,r-.027,0x987456,1.04]]:
        [[-.055,r,scale,.73],[.029,r,strap,1.18],[.046,r-.007,0x9b7a59,1.18],[.047,r-.027,strap,.86]]
      for(const [offset,rad,c,g] of profile){
        section(y+offset,rad,g,true)
        last=b.ring(edge,last,c,gain)
      }
    }
  })
  for(const h of [line,3.392]){
    const bearing=heavy||h<2?.018:0
    pin(b,cx(h),h,z+radius(h)+bearing,h<2?.038:.046)
  }
  if(repair){
    // The old round pile remains in service. Its square sister picks
    // up the stringer alongside it, with two bolted iron fishplates.
    timber(b,[cx(-3.4)+.29,-3.4,z],[cx(3.62)+.29,3.62,z],.253,.302,0xa58160,false,'head')
    for(const h of [1.88,3.19]){
      const u=cx(h)
      b.markMetal(()=>b.box(u+.15,h,z+.153,.459,.113,.044,strap,0,0,0,'joinery'))
      pin(b,u,h,z+.175,.033)
      pin(b,u+.29,h,z+.175,.033)
    }
  }
  // An outboard knee bears the joist back to the wall. The last joist
  // at the crane overhangs the wall and bears on a transverse header.
  const front=z+.1, end=-64.025
  b.box(x,3.461,(end+front)/2,.252,.265,front-end,tar,0,0,0,'joinery')
  if(x< -6)b.box(-5.99,3.275,-63.914,1.83,.204,.208,0x695042,0,0,0,'joinery')
  if(outer||!b.low){
    b.push(x,0,z,PI/2)
    timber(b,[.04,2.47,0],[1.04,3.44,0],.173,.147,0x846450)
    if(outer) {
      b.markMetal(()=>b.box(.906,3.442,0,.097,.284,.278,strap,0,0,0,'joinery'))
      pin(b,.906,3.459,.14,.034)
      b.push(0,0,0,PI)
      pin(b,-.906,3.459,.14,.034)
      b.pop()
    }
    b.pop()
  }
}

// The crane needs a full cross, the market a low continuous wale at the
// ladder, and the narrower east extension a long brace across two bays.
export function bay(b:Batch,x:number,span:number,z:number,i:number,ladder:number,color:number){
  const end=x+span, face=z+.819, headY=3.463
  const west=ladder===0, market=ladder===2
  const foot=(u:number)=>1.44+.083*sin(u*7.26)
  function knee(left:boolean,h:number,reach:number){
    const u=left?x:end
    timber(b,[u,h,face],[u+(left?reach:-reach),3.477,z+.746],.182,.156,color)
  }
  if(market&&i===0){
    timber(b,[x,1.428,face],[x+3*span,1.428,face],.226,.158,0x816556)
  }
  if(i===ladder){
    // A sill takes the lower ladder brackets on all three slips.
    if(!market)timber(b,[x,1.428,face],[end,1.428,face],.183,.152,0x745340)
    knee(true,2.58,.55)
    knee(false,2.58,.55)
  }else if(west&&i===1){
    timber(b,[x,foot(x),face],[end,headY,face],.224,.18,color)
    timber(b,[x,headY,face-.084],[end,foot(end),face-.084],.195,.169,tar)
    pin(b,x+span*.5,(foot(x)+foot(end)+2*headY)/4,face+.09,.049)
  }else if((west&&i===3)||(market&&i===0)){
    timber(b,[x,foot(x),face],[end,headY,face],.196,.176,color)
  }else if(!west&&!market&&i>=2){
    if(i===2){
      const last=x+span*2
      timber(b,[x,headY,z+.718],[last,foot(last),z+.718],.202,.168,0x7a5641)
    }else knee(false,2.33,.85)
  }else{
    // Short knees leave the net sheds clear. The return against the
    // landing carries a deeper knee under the outboard joist.
    const returnBay=market&&i===3
    knee(!west&&!market,returnBay?1.96:2.51,returnBay?1.13:.76)
    if(west&&i===2)knee(true,2.47,.69)
  }
}

// Extra rungs on the eastern ladder serve lower tides. The western one
// ends just above the rock shelf. Brackets return to a matching timber.
export function tideLadder(b:Batch,x:number,z:number,rails:number[],rungs:number[]){
  const count=x<0?11:x<20?14:16
  const first=3.939-.298*(count-1)
  const reach=(y:number)=>z+1.182+.066*(3.88-y)
  for(let side=0;side<2;side++){
    const u=x+(side?1:-1)*.295
    timber(b,[u,first-.153,reach(first-.153)],[u,4.395,reach(4.395)],.094,.121,rails[side],true,true)
    b.markMetal(()=>{
      for(const y of [1.428,3.49,3.845]){
        const back=z+.842, front=reach(y)+.077
        b.box(u,y,(front+back)/2,.116,.083,front-back,strap,0,0,0,'joinery')
      }
    })
    for(const y of [1.428,3.49,3.845])pin(b,u,y,reach(y)+.076,.029)
  }
  for(let j=0;j<count;j++){
    // The tenon bed is inside each rail, including the projecting toe.
    const y=first+j*.298,h=reach(y)+.003
    timber(b,[x-.296,y,h],[x+.296,y,h],.08,.102,rungs[(j+24-count)%12],!b.low)
  }
}
