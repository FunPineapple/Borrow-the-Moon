import type { Batch, Point } from './batch'

// Measured from the middle of the sash. The cheeks stop at the underside
// of the rafters, where the ceiling turns up towards the ridge.
function attic(b:Batch,west:boolean) {
  const lime=west?0xcab49d:0xd0be9f, wood=0x805539, crown=0xdfd0b9
  const width=.34, back=.79, floor=-.77
  const outline=(z:number,w:number,base:number,head:number):Point[]=>[
    [-w,base,z],[w,base,z],[w,head,z],[-w,head,z]]
  const box=outline(-.127,.22,-.275,.275)
  const front=outline(-.134,width,-.32,.333)
  const throat=outline(-.98,width,floor,.417)
  const inner=outline(-.98,back,floor,.417)
  const rear=outline(-1.70,back,floor,.789)
  for(let j=0;j<4;j++){
    const k=(j+1)%4
    b.panel(box[j],box[k],front[k],front[j],j===0?wood:lime,[.77,.77,.91,.91],'home')
  }
  b.panel(front[2],front[3],throat[3],throat[2],crown,[.88,.86,1,.98],'home')
  // The cheek masks its back cut and the whole far return. Even a ray
  // from the opposite lip at x=-.25 to x=.79 at full depth crosses the
  // throat at x=-.25+1.04*.98/1.70=.3495, outside the .34 half-width.
  for(const i of [0,1]){
    const j=3-i, x=front[i][0]
    b.panel(front[i],front[j],throat[j],[x,-.32,-.98],lime,[.78,.92,1,.93],'home')
    b.quad([x,-.32,-.45],[x,-.32,-.98],throat[i],[x,floor,-.45],lime,'home')
  }
  // The seat hides its own vertical drop behind the rear edge.
  b.panel(front[0],front[1],[width,-.32,-.45],[-width,-.32,-.45],wood,[.82,.79,1,.96],'home')
  b.quad([-width,floor,-.45],[width,floor,-.45],throat[1],throat[0],wood,'home')
  b.quad(inner[0],inner[1],rear[1],rear[0],wood,'home')
  b.quad(inner[2],inner[3],[-back,.789,-1.53],[back,.789,-1.53],crown,'home')
  b.quad([-back,.789,-1.53],[back,.789,-1.53],rear[2],rear[3],crown,'home')
  b.panel(rear[0],rear[1],rear[2],rear[3],west?0xb7a28b:0xc2ad8d,[.77,.81,.96,.94],'home')
}

// A tabletop refractor on the west seat. The tube points up through the
// right light, clear of the pendant. Its axis and both radial directions
// form an orthonormal frame, so the brass rim and glass share one edge.
function telescope(b:Batch){
  const brass=0xb18a51, leather=0x48372e, oak=0x6b4027
  const n=b.low?6:8
  const ring=(d:number,r:number)=>Array.from({length:n},(_,i):Point=>{
    const a=i*2*Math.PI/n,u=r*Math.cos(a),v=r*Math.sin(a)
    return [-.074+.64*d-.6*u-.48*v,.013+.48*d+.8*u-.36*v,-.308+.6*d+.8*v]
  })
  // Looking in from the quay reveals the underside and the right flank.
  // Omit the back arc, the eyepiece end and the backs of all shoulders.
  const sleeve=(d:number,r:number,end:number,rim:number,colour:number)=>{
    const a=ring(d,r),c=ring(end,rim)
    for(let i=0;i<=n/2;i++)
      b.panel(a[i],a[i+1],c[i+1],c[i],colour,[.82,.91,1.02,.95],'home')
    return c
  }
  if(b.low){
    sleeve(-.167,.017,-.083,.017,brass)
    sleeve(-.083,.030,.136,.036,leather)
  }else{
    sleeve(-.167,.022,-.135,.017,0x352924)
    sleeve(-.135,.017,-.083,.017,brass)
    sleeve(-.083,.030,-.064,.030,0xc59e62)
    sleeve(-.064,.030,.094,.034,leather)
    sleeve(.094,.034,.136,.037,brass)
  }
  const hood=sleeve(.136,.044,.206,.048,0x987343)
  const glass=ring(.206,.036)
  for(let i=0;i<n;i++){
    const j=(i+1)%n
    b.quad(hood[i],hood[j],glass[j],glass[i],0xd2af70,'home')
  }
  for(let i=1;i<n-1;i++)b.tri(glass[0],glass[i],glass[i+1],0x294344,'home')

  // The trunnion sits over three splayed, chamfered legs. Each exposed
  // ridge runs down to the seat, with no foot caps below the sightline.
  b.panel([-.092,-.055,-.28],[-.056,-.055,-.28],[-.055,.015,-.28],[-.093,-.014,-.28],
    brass,[.72,.65,1.07,.94],'home')
  b.quad([-.056,-.055,-.28],[-.044,-.055,-.311],[-.044,.015,-.311],[-.055,.015,-.28],0x79532e,'home')
  b.quad([-.104,-.055,-.311],[-.092,-.055,-.28],[-.093,-.014,-.28],[-.104,-.014,-.311],0x95703c,'home')
  b.quad([-.104,-.055,-.311],[-.044,-.055,-.311],[-.056,-.055,-.28],[-.092,-.055,-.28],0x513824,'home')
  for(const [x,z,dx,dz] of [[-.088,-.3,-.234,-.214],[-.075,-.311,-.113,-.422],[-.059,-.3,.078,-.214]]){
    const top:Point=[x,-.047,z+.008],base:Point=[dx,-.32,dz+.006]
    b.panel([dx-.008,-.32,dz],base,top,[x-.012,-.047,z],oak,[.63,.86,1.04,.88],'home')
    b.panel(base,[dx+.008,-.32,dz],[x+.012,-.047,z],top,oak,[.66,.55,.65,.83],'home')
  }
}

