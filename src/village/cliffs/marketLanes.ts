import type { Batch, Point } from '../batch'

const granite=[0x9b8979,0x8a817c,0x776e70,0x91887d,0x827571,0x9a9088]
const edge=-78.65, bed=4.05
const gripU=.3,gripV=.58

// Continue the last market course under the angled plinths. The two
// passages pinch at different depths, where their neighbours turn away.
function paving(b:Batch) {
  let grip:Point
  const rows=b.low?[0,.61,1.28,2.63,4.05]:[0,.61,1.28,1.84,2.39,2.97,3.52,4.05]
  const pieces=(n:number,key:number,point:(u:number,v:number)=>Point,shade:(u:number,v:number)=>number,oar=false)=>{
    const joint=(i:number)=>i===0?0:i===n?1:(i+.178*Math.sin(i*15.9+key*7.7))/n
    for(let i=0;i<n;i++){
      const a=joint(i)+.009/n,c=joint(i+1)-.009/n
      const tint=granite[(i*5+key)%granite.length]
      if(oar&&i===0){
        // Split just this flag around the grip so the worn patch under
        // the wood stays in contact even on the broader low-tier stones.
        grip=point(gripU,gripV)
        const gain=(u:number,v:number)=>u===gripU&&v===gripV?.082:shade(u,v)
        for(const [l,r] of [[a,gripU],[gripU,c]])for(const [f,d] of [[0,gripV],[gripV,1]]){
          b.panel(point(l,f),point(r,f),point(r,d),point(l,d),tint,
            [gain(l,f),gain(r,f),gain(r,d),gain(l,d)],'stone')
        }
      }else b.panel(point(a,0),point(c,0),point(c,1),point(a,1),tint,
          [shade(a,0),shade(c,0),shade(c,1),shade(a,1)],'stone')
    }
  }
  // Cut the shallow wedge against No. 13. Its sill covers the centre.
  pieces(b.low?3:7,0,(u,v)=>[12.31+4.34*u,4.061,edge-.007-v*(.601-.47*u)],
    (_u,v)=>.56-.23*v)
  for(let j=0;j<rows.length-1;j++){
    const front=rows[j]+.007,rear=rows[j+1]-.007
    const height=4.061+.003*Math.sin(5.31*j)
    const light=(u:number,v:number)=>{
      const depth=front+v*(rear-front)
      return (.42+.25*Math.sin(Math.PI*u))*(1-.092*depth)
    }
    pieces(b.low?1:2,3*j+1,(u,v)=>{
      const d=front+v*(rear-front)
      const left=11.645-.091*d,right=12.31+.115*Math.max(0,d-.61)
      return [left+(right-left)*u,height,edge-d]
    },light,j===1)
    pieces(b.low?2:j===0||j===6?4:3,3*j+2,(u,v)=>{
      const d=v?rear:front
      const left=16.65+.112*Math.max(0,d-.13)
      const right=18.373+(d<1.28?1.373*(1.28-d):.765*(d-1.28))
      return [left+(right-left)*u,height,edge-d]
    },light)
  }
  return grip!
}

