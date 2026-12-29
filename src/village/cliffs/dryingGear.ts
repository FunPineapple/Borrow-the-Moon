import { Color, Vector3 } from 'three'
import type { Batch, Point } from '../batch'
import { lay } from './rope'

/** The net mender's place on the west quay. Work in the original frame,
 * centred at the feet of the bench. A hand lamp stands on its left end. */
export function dryingGear(b:Batch, shake:(n:number)=>number) {
  const {sin,cos,PI}=Math, tau=2*PI, low=b.low
  const oak=0x876147, tar=0x342e30, coir=0xbd9868, leather=0x75432c
  const knot=0x997047, steel=0x414240, bronze=0xa97847
  const vec=(p:Point)=>new Vector3(...p)
  const shade=(p:number,f:number)=>new Color(p).multiplyScalar(f)
  const axle=new Vector3(),normal=new Vector3(),cross=new Vector3()
  // Start and end bits mark visible grain. A mortise gets the whole
  // section, but no end faces. Plane eight worn edges down to four at
  // exposed ends, with a different cut on every corner.
  function timber(p:Point,q:Point,w:number,d:number,tint:number,bevel=.009,ends=3) {
    const start=vec(p), span=vec(q).sub(start), len=span.length()
    axle.copy(span).normalize()
    if(Math.abs(axle.z)>.84)normal.set(1,0,0)
    else normal.set(0,0,1)
    cross.crossVectors(axle,normal).normalize()
    normal.crossVectors(cross,axle)
    const at=(t:number,x:number,y:number):Point=>start.clone().addScaledVector(span,t)
      .addScaledVector(normal,x).addScaledVector(cross,y).toArray()
    const e=Math.min(bevel,w*.19,d*.19),a=w*.5,c=d*.5
    const phase=p[0]*8+p[1]*19+p[2]*37
    function section(t:number){
      const cut=(s:number)=>e*(1+.33*sin(phase+4*t+s))
      return [[a-cut(0),c],[cut(1)-a,c],[-a,c-cut(2)],[-a,cut(3)-c],
        [cut(4)-a,-c],[a-cut(5),-c],[a,cut(6)-c],[a,c-cut(7)]]
        .map(([x,y])=>at(t,x,y))
    }
    const first=section(!low&&(ends&1)?e/len:0),last=section(!low&&(ends&2)?1-e/len:1)
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      const k=i%2?1.18+.14*sin(i+phase):1
      const end=k*(.94+.13*cos(phase+i))
      const foot=k*(axle.y>.65?.58:.85)
      // A check cut into the end of a board dwindles to nothing as
      // it follows the grain. Give the rain-facing posts a deeper cleft.
      const upright=len>1.8&&axle.y>.9
      if(!low&&(upright&&i%2===0 || len>2.35&&axle.x>.9&&(i===4||i===6))){
        const near=first[i],far=last[i],left=vec(near),right=vec(first[j])
        const u=.48+.26*sin(phase*2+i)
        const edge=left.clone().lerp(right,u),dip=edge.clone().lerp(vec(p),.082).toArray()
        const s=left.clone().lerp(right,u-.038).toArray(),h=left.lerp(right,u+.024).toArray()
        const tip=edge.lerp(vec(far).lerp(vec(last[j]),u+.036),.36+.17*cos(i+phase)).toArray()
        b.panel(near,s,tip,far,tint,[foot,.69,1.08,end],'joinery')
        b.tri(s,dip,tip,shade(tint,.46),'joinery')
        b.tri(h,dip,tip,shade(tint,.74),'joinery')
        b.tri(s,dip,h,shade(tint,.64),'joinery')
        b.panel(h,first[j],last[j],tip,tint,[.85,foot,end,1.08],'joinery')
        b.tri(far,last[j],tip,shade(tint,end),'joinery')
        continue
      }
      b.panel(first[i],first[j],last[j],last[i],tint,[foot*.9,foot,end,end*1.08],'joinery')
    }
    for(const t of [0,1]){
      if(!(ends&(1<<t)))continue
      const base=t?last:first
      let rim=base
      if(!low){
        const r=e*.85
        rim=[at(t,a-r,c-r),at(t,r-a,c-r),at(t,r-a,r-c),at(t,a-r,r-c)]
        for(let i=0;i<4;i++){
          const j=2*i,h=rim[(i+1)%4]
          b.panel(base[j],base[j+1],h,rim[i],tint,[1.07,1.32,1.02,.88],'joinery')
          b.tri(base[j+1],base[(j+2)%8],h,shade(tint,1.21),'joinery')
        }
      }
      cap(rim,shade(tint,.76+.1*cos(phase+3*t)))
    }
  }

  function cap(rim:Point[],color:Color|number) {
    for(let i=1;i<rim.length-1;i++)b.tri(rim[0],rim[i],rim[i+1],color,'joinery')
  }
  const arc=(n:number,f:(t:number)=>Point)=>Array.from({length:n+1},(_,i)=>f(i/n))
  const cord=(path:Point[],r:number,tint:number,sides=low?3:4,caps=false)=>
    lay(b,path,r,tint,sides,.32,.22,caps)
  // Turn only the exposed head. A dark shoulder sinks into the timber.
  function peg(x:number,y:number,z:number,r:number,side=0,depth=0){
    b.markMetal(()=>{
      const n=low?5:8
      const rim=(depth:number,scale:number)=>Array.from({length:n},(_,j):Point=>{
        const a=j*tau/n, u=scale*r*cos(a)
        return [x+(side?side*depth:u),y+scale*r*sin(a),z+(side?-side*u:depth)]
      })
      let back=-1
      if(depth){
        const root=b.ring(rim(-depth,.58),-1,steel,Array(n).fill(.6))
        back=b.ring(rim(-.004,.55),root,bronze,Array(n).fill(.95))
      }
      const face=rim(.012,.91)
      const seat=b.ring(rim(-.004,1.21),back,bronze,Array(n).fill(.54))
      b.ring(face,seat,bronze,face.map(p=>1+.28*(p[1]-y)/r))
      cap(face,bronze)
    })
  }

  // Six plank lengths use the same calls to the harbor's seeded stream.
  for(let j=0;j<6;j++){
    const side=(2.51+shake(.043))*.5, z=(j-2.5)*.194
    timber([-side,.8405,z],[side,.8405,z],.19,.076,[0x896147,0x825f49,0x93704f,0x997651,0x866349,0x957054][j],.008)
  }
  for(const s of [-1,1]) {
    const x=1.007*s
    for(const k of [-1,1]){
      timber([x,-.014,k*.479],[x,.809,k*.29],.092,.098,oak,.009,0)
      timber([x,.404,k*.384],[x-.376*s,.728,k*.415],.071,.069,0x6b4a36,.007,0)
    }
    timber([x,.485,-.537],[x,.485,.545],.105,.086,0x705140)
    timber([-1.17,.725,s*.416],[1.17,.725,s*.416],.086,.157,0x785039)
    peg(x,.711,.459,.018)
    peg(x,.48,.545,.013)
    timber([x,.782,-.56],[x,.782,.557],.123,.083,0x62412f)
  }
  timber([-1.117,.395,0],[1.116,.395,0],.094,.124,0x926540)
  // A hand-cut tenon and a wedge secure the apron to the trestle.
  for(const s of [-1,1]){
    b.box(s*1.085,.396,0,.028,.21,.059,0x583d31,0,0,-s*.14,'joinery')
    for(const k of [-1,1])timber([s*1.009,.353,k*.084],[s*1.009,.556,k*.084],.079,.091,oak,.005,low?3:1)
    if(!low)timber([s*1.009,.548,-.185],[s*1.009,.548,.186],.121,.058,0x774e39,.005)
  }

  // Drying gantry. Both uprights are wedged in dark iron shoes. A
  // steel palm, two through-bolts and a lash secure each scarf joint.
  timber([-1.562,1.938,-.627],[1.552,1.938,-.627],.109,.102,0x755445)
  const post=(s:number,y:number)=>s*(1.26+.056*y)
  const pin=post(1,1.906)
  for(const side of [-1,1]){
    const x=post(side,1.941)
    const beam=(y:number):Point=>[post(side,y),y,-.604]
    timber(beam(.211),beam(2.051),.128,.126,side>0?0x8a684b:oak,.011,2)
    b.markMetal(()=>{
      timber(beam(-.015),beam(.205),.153,.149,tar,.008,0)
      timber(beam(.185),beam(.223),.164,.164,0x604d40,.004)
      timber(beam(1.799),beam(1.988),.143,.155,steel)
    })
    timber(beam(1.451),[x-.35*side,1.928,-.639],.073,.069,0x704733,.006,0)
    peg(side*pin,1.906,-.466,.029,0,.071)
    peg(post(side,.113),.113,-.528,.014)
    if(!low) {
      for(const h of [.07,.168,1.49,1.852]) {
        peg(post(side,h)+side*(h<.2?.074:h>1.8?.077:.063),h,-.604,.018,side)
      }
    }
    // Wrap the flats, turning tightly over the arrises. The tail comes
    // under the working turn and settles in front of the post.
    const laps=low?2:3,wrap:Point[]=[]
    const corners=[[.055,.078],[.077,.056],[.077,-.056],[.055,-.078],
      [-.055,-.078],[-.077,-.056],[-.077,.056],[-.055,.078]]
    for(let j=0;j<=8*laps;j++){
      const [u,v]=corners[j%8],y=1.681+.032*j/8+.005*sin(j*.89+side)
      wrap.push([post(side,y)+u*side,y,v-.604])
    }
    lay(b,wrap,.016,coir,low?3:6,.46,.62)
    const tail=arc(low?4:7,t=>[post(side,1.68)+side*(.055+.021*sin(PI*t)),
      1.68-.485*t,-.526-.052*t+.008*sin(5*t)])
    cord(tail,.011,knot)
    const [u,v,w]=tail[tail.length-1]
    cord([[u,v+.039,w+.005],[u,v+.012,w],[u-.004*side,v-.013,w-.002]],.019,coir,low?3:4,true)
  }

  // Share the turned sections except at the hard edges of the paint.
  function turned(x:number,z:number,n:number,profile:number[][],lean=0){
    let prev=-1,last:Point[]=[],gain:number[]=[]
    const base=profile[0][0],top=profile[profile.length-1][0]
    for(let j=0;j<profile.length;j++){
      const [y,r,color]=profile[j],height=(y-base)/(top-base)
      if(j&&color!==profile[j-1][2])prev=b.ring(last,-1,color,gain)
      gain=[]
      last=Array.from({length:n},(_,k):Point=>{
        const a=tau*k/n,age=sin(a*3+.3*j),radius=r*(1+.018*age)
        gain.push(.74+.31*height+.16*age+.09*cos(a*7+2*j))
        return [x+(top-y)*lean+radius*sin(a),y+(j&&y!==top?.002*age:0),z+radius*cos(a)]
      })
      prev=b.ring(last,prev,color,gain)
      if(!j&&lean)cap(last,tar)
    }
    cap(last,tar)
  }

  // A pot marker hangs from two loaded legs of one painter. The paint
  // runs out short of the neck where the whipping bites.
  peg(1.536,1.605,-.59,.04,1,.136)
  cord(arc(low?10:16,t=>{
    const a=t*tau*1.5
    return [1.47+.048*t,1.605+.034*sin(a),-.59+.034*cos(a)]
  }),.012,coir)
  for(const k of [-1,1])cord(arc(low?3:6,t=>[1.494+k*.024*(1-t)+.004*sin(PI*t),
    1.605-.458*t,-.59-k*(.034-.004*t)+.005*sin(PI*t)]),.009,k<0?knot:coir)
  const white=0xd8bc92, red=0xa64935, rust=0x83382a
  turned(1.494,-.59,low?11:15,[
    [.847,.018,leather],[.86,.047,leather],[.881,.069,rust],[.922,.077,red],
    [.989,.076,red],[1.037,.069,white],[1.082,.051,red],[1.101,.034,rust],
    [1.138,.027,oak],[1.163,.022,oak]],.046)
  const whipping=arc(low?12:20,t=>[1.496+.037*cos(4*PI*t),1.109+.04*t,-.59+.037*sin(4*PI*t)])
  whipping.push([1.55,1.14,-.569],[1.571,1.046,-.559],[1.577,.976,-.563])
  cord(whipping,.011,knot,low?3:4,true)

  // Suspend a constant drop of mesh from the cork line. Once a hanging
  // fold reaches the bench, pay out its remaining length over the boards.
  // The shallow turn onto the oak compresses the diamonds in the middle.
  const nx=low?14:26, ny=low?5:10
  const drape=(t:number,f:number):Point=>{
    const bow=4*t*(1-t)*(1+.084*(2*t-1)),fold=21*t+1.8*f
    const x=(2*t-1)*(pin-.017-.116*f)+bow*f*(.038*sin(8*t)+.018*sin(fold))
    const y=1.934-.479*bow-f*(.707+.018*sin(14*t+.6))
    const slack=.891-y
    const turn=Math.abs(slack)<.04?(slack+.04)**2/.16:Math.max(0,slack)
    const z=-.492+.075*bow+(.026+.1*bow)*f*f+turn+
      f*bow*(.052*sin(fold)+.019*cos(32*t-.8*f))
    return [x,y+turn,z]
  }
  const net=Array.from({length:nx+1},(_,i)=>arc(ny,f=>drape(i/nx,f)))
  const head=net.map(column=>column[0])
  lay(b,head,.017,coir,low?3:6,.43,.61,false)
  cord(net.map(column=>column[ny]),.014,0x79624c,low?3:5,true)
  for(const s of [-1,1]){
    const edge=net[s<0?0:nx]
    const eye=arc(low?4:7,t=>{
      const a=4.32*t-.545
      return [s*(pin+.033*sin(a)),1.906+.033*cos(a),-.492-.009*t]
    })
    eye[0]=edge[0]
    eye.push(vec(edge[0]).lerp(vec(edge[1]),low?.48:.96).toArray())
    cord(eye,.016,coir)
    cord(edge,.011,0x896d4f)
  }
  // Each crossed pair keeps its depth when the mesh folds over the table.
  function strand(a:Point,c:Point,tint:number){
    axle.fromArray(c).sub(vec(a)).normalize()
    normal.set(-axle.y,axle.x,0).normalize()
    cross.crossVectors(axle,normal).multiplyScalar(low?.007:.005)
    normal.multiplyScalar(low?.0095:.006)
    for(const v of [normal,cross]) b.panel(vec(a).add(v).toArray(),vec(a).sub(v).toArray(),
      vec(c).sub(v).toArray(),vec(c).add(v).toArray(),tint,[.76,.97,1.04,.89],'joinery')
  }
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    const mend=Math.abs(i/nx-.754)+Math.abs(j/ny-.396)*.34<.089+.017*sin(i+j)
    const a=net[i],c=net[i+1]
    strand(a[j],c[j+1],mend?0xb9ae93:j+1===ny?0x63786c:0x829082)
    strand(a[j+1],c[j],mend?0xb8a781:0x918261)
  }
  // Fit the bore to the actual piecewise rope, including on Low. The
  // cork ends taper into the line. A narrow whipping pinches the waist.
  function onLine(t:number){
    const u=t*nx,j=Math.floor(u)
    return vec(head[j]).lerp(vec(head[j+1]),u-j)
  }
  const floats=low?9:13
  for(let i=0;i<floats;i++){
    const t=(i+.5+.087*sin(2.91*i))/floats,u=t-.012*sin(t*tau)
    const p=onLine(u),axis=onLine(u+.018).sub(onLine(u-.018)).normalize()
    normal.set(-axis.y,axis.x,0).normalize()
    cross.crossVectors(axis,normal)
    const n=low?5:8, radius=.051+.005*sin(i*4),length=.069+.006*cos(i*7)
    const color=i%4===0?0xa44c36:i%3?0xbe8955:0xd0b386
    const band=i%2?0x584132:0xd7bb8d
    const section=(offset:number,scale:number,tint:number,prev=-1)=>{
      const centre=p.clone().addScaledVector(axis,offset*length)
      const value:number[]=[]
      const rim=Array.from({length:n},(_,j)=>{
        const a=j*tau/n+i*.94,wear=sin(3*a+offset)
        const r=scale*radius*(1+.045*wear)
        value.push((.95+.18*wear+.12*cos(a*5+i))*(scale<.3?.57:1))
        return centre.clone().addScaledVector(normal,r*cos(a)).addScaledVector(cross,r*sin(a)).toArray()
      })
      return b.ring(rim,prev,tint,value)
    }
    let last=section(-1,.11,color)
    if(!low)last=section(-.96,.65,color,last)
    last=section(-.64,.95,color,last)
    if(!low||i%3===0){
      section(-.14,.98,color,last)
      const edge=section(-.14,.98,band)
      section(.11,.98,band,low?edge:section(-.02,1.058,band,edge))
      last=section(.11,.98,color)
    }
    last=section(.63,.94,color,last)
    if(!low)last=section(.95,.68,color,last)
    section(1,.11,color,last)
  }
  // The free length runs tangent to the outside turn. Ease the lower
  // strands flat where the coil bears on the bench.
  const turns=low?3.32:4.73,level=low?.892:.895
  const coil=arc(low?7:13,t=>[.008+.684*t,level,.3914-.166*(1-t)**2*(1+.39*sin(7*t))])
  coil.push(...arc(low?58:111,t=>{
    const a=PI/2-turns*t*tau,r=.34-.246*t
    return [.692+r*cos(a)+.011*sin(7*t),level+.0018*sin(a*2),.099+.86*r*sin(a)+.006*sin(9*t)]
  }).slice(1))
  lay(b,coil,.021,coir,low?3:6,.65,.83,true,()=>[0,1,0])

  // A shallow fork for taking up twine, two cheeks curving around the
  // opening past the tongue. The winding supports the middle of the tool.
  b.push(.03,.8785,.384,-.348)
  for(const s of [-1,1]){
    let prev=-1
    for(const [x,inside,outside,y] of [[-.19,.025,.042,.009],[-.128,.002,.04,.015],
      [-.036,.002,.038,.02],[.016,.024,.04,.021],[.121,.023,.036,.017],[.205,0,.005,.009]]){
      const z=s*outside,w=s*inside
      const rim:Point[]=[[x,y-.009,w],[x,y-.009,z],[x,y+.009,z],[x,y+.009,w]]
      if(prev<0||x>.2)cap(rim,oak)
      prev=b.ring(rim,prev,0xc18e55,[.65,.86,1.17,.94])
    }
  }
  b.box(.061,.017,0,.146,.016,.012,0xb77c45,0,0,-.028,'joinery')
  const n=low?5:9
  let prev=-1
  for(const [x,r] of [[-.15,.32],[-.121,1],[-.028,1.05],[.032,.85],[.052,.27]]){
    const rim=Array.from({length:n},(_,i):Point=>{
      const a=tau*i/n
      return [x,.021+.021*r*cos(a),.029*r*sin(a)]
    })
    if(r<.4)cap(rim,0x807c62)
    prev=b.ring(rim,prev,0x9b9b80,rim.map((q,j)=>.93+.19*cos(j*4+x*87)+6*(q[1]-.021)))
  }
  b.pop()
  turned(-.317,.221,low?5:9,[
    [.8785,.066,oak],[.898,.069,oak],[.904,.047,oak],[1.023,.051,leather],
    [1.028,.068,oak],[1.049,.064,oak],[1.05,.017,0xa3754a],[1.036,.014,tar]])
  cord([[-.321,.976,.267],[-.277,.928,.287],[-.229,.884,.289],
    [-.17,.883,.306],[-.091,.893,.343]],.005,0x998369)
}
