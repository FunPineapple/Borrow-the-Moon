import type { Batch, Point } from '../batch'
import { lay } from './rope'

const {sin,cos,PI}=Math, tau=2*PI
const oak=0x916747, dark=0x5e402f, iron=0x464149, brass=0xb88c52, paint=0x466a68

// The shank of each nail disappears into a board. Only the rounded head
// emerges, with one rubbed facet on its upper shoulder.
function nail(b:Batch,x:number,y:number,z:number,side:number,r:number) {
  const tip:Point=[x,y,z+side*.006]
  const at=(i:number):Point=>[x+r*cos(i*PI/3),y+side*r*sin(i*PI/3),z]
  for(let i=0;i<6;i++)b.tri(at(i),at(i+1),tip,i===1?0xa2907a:0x705e50,'joinery')
}

function wheel(b:Batch,side:number) {
  const low=b.low,mid=.621*side,n=low?20:36
  const polar=(a:number,r:number,d:number):Point=>[-.39+r*cos(a),.465+r*sin(a),mid+d*side]
  // The iron laps both shoulders of the bent ash. Split the normals at
  // the tyre seat and at the tread, smooth them round each circumference.
  const ash=low?[[.453,.046,oak],[.39,.041,oak],[.39,-.041,dark],[.453,-.046,oak]]:
    [[.453,.046,0xb38a63],[.406,.046,oak],[.391,.037,0x986846],
      [.391,-.037,dark],[.404,-.046,oak],[.453,-.046,oak]]
  const tyre=low?[[.453,-.046,iron],[.474,-.043,iron],[.474,.043,0x685b50],[.453,.046,iron]]:
    [[.453,-.046,iron],[.469,-.051,0x524748],[.474,-.043,0x786e62],
      [.474,.043,0x675a52],[.47,.052,0x847568],[.457,.052,iron],[.453,.046,0x614c41]]
  function turn(profile:number[][],sides:number,wood=false) {
    const points:Point[]=[],light:number[]=[]
    let prev=-1
    for(const [r,d,color] of profile){
      for(let j=0;j<sides;j++){
        const a=tau*side*j/sides
        points[j]=polar(a,r,d)
        const stain=.088*sin(6*a+.7*side)+.11*cos(17*a+19*d)
        light[j]=.94+stain+.07*sin(3*a)+(wood?.19*sin(11*a+31*r):.11*sin(5*a+72*d))
      }
      prev=b.ring(points,prev,color,light)
    }
    return points
  }
  turn(ash,n,true)
  b.markMetal(()=>{
    const tread=low?1:2
    turn(tyre.slice(0,tread+1),n)
    turn(tyre.slice(tread,tread+2),n)
    turn(tyre.slice(tread+1),n)
  })
  for(let i=0;i<10;i++) {
    const a=tau*(i+.27)/10, m=low?4:6
    // Deep oval tenon at the nave, a slight swell just clear of the
    // socket, tapering down to the pinned joint at the rim.
    const blade:Point[]=[],gain:number[]=[]
    let prev=-1
    for(const r of low?[.061,.409]:[.061,.121,.409]){
      for(let j=0;j<m;j++){
        const t=tau*(j+.5)/m,u=(r>.2?.023:r<.1?.029:.033)*cos(t)
        const z=(r>.2?.028:.036)*sin(t), p=polar(a,r,z*side)
        blade[j]=[p[0]-u*sin(a),p[1]+u*cos(a),p[2]]
        gain[j]=(r>.2?.79:r<.1?.52:.99)+.12*cos(t+a)
      }
      prev=b.ring(blade,prev,[0x9e7555,0x80573d,0x976b49,0x926346][i%4],gain)
    }
    if(!low){
      const [x,y,z]=polar(a,.425,.045)
      nail(b,x,y,z,side,.013)
    }
  }
  const hub=low?[[.048,-.11,dark],[.084,-.103,dark],[.09,.079,oak]]:
    [[.05,-.11,dark],[.081,-.1,dark],[.09,-.02,oak],[.082,.079,dark]]
  const m=low?5:12,root=hub[hub.length-1]
  turn(hub,m,true)
  b.markMetal(()=>{
    const cap=turn(low?[[root[0],root[1],iron],[.092,.108,iron],[.055,.124,brass],[.032,.145,brass]]:
      [[root[0],root[1],iron],[.092,.084,iron],[.092,.108,0x605143],[.058,.112,iron],
        [.056,.13,brass],[.05,.138,0xcba065],[.026,.138,brass],[.024,.149,iron]],m)
    for(let i=2;i<m;i++)b.tri(cap[0],cap[i-1],cap[i],iron,'joinery')
  })
}