// A second way up to the high street. The stair leaves the front of
// the fishmonger's clear and arrives between the two houses above.
function passage(b:Batch) {
  const start=-79.45,run=3.205,rise=6.19-bed,skew=1.17
  const width=1.226,kerb=.104
  const at=(u:number,t:number,h:number):Point=>[16.82+skew*t+u,bed+h,start-run*t]
  // The passage turns up to the right. The ends of successive blocks
  // lean across the slope, but the foot of each riser shares its bed
  // with the back of the preceding slab. Bury both ends in the cheeks.
  const inset=kerb-.014
  const u=(s:number)=>inset+(width-2*inset)*s
  const line=(i:number,s:number)=>i/12+(i===0||i===12?0:
    (.012*Math.sin(2.47*i)+.029*(s-.5)*Math.sin(4.78*i))/run)
  const level=(i:number,s:number)=>rise*i/12+(i===0||i===12?0:.012*s*Math.cos(i*2.36))
  const seat=(i:number,s:number)=>at(u(s),line(i,s),level(i,s))
  // Position of the worn hollow across the block and loss in millimetres.
  // On the third and sixth the edge has split over a shorter, deeper cut.
  const hollows=[[.41,24],[.49,15],[.28,43],[.58,22],[.54,10],[.67,37],
    [.57,13],[.43,26],[.36,19],[.57,11],[.52,17],[.45,8]]
  for(let i=0;i<12;i++){
    const [centre,depth]=hollows[i]
    const split=depth>30 && !b.low
    const cuts=split?[0,centre,centre+.072,1]:b.low&&i>5?[0,1]:[0,centre,1]
    const tint=granite[(i*5+(i<6?1:4))%granite.length]
    const rolled=!b.low||i===0||i===2||i===5
    const edge=(s:number)=>{
      const worn=s===centre,loss=worn?depth*.001:0
      const bevel=.014+.005*Math.sin(i*3.6+s*7)+.51*loss
      const t=line(i,s)+(loss-(i===0?0:.007))/run
      const y=level(i+1,s)-.52*loss
      const toe=seat(i,s),heel=seat(i+1,s)
      const nose=at(u(s),t+(rolled?bevel/run:0),y)
      const polish=worn?1.17:.85+.13*s
      const face=worn?(split?.52:.86):.72+.16*s
      return rolled?
        {p:[toe,at(u(s),t,y-bevel),nose,heel],g:[.33,face,polish,.41]}:
        {p:[toe,nose,heel],g:[.33,polish,.41]}
    }
    let a=edge(0)
    for(let j=1;j<cuts.length;j++){
      const c=edge(cuts[j])
      for(let k=1;k<a.p.length;k++){
        b.panel(a.p[k-1],c.p[k-1],c.p[k],a.p[k],tint,[a.g[k-1],c.g[k-1],c.g[k],a.g[k]],'stone')
      }
      a=c
    }
  }
  // Butt the coping stones together with short, recessed joints. The
  // right run stands a little higher to take the rail sockets.
  const cap=.26
  for(const x of [0,width-kerb]){
    const r=x+kerb,stone=0x817571
    const cuts=x?(b.low?[.384]:[.233,.578]):(b.low?[.264,.632]:[.174,.453,.716])
    const stations=[0,...cuts.flatMap((t,i)=>{
      const joint=.0027+.0008*Math.cos(5*i+2*x)
      return [t-joint,t+joint]
    }),1]
    const profile=(t:number,i:number)=>{
      const worn=i%2===1&&t<1
      const wear=x?.006:.012+.004*Math.sin(2.5*i)
      const h=rise*t+cap+(x?.012:.005)-(worn?wear:0)
      const offset=.007*Math.sin(4*i+x)
      return [at(x,t,0),at(r,t,0),at(x+offset,t,h),at(r-offset,t,h+.004*Math.cos(i))]
    }
    let a=profile(0,0)
    b.quad(a[0],a[1],a[3],a[2],stone)
    for(let i=1;i<stations.length;i++){
      const c=profile(stations[i],i)
      const joint=i%2===0
      const tint=joint?0x786c60:granite[(i+(x?2:0))%granite.length]
      b.panel(a[0],a[2],c[2],c[0],stone,[.42,.89,.72,.32],'stone')
      b.panel(c[1],c[3],a[3],a[1],stone,[.32,.65,.86,.42],'stone')
      b.panel(a[2],a[3],c[3],c[2],tint,joint?[.76,.69,.82,.88]:[1.13,1,.77,.91],'stone')
      a=c
    }
    b.quad(at(x,1,rise),a[2],a[3],at(r,1,rise),stone)
  }
  const post=width-kerb*.5,height=1.116
  for(const t of b.low?[.035,.5,.965]:[.035,.35,.67,.965]){
    const [x,y,z]=at(post,t,t*rise+(height+cap)*.5)
    b.box(x,y,z,.048,height-cap+.024,.045,0x443f3e,0,0,0,'joinery',0)
  }
  const [x,y,z]=at(post,.5,height+.5*rise)
  b.box(x,y,z,.069,.066,Math.hypot(run,skew,rise)+.054,0x896246,
    Math.atan2(rise,Math.hypot(run,skew)),-Math.atan2(skew,run),0,'joinery')
}

// A drying oar leans blade up on the net store. Its shoulder rests on
// the side wall and its grip lands one course back, clear of the drain.
function oar(b:Batch,grip:Point) {
  const ash=0xab8056,paint=0x47706e
  let previous=-1
  const section=(h:number,w:number,r:number,color:number)=>{
    const t=h/2.04,x=grip[0]*(1-t)+11.655*t,y=grip[1]-.001+h,z=grip[2]*(1-t)-79.293*t
    const points:Point[]=[[x+.836*r,y,z+.548*r],[x-.548*w,y,z+.836*w],
      [x-.836*r,y,z-.548*r],[x+.548*w,y,z-.836*w]]
    previous=b.ring(points,previous,color,[1.06,.9,.72,.88])
    if(h===2.04)b.quad(points[0],points[1],points[2],points[3],ash,'joinery')
  }
  section(0,.027,.026,0x735138)
  if(!b.low){
    section(.135,.024,.026,ash)
    section(.678,.039,.035,0x77513e)
    section(.797,.036,.034,0x73503b)
  }
  section(1.344,.035,.032,ash)
  section(1.581,.092,.024,ash)
  section(1.828,.105,.017,paint)
  if(!b.low)section(1.951,.097,.014,paint)
  section(2.04,.084,.01,ash)
}

export function marketLanes(b:Batch) {
  const grip=paving(b)
  passage(b)
  oar(b,grip)
}
