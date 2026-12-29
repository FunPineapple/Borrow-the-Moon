import type { Batch, Point } from '../batch'
import { lay } from './rope'

const {sin,cos,PI}=Math,tau=2*PI
const ease=(a:number,b:number,x:number)=>{
  const p=Math.max(0,Math.min(1,(x-a)/(b-a)))
  return p*p*(3-2*p)
}

// A loose flake of three-strand hemp. Wind from inside to outside along the
// granite, then lay the next turns back over the first. The last turn slips
// across those below it and finishes with a red sailmaker's whipping.
function coil(b:Batch){
  const path:Point[]=[], sides=b.low?6:9
  // The bottom turn flattens on the flags. The upper return has crept
  // sideways into the hollow between successive turns.
  const radius=.023,ground=b.low?2.125:2.123
  let f=0
  while(true){
    const a=(8.75-f)*tau
    const rise=ease(4.81,5.20,f),top=ease(8.37,8.56,f)
    const r=.107+.053*(5.04-Math.hypot(f-5.04,.071))
    const rr=r+.014*cos(3*a-.097*f)+.016*sin(2*a+.083*f)+.006*cos(5*a-.241*f)
    const u=rr*cos(a),v=rr*sin(a)
    // Let the same amount of creep reach each upper turn. Drifting
    // those independently would drive them through each other.
    const x=12.063+.005*sin(.441*f)+u*1.061+.153*v-.012*rise
    const z=-66.065+.004*cos(.73*f)+v*.949+.011*rise
    const h=ground+.0012*sin(9*x+3*z)+.043*rise+.0021*rise*sin(a*3+f)+.039*top
    path.push([x,h,z])
    if(f===8.5)break
    // Absorb the remainder into the last section. A short sliver can fold
    // back across the neighbouring ring as the loose end leaves the coil.
    const step=(b.low?.042:.026)/(tau*r)
    f=f+step*1.45>=8.5?8.5:f+step
  }
  const [x,h,z]=path[path.length-1]
  // Match the outgoing tangent, clear the outer two loops, then fall back
  // to the flags. Keep the splice on the floor where the line is at rest.
  const [px,ph,pz]=path[path.length-2],scale=(.664-.016*7)/(x-px)
  function tail(t:number):Point{
    const blend=t*(1-ease(0,.18,t))
    return [x+.664*t-.016*sin(7*t),
      h+.012*ease(0,.15,t)-(h+.012-ground)*ease(.55,.82,t)+(h-ph)*scale*blend,
      z-.25*t+.065*sin(5.7*t)+.079*ease(.72,1,t)+((z-pz)*scale-.1205)*blend]
  }
  const n=b.low?23:37
  for(let i=1;i<=n;i++)path.push(tail(i/n))
  lay(b,path,radius,0xac8c64,sides,b.low?.65:.77,b.low?.5:.65,true,
    p=>[0,1-ease(ground+.002,ground+.024,p[1]),0])
  for(let i=0;i<6;i++){
    const t=.901+.01*i
    lay(b,[tail(t),tail(t+.0097)],radius*1.06,i===4?0xe1af75:0x904439,sides)
  }
  // The three weathered ends separate just beyond the binding.
  for(const end of [0,path.length-1]){
    const [u,v,w]=path[end],[ax,,az]=path[end?end-1:1]
    const d=Math.hypot(u-ax,w-az),rx=(u-ax)/d,rz=(w-az)/d
    for(let k=0;k<3;k++){
      const point=(t:number,j=0):Point=>{
        const a=k*tau/3+t*.61+j*.38
        const r=.010+t*.002+j*.002
        const l=(.014+k*.009)*(t-.15)
        return [u+rx*l-rz*r*sin(a),v+r*cos(a),w+rz*l+rx*r*sin(a)]
      }
      lay(b,[point(0),point(.65),point(1)],.010,k===1?0x997249:0xb39064,b.low?4:6)
      if(!b.low)for(let j=-1;j<3;j++){
        lay(b,[point(.62),point(1.13,j),point(1.56+.38*sin(3.7*j+k),j*1.26)],.00145,
          j===1?0xd3b282:0xa38156,3)
      }
    }
  }
}

