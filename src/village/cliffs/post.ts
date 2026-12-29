import type { Batch, Point } from '../batch'
import { lay } from './rope'
import { float } from './wicker'

const {sin,cos,PI}=Math, tau=PI*2

// A worn iron bitt. The salt has lifted the black paint at the shoulder,
// where the running line polishes the bell and the ends of the timber pin.
function ironBitt(b:Batch){
  const n=b.low?14:24
  const iron=0x5a5452,worn=0xa18972,tar=0x41363a
  const sections=[
    [-.016,.201,tar,.34],[.027,.201,iron,.86],[.037,.195,worn,1.26],
    [.037,.146,iron,.52],[.054,.132,tar,.65],[.09,.119,iron,.91],
    [.261,.114,iron,.79],[.321,.116,0x735e50,.88],[.339,.125,iron,.58],
    [.395,.126,tar,.62],[.411,.171,tar,.56],[.424,.181,worn,1.12],
    [.459,.18,iron,.92],[.475,.171,worn,1.27],[.482,.151,iron,1.03],
    [.483,.145,0x796959,1.31],[.479,.139,tar,.72],
    [.48,.134,iron,.9],[.483,.075,iron,.96],
  ]
  let previous=-1
  const points:Point[]=[],light:number[]=[]
  for(let s=0;s<sections.length;s++){
    const [h,r,tint,factor]=sections[s]
    for(let i=0;i<n;i++){
      const a=tau*i/n
      const pit=.00115*sin(9*a+16*h)+.0007*sin(3*a+59*h)
      points[i]=[(r+pit)*sin(a),h+pit*.29,(r+pit)*cos(a)]
      light[i]=factor*(.93+.14*sin(5*a+2.21*s)+.12*sin(3*a+7.64*s))
    }
    previous=b.ring(points,previous,tint,light)
  }
  for(let i=0;i<n;i++)b.tri(points[i],points[(i+1)%n],[0,.484,0],iron,'joinery')
  b.cyl(0,.484,0,.045,.051,.007,tar,16,0,0,0,'joinery')
  b.cyl(0,.492,0,.028,.031,.016,0x7d6751,6,0,-.24,0,'joinery')
  b.cyl(0,.499,0,.013,.014,.008,iron,9,0,0,0,'joinery')
  for(let j=0;j<6;j++){
    const a=(j+.18)*tau/6,x=.165*cos(a),z=.165*sin(a)
    b.cyl(x,.041,z,.023,.023,.009,tar,9,0,0,0,'joinery')
    b.cyl(x,.05,z,.013,.017,.019,j%3?worn:0x805338,6,0,a,0,'joinery')
  }
}

export function bollard(b:Batch){
  b.push(12.08,2.104,-64.362,0)
  b.markMetal(()=>ironBitt(b))
  // The end grain is cut back at the edges of the removable cross pin.
  for(const d of [-1,1]){
    const near:Point[]=[],far:Point[]=[],end:Point[]=[]
    const gauge=[[-.041,.024],[-.033,.034],[.034,.034],[.041,.026],
      [.041,-.027],[.034,-.034],[-.034,-.034],[-.041,-.027]]
    for(const [z,y] of gauge){
      near.push([d*.107,.361+y,z])
      far.push([d*.243,.361+y,z])
      end.push([d*.251,.361+y*.81,z*.82])
    }
    for(let j=0;j<gauge.length;j++){
      const k=(j+1)%gauge.length
      b.panel(near[j],near[k],far[k],far[j],j%2?0x956249:0xc89a65,[.53,.48,1,.95],'joinery')
      b.quad(far[j],far[k],end[k],end[j],0xbe8d61,'joinery')
      b.tri(end[j],end[k],[d*.251,.361,.003],0x795541,'joinery')
    }
    b.markMetal(()=>b.cyl(d*.204,.392,0,.01,.011,.011,0xa18972,8,0,0,0,'joinery'))
  }
  // The first loose turn trails around the foot. Two close turns then
  // lead to the rounded lip of the coping before dropping to the buoy.
  const rope:Point[]=[],samples=b.low?18:35
  const end=b.low?6:10
  for(let i=end;i>0;i--){
    const t=i/end
    rope.push([.242+.073*t+.027*sin(t*PI*1.25),.024+.0017*sin(t*PI*3),-.248*t])
  }
  for(let k=0;k<=3*samples;k++){
    const f=k/samples,a=tau*f
    const rise=Math.min(1,Math.max(0,(f-.42)/.56))
    const t=rise*rise*(3-2*rise)
    const radius=.237-.092*t+.006*cos(3*a-.8)*(.9-.23*f)-.002*f
    const y=.023+.092*t+.052*Math.max(0,f-.94)+.003*sin(2*a)
    rope.push([radius*cos(a),y,radius*sin(a)])
  }
  const slope=b.low?11:19,drop=b.low?17:32
  for(let k=1;k<=slope;k++){
    const t=k/slope
    rope.push([.139-.046*t*t,.222-.221*t**1.35,.565*t])
  }
  for(let k=1;k<=drop;k++){
    const t=k/drop
    rope.push([.093-.117*t,.001-1.022*t,.565+.426*t+.029*sin(t*PI)])
  }
  lay(b,rope,.025,0xc69760,b.low?6:9,b.low?.77:1,b.low?.68:.83)
  lay(b,[rope[0],rope[1]],.0256,0x785339,b.low?6:9)
  b.pop()

  // A smaller spliced eye passes through the buoy's own loop.
  const x=12.056,z=-63.371
  float(b,x,.48,z,0x8d301e)
  b.push(x,.48,z,.86*x)
  const tie:Point[]=[],count=b.low?10:16
  for(let j=0;j<=count;j++){
    const a=tau*j/count
    tie.push([0,.553+.058*cos(a),.037*sin(a)])
  }
  lay(b,tie,.012,0xa88150,b.low?4:6,.44,.4,false)
  b.cyl(0,.608,0,.026,.019,.031,0x603f2c,9,0,0,0,'joinery')
  b.pop()
}