// Along each rail, stations set length, section size and finish.
// Past the bed, drawbars taper down to ash grips with bronze ferrules.
function sideFrame(b:Batch,side:number) {
  const low=b.low
  const rail=(y:number,z:number,h:number,d:number,stations:number[][],shaft=false)=>{
    const edge=low?[[-1,-1],[.8,-1],[1,-.7],[1,.7],[.8,1],[-1,1]]:
      [[-1,-.74],[-.85,-1],[.85,-1],[1,-.74],[1,.74],[.85,1],[-.85,1],[-1,.74]]
    const n=edge.length,k=stations.length-1
    const at=(i:number,j:number):Point=>{
      const [x,s]=stations[i], [u,v]=edge[j%n]
      const drop=shaft?.058*Math.max(0,x-.85):0
      if(shaft&&i>1){
        const a=tau*(i===k?j%(n-1)/(n-1):(j%n+.5)/n)-PI
        return [x,y+s*cos(a)-drop,z+s*sin(a)]
      }
      return [x,y+u*h*s-drop,z+v*d*s]
    }
    for(let i=1;i<stations.length;i++){
      const [,,tint]=stations[i]
      for(let j=0;j<n;j++){
        const [u,v]=edge[j], [w,r]=edge[(j+1)%n]
        const value=shaft&&i>1?1:u!==w&&v!==r?1.26:1
        const fade=.83+.086*(u+w)+.12*sin(7.1*j+11*z)
        const bare=tint===paint&&u===1&&w===1
        // Lose one facet at the last ring to pay for the curved butt.
        if(shaft&&i===k&&j===n-1)b.tri(at(i-1,j),at(i-1,j+1),at(i,0),tint,'joinery')
        else b.panel(at(i-1,j),at(i-1,j+1),at(i,j+1),at(i,j),bare?0x84755d:tint,
          [fade*value,(fade+.06)*value,(fade+.19)*value,(fade+.13)*value],'joinery')
      }
    }
    // Planks are mortised into the backboard. Only the shafts show both ends.
    if(shaft){
      const butt:Point=[1.718,y-.058*(1.718-.85),z]
      for(let j=0;j<n-1;j++)b.tri(at(k,j),at(k,j+1),butt,0x906847,'joinery')
      for(let j=2;j<n;j++)b.tri(at(0,0),at(0,j),at(0,j-1),dark,'joinery')
    }else for(let j=2;j<n;j++)b.tri(at(k,0),at(k,j-1),at(k,j),0x76523b,'joinery')
  }
  const bronze=0x9c794e,ash=0xa57a50
  rail(.47,side*.403,.05,.042,low?
    [[-.745,1],[.851,1,0x73503a],[1.519,.028,oak],[1.55,.023,bronze],[1.705,.023,ash]]:
    [[-.745,1],[.851,1,0x73503a],[1.468,.032,oak],[1.51,.027,oak],[1.515,.029,bronze],
      [1.542,.029,bronze],[1.55,.023,0x835939],[1.669,.022,ash],[1.695,.024,0x99714b],[1.71,.018,oak]],true)
  for(const upper of [false,true]){
    const tip=upper?.825:.845, tint=upper?paint:oak
    rail(upper?.966:.752,side*(upper?.49:.482),upper?.089:.092,.03,
      low?[[-1.2,1],[tip,1,tint]]:[[-1.2,1],[tip-.04,1,tint],[tip-.016,1,iron],[tip,.94,tint]])
  }
  b.box(.59,.233,side*.47,.084,.482,.081,dark,0,0,.13,'joinery')
  if(!low){
    b.markMetal(()=>{
      b.box(.616,.041,side*.47,.091,.081,.087,iron,0,0,.13,'joinery')
      b.box(-.39,.455,side*.403,.126,.141,.093,iron,0,0,0,'joinery')
    })
  }
  for(const x of [-1.17,-.45,.29,.77]) {
    b.box(x,.796,side*.526,.078,.528,.057,dark,PI,0,0,'joinery',1)
    b.markMetal(()=>b.box(x,1.079,side*.526,.078,.038,.057,iron,0,0,0,'joinery',1))
    if(!low)for(const y of [.749,.962])nail(b,x,y,.554*side,side,.014)
  }
}

