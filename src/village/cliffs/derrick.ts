import type { Batch, Point } from '../batch'
import { lay } from './rope'

const {sin,cos,PI}=Math,tau=2*PI
const pitch=0x483836, iron=0x393638, brass=0xb48a55

// A single turned profile, including the shoulders between fittings.
// Use the local Y axis for the two plinths and Z for the sheave pins.
export function turning(b:Batch,n:number,profile:number[][],pin=false) {
  let prior=-1
  for(const station of profile) {
    const [h,r,tint,gain]=station
    const points:Point[]=[],shade:number[]=[]
    for(let i=0;i<n;i++){
      const a=i*tau/n,x=r*cos(a),u=r*sin(a)
      points.push(pin?[x,u,h]:[x,h,-u])
      shade.push(gain*(.96+.067*cos(a*3+.2)+(pin?.107*sin(a):0)))
    }
    const rear=prior<0
    prior=b.ring(points,prior,tint,shade)
    if((pin&&rear)||station===profile[profile.length-1]){
      if(rear)points.reverse()
      for(let i=2;i<n;i++)b.tri(points[0],points[i-1],points[i],tint,'joinery')
    }
  }
}

/** West jetty crane. The fixed wheels lead one fall down to a travelling
 * block. The standing end comes back up to the iron shoe on the jib. */