// A seine under repair. Compress the openings by the small hand lamp,
// splay them around the chime and arrange the last few against the curb.
function seine(b:Batch){
  const cols=b.low?10:12, rows=b.low?20:24
  const nodes:Point[][]=[]
  const knot=0x715333, line=0x968668, edge=0xa78154
  function at(i:number,j:number):Point{
    const u=i/cols,v=(j-4)/(rows-6)
    const slack=ease(.12,.9,v)
    const bow=sin(v*PI)
    const turn=.275+.156*bow-.158*slack
    const a=turn+(u-.5)*(1.3+.17*bow)+(.004+.015*sin(u*PI))*sin(6*i+4*j)
    const folds=.003+.013*(1+sin(17*u+2.4*v))*(.53+.4*slack)
    if(j<5){
      // Hitch the header round the lamp's turned foot. Catch the mesh on
      // the tall chime just beyond the head boards, then let it hang free.
      const h=[3.038,3.041,3.057,3.056,3.03][j]+.0006*sin(i+j)
      const r=[.125,.184,.231,.283,.302][j]+folds*.12*j
      const x=11.70+Math.max(0,2-j)*.0075
      return [x+r*sin(a),h,-66.98+r*cos(a)]
    }
    let h=3.03-Math.min(v,1)*.868+(.019*sin(7*u+3*v)+.009*sin(1.36*i-j))*bow
    const t=(h-2.098)/.95
    const cork=i===0?Math.min(Math.abs(j-6),Math.abs(j-rows+5)):i===cols?Math.abs(j-10):4
    let r=.291+.228*t*(1-t)+.113*slack**3+.018*(1-ease(0,2,cork))
    if(j===rows-1){h=2.119+.007*sin(u*14);r=.441}
    if(j===rows){
      // Bridge the joints between flags and follow their broad crowns.
      h=b.low?2.114-.005*sin(PI*u)+.003*(1-ease(0,.2,u)):2.112+.003*cos(tau*u)
      r=.485+.023*cos(u*10)
    }
    r+=folds
    return [11.70+r*sin(a),h,-66.98+r*cos(a)]
  }
  for(let j=0;j<=rows;j++)nodes.push(Array.from({length:cols+1},(_,i)=>at(i,j)))
  // Each pair of strands shares the same crossing point, including along
  // the two weighted selvedges. Give the brightest bends a little slack.
  for(let j=0;j<=rows;j++)for(let i=j%2;i<=cols;i+=2){
    const p=nodes[j][i]
    if(j<rows){
      for(const dir of [-1,1]){
        if(i+dir<0||i+dir>cols)continue
        const q=nodes[j+1][i+dir]
        const mid:Point=[(p[0]+q[0])*.5,(p[1]+q[1])*.5-.0028,(p[2]+q[2])*.5+.003]
        const fibre=(i+j*3+dir)%5===0?0xab9871:dir>0?line:0x847b63
        lay(b,b.low?[p,q]:[p,mid,q],b.low?.0048:.0042,fibre,b.low?3:4,0,0,false)
      }
    }
    if(j>3 && j<rows && i>0 && i<cols){
      const [x,y,z]=p
      const a=Math.atan2(x-11.7,z+66.98)
      if(!b.low){
        // Each hitch goes round the crossing in its own tangent plane.
        const hitch=(u:number,h:number,r:number):Point=>
          [x+u*cos(a)+r*sin(a),y+h,z-u*sin(a)+r*cos(a)]
        const f=i%3===1?.004:.002
        lay(b,[hitch(-.006,.003,-.003),hitch(-f,.005,.004),hitch(.005,-.003,.007),
          hitch(.006,-.007,.001),hitch(.001,-.004,-.004)],.0038,j%3?knot:edge,4,0,0,false)
        if((i+5*j)%23===1){
          lay(b,[p,hitch(.006,-.009,.006),hitch(.012,-.018,.004),hitch(.01,-.03,.007)],
            .0019,line,3)
        }
      } else b.box(x,y,z,.013,.016,.011,knot,0,a,.4,'joinery')
    }
  }
  const sides=b.low?4:6
  for(const i of [0,cols])lay(b,nodes.map(k=>k[i]),.0085,edge,sides,.42,.33)
  for(const j of [0,rows])lay(b,nodes[j],.0075,line,sides,.38,.44)
  // The line loops behind the lamp. Pinning the top edge this way leaves
  // the weighted hem free to spread a little as it meets the stones.
  const foot=(p:Point)=>Math.atan2(p[0]-11.715,p[2]+66.98)
  const start=foot(nodes[0][cols]),arc=tau+foot(nodes[0][0])-start
  const loop:Point[]=[nodes[0][cols]],count=b.low?15:26
  for(let k=1;k<count;k++){
    const a=start+arc*k/count
    loop.push([11.715+.125*sin(a),3.0375+.0006*sin(a*4),-66.98+.125*cos(a)])
  }
  loop.push(nodes[0][0])
  lay(b,loop,.0075,line,sides,.42,.33,false)
  // The corks lean with the weighted edge. Roughen the shoulders and
  // weather one side of the painted band more heavily than the other.
  const profile=[
    [.037,.007,0x553727],[.037,.014,0x896039],[.033,.018,0x9e7548],
    [.024,.022,0xb28955],[.010,.024,0x984734],[-.008,.024,0xc0905a],
    [-.023,.022,0x9b673b],[-.033,.018,0x865635],[-.037,.014,0x64442c],[-.037,.007,0],
  ]
  for(const j of [6,10,rows-5]){
    const i=j===10?cols:0,[x,y,z]=nodes[j][i]
    const n=b.low?7:12
    const ring=(k:number,f:number):Point=>{
      const [h,rad]=profile[k],p=nodes[j+(h>0?-1:1)][i]
      const t=h/(p[1]-y),a=tau*f/n+j*.44
      const r=rad*(1+.032*sin(a*3+k*.63))
      return [x+(p[0]-x)*t+r*sin(a),y+h+.0007*sin(a*4+k),z+(p[2]-z)*t+r*cos(a)]
    }
    for(let k=0;k<profile.length-1;k++)for(let f=0;f<n;f++){
      const chip=k===4&&(f+j)%n===3
      const c=chip?0xa26a40:profile[k][2]
      const g=.92+.17*sin(f*13.2+k*8.72+j)
      b.panel(ring(k,f),ring(k+1,f),ring(k+1,f+1),ring(k,f+1),c,[1,g,g*.88,1.06],'joinery')
    }
  }
  return nodes[2][cols]
}