// One unbroken cloth section, starting inside the far cheek and folding
// back under the overhang. The red selvedge turns with the canvas.
const section=[
  [-.433,.658],[-.443,1.103],[-.485,1.162],[-.438,1.241],[-.26,1.286],
  [-.019,1.314],[.13,1.319],[.326,1.30],[.526,1.266],[.619,1.232],
  [.693,1.183],[.727,1.11],[.735,1.066],[.734,1.047],[.727,1.029],
  [.71,1.02],[.663,1.037],[.56,1.102],[.435,1.11],[.438,.658]
]
const flax=0xd0bc9b
function bundle(b:Batch) {
  const low=b.low, n=low?16:42
  const rows=low?[0,1,2,4,6,8,10,11,14,16,17,18,19]:section.map((_,i)=>i)
  // Put an actual mesh station under each line on both tiers. Gather the
  // folds towards those nips, fanning them out across the slack middle.
  const aft=Math.round(n*.12),fore=Math.round(n*.79)
  const slice=(j:number)=>{
    const u=j<=aft?.12*j/aft:j<fore?.12+.67*(j-aft)/(fore-aft):.79+.21*(j-fore)/(n-fore)
    const x=-1.13+1.63*u, gap=Math.min(Math.abs(.12-u),Math.abs(.79-u))
    const nip=Math.exp(-590*gap*gap)
    const edge=.019*sin(12*u+.9)+.015*cos(25*u)+.011*sin(40*u+.8)
    const points:Point[]=[], gain:number[]=[]
    for(const i of rows){
      const [z,y]=section[i]
      const crease=sin(43*u+z*(3.1+7*gap))+.54*sin(66*u-5*z+.2)
      const fold=edge+.009*crease+.008*sin(12*u+7*z)
      const weight=i<2||i>16?0:i===2?.46:i>10?.78:1
      const sag=weight*((1-nip)*fold-.036*nip)
      const tuck=i>=8&&i<=16?(.013*crease*(1-nip)-.02*nip)*Math.min(1,(i-7)*.25):0
      points[i]=[x,y+sag,z+tuck]
      gain[i]=(.96+.071*cos(18*u+2*z)+.066*crease-.19*nip)*(i===0||i===19?.42:i>15?.63:1)
    }
    return {points,gain}
  }
  const cut=Array.from({length:n+1},(_,j)=>slice(j))
  for(let k=1;k<rows.length;k++){
    const i=rows[k-1],h=rows[k]
    // Below the top rail each side is straight between the two lashings.
    const flank=i===0||h===19
    for(let j=0;j<n;){
      const next=flank?(j<aft?aft:j<fore?fore:n):j+1
      const a=cut[j],c=cut[next]
      const red=i===(low?8:9)||i===10
      const color=red?0x9e5440:i===12?0xeacda3:i>=14?0xb18f6c:i>10?0xc6ac87:flax
      b.panel(a.points[i],a.points[h],c.points[h],c.points[i],color,
        [a.gain[i],a.gain[h],c.gain[h],c.gain[i]],'lime')
      j=next
    }
  }
  for(const j of [0,n]){
    const p=cut[j].points,x=p[0][0],side=j===0?-1:1
    // Cap the crown and curled lip separately so the underside can rise
    // clear of the wheel. Alternating light and recessed edges below it
    // are the ends of five folds, bearing on the bed.
    const crown:Point=[x+side*.014,1.176,0],lip:Point=[x+side*.012,1.155,.614]
    const fan=(a:number,c:number,q:Point)=>{
      b.tri(p[j?a:c],p[j?c:a],q,a>=14?0xab8e6c:0xc6ad87,'lime')
    }
    for(let k=2;k<rows.length-1;k++){
      const a=rows[k-1],c=rows[k]
      fan(a,c,a>=8?lip:crown)
    }
    fan(8,18,crown)
    fan(18,8,lip)
    fan(18,1,crown)
    const cols=low?1:3, bands=low?4:10
    const end=(k:number,l:number):Point=>{
      const t=k/bands,s=l/cols,w=sin(s*PI)*sin(t*PI)
      return [x+side*w*(k%2?.029:-.01),
        .658+(.445+.007*s)*t+.017*w*sin(5*s+6*t),
        -.433+.871*s-(.01-.007*s)*t]
    }
    for(let k=0;k<bands;k++)for(let l=0;l<cols;l++){
      const a=j?l:l+1,c=j?l+1:l
      const value=.72+.2*k/bands
      const g=value*(k%2?1.09:.65),h=value*(k%2?.65:1.09)
      b.panel(end(k,a),end(k+1,a),end(k+1,c),end(k,c),k%4===0?0xb49372:0xc9af8b,
        [g,h,h,g],'lime')
    }
  }
  for(const j of [aft,fore]){
    const p=cut[j].points, x=p[0][0],side=j===aft?-1:1
    const line:Point[]=[[x,.606,-.487],[x,.667,-.529],[x,1.052,-.535]]
    for(const i of rows){
      if(i<2||i>14)continue
      const [,y,z]=p[i]
      const a=section[i-1],c=section[i+1]
      const dy=c[0]-a[0],dz=a[1]-c[1],r=.012/Math.hypot(dy,dz)
      line.push([x,y+dy*r,z+dz*r])
    }
    // A taut free span arrives tangent to a full turn round the pin.
    // Wind away from the tyre and tuck the bitter end under the strand.
    const pin=x+side*.039,m=low?5:10
    for(let i=0;i<=m;i++){
      const a=tau*i/m
      line.push([pin-side*.039*cos(a),.601-.039*sin(a),.55-.03*i/m])
    }
    if(!low)line.push([x,.564,.52],[x+side*.013,.499,.524])
    lay(b,line,.016,0xce9c62,low?4:6,low?0:.46,.54,true,
      ([,y,z])=>y>1?[0,Math.max(0,Math.min(1,(y-1.06)*6)),Math.min(1,Math.max(0,(z-.5)*4))]:[0,0,0])
    b.markMetal(()=>{
      const head:Point[]=[],light:number[]=[]
      let prev=-1
      for(const [z,r,color] of [[.49,.024,iron],[.563,.025,iron],[.575,.036,brass]]){
        for(let k=0;k<m;k++){
          const a=tau*k/m
          head[k]=[pin+r*cos(a),.601+r*sin(a),z]
          light[k]=.97+.18*sin(a)
        }
        prev=b.ring(head,prev,color,light)
      }
      for(let i=2;i<m;i++)b.tri(head[0],head[i-1],head[i],brass,'joinery')
    })
  }
}

