import type { Batch, Point } from '../batch'
import { turning } from './derrick'

const {sin,cos,PI}=Math,tau=2*PI
const tar=0x453837, iron=0x494140, oak=0xad805b

// The turns sit on the very same facets as the capstan barrel. The inner
// face is pressed flat, the outer crown pale from the wear of hauling.
function wind(b:Batch,n:number,r:number) {
  const low=b.low, turns=low?4:7
  const section=low?[[.078,0,1.15],[-.002,.049,.84],[-.002,-.049,.57]]:
    [[.063,0,1.16],[.034,.032,1.04],[-.002,.018,.68],[-.002,-.018,.47],[.034,-.032,.72]]
  let prior=-1
  for(let i=0;i<=n*turns;i++){
    const t=i/n,a=tau*t, y=(low?.397:.377)+t*(low?.1:.064)
    // Both ends disappear into the slots on the same side of the drum.
    const root=r-(i===0||i===n*turns?.08:0)
    const points:Point[]=[],gains:number[]=[]
    for(const [u,v,g] of section){
      points.push([(root+u)*cos(a),y+v,(root+u)*sin(a)])
      gains.push(g*(.94+.064*cos(1.21*i)+.041*sin(1.78*i)))
    }
    const length=t*tau*(r+.032)
    prior=b.ring(points,prior,0xc2a273,gains,length,.032,low?undefined:length/.375)
  }
}