// A reading lamp on the east window seat, with a short shelf fixed to
// the left cheek. Stagger the spines and their fore edges by a few mm.
function books(b:Batch){
  const oak=0x82573b
  const shelf=(l:number,r:number,y:number,z:number,rear:number)=>{
    b.panel([l,y-.021,z],[r,y-.021,z],[r,y,z],[l,y,z],oak,[.77,.88,1,.96],'home')
    b.quad([l,y-.021,z],[r,y-.021,z],[r,y-.021,rear],[l,y-.021,rear],0x68462f,'home')
    b.quad([r,y-.021,z],[r,y-.021,rear],[r,y,rear],[r,y,z],oak,'home')
  }
  shelf(-.34,-.064,.116,-.19,-.402)
  for(const [x,w,h,z,ink] of [
    [-.274,.045,.151,-.206,0x6d3729],[-.226,.032,.177,-.214,0x50625e],
    [-.191,.037,.139,-.208,0xad7840],[-.15,.042,.162,-.218,0x4c4a55]
  ]){
    const y=.116+h
    b.panel([x,.116,z],[x+w,.116,z],[x+w,y,z],[x,y,z],ink,[.78,.99,1.06,.82],'home')
    b.quad([x+w,.116,z],[x+w,.116,z-.135],[x+w,y,z-.135],[x+w,y,z],ink,'home')
    if(!b.low)b.quad([x,y-.029,z+.001],[x+w,y-.029,z+.001],
      [x+w,y-.022,z+.001],[x,y-.022,z+.001],0xc79d55,'home')
  }
}

function light(b:Batch,west:boolean){
  const x=west?-.175:.04,z=west?-.36:-.225
  const bottom=west?.171:-.005,top=west?.251:.106
  const base=west?.111:.085,rim=west?.031:.058
  const y=west?.17:.035,r=west?.038:.031,h=west?.03:.028
  const brass=0x8e6739
  const stem=(w:number,a:number,c:number,color:number)=>{
    for(const side of [-1,1]){
      const u=x+side*w,q=z+side*w
      b.quad([x-w,a,q],[x+w,a,q],[x+w,c,q],[x-w,c,q],color,'home')
      b.quad([u,a,z-w],[u,a,z+w],[u,c,z+w],[u,c,z-w],color,'home')
    }
    if(!west&&c<0)b.quad([x-w,c,z-w],[x+w,c,z-w],[x+w,c,z+w],[x-w,c,z+w],color,'home')
  }
  if(west){
    stem(.005,top,.356,0x392e29)
    stem(.014,y+.016,top+.025,brass)
  }else{
    stem(.011,-.32,y,brass)
    stem(.045,-.32,-.299,brass)
  }
  const sides=b.low?6:9
  const at=(i:number,radius:number,height:number):Point=>{
    const angle=2*Math.PI*i/sides
    return [x+radius*Math.sin(angle),height,z+radius*Math.cos(angle)]
  }
  for(let i=0;i<sides;i++){
    const j=i+1
    b.panel(at(i,base,bottom),at(j,base,bottom),at(j,rim,top),at(i,rim,top),
      west?0x577269:0xe9c295,[.94,1.05,.97,.85],'home')
    if(west)b.tri(at(i,rim,top),at(j,rim,top),[x,top+.021,z],brass,'home')
    const a=at(i,r,y),c=at(j,r,y)
    if(!west||(b.low?i!==3:i!==4&&i!==5))b.tri(a,c,[x,y+h,z],0xf6e3b9,'home')
    b.tri(c,a,[x,y-h,z],0xf6e3b9,'home')
  }
}

/** Both attic windows use the same aperture and keep their own home
 * clock. Leave all surfaces in this frame, including the lower floor. */
export function dormerRoom(b:Batch,west:boolean){
  attic(b,west)
  if(west)telescope(b)
  else books(b)
  light(b,west)
}