// Plane off the upper edges and expose the end grain between the shafts.
// The far ends socket into the backboard, the undersides meet the frame.
function bed(b:Batch) {
  if(b.low){
    b.box(-.19,.591,0,2.09,.146,.998,0x543c30,0,0,0,'joinery')
    return
  }
  b.box(-.19,.563,0,2.09,.09,.998,0x50392e,0,0,0,'joinery')
  const boards=[0x79543c,0x6a493b,0x815d48,0x76523d,0x795743,0x6b4c39]
  for(let i=0;i<boards.length;i++){
    const z=.998/boards.length, a=-.499+i*z+(i?.0015:0)
    const c=-.499+(i+1)*z-(i===boards.length-1?0:.0015)
    const edge=[[.608,a],[.657,a],[.664,a+.006],[.664,c-.006],[.657,c],[.608,c]]
    const p=(j:number,x=.855):Point=>[x,edge[j][0],edge[j][1]]
    for(let j=0;j<5;j++){
      const rub=j%2?1.31:j===2?1:.61
      b.panel(p(j,-1.207),p(j+1,-1.207),p(j+1),p(j),boards[i],
        [rub*.54,rub*.57,rub,rub*.9],'joinery')
    }
    for(let j=2;j<6;j++)b.tri(p(0),p(j-1),p(j),i%2?0x886247:0x71503d,'joinery')
  }
}

/** Flax sail on the handcart behind the western stair rail. The raised
 * deck takes the foot of the lantern standard in market.ts at .659. */
export function sailmakersCart(b:Batch) {
  const n=b.low?6:12
  b.markMetal(()=>{
    let prev=-1
    for(const z of [-.549,.549]){
      const axle:Point[]=[],gain:number[]=[]
      for(let i=0;i<n;i++){
        const a=tau*i/n
        axle[i]=[-.39+.055*cos(a),.465+.055*sin(a),z]
        gain[i]=.86+.11*sin(a)
      }
      prev=b.ring(axle,prev,iron,gain)
    }
  })
  bed(b)
  b.box(-1.21,.828,0,.075,.46,1.046,0x654836,0,0,0,'joinery')
  for(const side of [-1,1]){
    wheel(b,side)
    sideFrame(b,side)
  }
  bundle(b)
}
