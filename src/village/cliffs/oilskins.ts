import type { Batch, Point } from '../batch'

/** The west drying rail. Only its two posts sample the quay's seeded stream. */
export function oilskins(b:Batch,jitter:(r:number)=>number) {
  const {sin,cos,PI}=Math,tau=2*PI,low=b.low
  const oak=0xa97e59,elm=0x825e47,tar=0x493b37,iron=0x494341,cord=0xbe9d71
  const sides=[-1,1]
  const section=(n:number,at:(angle:number)=>Point)=>
    Array.from({length:n},(_,i)=>at(i*tau/n))
  function close(p:Point[],color:number) {
    for(let i=2;i<p.length;i++)b.tri(p[0],p[i-1],p[i],color,'joinery')
  }
  // A change of material makes a sharp shoulder, e.g. where the welt
  // meets the upper. Repeat just that contour with the new colour.
  function turned() {
    let last:Point[]=[],index=-1,tint=-1
    return (p:Point[],color:number,light:number,edge=1)=>{
      if(index>=0&&color!==tint)index=b.ring(last,-1,color,last.map(()=>edge))
      index=b.ring(p,index,color,p.map(()=>light))
      last=p
      tint=color
    }
  }

  // Wear along the four arrises. The trestle's knees are scribed to a
  // horizontal foot at one end and the side of the post at the other.
  function timber(at:(x:number,z:number,end:number)=>Point,color:number,cap=0) {
    const cut=low?[[-1,1],[1,1],[1,-1],[-1,-1]]:
      [[-.84,1],[.84,1],[1,.84],[1,-.84],[.84,-1],[-.84,-1],[-1,-.84],[-1,.84]]
    const a=cut.map(([x,z])=>at(x,z,0)),d=cut.map(([x,z])=>at(x,z,1))
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length,g=!low&&i%2?1.19:.98
      b.panel(a[i],a[j],d[j],d[i],color,[.67*g,.78*g,g,1.02*g],'joinery')
    }
    if(cap>0)close(d,color)
    if(cap>1)close(a.reverse(),color)
  }
  b.push(.19,4.04,-68.8,-.18)
  for(const side of sides){
    const x=side*1.736,lean=sin(jitter(.02))
    const post=(y:number)=>x+(1.103-y)*lean
    timber((u,v,t)=>{
      const y=.18+1.98*t
      return [post(y)+.06*u,y,.0595*v]
    },side<0?elm:0x89644d)
    timber((u,v,t)=>[x+u*.0795,.098-.092*v,1.32*t-.66],tar,2)
    for(const sign of sides){
      const knee=(u:number,v:number,t:number):Point=>{
        const y=t?.782+.058*sign*v:.188
        return [post(y)+u*.038,y,t?sign*.058:sign*.51+.049*v]
      }
      for(const [u,v] of [[-1,1],[1,1],[1,-1],[-1,-1]]){
        b.panel(knee(u,v,0),knee(v,-u,0),knee(v,-u,1),knee(u,v,1),
          sign>0?oak:elm,[.52,.64,1,.86],'joinery')
      }
    }
    b.markMetal(()=>{
      timber((u,v,t)=>[post(2.18)+.071*u,2.142+.082*t,.071*v],iron,1)
      if(!low)b.cyl(post(1.967),1.967,.063,.019,.022,.015,0x97714e,7,PI/2,0,0,'joinery')
    })
  }
  timber((u,v,t)=>[3.86*t-1.93,1.967-.0565*u,.053*v],elm,2)

  function coat(x:number,color:number,angle:number) {
    b.push(x,1.897,0,angle)
    const gold=x<0,hand=gold?1:-1
    // A doubled tape bears on the top of the spar and disappears into
    // the front and rear neck seams. The top lies level in the rack frame.
    const loop=low?[[-.068,-.024],[-.063,.1265],[.063,.1265],[.065,-.064]]:
      [[-.068,-.024],[-.068,.111],[-.059,.1265],[.059,.1265],[.068,.111],[.065,-.064]]
    for(let i=1;i<loop.length;i++){
      const tape=(j:number,s:number):Point=>[s*.021,loop[j][1],loop[j][0]]
      b.panel(tape(i-1,1),tape(i-1,-1),tape(i,-1),tape(i,1),cord,[.99,.73,.85,1],'joinery')
    }

    // Width, depth and set of each gathered section are independent.
    // The rain flap and studs use actual vertices of the resulting folds.
    const rows=[
      [0,.104,.071], [.103,.231,.102], [.189,.284,.124],
      [.297,.292,.136], [.465,.282,.12], [.63,.304,.127],
      [.79,.333,.141], [.968,.348,.153], [1,.344,.149]
    ]
    const n=low?8:18
    let previous=-1
    const panels:Point[][]=[]
    for(const j of low?[0,1,2,5,8]:[0,1,2,3,4,5,6,7,8]){
      const [t,w,d]=rows[j],shade:number[]=[]
      const ring=section(n,a=>{
        const c=cos(a),s=sin(a),sway=hand*t
        const gather=sin(5*a+.72*sway+angle*4)+.5*cos(7*a-1.54*sway)
        const fold=gather*(.006+t*.014)
        const drift=-.024*t-.057*t*t+.011*hand*sin(t*4)
        const width=w*(gold?1:.94)
        shade.push((.93+.112*gather-.14*s*s)*(j===8?.74:j===0?.63:1))
        return [drift-(width+fold)*s,-.016-(gold?1.106:1.028)*t-.029*c*(1-t)
          +t*(.021*cos(3*a+angle*6)-.012*s*hand),.094*t*t+(d+fold)*c]
      })
      previous=b.ring(ring,previous,color,shade)
      panels.push(ring)
    }
    const on=(p:Point,q:Point,t:number,lift:number):Point=>
      [p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1]),p[2]+t*(q[2]-p[2])+lift]
    // A turned collar shares the neck seam. Its two long points fall
    // either side of the opening, leaving the fastenings clear below.
    const neck=panels[0],shoulder=panels[1]
    const rim=neck.map((p,i):Point=>{
      const a=i*tau/n,tip=i===(low?1:2)||i===n-(low?1:2)
      const t=i===0 ? .18 : tip ? .97 : .52+.11*cos(a)
      const [u,y,z]=on(p,shoulder[i],t,.014*cos(a))
      return [u-.009*sin(a),y+.004,z]
    })
    for(let k=0;k<n;k++){
      const h=(k+1)%n
      b.panel(neck[k],neck[h],rim[h],rim[k],color,[.67,.77,1.15,1.08],'joinery')
    }
    const flap=(r:Point[],t:number)=>
      on(r[0],r[n-1],t*Math.min(1,.043/(r[n-1][0]-r[0][0])),.003+.006*t)
    for(let i=1;i<panels.length;i++){
      const a=panels[i-1],d=panels[i]
      b.panel(flap(a,1),flap(a,0),flap(d,0),flap(d,1),color,[1.07,.54,.61,1.03],'joinery')
    }
    if(!low)b.markMetal(()=>{
      for(const i of [3,4,5,6]){
        const r=panels[i],p=flap(r,.5)
        const stud=section(7,a=>{
          const t=.5+.35*cos(a),v=sin(a)
          const from=flap(r,t),to=flap(panels[i+(v>0?-1:1)],t)
          return on(from,to,.015*Math.abs(v/(to[1]-from[1])),.0006)
        })
        const crown:Point=[p[0],p[1],p[2]+.008]
        for(let k=0;k<7;k++)b.tri(stud[k],stud[(k+1)%7],crown,0xc39352,'joinery')
      }
    })

    for(const side of sides){
      // Each sleeve flattens as it hangs and turns slightly at the elbow.
      const bend=side*hand
      const sleeve=turned()
      const rows=[
        [.124,.109,.005,.037], [.26,.175,.014,.081], [.293,.218,.019,.098],
        [.352,.421,.06,.088], [.36,.459,.069,.077], [.374,.49,.076,.083],
        [.381,.617,.102,.069], [.387,.694,.113,.072], [.385,.702,.113,.06]
      ]
      for(const j of low?[0,2,6,7]:[0,1,2,3,4,5,6,7,8]){
        const [u,v,z,r]=rows[j]
        const cuff=j>=7
        sleeve(section(low?5:8,a=>{
          const dx=-r*sin(a),dz=r*cos(a)
          return [u*side+dx-.06*v*v,-v*(gold?1:.96)+side*dx*(.52-.64*v)+bend*v*.026,
            z+bend*.086*v*v+dz*(.92+.08*sin(a*3+v*4))]
        }),cuff?(gold?0x654b35:0x383e3c):color,j===8?.43:j===4?.76:j===6?.79:1,.93)
      }
    }
    b.pop()
  }
  coat(-1.092,0xc9812c,.206)
  coat(.12,0x335f5f,-.256)

  // Keep the three grips on the same flags. Fan their looms just enough
  // for the painted blades to rest side by side against the rail's lip.
  for(let i=0;i<3;i++){
    b.push(.872+i*.317,0,.331,0)
    const lean=.06+.046*(1-i),s=sin(lean),c=cos(lean)
    const paint=i===1?0x9f4434:0x33616c
    const blade=turned()
    const stations=[
      [0,.027,.027], [.033,.026,.026], [.055,.02,.02], [.175,.019,.019],
      [.223,.031,.031], [.38,.029,.029], [1.56,.026,.026], [1.71,.076,.02],
      [1.808,.097,.018], [2.273,.091,.016], [2.332,.083,.012], [2.357,.066,.009]
    ]
    for(const j of low?[0,3,4,6,8,9,11]:[0,1,2,3,4,5,6,7,8,9,10,11]){
      const [t,w,d]=stations[j]
      const ring=section(low?4:8,a=>{
        const u=w*sin(a),v=d*cos(a)
        const worn=j===11?.006*sin(3*a+i)-.006*Math.abs(sin(a)):0
        return [t*s+u*c,t*c-u*s+worn,v-.13*t*c+u*(i-1)*.043]
      })
      blade(ring,j>9?cord:j===9?paint:j<7?oak:elm,j===0?.52:j===4?.74:j===11?.81:1,.98)
      if(j===11)close(ring,0x9d7954)
    }
    b.pop()
  }

  // Roll the rubber over the opening into a recessed, shaded lining.
  for(const side of sides){
    b.push(-1.072+side*.143,.009,.249+side*.057,.076+side*.25)
    const boot=turned(),upper=0x354546,sole=0x302e31,trim=0x977e52,n=low?6:10
    const rows=[
      [-.006,.099,.166,.065,sole], [.037,.101,.167,.065,sole], [.047,.096,.161,.065,sole],
      [.103,.093,.154,.063,upper], [.137,.084,.128,.042,upper], [.177,.077,.085,.006,upper],
      [.21,.082,.089,0,upper], [.405,.107,.103,-.008,upper], [.416,.112,.108,-.008,trim],
      [.456,.115,.113,-.009,trim], [.46,.099,.094,-.009,trim], [.31,.086,.079,-.005,0x292c2f]
    ]
    for(const j of low?[0,2,3,5,7,9,10,11]:[0,1,2,3,4,5,6,7,8,9,10,11]){
      const [h,w,d,z,color]=rows[j]
      const ring=section(n,a=>{
        const u=sin(a+PI/n),v=cos(a+PI/n)
        const drop=j===3||j===4 ? .028*v : 0
        return [u*w+side*.084*h*h,h-drop+(j>=7?.012*u*side:0),z+v*d*(low?1.11:1.04)]
      })
      boot(ring,color,j===0?.52:j===11?.42:j===10?.76:1,j===11?.7:.86)
      if(j===11)close(ring,0x1e2327)
    }
    b.pop()
  }
  b.pop()
}