export function derrick(b:Batch,pick:()=>number) {
  const low=b.low
  b.push(-5.52,4.032,-62.84,0)
  b.markMetal(()=>turning(b,low?8:12,[
    [-.004,.47,iron,.62],...low?[]:[[.073,.46,0x675756,1.16]],
    [.21,.391,iron,1.05],[.238,.338,0x865e41,.85],[.352,.324,0x946849,1.1]
  ]))
  b.box(0,1.7,0,.304,2.73,.332,0x734f40,0,0,0,'joinery',1)
  for(const h of [.47,1.38,2.096,2.969])
    b.box(0,h,0,.354,.108,.387,iron,0,0,0,'joinery')
  const spar=(x:number,y:number,u:number,v:number,z:number,r:number,tint:number)=>
    b.box((x+u)/2,(y+v)/2,z,Math.hypot(u-x,v-y)+.03,r,r,tint,0,0,Math.atan2(v-y,u-x),'joinery')
  // The timber narrows towards the head. Salt has rounded the upper
  // arrises but the underside of the jib is still dark with pitch.
  function timber(x:number,y:number,u:number,v:number,z:number,r:number,tint:number){
    if(low)return spar(x,y,u,v,z,r,tint)
    const span=Math.hypot(u-x,v-y),dx=(u-x)/span,dy=(v-y)/span
    function end(s:number) {
      const h=r*(s<0?.456:.5),e=h*.83
      const a=(s<0?x:u)+s*.015*dx,c=(s<0?y:v)+s*.015*dy
      return [[-e,-h],[e,-h],[h,-e],[h,e],[e,h],[-e,h],[-h,e],[-h,-e]]
        .map(([p,q]):Point=>[a-dy*p,c+dx*p,z+q])
    }
    const head=end(-1),heel=end(1),g=[.74,.99,1.15,1.24,1.12,.81,.69,.61]
    for(let j=0;j<8;j++){
      const k=(j+1)%8
      b.panel(head[j],head[k],heel[k],heel[j],tint,[g[j],g[k],.85*g[k],.81*g[j]],'joinery')
      if(j<2)continue
      b.tri(head[0],head[j],head[j-1],0x956e4b,'joinery')
      b.tri(heel[0],heel[j-1],heel[j],0x624834,'joinery')
    }
  }
  timber(-3.293,3.516,.673,1.557,0,.215,0x79583e)
  timber(-2.451,3.062,0,.61,-.067,.126,0x564034)
  b.box(.94,.344,.071,.21,.688,.21,pitch,0,0,0,'joinery',1)
  lay(b,[[-3.22,3.594,.082],[.022,3.066,.082],[.936,.57,.082]],.027,iron,low?4:6,0,0,false)
  const nose=-3.196, load=-3.28, track=.265
  const drum=.248, crown=.124, moving=.079
  function wheel(x:number,y:number,r:number,z:number,depth:number) {
    const large=r===drum
    b.push(x,y,z,0)
    b.markMetal(()=>turning(b,large?(low?8:12):(low?6:9),[
      [-depth,r+.025,iron,.66],
      ...low?[[0,r-.018,0x796047,.78]]:[
        [-.051,r+.03,0x62585a,1.03],[-.032,r+.023,iron,.91],
        [-.025,r-.014,0x665141,.83],[.025,r-.014,0x796047,.79],
        [.04,r+.028,0x574944,1.02]
      ],
      [.066,r+.019,iron,.92],
      ...low?[]:[[.073,r*.66,brass,1.14]],
      [.082,r*.37,brass,.93],[.104,r*.29,pitch,1.04]
    ],true))
    b.pop()
  }
  wheel(0,1.31,drum,track,.109)
  wheel(0,2.934,crown,track,.102)
  wheel(nose,3.537,crown,track,.176)
  wheel(load,1.37,moving,.145,.083)
  // Transverse pins take the load at the mast, backstay and moving block.
  spar(-3.146,3.44,-3.052,3.48,.161,.133,iron)
  for(const side of [-1,1])
    b.box(load,1.305,.151+side*.098,.072,.193,.034,iron,0,0,0,'joinery')
  if(!low){
    spar(0,1.31,.307,1.163,.376,.049,iron)
    b.cyl(.307,1.163,.403,.043,.041,.043,brass,7,PI/2,0,0,'joinery')
    b.box(.94,.569,.071,.245,.091,.254,iron,0,0,0,'joinery')
    b.box(-2.435,3.085,0,.104,.251,.274,iron,0,0,-.459,'joinery')
    b.box(.565,1.612,0,.111,.25,.255,iron,0,0,-.459,'joinery')
  }

  // Shared tangents keep the line taut between wheels of different radii.
  const lead=Math.asin((drum-crown)/(2.934-1.31))
  const over=Math.atan2(-nose,3.537-2.934)
  const drop=PI-Math.atan2(nose-load,3.537-1.37)+Math.asin((crown-moving)/Math.hypot(nose-load,3.537-1.37))
  const end=Math.atan2(3.467-1.37,-3.09-load)-Math.acos(moving/Math.hypot(3.467-1.37,-3.09-load))
  const path:Point[]=[[-.102,1.13,track]]
  function wrap(x:number,y:number,z:number,r:number,a:number,d:number,n:number){
    for(let i=0;i<=n;i++){
      const t=a+(d-a)*i/n
      path.push([x+r*cos(t),y+r*sin(t),z])
    }
  }
  wrap(0,1.31,track,drum,-1.64,lead,low?2:4)
  wrap(0,2.934,track,crown,lead,over,low?2:4)
  wrap(nose,3.537,track,crown,over,drop,low?2:4)
  wrap(load,1.37,.145,moving,drop,tau+end,low?3:6)
  path.push([-3.09,3.467,.193])
  lay(b,path,.023,0xb4976e,low?3:6,.65,.54,false)

  // Rig in the cargo's own frame so each leg lands on a sling band.
  b.push(load,.416,.145,.181)
  for(let i=0;i<4;i++)b.box(0,-.24+i*.152,0,1.185,.132,.817,pick(),0,0,0,'joinery')
  for(const x of [-.529,.09,.529])b.box(x,0,0,.068,.632,.854,iron,0,0,0,'joinery')
  for(const side of [-1,1])for(const corner of [-1,1]){
    const x=side*.529,z=corner*.32
    lay(b,[[side*.016,.837,.006+corner*.096],[x,.31,z]],.021,0xbf9a6d,low?3:5,0,0,false)
    if(!low)b.box(x,.33,z,.081,.048,.098,0x715646,0,0,0,'joinery',1)
  }
  b.pop()
  b.pop()
}