export function windlass(b:Batch,jitter:(r:number)=>number) {
  const low=b.low,n=low?8:13,r=.336
  b.push(29.38,4.047,-66.05,-.346)
  const boards=[0x77503f,0x8b634a,0x795442,0x845b42,0x906d52,0x795643]
  for(let i=0;i<6;i++)
    b.box((i-2.5)*.265,.087,0,.253,.18,1.466,boards[i],0,0,0,'joinery',1)
  turning(b,n,[
    [.174,.513,iron,.59],...low?[]:[[.269,.509,0x544343,1.09]],
    [.329,.49,iron,1.07],[.338,r,0x856046,.73],[.858,r,oak,.74],
    [.875,.538,tar,.61],...low?[]:[[.91,.541,0x57453f,1.11],[1.007,.547,tar,.98]],
    [1.047,.539,0x72604e,1.15],[1.119,.402,0x92775d,1.02]
  ])
  wind(b,n,r)
  for(let i=0;i<3;i++){
    b.push(0,.959,0,-PI*.61*i)
    b.box(.91,0,0,.827,.085,.085,i===1?0x98714f:oak,0,0,.012,'joinery')
    if(!low){
      b.box(.564,0,0,.093,.121,.12,iron,0,0,0,'joinery')
      b.box(1.171,.003,0,.036,.091,.092,tar,0,0,0,'joinery')
    }
    b.pop()
  }
  // Opposing tapers on the upper pair bring their top edges level. Set
  // two stickers across the bottom course so all five spars bear weight.
  for(const side of [-1,1]){
    const x=.4+side*.997
    b.box(x,.178,-1.65,.11,.366,.912,0x705041,0,0,0,'joinery',1)
    b.box(x,.542+side*.015,-1.65,.113,.069,.799,tar,0,0,0,'joinery')
  }
  for(let j=0;j<5;j++){
    const dx=jitter(.19),yaw=jitter(.042),upper=j%2
    const left=upper?.093:.067, right=upper?.067:.093
    b.cyl(.4+dx,.435+.215*upper+.0076*dx,-1.924+.566*j/4,left,right,3.42,
      [0x987150,0xb38b61,0x896548,0xac805e,0x956a4e][j],8,0,yaw,PI/2+.0076,'joinery')
  }
  b.pop()

  b.push(26.398,4.049,-68.132,.354)
  b.box(0,.056,0,1.298,.131,.77,tar,0,0,0,'joinery',1)
  b.box(0,.365,-.389,1.205,.524,.077,0x4f6b65,0,0,0,'joinery')
  for(const sign of [-1,1])
    b.box(.631*sign,.358,-.018,.061,.534,.824,oak,0,0,0,'joinery')

  // Millimetres from each board face. The lid turns about the middle
  // of its lower edge. Run the weathered bevels into the end grain.
  for(const lid of [false,true]){
    const angle=lid?-.494:0, w=lid?695:604, h=lid?699:504, back=lid?-86:-84
    const p=(x:number,y:number,d:number):Point=>{
      if(lid)d+=43
      return [x*.001,(lid?.62:.101)+.001*(y*cos(angle)-d*sin(angle)),
        (lid?-.396:.392)+.001*(y*sin(angle)+d*cos(angle))]
    }
    const bottom=p(-w,0,back),toe=p(w,0,back)
    let left=bottom,right=toe,last=0
    function strip(y:number,d:number,cut:number,c:number,g:number){
      const l=p(-w+cut,y,d),r=p(w-.63*cut,y,d)
      b.panel(left,right,r,l,c,[.66*g,.74*g,1.19*g,g],'joinery')
      if(lid&&y>last){
        b.quad(p(-w,last,back),left,l,p(-w,y,back),0x796552,'joinery')
        b.quad(right,p(w,last,back),p(w,y,back),r,0x8d765b,'joinery')
      }
      left=l; right=r; last=y
    }
    strip(0,low?0:-9,0,tar,.44)
    const tints=lid?[0x455c58,0x50746d,0x506b67,0x587772]:[0x694636,0x875942,0x986946]
    let start=0
    for(const [i,y] of (lid?[172,369,527,h]:[163,327,h]).entries()){
      const c=tints[i],tip=y===h
      if(!low)strip(start+9,0,0,c,.51)
      strip(low?y:y-(tip?14:7),0,0,c,start?.96:.63)
      if(!low)strip(y,-9,tip&&lid?19:0,tip?0x9f825b:c,1.28)
      start=y
    }
    strip(h,back,0,0x997953,1.08)
    b.quad(toe,bottom,left,right,tar,'joinery')

    // Taper each strap to a pinned end. The rolled eye straddles the
    // back rail and shares its axis with the peened pin.
    b.markMetal(()=>{
      for(const s of [-1,1]){
        const x=s*464,end=h-25
        let l=p(x-34,0,9),r=p(x+34,0,9)
        for(const [y,t] of [[end-72,24],[end,12]]){
          const a=p(x-t,y,9),c=p(x+t,y,9)
          b.panel(l,r,c,a,iron,[.54,.85,1.26,.86],'joinery')
          if(!low){
            const v=y===end?end-72:0,k=v?24:34
            b.quad(p(x-k,v,-10),l,a,p(x-t,y,-10),tar,'joinery')
            b.quad(r,p(x+k,v,-10),p(x+t,y,-10),c,tar,'joinery')
          }
          l=a;r=c
        }
        if(lid){
          b.cyl(s*.464,.641,-.359,.034,.034,.135,iron,8,0,0,PI/2,'joinery')
          if(!low)b.cyl(s*.464,.641,-.359,.019,.019,.155,0xb68c57,6,0,0,PI/2,'joinery')
        }
        if(!low){
          b.quad(l,r,p(x+12,end,-10),p(x-12,end,-10),0x916a47,'joinery')
          for(const y of [56,end-42]){
            const rim=(i:number)=>p(x+13*cos(i*PI/3),y+13*sin(i*PI/3),9)
            for(let i=0;i<6;i++)
              b.tri(rim(i),rim(i+1),p(x,y,17),i===1?0xd5aa6e:0x92643c,'joinery')
          }
        }
      }
    })
  }
  // A hooped caulking mallet, cross-peen hammer, flared caulking
  // iron and boxwood beetle. Rest all four hafts against the same lip.
  const tilt=.395,wood=0x906348,steel=0x807064
  function tool(x:number,h:number,roll:number,sides:number,profile:number[][],upright=false){
    const axis=(h-.116)/(cos(tilt)*cos(roll)), z=.075+(h-.116)*Math.tan(tilt)
    const length=axis-(upright?.037:0), mid=length/2*cos(roll)
    const u=x+(axis-length/2)*sin(roll),v=.116+mid*cos(tilt),w=.075+mid*sin(tilt)
    if(low)b.box(u,v,w,.046,length,.052,oak,tilt,0,roll,'joinery',0)
    else b.cyl(u,v,w,.026,.031,length,oak,7,tilt,0,roll,'joinery')
    const n=low?4:sides
    const finish=(c:number,build:()=>void)=>upright||c===iron||c===steel?b.markMetal(build):build()
    let rim:Point[]=[]
    for(const [a,r,d,c,detail] of profile){
      if(low&&detail)continue
      const section:Point[]=Array.from({length:n},(_,j)=>{
        const t=(j+.5)*tau/n, side=r*cos(t),depth=d*sin(t)
        const dx=upright?-side:a,dy=upright?a:side, rise=dx*sin(roll)+dy*cos(roll)
        return [x+.001*(dx*cos(roll)-dy*sin(roll)),h+.001*(rise*cos(tilt)-depth*sin(tilt)),
          z+.001*(rise*sin(tilt)+depth*cos(tilt))]
      })
      finish(c,()=>{
        if(!rim.length)for(let j=2;j<n;j++)b.tri(section[0],section[j],section[j-1],c,'joinery')
        else for(let i=0;i<n;i++){
          const j=(i+1)%n
          b.panel(rim[i],rim[j],section[j],section[i],c,[.87,.79,1.06,1.14],'joinery')
        }
      })
      rim=section
    }
    const end=profile[0][3]
    finish(end,()=>{for(let j=2;j<n;j++)b.tri(rim[0],rim[j-1],rim[j],end,'joinery')})
  }
  tool(-.36,.746,.105,10,[[-117,39,39,wood],[-107,50,50,wood,1],[-90,51,51,iron,1],
    [0,39,39,wood],[90,51,51,wood,1],[107,50,50,iron,1],[117,39,39,wood]])
  tool(-.116,.817,.034,4,[[-95,11,42,steel],[-23,53,42,iron],[27,52,42,iron,1],
    [49,27,27,iron,1],[58,42,42,steel,1],[84,42,42,steel]])
  tool(.076,.715,-.109,6,[[-48,37,41,iron],[6,26,25,0xc49555],[60,61,9,steel,1],[75,63,7,0x9a8471]],true)
  tool(.292,.767,-.148,8,[[-101,44,39,wood],[-92,57,47,oak,1],[7,66,53,0xa66b3a],
    [94,57,46,oak,1],[103,48,40,wood]])
  b.pop()
}