// The twine passes through opposite sides of the eye and between the
// forked heels. A final loose bight still leads back to the net.
function needle(b:Batch,tie:Point){
  const x=11.884,y=3.041,z=-66.989
  b.push(x,y,z,PI*.5)
  const h=.004
  function section(x:number,w:number,a:number,r:number,wood:number,z=0,t=0){
    const l:Point=[x,h,z+w],k:Point=[x,h,z-w],p:Point=[a,h,t-r],q:Point=[a,h,t+r]
    b.panel(k,l,q,p,wood,[.76,1.11,1,.83],'joinery')
    b.quad([x,-h,z-w],[a,-h,t-r],[a,-h,t+r],[x,-h,z+w],0x754b32,'joinery')
    b.quad(l,[x,-h,z+w],[a,-h,t+r],q,0x684228,'joinery')
    b.quad(k,p,[a,-h,t-r],[x,-h,z-w],0x7f522e,'joinery')
  }
  function end(x:number,a:number,r:number){
    b.quad([x,-h,a],[x,h,a],[x,h,r],[x,-h,r],0x583722,'joinery')
  }
  end(-.128,.001,-.001)
  end(-.08,-.014,.014)
  end(-.071,.001,-.001)
  end(.052,-.01,.01)
  section(-.128,.001,-.101,.019,0x8a4f30)
  section(-.101,.019,-.09,.022,0x72402a)
  section(-.09,.022,-.08,.022,0x67402d)
  for(const side of [-1,1]){
    end(-.023,side*.009+.0045,side*.009-.0045)
    end(.121,side*.014-.001,side*.014+.001)
    section(-.08,.004,-.023,.004,0x965539,side*.018,side*.018)
    section(.052,.006,.067,.004,0x70422b,side*.016,side*.018)
    section(.067,.004,.112,.0036,0x854c32,side*.018,side*.015)
    section(.112,.0036,.121,.001,0x753d2b,side*.015,side*.014)
  }
  section(-.023,.022,.052,.022,0x73422a)
  section(-.071,.001,-.023,.005,0x825834)
  const turns=b.low?5:9
  for(let j=0;j<turns;j++){
    const f=j/(turns-1),side=j%2?1:-1
    const u=-.036-.022*f,z=(.008+.002*sin(j*1.8))*side,w=(f-.5)*.019
    const y=.008+f*.002
    const line:Point[]=[[u,-.005,z],[u-.004,.003,z],[-.023,y,z*.8],
      [.035,y+.001,w],[.055+f*.006,y,w],[.061+f*.006,0,w],[.055+f*.006,-y,w],
      [.002,-y,w],[-.023,-y,-z*.8],[u-.003,-.005,-z]]
    lay(b,line,b.low?.0026:.00185,j%4?0xb19974:0x856949,b.low?3:4)
  }
  lay(b,[[.042,.012,.005],[.014,.012,.007],[-.02,.011,.009],
    [-.05,.008,.006],[-.073,.008,-.014],[-.094,.007,-.015],
    [-.104,.005,-.007],[-.11,.006,.009],[-.128,.008,.012],[-.146,.01,.006],
    [z-tie[2],tie[1]-y,tie[0]-x]],
    .0018,0x9a7854,b.low?3:4)
  b.pop()
}

export function tackle(b:Batch){
  coil(b)
  const tie=seine(b)
  needle(b,tie)
}
